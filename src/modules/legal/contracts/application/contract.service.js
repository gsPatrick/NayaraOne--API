'use strict';

const { Op } = require('sequelize');
const { Contract, ContractParty, ContractVersion, Signature, Guarantee, Person, sequelize } = require('../../../../models');
const { publishContractRenewalChange } = require('../../cases/legalDeadlineCalendarEvents.service');
const { countingSignatures } = require('../../signatures/signatureRows');
const AppError = require('../../../../utils/AppError');
const { registrarAuditoria } = require('../../../../engines/audit/auditLog.service');
const { publishCadernoEvent } = require('../../shared/legalEvents.service');
const { publishStatusEvents } = require('./contractStatusEvents');
const { assertContractClosureAllowed, CLOSURE_TARGET_STATUSES } = require('../domain/contractClosureGate');
const { assertUuidFields } = require('../../shared/legalIds');

// M6-104: CONSTRUCTION adicionado (dependência cruzada com o Marco 6/Obras) — contrato de
// empreitada, precisa se vincular a uma obra em construction.projects (ver validação em
// createContract abaixo e migrations/20260101000237-add-construction_project_id-to-legal-contracts.js).
//
// FIX AUD-015 (auditoria externa Nayara, 11/10/2026): o Caderno (seção 3, "Tipos de
// contrato") define 12 códigos específicos (SALE_CASH/SALE_FINANCED/SALE_TRADE/
// SALE_INSTALLMENTS/LEASE_RESIDENTIAL/LEASE_COMMERCIAL/LEASE_SEASONAL/PROPERTY_ADMIN/
// CONSTRUCTION/ADDENDUM/KEY_DELIVERY/USED_PROPERTY_DELIVERY), mas só os 4 genéricos
// SALE/LEASE/SERVICE/CONSTRUCTION existiam — a auditora reproduziu exatamente isso
// ("Apenas Venda, Locação e Prestação de serviço disponíveis"). ADDENDUM/KEY_DELIVERY/
// USED_PROPERTY_DELIVERY já são tratados como entidades próprias no sistema
// (contractAmendments/keyDeliveries/requirements com templates dedicados), não como
// contractType de Contract — não duplicados aqui.
//
// Mantidos SALE/LEASE/SERVICE como aliases genéricos (dados já existentes e testes não
// quebram), e ADICIONADOS os subtipos específicos que a auditora cobrou de verdade —
// locação residencial/comercial/temporada e administração de imóvel (sem contrato de
// locação por trás, só gestão) são o uso real do dia a dia da imobiliária.
// Correção da verificação do Marco 5 (DI-M5CT-2): contrato NOVO só com os 12 códigos do Caderno §3; os legados SALE/LEASE
// entram só pela conversão explícita e auditada e SERVICE é recusado (contracts/domain/contractTypes.js). CONTRACT_TYPES
// continua listando todo código que pode estar GRAVADO (linhas antigas seguem legíveis).
const { STORED_CONTRACT_TYPES: CONTRACT_TYPES, LINKED_CONTRACT_TYPES, resolveNewContractType } = require('../domain/contractTypes');
const { assertContractValueForApproval } = require('../domain/contractValueGate');

// Subtipos de LOCAÇÃO/VENDA usam exatamente as mesmas regras de negócio (gate de partes,
// billing, garantias, vistorias) do tipo genérico correspondente — só muda o código salvo e o
// rótulo que o usuário escolhe. Qualquer checagem de "é um contrato de locação?" no resto do
// sistema deve usar isLeaseLikeContractType()/isSaleLikeContractType(), não comparar com
// 'LEASE'/'SALE' literal.
const LEASE_LIKE_TYPES = ['LEASE', 'LEASE_RESIDENTIAL', 'LEASE_COMMERCIAL', 'LEASE_SEASONAL', 'PROPERTY_ADMIN'];
const SALE_LIKE_TYPES = ['SALE', 'SALE_CASH', 'SALE_FINANCED', 'SALE_TRADE', 'SALE_INSTALLMENTS'];
function isLeaseLikeContractType(contractType) {
  return LEASE_LIKE_TYPES.includes(contractType);
}
function isSaleLikeContractType(contractType) {
  return SALE_LIKE_TYPES.includes(contractType);
}

// Prefixo de numeração por contractType — ver 20260101000177-create-legal-contract_number_sequences.js.
const CONTRACT_NUMBER_PREFIX = {
  LEASE: 'LOC', LEASE_RESIDENTIAL: 'LOC', LEASE_COMMERCIAL: 'LOC', LEASE_SEASONAL: 'LOC',
  PROPERTY_ADMIN: 'ADM',
  SALE: 'VEN', SALE_CASH: 'VEN', SALE_FINANCED: 'VEN', SALE_TRADE: 'VEN', SALE_INSTALLMENTS: 'VEN',
  SERVICE: 'SRV', CONSTRUCTION: 'OBR',
  ADDENDUM: 'ADT', KEY_DELIVERY: 'CHV', USED_PROPERTY_DELIVERY: 'IMU',
};

/**
 * generateContractNumber — gera o próximo número no formato "{PREFIXO}-{ANO}-{SEQ:04d}"
 * (ex.: "LOC-2026-0001"), sequencial reiniciando por (companyId, PREFIXO, ano corrente).
 * A chave é o PREFIXO (gravado na coluna contract_type da sequência), não o tipo: SALE_CASH e
 * SALE_TRADE compartilham "VEN" e antes geravam ambos VEN-2026-0001 (BUG M45, migration 000530,
 * que também criou o índice único (company_id, contract_number) em legal.contracts).
 *
 * CONCORRÊNCIA: usa um único `INSERT ... ON CONFLICT (company_id, contract_type, year)
 * DO UPDATE SET last_seq = contract_number_sequences.last_seq + 1 RETURNING last_seq` — é uma
 * instrução atômica no Postgres (o UPDATE de um upsert em conflito roda sob o lock de linha
 * implícito da própria operação), então duas criações concorrentes NUNCA leem o mesmo
 * last_seq: a segunda transação a chegar espera a primeira liberar a linha (lock de índice
 * único) e enxerga o valor já incrementado. Deliberadamente NÃO usamos `SELECT COUNT(*) + 1`
 * (corrida real: duas transações podem contar o mesmo total e gerar o mesmo próximo número).
 */
