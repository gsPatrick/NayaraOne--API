'use strict';

/**
 * Repositório do lançamento financeiro (Guia M4 §2, infrastructure/repositories). Todo acesso a dados que os
 * serviços de lançamento, recebimento e pagamento fazem sobre finance.financial_entries e os cadastros que eles
 * conferem (arquivo do comprovante, titular e partes do contrato). Cada função recebe a transação; as consultas
 * e travas são as mesmas que estavam nos serviços.
 */
const { Op } = require('sequelize');
const AppError = require('../../../../utils/AppError');
const { FinancialEntry, File, Person, Contract, ContractParty, Project, sequelize } = require('../../../../models');

const forUpdate = (transaction) => (transaction ? transaction.LOCK.UPDATE : undefined);

function findById(id, transaction) {
  return FinancialEntry.findByPk(id, { transaction });
}

/** Cadastros que o lançamento referencia, lidos sob a RLS da empresa do contexto (FIN-002). */
function findCostCenter(id, transaction) {
  const { CostCenter } = require('../../../../models');
  return CostCenter.findByPk(id, { attributes: ['id', 'companyId'], transaction });
}
function findResultCenter(id, transaction) {
  const { ResultCenter } = require('../../../../models');
  return ResultCenter.findByPk(id, { attributes: ['id', 'companyId'], transaction });
}

/** Lock pessimista na linha do lançamento (serializa baixa, estorno, comprovante e intenção). */
function findByIdForUpdate(id, transaction) {
  return FinancialEntry.findByPk(id, { transaction, lock: forUpdate(transaction) });
}

/** Lançamento da mesma empresa, com lock (origem da caução, dívida compensada). */
function findInCompanyForUpdate(id, companyId, transaction) {
  return FinancialEntry.findOne({ where: { id, companyId }, transaction, lock: forUpdate(transaction) });
}

/** Movimento já gravado com esta chave (replay do complemento). */
function findByIdempotencyKey(idempotencyKey, transaction) {
  return FinancialEntry.findOne({ where: { idempotencyKey }, transaction });
}

function create(values, transaction) {
  return FinancialEntry.create(values, { transaction });
}

function save(entry, transaction) {
  return entry.save({ transaction });
}

// PERF: paginação opcional. Sem `page`, devolve a lista pura como antes (retrocompatível com os
// consumidores que ainda carregam tudo). Com `page`, devolve { rows, count } (findAndCountAll).
function list(where, transaction, page) {
  const base = { where, order: [['due_at', 'ASC']], transaction };
  if (!page) return FinancialEntry.findAll(base);
  return FinancialEntry.findAndCountAll({ ...base, limit: page.limit, offset: page.offset });
}

// PERF: agregados do painel/lista de lançamentos (total a pagar/receber pendente, vencidas,
// quitadas) em UMA consulta com FILTER, sem trazer os ~20 mil registros para o front só para somar.
// Roda sob a RLS da empresa (transação por-tenant). Vencida = PENDING com vencimento antes de hoje,
// mesma regra de isEntryOverdue no front.
async function summarize(transaction) {
  const [row] = await sequelize.query(
    `SELECT
        COALESCE(SUM(amount) FILTER (WHERE nature = 'PAYABLE'   AND status = 'PENDING'), 0) AS "totalPayable",
        COALESCE(SUM(amount) FILTER (WHERE nature = 'RECEIVABLE' AND status = 'PENDING'), 0) AS "totalReceivable",
        COUNT(*) FILTER (WHERE status = 'PENDING' AND due_at IS NOT NULL AND due_at::date < current_date) AS "overdueCount",
        COUNT(*) FILTER (WHERE status = 'SETTLED') AS "settledCount",
        COUNT(*) AS "total"
       FROM finance.financial_entries`,
    { type: sequelize.QueryTypes.SELECT, transaction }
  );
  // Somas agrupadas para os gráficos da barra lateral (por status e por centro de custo), sem
  // trazer os lançamentos. O nome do centro é resolvido no front (ele já carrega os centros).
  const byStatus = await sequelize.query(
    `SELECT status, COALESCE(SUM(amount), 0) AS value FROM finance.financial_entries GROUP BY status`,
    { type: sequelize.QueryTypes.SELECT, transaction }
  );
  const byCostCenter = await sequelize.query(
    `SELECT cost_center_id AS "costCenterId", COALESCE(SUM(amount), 0) AS value
       FROM finance.financial_entries GROUP BY cost_center_id`,
    { type: sequelize.QueryTypes.SELECT, transaction }
  );
  const byNature = await sequelize.query(
    `SELECT nature, COALESCE(SUM(amount), 0) AS value FROM finance.financial_entries GROUP BY nature`,
    { type: sequelize.QueryTypes.SELECT, transaction }
  );
  const byBankAccount = await sequelize.query(
    `SELECT bank_account_id AS "bankAccountId", COALESCE(SUM(amount), 0) AS value
       FROM finance.financial_entries GROUP BY bank_account_id`,
    { type: sequelize.QueryTypes.SELECT, transaction }
  );
  // Série mensal (vencimento ou liquidação) para o gráfico "Evolução mensal" do painel.
  const byMonth = await sequelize.query(
    `SELECT to_char(date_trunc('month', COALESCE(settled_at, due_at)), 'YYYY-MM') AS ym,
            COALESCE(SUM(amount), 0) AS value
       FROM finance.financial_entries
      WHERE COALESCE(settled_at, due_at) IS NOT NULL
      GROUP BY 1 ORDER BY 1`,
    { type: sequelize.QueryTypes.SELECT, transaction }
  );
  return {
    totalPayable: Number(row.totalPayable) || 0,
    totalReceivable: Number(row.totalReceivable) || 0,
    overdueCount: Number(row.overdueCount) || 0,
    settledCount: Number(row.settledCount) || 0,
    total: Number(row.total) || 0,
    byStatus: byStatus.map((r) => ({ status: r.status, value: Number(r.value) || 0 })),
    byCostCenter: byCostCenter.map((r) => ({ costCenterId: r.costCenterId, value: Number(r.value) || 0 })),
    byNature: byNature.map((r) => ({ nature: r.nature, value: Number(r.value) || 0 })),
    byBankAccount: byBankAccount.map((r) => ({ bankAccountId: r.bankAccountId, value: Number(r.value) || 0 })),
    byMonth: byMonth.map((r) => ({ ym: r.ym, value: Number(r.value) || 0 })),
  };
}