async function generateContractNumber(companyId, contractType, transaction) {
  const prefix = CONTRACT_NUMBER_PREFIX[contractType];
  if (!prefix) {
    throw AppError.badRequest(`Não há prefixo de numeração configurado para contractType "${contractType}".`, 'LEGAL_CONTRACT_VALIDATION');
  }
  const year = new Date().getFullYear();

  const [rows] = await sequelize.query(
    `INSERT INTO "legal"."contract_number_sequences" (id, company_id, contract_type, "year", last_seq, created_at, updated_at)
     VALUES (gen_random_uuid(), :companyId, :contractType, :year, 1, now(), now())
     ON CONFLICT (company_id, contract_type, "year")
     DO UPDATE SET last_seq = "legal"."contract_number_sequences".last_seq + 1, updated_at = now()
     RETURNING last_seq`,
    {
      replacements: { companyId, contractType: prefix, year },
      transaction,
    }
  );
  const seq = rows[0].last_seq;
  const seqPadded = String(seq).padStart(4, '0');
  return `${prefix}-${year}-${seqPadded}`;
}

// Máquina de estados do Contract.status. Ordem linear conforme especificado no doc do Marco 5:
// DRAFT -> DOCUMENTS_PENDING -> LEGAL_REVIEW -> APPROVED -> SIGNING -> SIGNED -> ACTIVE.
// DECISÃO DE ENGENHARIA: nenhum caminho de "voltar" ou "cancelar" foi especificado no doc —
// modelamos apenas as transições avante da linha do tempo (nada de LEGAL_REVIEW -> DRAFT),
// e adicionamos CANCELLED como estado terminal alcançável de qualquer estado não-ACTIVE, já
// que todo processo de negócio real precisa de uma saída de cancelamento — mas isso NÃO está
// no doc, é decisão nossa, documentada aqui explicitamente.
//
// FIX DIVERGÊNCIA (auditoria técnica da cliente, 07/10/2026): o Caderno (Anexo I, "5. Estado do
// contrato") LISTA LITERALMENTE os status SUSPENDED/TERMINATED/CLOSED e a máquina de estados de
// referência do próprio documento define:
//   ACTIVE: ['SUSPENDED', 'TERMINATED']
//   SUSPENDED: ['ACTIVE', 'TERMINATED']
//   TERMINATED: ['CLOSED']
// Este código tinha `ACTIVE: []` — nenhuma saída de ACTIVE — e nem os status SUSPENDED/
// TERMINATED/CLOSED existiam na máquina. Gap REAL confirmado (não é mal-entendido do auditor):
// um contrato locado em vigor não tinha como ser suspenso (ex.: inadimplência em negociação,
// decisão judicial) nem encerrado/rescindido formalmente — só "CANCELLED", que semanticamente é
// para antes da ativação, não para o fim de vida de um contrato ativo. Adicionadas as transições
// abaixo, com funções dedicadas (suspendContract/reactivateContract/terminateContract/
// closeContract) que exigem motivo e preservam o histórico (nunca apagam a linha — só mudam
// `status` com auditoria append-only, mesmo padrão de correctContractData acima).
// Máquina de estados: contracts/domain/contract-state-machine.js (Guia §2 domain/, tabela do Guia §3).
const { VALID_TRANSITIONS } = require('../domain/contract-state-machine');

// DECISÃO DE ENGENHARIA — "Requirements Gate": o doc pede para "escolher um ponto de
// verificação sensato e documentar". Escolhemos o ponto DRAFT -> DOCUMENTS_PENDING: antes de
// sair de rascunho, o contrato precisa ter as partes mínimas para o seu contract_type, porque
// a etapa seguinte (DOCUMENTS_PENDING) já pressupõe que sabemos QUEM vai assinar/documentar.
// Papéis mínimos por tipo de contrato (não estão explicitados literalmente no doc — inferidos
// dos party_role documentados em ContractParty: LANDLORD|TENANT|GUARANTOR|BUYER|SELLER):
const REQUIRED_ROLES_BY_TYPE = {
  LEASE: ['LANDLORD', 'TENANT'],
  LEASE_RESIDENTIAL: ['LANDLORD', 'TENANT'],
  LEASE_COMMERCIAL: ['LANDLORD', 'TENANT'],
  LEASE_SEASONAL: ['LANDLORD', 'TENANT'],
  PROPERTY_ADMIN: ['LANDLORD'], // administração: imobiliária gerencia o imóvel do proprietário, sem locatário fixo no próprio contrato.
  SALE: ['SELLER', 'BUYER'],
  SALE_CASH: ['SELLER', 'BUYER'],
  SALE_FINANCED: ['SELLER', 'BUYER'],
  SALE_TRADE: ['SELLER', 'BUYER'],
  SALE_INSTALLMENTS: ['SELLER', 'BUYER'],
  SERVICE: [], // prestação de serviço não tem papéis fixos definidos no doc — sem gate de partes.
  ADDENDUM: [], KEY_DELIVERY: [], USED_PROPERTY_DELIVERY: [], // partes vêm do contrato principal.
};

async function assertRequirementsGate(contract, transaction) {
  const requiredRoles = REQUIRED_ROLES_BY_TYPE[contract.contractType] || [];
  if (requiredRoles.length === 0) return;

  const parties = await ContractParty.findAll({ where: { contractId: contract.id }, transaction });
  const presentRoles = new Set(parties.map((p) => p.partyRole));
  const missing = requiredRoles.filter((role) => !presentRoles.has(role));
  if (missing.length > 0) {
    throw AppError.conflict(
      `Contrato do tipo "${contract.contractType}" precisa ter partes com os papéis: ${missing.join(', ')} antes de avançar de status.`,
      'LEGAL_CONTRACT_REQUIREMENTS_GATE'
    );
  }
}

// FIX AUD-009 (auditoria externa, 09/10/2026): `assertRequirementsSatisfied` (JUR-003/JUR-TS-003,
// requirements.service.js — checklist DOCUMENTAL do contrato, legal.contract_requirements) foi
// escrito e testado isoladamente, mas a nota de ambiente que acompanhava o arquivo ("migration
// 20260101000291 ainda não aplicada, por isso NÃO chamado aqui") ficou desatualizada: a
// migration JÁ foi aplicada neste banco (confirmado via
// `SELECT to_regclass('legal.contract_requirements')` -> não nulo) e o wire-up real nunca foi
// feito — exatamente o mesmo padrão de bug encontrado em
// construction/projects.service.js#hasOpenCriticalNonconformity (fallback de bootstrap que
// sobreviveu depois que a dependência real passou a existir, deixando o gate inteiro inerte).
// Resultado prático: um contrato podia avançar por TODA a máquina de estados com documento
// obrigatório faltante (ex.: LEASE sem garantia cadastrada), porque nada chamava este gate.
// Chamado aqui, no INÍCIO de toda transição (antes dos demais gates, como a nota original de
// requirements.service.js já previa) — usa `require` lazy para não criar dependência circular
// com requirements.service.js -> contracts.service.js#getContract.
async function assertDocumentRequirementsGate(contract, targetStatus, transaction) {
  const { assertRequirementsSatisfied } = require('./requirement.service');
  await assertRequirementsSatisfied(contract.id, targetStatus, transaction);
}

// FIX HOM-001 (homologação 28/08/2026, reportado pela cliente): a transição de status era
// exposta via POST /legal/contracts/:id/transition chamando transitionContractStatus
// diretamente com QUALQUER targetStatus permitido em VALID_TRANSITIONS, sem checar se existia
// versão documental ou assinatura — só o fluxo automático do webhook (handleSignatureWebhook)
// validava assinaturas antes de virar SIGNED, mas nada impedia chamar a transição manual e
// pular esse caminho. Resultado real observado: contrato foi de DRAFT a ACTIVE sem nenhuma
// versão de documento nem assinatura. Os dois gates abaixo fecham essa lacuna na própria
// máquina de estados, então qualquer chamador (endpoint manual ou webhook) fica protegido.
// FIX AUD-008 (homologação 14/09/2026, reprovado pela cliente com evidência real — contrato
// b7198a6c-7748-433b-9efc-331e1a87b64d): o gate anterior só checava se EXISTIA alguma
// ContractVersion (versionCount > 0), sem checar se essa versão tinha um documento real
// anexado (documentFileId). Isso permitia criar uma versão só com um texto qualquer (satisfaz
// "content não vazio", ver contractVersions.service.js) e avançar até SIGNING com um
// content_hash calculado em cima de nada que representasse o documento de verdade. Confirmado
// no ambiente: contrato tinha v1 com hash mas documentFileId null, em SIGNING. Agora o gate
// exige que a ÚLTIMA versão tenha um documentFileId real (arquivo efetivamente anexado).
async function assertDocumentGate(contract, transaction) {
  const latestVersion = await ContractVersion.findOne({
    where: { contractId: contract.id },
    order: [['version_number', 'DESC']],
    transaction,
  });
  if (!latestVersion) {
    throw AppError.conflict(
      'O contrato precisa ter ao menos uma versão de documento registrada antes de avançar para "SIGNING".',
      'LEGAL_CONTRACT_DOCUMENT_GATE'
    );
  }
  if (!latestVersion.documentFileId) {
    throw AppError.conflict(
      'A versão mais recente do contrato não tem um documento real anexado (documentFileId ausente) — não é possível avançar para "SIGNING" com um hash calculado sobre um conteúdo que não representa o documento de verdade.',
      'LEGAL_CONTRACT_DOCUMENT_GATE'
    );
  }
}

async function assertSignatureGate(contract, transaction) {
  const latestVersion = await ContractVersion.findOne({
    where: { contractId: contract.id },
    order: [['version_number', 'DESC']],
    transaction,
  });
  if (!latestVersion) {
    throw AppError.conflict(
      'O contrato precisa ter uma versão de documento antes de avançar para "SIGNED".',
      'LEGAL_CONTRACT_DOCUMENT_GATE'
    );
  }
  // FIX (29/09/2026, mesmo padrão do gate de ativação abaixo): "toda Signature que existe está
  // SIGNED" não garante que EXISTE uma Signature pra cada parte obrigatória — cruza contra
  // REQUIRED_ROLES_BY_TYPE.
  const signatures = countingSignatures(await Signature.findAll({ where: { contractVersionId: latestVersion.id }, transaction }));
  const requiredRolesForSigning = REQUIRED_ROLES_BY_TYPE[contract.contractType] || [];
  let allSigned = signatures.length > 0 && signatures.every((s) => s.status === 'SIGNED');
  if (allSigned && requiredRolesForSigning.length > 0) {
    const parties = await ContractParty.findAll({ where: { contractId: contract.id }, transaction });
    const signedPersonIds = new Set(signatures.filter((s) => s.status === 'SIGNED').map((s) => s.personId));
    allSigned = requiredRolesForSigning.every((role) =>
      parties.some((p) => p.partyRole === role && signedPersonIds.has(p.personId))
    );
  }
  if (!allSigned) {
    throw AppError.conflict(
      'O contrato precisa ter todas as assinaturas confirmadas (status "SIGNED") de TODAS as partes obrigatórias antes de avançar para "SIGNED".',
      'LEGAL_CONTRACT_SIGNATURE_GATE'
    );
  }
}

/**
 * M5-10 (fechamento) — GATE DE ATIVAÇÃO (SIGNED -> ACTIVE).
 *
 * Até aqui a transição SIGNED -> ACTIVE estava protegida apenas por TRANSITIVIDADE: para
 * chegar em SIGNED o contrato já teria passado por assertDocumentGate (SIGNING) e
 * assertSignatureGate (SIGNED). Isso é frágil por dois motivos reais:
 *   1) quem chama `transitionContractStatus` passa a INSTÂNCIA do contrato em mãos — basta ela
 *      ter `status = 'SIGNED'` (carregada de uma linha adulterada por fora, ou mutada em
 *      memória por um chamador interno) para que a ativação aconteça sem nenhuma reconferência;
 *   2) o mundo muda ENTRE a assinatura e a ativação (uma assinatura pode ser cancelada, uma
 *      garantia pode ser recusada/expirada) — ativar sem reconferir congela uma decisão tomada
 *      com dados velhos.
 *
 * O gate abaixo NÃO assume nada do passado: reconfirma ativamente, no momento da ativação:
 *   (a) existe ContractVersion vigente com `documentFileId` real (documento anexado);
 *   (b) TODAS as Signature dessa versão estão SIGNED (e há ao menos uma);
 *   (c) SE existir alguma Guarantee vinculada ao contrato, ao menos uma está ACTIVE.
 *
 * DECISÃO DE ENGENHARIA DOCUMENTADA sobre (c): contrato SEM NENHUMA garantia cadastrada NÃO é
 * bloqueado. "Todo contrato exige garantia" não está definido no Caderno e não é verdade no
 * mercado (locação com pagamento antecipado, contratos de venda, prestação de serviço). O que
 * é inaceitável — e é o que travamos — é ativar um contrato cuja ÚNICA garantia registrada
 * está CANCELLED/EXPIRED/PENDING: nesse caso alguém quis garantia, ela não está valendo, e
 * ativar seria entregar o imóvel sem a proteção que o próprio contrato previu. Se no futuro a
 * cliente definir tipos de contrato com garantia obrigatória, a regra entra aqui (e vira
 * configuração por tenant, no mesmo padrão de legal.contract_version_requires_document).
 */