/** Saídas ativas (devolução/compensação não estornadas nem canceladas) de uma caução de origem. */
function findActiveReleases(originEntryId, transaction) {
  return FinancialEntry.findAll({
    where: {
      thirdPartyOriginEntryId: originEntryId,
      parentEntryId: null,
      status: { [Op.notIn]: ['REVERSED', 'CANCELLED'] },
    },
    transaction,
  });
}

function findOneActiveRelease(originEntryId, transaction) {
  return FinancialEntry.findOne({
    where: { thirdPartyOriginEntryId: originEntryId, parentEntryId: null, status: { [Op.notIn]: ['REVERSED', 'CANCELLED'] } },
    transaction,
  });
}

/** Outro lançamento (fora da própria família de baixas) que já usou um destes arquivos como comprovante. */
function findEvidenceReuse(fileIds, entryId, transaction) {
  return FinancialEntry.findOne({
    where: {
      settlementEvidenceFileId: { [Op.in]: fileIds },
      id: { [Op.ne]: entryId },
      [Op.or]: [{ parentEntryId: null }, { parentEntryId: { [Op.ne]: entryId } }],
    },
    transaction,
  });
}

function findClassificationPendings(where, transaction) {
  return FinancialEntry.findAll({ where, order: [['created_at', 'DESC']], transaction });
}

function findSummariesByIds(ids, transaction) {
  return FinancialEntry.findAll({ where: { id: ids }, attributes: ['id', 'description', 'amount', 'dueAt'], transaction });
}

function findEvidenceFile(fileId, companyId, transaction) {
  return File.findOne({ where: { id: fileId, companyId }, transaction });
}

/** F2 (M45): serializa o uso do mesmo conteúdo (SHA-256) como comprovante dentro da empresa. */
function lockEvidenceContent(companyId, checksumSha256, transaction) {
  return sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:k))', {
    replacements: { k: `settlement-evidence:${companyId}:${checksumSha256}` },
    transaction,
  });
}

function findSameContentFileIds(companyId, checksumSha256, transaction) {
  return File.findAll({ attributes: ['id'], where: { companyId, checksumSha256 }, transaction });
}

function findPerson(personId, transaction) {
  return Person.findByPk(personId, { transaction });
}

/** Contrato da MESMA empresa (RLS + company_id explícito): o lançamento não aponta contrato de outra empresa (JUR-013). */
function findContractOfCompany(contractId, companyId, transaction) {
  return Contract.findOne({ where: { id: contractId, companyId }, attributes: ['id'], transaction });
}

function findContractParties(contractId, personId, transaction) {
  return ContractParty.findAll({ where: { contractId, personId }, transaction });
}

/** Ids dos lançamentos nos estados informados que pagam esta conta bancária (troca do favorecido). */
async function findIdsByBankAccount(bankAccountId, statuses, transaction) {
  const rows = await FinancialEntry.findAll({ attributes: ['id'], where: { bankAccountId, status: statuses }, transaction });
  return rows.map((r) => r.id);
}

/** Lançamento já criado a partir de um evento do outbox (source_event_id único — Caderno Obras §7). */
function findBySourceEventId(sourceEventId, transaction) {
  return FinancialEntry.findOne({ where: { sourceEventId }, transaction });
}

/** Lançamento da empresa com a chave de idempotência (contas criadas antes do consumidor de eventos). Nome próprio: findByIdempotencyKey(chave, t)
 * é o do replay do complemento (M4LR); as duas assinaturas com o mesmo nome se sobrescreviam. */
function findByIdempotencyKeyInCompany(idempotencyKey, companyId, transaction) {
  return FinancialEntry.findOne({ where: { idempotencyKey, companyId }, transaction });
}

/** A obra (dimensão construction_project_id) precisa ser da mesma empresa (verificação do Marco 6: FK ignora RLS). */
async function assertConstructionProjectInCompany(projectId, companyId, transaction) {
  if (await Project.findOne({ where: { id: projectId, companyId }, attributes: ['id'], transaction })) return;
  throw AppError.unprocessable('A obra informada não pertence a esta empresa.', 'CONSTRUCTION_REFERENCE_NOT_IN_COMPANY', { field: 'constructionProjectId' });
}

module.exports = {
  findIdsByBankAccount,
  /** O modelo, para a checagem genérica de chave duplicada do antifraude (assertNoDuplicatePayment recebe o modelo). */
  model: FinancialEntry,
  findById,
  findCostCenter,
  findResultCenter,
  findByIdForUpdate,
  findInCompanyForUpdate,
  findByIdempotencyKey,
  findByIdempotencyKeyInCompany,
  findBySourceEventId,
  assertConstructionProjectInCompany,
  create,
  save,
  list,
  summarize,
  findActiveReleases,
  findOneActiveRelease,
  findEvidenceReuse,
  findClassificationPendings,
  findSummariesByIds,
  findEvidenceFile,
  lockEvidenceContent,
  findSameContentFileIds,
  findPerson,
  findContractParties,
  findContractOfCompany,
};