async function assertActivationGate(contract, transaction) {
  const latestVersion = await ContractVersion.findOne({
    where: { contractId: contract.id },
    order: [['version_number', 'DESC']],
    transaction,
  });
  if (!latestVersion || !latestVersion.documentFileId) {
    throw AppError.conflict(
      'Não é possível ATIVAR o contrato: não há versão de documento com arquivo real anexado (documentFileId).',
      'LEGAL_CONTRACT_ACTIVATION_GATE'
    );
  }

  // FIX (29/09/2026 — cliente achou um contrato de teste ativo com só 1 de 2 partes
  // obrigatórias assinadas): checar "toda Signature que existe está SIGNED" NÃO é suficiente —
  // se só foi criada Signature pra UMA das partes (ex.: a outra nunca foi convidada a assinar,
  // ou a criação da Signature dela falhou em silêncio antes de outro fix desta sessão),
  // `signatures.every(...)` passa igual, porque não há nenhuma Signature ruim pra reprovar, só
  // falta uma inteira. Precisa cruzar contra REQUIRED_ROLES_BY_TYPE + as partes reais do
  // contrato (mesmo padrão já usado em handleSignatureWebhook, signatures.service.js) — cada
  // papel obrigatório do tipo de contrato precisa ter uma pessoa titular com Signature SIGNED,
  // não só "as assinaturas que existem estão OK".
  const signatures = countingSignatures(await Signature.findAll({ where: { contractVersionId: latestVersion.id }, transaction }));
  const requiredRoles = REQUIRED_ROLES_BY_TYPE[contract.contractType] || [];
  let allSigned = signatures.length > 0 && signatures.every((s) => s.status === 'SIGNED');
  if (allSigned && requiredRoles.length > 0) {
    const parties = await ContractParty.findAll({ where: { contractId: contract.id }, transaction });
    const signedPersonIds = new Set(signatures.filter((s) => s.status === 'SIGNED').map((s) => s.personId));
    allSigned = requiredRoles.every((role) =>
      parties.some((p) => p.partyRole === role && signedPersonIds.has(p.personId))
    );
  }
  if (!allSigned) {
    throw AppError.conflict(
      'Não é possível ATIVAR o contrato: a versão vigente do documento não tem todas as assinaturas confirmadas (status "SIGNED") de TODAS as partes obrigatórias.',
      'LEGAL_CONTRACT_ACTIVATION_GATE'
    );
  }

  const guarantees = await Guarantee.findAll({ where: { contractId: contract.id }, transaction });
  if (guarantees.length > 0 && !guarantees.some((g) => g.status === 'ACTIVE')) {
    throw AppError.conflict(
      'Não é possível ATIVAR o contrato: existem garantias cadastradas, mas nenhuma delas está com status "ACTIVE".',
      'LEGAL_CONTRACT_ACTIVATION_GATE'
    );
  }
}

async function createContract(payload, actorUserId, transaction) {
  const { groupId, companyId, opportunityId, contractNumber, totalValue, startsAt, endsAt, constructionProjectId, parentContractId } = payload;
  let { propertyId } = payload;
  assertUuidFields(payload, ['propertyId', 'opportunityId', 'constructionProjectId', 'parentContractId']);
  if (!groupId || !companyId || !payload.contractType) {
    throw AppError.badRequest('Os campos "groupId", "companyId" e "contractType" são obrigatórios.', 'LEGAL_CONTRACT_VALIDATION');
  }
  // Caderno §3: contrato novo só com os 12 códigos do livro; SALE/LEASE legados só pela conversão explícita e auditada
  // (contracts/domain/contractTypes.js); SERVICE não existe no livro e é recusado.
  const { contractType, convertedFrom } = resolveNewContractType(payload.contractType);
  // M6-104: contrato de empreitada (CONSTRUCTION) precisa nascer já vinculado à obra —
  // sem isso não há como o Marco 6 amarrar o contrato à execução física da obra.
  if (contractType === 'CONSTRUCTION' && !constructionProjectId) {
    throw AppError.badRequest(
      '"constructionProjectId" é obrigatório para contratos do tipo "CONSTRUCTION".',
      'LEGAL_CONTRACT_CONSTRUCTION_PROJECT_REQUIRED'
    );
  }
  // M6-104 (verificação independente do Marco 6): a obra é da MESMA empresa — FK no PostgreSQL ignora RLS.
  if (constructionProjectId && !(await sequelize.models.Project.findOne({ where: { id: constructionProjectId, companyId }, attributes: ['id'], transaction }))) {
    throw AppError.unprocessable('"constructionProjectId": a obra informada não pertence a esta empresa.', 'CONSTRUCTION_REFERENCE_NOT_IN_COMPANY', { field: 'constructionProjectId' });
  }

  // Matriz M5 (Caderno §3): ADDENDUM/KEY_DELIVERY/USED_PROPERTY_DELIVERY são vinculados ao contrato principal
  // (mesma empresa, tipo não vinculado) e herdam o imóvel dele.
  if (LINKED_CONTRACT_TYPES.includes(contractType)) {
    if (!parentContractId) {
      throw AppError.badRequest(`O tipo "${contractType}" é vinculado: informe o contrato principal ("parentContractId").`, 'LEGAL_CONTRACT_PARENT_REQUIRED');
    }
    const parent = await Contract.findByPk(parentContractId, { transaction, attributes: ['id', 'contractType', 'propertyId'] });
    if (!parent) throw AppError.notFound('Contrato principal não encontrado nesta empresa.', 'LEGAL_CONTRACT_PARENT_NOT_FOUND');
    if (LINKED_CONTRACT_TYPES.includes(parent.contractType)) {
      throw AppError.conflict('O contrato principal não pode ser outro aditivo/termo vinculado.', 'LEGAL_CONTRACT_PARENT_INVALID');
    }
    if (!propertyId) propertyId = parent.propertyId;
  } else if (parentContractId) {
    throw AppError.badRequest(`"parentContractId" só vale para os tipos vinculados (${LINKED_CONTRACT_TYPES.join(', ')}).`, 'LEGAL_CONTRACT_VALIDATION');
  }

  // Numeração automática: só gera se o chamador não informou um número explícito (correção
  // manual via correctContractData continua livre para sobrescrever depois, se necessário).
  const finalContractNumber = contractNumber || (await generateContractNumber(companyId, contractType, transaction));

  const contract = await Contract.create(
    {
      groupId,
      companyId,
      propertyId: propertyId || null,
      opportunityId: opportunityId || null,
      constructionProjectId: constructionProjectId || null,
      parentContractId: parentContractId || null,
      contractType,
      contractNumber: finalContractNumber,
      status: 'DRAFT',
      totalValue: totalValue !== undefined ? totalValue : null,
      startsAt: startsAt || null,
      endsAt: endsAt || null,
      createdBy: actorUserId || null,
      updatedBy: actorUserId || null,
    },
    { transaction }
  ).catch((err) => {
    if (err && err.name === 'SequelizeUniqueConstraintError') {
      throw AppError.conflict(`Já existe um contrato com o número "${finalContractNumber}" nesta empresa.`, 'LEGAL_CONTRACT_NUMBER_DUPLICATE');
    }
    throw err;
  });

  await registrarAuditoria(
    {
      groupId,
      companyId,
      actorUserId,
      action: 'legal.contract.create',
      entityType: 'Contract',
      entityId: contract.id,
      afterJson: convertedFrom ? { ...contract.toJSON(), conversaoDeTipo: { contractTypeInformado: convertedFrom, contractTypeGravado: contractType } } : contract.toJSON(),
      reason: convertedFrom
        ? `Contrato do tipo "${contractType}" criado em DRAFT (código legado "${convertedFrom}" convertido para o código do Caderno §3).`
        : `Contrato do tipo "${contractType}" criado em DRAFT.`,
    },
    transaction
  );

  await publishCadernoEvent('contract.created', 'Contract', contract, { id: contract.id, contractType: contract.contractType, contractNumber: contract.contractNumber || null }, 'v0', transaction);
  return contract;
}

// PERF: paginação opcional — só liga quando vem `limit` (retrocompatível: sem limit, lista pura).
// O custo real da lista grande está na serialização/varredura do payload na camada HTTP (a consulta
// e a hidratação são rápidas), então limitar as linhas corta o tempo proporcionalmente.
function parseContractPageParams(filters = {}) {
  const limit = Number.parseInt(filters.limit, 10);
  if (!Number.isFinite(limit) || limit <= 0) return null;
  const safeLimit = Math.min(limit, 200);
  const page = Math.max(1, Number.parseInt(filters.page, 10) || 1);
  const offset = Number.isFinite(Number.parseInt(filters.offset, 10))
    ? Math.max(0, Number.parseInt(filters.offset, 10))
    : (page - 1) * safeLimit;
  return { limit: safeLimit, offset, page };
}

async function listContracts(transaction, filters = {}) {
  const where = {};
  if (filters.status) where.status = String(filters.status).toUpperCase();
  if (filters.contractType) where.contractType = String(filters.contractType).toUpperCase();
  if (filters.propertyId) where.propertyId = filters.propertyId;
  // Busca no servidor por número do contrato (case-insensitive), para a lista paginada.
  const term = typeof filters.search === 'string' ? filters.search.trim() : '';
  if (term) where.contractNumber = { [Op.iLike]: `%${term}%` };

  const pageParams = parseContractPageParams(filters);
  if (!pageParams) return Contract.findAll({ where, order: [['created_at', 'DESC']], transaction });
  const { rows, count } = await Contract.findAndCountAll({
    where, order: [['created_at', 'DESC']], limit: pageParams.limit, offset: pageParams.offset, transaction,
  });
  return { data: rows, total: count, page: pageParams.page, pageSize: pageParams.limit };
}

// PERF: agregados dos contratos (contagem por status e por tipo, valor total ativo) para as telas
// de Contratos, sem baixar e serializar todos os contratos. Uma consulta por agrupamento.
async function summarizeContracts(transaction) {
  const byStatus = await Contract.sequelize.query(
    `SELECT status, COUNT(*)::int AS count FROM legal.contracts GROUP BY status`,
    { type: Contract.sequelize.QueryTypes.SELECT, transaction }
  );
  const byType = await Contract.sequelize.query(
    `SELECT contract_type AS "contractType", COUNT(*)::int AS count FROM legal.contracts GROUP BY contract_type`,
    { type: Contract.sequelize.QueryTypes.SELECT, transaction }
  );
  const [totals] = await Contract.sequelize.query(
    `SELECT COUNT(*)::int AS total,
            COALESCE(SUM(total_value) FILTER (WHERE status = 'ACTIVE'), 0) AS "totalActiveValue"
       FROM legal.contracts`,
    { type: Contract.sequelize.QueryTypes.SELECT, transaction }
  );
  return {
    total: totals.total || 0,
    totalActiveValue: Number(totals.totalActiveValue) || 0,
    byStatus: byStatus.map((r) => ({ status: r.status, count: r.count })),
    byType: byType.map((r) => ({ contractType: r.contractType, count: r.count })),
  };
}

async function getContract(id, transaction) {
  const contract = await Contract.findByPk(id, {
    include: [{ model: ContractVersion, as: 'versions', include: [{ association: 'template', attributes: ['id', 'name'] }] }],
    transaction,
  });
  if (!contract) throw AppError.notFound('Contrato não encontrado.', 'LEGAL_CONTRACT_NOT_FOUND');
  return contract;
}

/**
 * transitionContractStatus — valida a transição contra VALID_TRANSITIONS, roda o
 * Requirements Gate quando a transição de saída é DRAFT -> DOCUMENTS_PENDING, persiste,
 * audita e publica o evento de domínio. Sempre recebe/retorna a MESMA instância `contract`
 * (evita 2 SELECTs quando o chamador já a tem em mãos, ex.: signatures.service.js).
 */
async function transitionContractStatus(contract, targetStatus, actorUserId, transaction) {
  // NOTA DE INVESTIGAÇÃO (homologação, contrato c00af665-98b9-47bc-8aa2-b7c7143ec894 —
  // "Violação de restrição de unicidade" ao avançar para SIGNING): a hipótese inicial foi uma
  // corrida de concorrência aqui (duas transições simultâneas do mesmo `fromStatus` disputando
  // o mesmo INSERT no outbox de eventos). Investigação confirmou que essa corrida específica JÁ
  // é coberta pelo lock otimista existente no model `Contract` (`lockVersion`/`version` — ver
  // Contract.js): `contract.save()` abaixo falha primeiro com `OptimisticLockError` quando duas
  // transições concorrentes partem do mesmo estado, então a segunda NUNCA chega a tentar o
  // INSERT duplicado no outbox — não há violação de UNIQUE possível por esse caminho (ver
  // ADV-L17 em test/adversarial.legal.test.js, que já provava isso). Adicionar aqui um `SELECT
  // ... FOR UPDATE` extra SERIALIZARIA as duas transições em vez de rejeitar a perdedora — o que
  // mudaria um comportamento correto (a segunda falha rápido e o cliente decide se tenta de
  // novo) para um comportamento diferente (a segunda espera e reaplica sobre o estado novo),
  // sem necessidade real. A CAUSA RAIZ verdadeira do "Violação de restrição de unicidade" deste
  // contrato estava em `createContractVersion` (contractVersions.service.js) — o cálculo de
  // `nextVersionNumber` ali SIM tinha um SELECT sem lock antes de decidir, e é lá que o fix e o
  // teste de regressão (ADV-L18) foram aplicados.
  const fromStatus = contract.status;
  const allowedTargets = VALID_TRANSITIONS[fromStatus] || [];
  if (!allowedTargets.includes(targetStatus)) {
    throw AppError.conflict(
      `Transição de status inválida: "${fromStatus}" -> "${targetStatus}". Transições permitidas a partir de "${fromStatus}": ${allowedTargets.join(', ') || '(nenhuma)'}.`,
      'LEGAL_CONTRACT_INVALID_TRANSITION'
    );
  }

  // Matriz M5 (Guia §5): gate de requirements POR ETAPA-ALVO. Entrar em DOCUMENTS_PENDING ("Faltam documentos")
  // só exige as partes mínimas e gera o checklist; voltar para DRAFT e voltar de SIGNING para APPROVED (conteúdo
  // mudou) não são bloqueados por documento. Aprovação = aprovação da versão vigente (Guia §6).
  const { ensureRequirementsGenerated } = require('./requirement.service');
  const { approveLatestVersion, assertApprovedCurrentVersion } = require('./contractVersionApproval');
  let approvedVersion = null; // só a transição LEGAL_REVIEW -> APPROVED aprova uma versão (DI-M5CT-1)
  if (targetStatus === 'DOCUMENTS_PENDING') {
    await assertRequirementsGate(contract, transaction);
    await ensureRequirementsGenerated(contract.id, actorUserId, transaction);
  } else if (targetStatus === 'LEGAL_REVIEW') {
    await assertDocumentRequirementsGate(contract, 'LEGAL_REVIEW', transaction);
    if (fromStatus === 'DRAFT') await assertRequirementsGate(contract, transaction);
  } else if (targetStatus === 'APPROVED' && fromStatus === 'LEGAL_REVIEW') {
    await assertDocumentRequirementsGate(contract, 'APPROVED', transaction);
    assertContractValueForApproval(contract); // DI-BI2-5: contrato principal só é aprovado com valor > 0
    approvedVersion = await approveLatestVersion(contract, actorUserId, transaction);
  } else if (targetStatus === 'SIGNING') {
    await assertDocumentRequirementsGate(contract, 'SIGNING', transaction);
    await assertDocumentGate(contract, transaction);
    await assertApprovedCurrentVersion(contract, null, transaction);
  } else if (targetStatus === 'SIGNED') {
    await assertSignatureGate(contract, transaction);
  } else if (targetStatus === 'ACTIVE') {
    await assertDocumentRequirementsGate(contract, 'ACTIVE', transaction);
    await assertActivationGate(contract, transaction);
  }
  // Frente 5: a transição genérica também encerra (ACTIVE -> TERMINATED, TERMINATED -> CLOSED)
  // e antes passava sem gate nenhum. Mesmo gate único dos caminhos dedicados.
  if (CLOSURE_TARGET_STATUSES.includes(targetStatus)) {
    await assertContractClosureAllowed(contract.id, transaction);
  }

  const beforeJson = contract.toJSON();
  contract.status = targetStatus;
  contract.updatedBy = actorUserId || null;
  await contract.save({ transaction });

  // Eventos do livro por status de destino (contractStatusEvents.js): o mesmo conjunto em todo caminho.
  await publishStatusEvents(contract, fromStatus, { approvedVersion }, transaction);

  await registrarAuditoria(
    {
      groupId: contract.groupId,
      companyId: contract.companyId,
      actorUserId,
      action: 'legal.contract.status_change',
      entityType: 'Contract',
      entityId: contract.id,
      beforeJson,
      afterJson: contract.toJSON(),
      reason: `Contrato transicionado de "${fromStatus}" para "${targetStatus}".`,
    },
    transaction
  );

  return contract;
}

/**
 * Transições dedicadas de fim-de-vida de um contrato ATIVO (SUSPENDED/TERMINATED/CLOSED).
 *
 * Diferente da transição genérica `transitionContractStatus` (que só valida a máquina de
 * estados, sem exigir motivo), estas funções seguem o mesmo padrão de `correctContractData`:
 * exigem `reason` não vazio, travam a linha (lock pessimista, mesmo motivo documentado no
 * módulo de Obras — `Project.transitionProject`/`budgets.service.js`: evita lost update em
 * transições concorrentes do mesmo contrato), NUNCA apagam o registro (`Contract` é `paranoid`
 * e esta operação é um simples UPDATE de `status`), e gravam auditoria append-only completa
 * (beforeJson/afterJson/motivo/autor) — o histórico fica inteiro e sem buraco, igual ao padrão
 * já usado em `transitionContractStatus`/`correctContractData` acima.
 */
async function assertReason(reason) {
  if (!reason || !String(reason).trim()) {
    throw AppError.badRequest('O campo "reason" é obrigatório para justificar esta transição.', 'LEGAL_CONTRACT_TRANSITION_REASON_REQUIRED');
  }
}

async function loadContractForTransition(contractId, transaction) {
  const contract = await Contract.findByPk(contractId, {
    transaction,
    lock: transaction ? transaction.LOCK.UPDATE : undefined,
  });
  if (!contract) throw AppError.notFound('Contrato não encontrado.', 'LEGAL_CONTRACT_NOT_FOUND');
  return contract;
}

async function applyGatedTransition(contract, targetStatus, actorUserId, reason, action, transaction) {
  const fromStatus = contract.status;
  const allowedTargets = VALID_TRANSITIONS[fromStatus] || [];
  if (!allowedTargets.includes(targetStatus)) {
    throw AppError.conflict(
      `Transição de status inválida: "${fromStatus}" -> "${targetStatus}". Transições permitidas a partir de "${fromStatus}": ${allowedTargets.join(', ') || '(nenhuma)'}.`,
      'LEGAL_CONTRACT_INVALID_TRANSITION'
    );
  }
  // Gate único de encerramento (Frente 5) — terminate E close passam por aqui.
  if (CLOSURE_TARGET_STATUSES.includes(targetStatus)) {
    await assertContractClosureAllowed(contract.id, transaction);
  }

  const beforeJson = contract.toJSON();
  contract.status = targetStatus;
  contract.updatedBy = actorUserId || null;
  await contract.save({ transaction });

  // Mesmos eventos da transição genérica: reativar publica contract.activated e encerrar, contract.terminated.
  await publishStatusEvents(contract, fromStatus, {}, transaction);

  await registrarAuditoria(
    {
      groupId: contract.groupId,
      companyId: contract.companyId,
      actorUserId,
      action,
      entityType: 'Contract',
      entityId: contract.id,
      beforeJson,
      afterJson: contract.toJSON(),
      reason: `Contrato transicionado de "${fromStatus}" para "${targetStatus}": ${reason}`,
    },
    transaction
  );

  return contract;
}

/**
 * suspendContract — ACTIVE -> SUSPENDED (Caderno, Anexo I "5. Estado do contrato"). Usado para
 * suspender um contrato em vigor (ex.: inadimplência em negociação, decisão judicial liminar)
 * sem perder o fato de que ele já esteve ACTIVE — o histórico de status fica íntegro na
 * auditoria (`legal.contract.suspend`), nunca é sobrescrito nem apagado.
 */
async function suspendContract(contractId, reason, actorUserId, transaction) {
  await assertReason(reason);
  const contract = await loadContractForTransition(contractId, transaction);
  return applyGatedTransition(contract, 'SUSPENDED', actorUserId, reason, 'legal.contract.suspend', transaction);
}

/**
 * reactivateContract — SUSPENDED -> ACTIVE (Caderno). Reativação depois que a causa da
 * suspensão foi sanada (ex.: inadimplência regularizada).
 */
async function reactivateContract(contractId, reason, actorUserId, transaction) {
  await assertReason(reason);
  const contract = await loadContractForTransition(contractId, transaction);
  return applyGatedTransition(contract, 'ACTIVE', actorUserId, reason, 'legal.contract.reactivate', transaction);
}

/**
 * terminateContract — ACTIVE -> TERMINATED ou SUSPENDED -> TERMINATED (Caderno).
 *
 * GATE DE ENCERRAMENTO (item cobrado pela auditoria da cliente — "encerramento bloqueado
 * quando há obrigação crítica pendente"): não é possível encerrar um contrato que ainda tenha
 * (a) alguma Guarantee com status "ACTIVE" (garantia/caução/fiança ainda não devolvida/liberada
 * nem cancelada) ou (b) algum LegalCase vinculado a este contrato com status diferente de
 * "CLOSED" (processo jurídico aberto). Isso espelha o mesmo espírito do `assertActivationGate`
 * acima (reconfere do zero, não confia em estado passado) e fecha exatamente o buraco que a
 * máquina de estados antiga deixava: antes nem existia TERMINATED, então esse risco nunca tinha
 * sido modelado.
 */
async function terminateContract(contractId, reason, actorUserId, transaction) {
  await assertReason(reason);
  const contract = await loadContractForTransition(contractId, transaction);

  // Pendências (garantia, processo, cobrança, utilidades, caução, prazos, notificações) são
  // checadas pelo gate único dentro de applyGatedTransition (contractClosureGate.js).
  return applyGatedTransition(contract, 'TERMINATED', actorUserId, reason, 'legal.contract.terminate', transaction);
}

/**
 * closeContract — TERMINATED -> CLOSED (Caderno: "Arquivado operacionalmente").
 */
async function closeContract(contractId, reason, actorUserId, transaction) {
  await assertReason(reason);
  const contract = await loadContractForTransition(contractId, transaction);
  return applyGatedTransition(contract, 'CLOSED', actorUserId, reason, 'legal.contract.close', transaction);
}

async function addContractParty(contractId, payload, actorUserId, transaction) {
  const contract = await getContract(contractId, transaction);
  const { personId, partyRole, representedByPersonId } = payload;
  assertUuidFields(payload, ['personId', 'representedByPersonId']);
  const VALID_ROLES = ['LANDLORD', 'TENANT', 'GUARANTOR', 'BUYER', 'SELLER'];
  if (!personId || !partyRole) {
    throw AppError.badRequest('Os campos "personId" e "partyRole" são obrigatórios.', 'LEGAL_CONTRACT_PARTY_VALIDATION');
  }
  if (!VALID_ROLES.includes(partyRole)) {
    throw AppError.badRequest(`"partyRole" deve ser um de: ${VALID_ROLES.join(', ')}.`, 'LEGAL_CONTRACT_PARTY_VALIDATION');
  }

  // FIX (homologação — contrato com "as partes aparecem sem nome"): `personId` nunca era
  // conferido contra a tabela `people.persons`. Um `personId` inválido/de outro tenant (RLS faz
  // `Person.findByPk` sob o mesmo tenant do `getContract` acima simplesmente não achar a
  // pessoa) ainda assim criava a linha em `legal.contract_parties` — o contrato ficava com uma
  // parte "órfã" que nenhuma tela consegue resolver (a listagem de pessoas do tenant nunca
  // contém esse id), e a tela de detalhe do contrato cai no fallback "—"/"?" do nome, porque o
  // dado nunca existiu de fato, não porque a tela falhou em exibi-lo. Fail closed: exige que a
  // pessoa exista (mesmo tenant, via RLS) antes de gravar a parte.
  const person = await Person.findByPk(personId, { transaction });
  if (!person) {
    throw AppError.badRequest(
      `Pessoa "${personId}" não encontrada — não é possível adicionar uma parte ao contrato com um "personId" inexistente.`,
      'LEGAL_CONTRACT_PARTY_PERSON_NOT_FOUND'
    );
  }

  // Matriz M5 (§7): parte representada por procurador — característica que faz o checklist exigir procuração.
  if (representedByPersonId) {
    if (representedByPersonId === personId) {
      throw AppError.badRequest('O procurador precisa ser outra pessoa.', 'LEGAL_CONTRACT_PARTY_VALIDATION');
    }
    if (!(await Person.findByPk(representedByPersonId, { transaction, attributes: ['id'] }))) {
      throw AppError.badRequest(`Procurador "${representedByPersonId}" não encontrado.`, 'LEGAL_CONTRACT_PARTY_PERSON_NOT_FOUND');
    }
  }
  const party = await ContractParty.create(
    {
      groupId: contract.groupId,
      companyId: contract.companyId,
      contractId: contract.id,
      personId,
      partyRole,
      representedByPersonId: representedByPersonId || null,
      createdBy: actorUserId || null,
      updatedBy: actorUserId || null,
    },
    { transaction }
  );

  await registrarAuditoria(
    {
      groupId: contract.groupId,
      companyId: contract.companyId,
      actorUserId,
      action: 'legal.contract_party.create',
      entityType: 'ContractParty',
      entityId: party.id,
      afterJson: party.toJSON(),
      reason: `Parte "${partyRole}" adicionada ao contrato ${contract.id}.`,
    },
    transaction
  );

  return party;
}

async function listContractParties(contractId, transaction) {
  return ContractParty.findAll({ where: { contractId }, transaction });
}

// Campos corrigíveis via correctContractData — deliberadamente NÃO inclui `status`
// (isso é responsabilidade exclusiva de transitionContractStatus, que valida a máquina de
// estados) nem `id`/`groupId`/`companyId` (identidade do registro, nunca "corrigida").
const CORRECTABLE_FIELDS = ['startsAt', 'endsAt', 'totalValue', 'contractNumber', 'propertyId', 'opportunityId'];
const TERMS_LOCKED_FIELDS = ['startsAt', 'endsAt', 'totalValue', 'contractNumber', 'propertyId'];
const TERMS_LOCKED_STATUSES = ['APPROVED', 'SIGNING', 'SIGNED', 'ACTIVE', 'SUSPENDED', 'TERMINATED', 'CLOSED'];

/**
 * correctContractData — AUD-004: a homologação apontou que não existia nenhuma forma
 * auditada de corrigir dados já registrados de um contrato (ex.: vigência informada errada).
 * Diferente de um update genérico, esta função:
 *   - Exige um motivo (`reason`) não vazio — correção de dado já gravado sem justificativa
 *     documentada não é aceitável (rastreabilidade).
 *   - Só aceita campos em CORRECTABLE_FIELDS — nunca o status (a máquina de estados já cobre
 *     isso com suas próprias regras) nem colunas de identidade/tenant.
 *   - Bloqueia contratos CANCELLED (nada a corrigir num contrato encerrado).
 *   - Sempre grava um evento de auditoria append-only `legal.contract.data_correction` com
 *     beforeJson/afterJson completos, o motivo e o autor — nunca sobrescreve silenciosamente.
 */
async function correctContractData(contractId, payload, actorUserId, transaction) {
  const { reason, ...fields } = payload || {};
  if (!reason || !String(reason).trim()) {
    throw AppError.badRequest('O campo "reason" é obrigatório para justificar a correção.', 'LEGAL_CONTRACT_CORRECTION_VALIDATION');
  }

  const contract = await Contract.findByPk(contractId, { transaction });
  if (!contract) {
    throw AppError.notFound('Contrato não encontrado.', 'LEGAL_CONTRACT_NOT_FOUND');
  }
  if (contract.status === 'CANCELLED') {
    throw AppError.conflict('Contrato cancelado não pode ter dados corrigidos.', 'LEGAL_CONTRACT_CORRECTION_CANCELLED');
  }
  // Matriz M5 (JUR-001 "Contrato aprovado/assinado nunca é sobrescrito"): a partir de APPROVED, valor, vigência,
  // imóvel e número não são reescritos — a alteração é registrada por aditivo (POST /legal/contracts/:id/amendments).
  const lockedFields = Object.keys(fields).filter((key) => fields[key] !== undefined && TERMS_LOCKED_FIELDS.includes(key));
  if (TERMS_LOCKED_STATUSES.includes(contract.status) && lockedFields.length > 0) {
    throw AppError.conflict(
      `Contrato ${contract.status}: ${lockedFields.join(', ')} não podem ser reescritos — registre a alteração por aditivo.`,
      'LEGAL_CONTRACT_TERMS_LOCKED_USE_ADDENDUM'
    );
  }

  const requestedFields = Object.keys(fields).filter((key) => fields[key] !== undefined);
  const invalidFields = requestedFields.filter((key) => !CORRECTABLE_FIELDS.includes(key));
  if (invalidFields.length > 0) {
    throw AppError.badRequest(
      `Os campos [${invalidFields.join(', ')}] não podem ser corrigidos por esta ação. Campos permitidos: ${CORRECTABLE_FIELDS.join(', ')}.`,
      'LEGAL_CONTRACT_CORRECTION_FIELD_NOT_ALLOWED'
    );
  }
  if (requestedFields.length === 0) {
    throw AppError.badRequest('Informe ao menos um campo para corrigir.', 'LEGAL_CONTRACT_CORRECTION_VALIDATION');
  }

  const beforeJson = contract.toJSON();
  for (const field of requestedFields) {
    contract[field] = fields[field];
  }
  contract.updatedBy = actorUserId || null;
  await contract.save({ transaction });

  await registrarAuditoria(
    {
      groupId: contract.groupId,
      companyId: contract.companyId,
      actorUserId,
      action: 'legal.contract.data_correction',
      entityType: 'Contract',
      entityId: contract.id,
      beforeJson,
      afterJson: contract.toJSON(),
      reason: `Correção de dados do contrato: ${reason}`,
    },
    transaction
  );
  await publishContractRenewalChange(contract, transaction);

  return contract;
}

module.exports = {
  createContract,
  listContracts,
  summarizeContracts,
  getContract,
  transitionContractStatus,
  suspendContract,
  reactivateContract,
  terminateContract,
  closeContract,
  addContractParty,
  listContractParties,
  correctContractData,
  assertActivationGate,
  generateContractNumber,
  CORRECTABLE_FIELDS,
  CONTRACT_TYPES,
  LINKED_CONTRACT_TYPES,
  TERMS_LOCKED_STATUSES,
  VALID_TRANSITIONS,
  REQUIRED_ROLES_BY_TYPE,
  CONTRACT_NUMBER_PREFIX,
  LEASE_LIKE_TYPES,
  SALE_LIKE_TYPES,
  isLeaseLikeContractType,
  isSaleLikeContractType,
};
