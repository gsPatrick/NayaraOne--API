'use strict';

const { Op } = require('sequelize');
const legalHold = require('../core-governance/data-quality/legalHold.guard');
const { registrarAuditoria } = require('../../engines/audit/auditLog.service');
const { Person, PersonContact, PersonDocument, PersonRole, PersonAddress } = require('../../models');
const AppError = require('../../utils/AppError');
const { onlyDigits, hashTaxId, assertValidTaxId } = require('./personDocumentFormat.service');
const { assertCreationAllowed, registrarRevisoes } = require('./personDedupGate');
const { createChildren } = require('./personCreateChildren');
const { publishPersonCreated, publishPersonUpdated } = require('./personEvents.service');
const { scorePersonDataQuality } = require('./personDataQuality.service');
const { projectForSession, assertBaseOwner, isLinkedElsewhereError, linkedElsewhereError } = require('./personView');
const { registrarTentativa } = require('./personLinks.service');
const { findStrongInCompany } = require('./personDedup.service');
const { assertEvidenceForCriticalChange, recordFieldChangeEvidence, personEntity } = require('../core-governance/data-quality/evidence');

/**
 * CRUD puro de Person (mais a criação inicial de seus contacts/documents embutidos no payload
 * de criação). Deduplicação vive em personDedup.service.js; validação de formato de documento
 * vive em personDocumentFormat.service.js; contacts/documents/roles como sub-recursos têm CRUD
 * próprio em personContacts.service.js / personDocuments.service.js / personRoles.service.js.
 *
 * "people"."persons" é o cadastro do GRUPO visto por VÍNCULO com a empresa (migration 20260101010940, DI-M9I-1): a sessão lê a
 * pessoa da empresa responsável pela base (company_id) ou com vínculo ACTIVE em people.person_company_links; só a responsável
 * grava a base (persons_company_insert/update/delete, migration 20260101009965). Os filhos (contatos, endereços, documentos,
 * papéis, consentimentos) são da empresa da sessão, com RLS por `company_id = current_setting('app.company_id', true)` e chave
 * composta para o vínculo (migration 20260101010941). Toda query aqui recebe `transaction` já aberta por
 * `req.withTenantTransaction` (ver src/middlewares/tenant.middleware.js).
 */

/**
 * createPerson — `options.podeForcarDuplicidade` (a sessão tem people:dedup:override; o controller informa; chamadas internas = sistema) e
 * `options.modoSemelhante` ('EXIGIR' pela tela: o cadastro parecido só é criado com similarReviewed=true; 'FILA', o padrão das criações
 * automáticas: cria e manda o par à fila de revisão). Ver personDedupGate.js.
 */
async function createPerson(payload, actorUserId, transaction, options = {}) {
  const { groupId, companyId, personType, legalName, taxIdNormalized, birthOrFoundationDate, status, contacts } = payload;

  // groupId/companyId vêm da sessão (não são campos que a pessoa preenche): faltar é falha de contexto, e a mensagem não cita nome técnico.
  if (!groupId || !companyId) {
    throw AppError.badRequest('Não foi possível identificar a empresa da sua sessão. Entre novamente e tente de novo.', 'PERSON_VALIDATION', {
      fields: [],
    });
  }
  if (!legalName || !String(legalName).trim()) {
    throw AppError.badRequest('Informe o nome da pessoa.', 'PERSON_VALIDATION', {
      fields: [{ field: 'legalName', message: 'Informe o nome da pessoa.' }],
    });
  }

  const normalizedType = (personType || 'PF').toUpperCase();
  if (!['PF', 'PJ'].includes(normalizedType)) {
    throw AppError.badRequest('O campo "personType" deve ser "PF" ou "PJ".', 'PERSON_VALIDATION', {
      fields: [{ field: 'personType', message: 'Escolha pessoa física (PF) ou jurídica (PJ).' }],
    });
  }

  const taxIdDigits = onlyDigits(taxIdNormalized) || null;
  assertValidTaxId(normalizedType, taxIdDigits); // M3-01: formato (400) e dígito verificador (422 PERSON_TAX_ID_INVALID)

  // Deduplicação ANTES de criar (livro §4, CRMX-010): forte, forte no grupo, médio, médio no grupo e fraco (personDedupGate.js).
  const ctx = { groupId, companyId, actorUserId, podeForcarDuplicidade: options.podeForcarDuplicidade, modoSemelhante: options.modoSemelhante || 'FILA' };
  const plano = await assertCreationAllowed({ ...payload, taxIdDigits, contacts }, ctx, transaction);
  let person;
  // SAVEPOINT por SQL (não transação aninhada do Sequelize): a gravação e os ganchos da pessoa (avaliação de qualidade do Marco 9,
  // M9-D806, anotada na transação) ficam na transação da requisição; se a unicidade do banco recusar (corrida), ela continua utilizável
  // para saber de quem é o CPF/CNPJ.
  const sp = (sql) => transaction.sequelize.query(sql, { transaction });
  await sp('SAVEPOINT pessoa_cadastro');
  try {
    person = await Person.create(
      {
        groupId,
        companyId,
        personType: normalizedType,
        legalName,
        preferredName: payload.preferredName || null,
        taxIdNormalized: taxIdDigits,
        taxIdNormalizedHash: hashTaxId(taxIdDigits),
        birthOrFoundationDate: birthOrFoundationDate || null,
        status: status || 'ACTIVE',
        riskFlagsJson: payload.riskFlagsJson || null,
        createdBy: actorUserId || null,
        updatedBy: actorUserId || null,
      },
      { transaction }
    );
    await sp('RELEASE SAVEPOINT pessoa_cadastro');
  } catch (error) {
    // Desfaz e fecha o savepoint (como killswitch.savepoint.js). Se a própria volta falhar (conexão caída), o erro que sobe é o original.
    try { await sp('ROLLBACK TO SAVEPOINT pessoa_cadastro'); await sp('RELEASE SAVEPOINT pessoa_cadastro'); } catch (_e) { throw error; }
    // UNIQUE(group_id, tax_id_normalized) é a identidade rígida do banco (TAB-0100) e nada a contorna. O portão já recusou o CPF/CNPJ
    // desta empresa e o das outras empresas do grupo; chegar aqui é corrida com um cadastro gravado ao mesmo tempo. Gravado NESTA empresa:
    // a mesma resposta do portão (match forte, abrir o existente). Gravado em OUTRA empresa do grupo: o caminho é o vínculo.
    if (error.name === 'SequelizeUniqueConstraintError' && /tax_id_normalized/.test(error.parent?.detail || error.parent?.message || '')) {
      const forte = await findStrongInCompany(taxIdDigits, transaction);
      if (forte) {
        throw AppError.conflict('Já existe uma pessoa cadastrada com este CPF/CNPJ. Abra o cadastro existente em vez de criar outro.', 'PERSON_DUPLICATE',
          { nivel: 'FORTE', existingPersonId: forte.id, existente: { id: forte.id, legalName: forte.legalName } });
      }
      registrarTentativa(transaction, { groupId, companyId }, actorUserId, 'CPF_CNPJ_JA_NO_GRUPO');
      throw AppError.conflict(
        'Este CPF/CNPJ já tem cadastro em outra empresa do grupo. Para usar esse cadastro aqui, vincule-o a esta empresa informando o CPF/CNPJ e o nome como está no documento.',
        'PERSON_TAX_ID_IN_GROUP'
      );
    }
    throw error;
  }

  await publishPersonCreated(person, transaction);
  // Quem cadastrou, o quê e quando. Sem documento nem contato no registro: a trilha guarda a identidade e o tipo, não o dado pessoal.
  await registrarAuditoria(
    {
      groupId,
      companyId,
      actorUserId,
      action: 'people.person.create',
      entityType: 'Person',
      entityId: person.id,
      beforeJson: null,
      afterJson: { id: person.id, personType: normalizedType, status: person.status },
      reason: 'Pessoa cadastrada.',
    },
    transaction
  );

  await createChildren(person, payload, actorUserId, transaction);
  await registrarRevisoes(person, plano, ctx, transaction);

  return getPerson(person.id, transaction);
}

// Sub-recursos sempre devolvidos junto da Person. `roles` e `addresses` entram aqui porque a
// listagem/ficha de contatos precisa filtrar por papel e exibir o endereço atual sem ter que
// fazer uma chamada extra por pessoa (N+1) — os sub-recursos continuam tendo CRUD próprio em
// /people/:id/roles e /people/:id/addresses.
const PERSON_INCLUDE = [
  { model: PersonContact, as: 'contacts' },
  { model: PersonDocument, as: 'documents' },
  { model: PersonRole, as: 'roles' },
  { model: PersonAddress, as: 'addresses' },
];

// PERF: em listagem, carregar os hasMany com `separate: true` faz o Sequelize rodar uma consulta
// por relação (batelada por person_id) em vez de um único JOIN cartesiano (contatos × papéis ×
// documentos × endereços), que inflava a saída para dezenas de milhares de linhas e estourava a
// hidratação no Node. Mesma relação/dado, só muda a forma de buscar.
const PERSON_INCLUDE_SEPARATE = [
  { model: PersonContact, as: 'contacts', separate: true },
  { model: PersonDocument, as: 'documents', separate: true },
  { model: PersonRole, as: 'roles', separate: true },
  { model: PersonAddress, as: 'addresses', separate: true },
];

function parsePageParams(filters = {}) {
  const limit = Number.parseInt(filters.limit, 10);
  if (!Number.isFinite(limit) || limit <= 0) return null; // sem paginação: devolve tudo (retrocompatível)
  const safeLimit = Math.min(limit, 200);
  const page = Math.max(1, Number.parseInt(filters.page, 10) || 1);
  const offset = Number.isFinite(Number.parseInt(filters.offset, 10))
    ? Math.max(0, Number.parseInt(filters.offset, 10))
    : (page - 1) * safeLimit;
  return { limit: safeLimit, offset, page };
}

async function listPersons(transaction, filters = {}) {
  const where = {};
  if (filters.personType) where.personType = String(filters.personType).toUpperCase();
  if (filters.status) where.status = filters.status;
  // PERF/busca no servidor: procura por nome (legal ou preferido) ou CPF/CNPJ (só dígitos), sem
  // depender de baixar a lista inteira no front. Case-insensitive via iLike.
  const term = typeof filters.search === 'string' ? filters.search.trim() : '';
  if (term) {
    const like = `%${term}%`;
    const digits = onlyDigits(term);
    const or = [
      { legalName: { [Op.iLike]: like } },
      { preferredName: { [Op.iLike]: like } },
    ];
    if (digits) or.push({ taxIdNormalized: { [Op.iLike]: `%${digits}%` } });
    where[Op.or] = or;
  }
  // Filtro por papel (aba de Contatos): só pessoas que têm o papel informado. O código do papel é
  // validado (maiúsculas/sublinhado) e aplicado via subconsulta na mesma transação (respeita RLS).
  if (filters.role && /^[A-Z_]{2,40}$/.test(filters.role)) {
    where.id = {
      [Op.in]: Person.sequelize.literal(`(SELECT person_id FROM people.person_roles WHERE role_code = '${filters.role}')`),
    };
  }
  const pageParams = parsePageParams(filters);
  const query = {
    where,
    include: PERSON_INCLUDE_SEPARATE,
    order: [['created_at', 'DESC']],
    transaction,
  };
  if (pageParams) {
    query.limit = pageParams.limit;
    query.offset = pageParams.offset;
  }
  const persons = await Person.findAll(query);
  const data = await projectForSession(persons, transaction); // DI-M9I-3: pessoa vinculada vem só com a base
  if (!pageParams) return data; // retrocompatível: lista pura para quem não pagina
  const total = await Person.count({ where, transaction });
  return { data, total, page: pageParams.page, pageSize: pageParams.limit };
}

// PERF: resumo da base de pessoas para o painel (contagens + recentes), sem baixar as milhares de
// pessoas inteiras. Tudo em consultas agregadas baratas.
async function summarizePersons(transaction) {
  const [total, pf, pj] = await Promise.all([
    Person.count({ transaction }),
    Person.count({ where: { personType: 'PF' }, transaction }),
    Person.count({ where: { personType: 'PJ' }, transaction }),
  ]);
  // Contagem por papel: uma linha por (pessoa, papel) em people.person_roles.
  const roleRows = await PersonRole.findAll({
    attributes: ['roleCode', [PersonRole.sequelize.fn('COUNT', PersonRole.sequelize.col('role_code')), 'count']],
    group: ['role_code'],
    raw: true,
    transaction,
  });
  const byRole = {};
  roleRows.forEach((r) => { byRole[r.roleCode] = Number(r.count); });
  const recentRows = await Person.findAll({
    include: [{ model: PersonContact, as: 'contacts', separate: true }],
    order: [['created_at', 'DESC']],
    limit: 5,
    transaction,
  });
  const recent = (await projectForSession(recentRows, transaction)).map((p) => ({
    id: p.id,
    legalName: p.legalName,
    preferredName: p.preferredName,
    personType: p.personType,
    createdAt: p.createdAt,
    status: p.status,
    primaryContact: (p.contacts || []).find((c) => c.isPrimary || c.primary) || (p.contacts || [])[0] || null,
  }));
  return { total, byType: { PF: pf, PJ: pj }, byRole, recent };
}

// PERF: resolve só os nomes de um conjunto de ids (ex.: donos de oportunidades/radares no painel),
// sem baixar a lista inteira.
async function personNamesByIds(ids, transaction) {
  const unique = [...new Set((ids || []).filter(Boolean))];
  if (unique.length === 0) return {};
  const rows = await Person.findAll({
    attributes: ['id', 'legalName', 'preferredName'],
    where: { id: { [Op.in]: unique } },
    raw: true,
    transaction,
  });
  const map = {};
  rows.forEach((r) => { map[r.id] = r.legalName; });
  return map;
}

// PERF: "cartões" de pessoa (id, nome, documento, tipo, status) para um CONJUNTO de ids conhecidos
// — telas que exibem nome + CPF/CNPJ de pessoas citadas em outros registros (ex.: tabela de radares),
// sem baixar a base inteira. Limitado por ids (Op.in), então a RLS cara da tabela só roda nessas
// poucas linhas. Não traz contatos/documentos/endereços/papéis.
async function personCardsByIds(ids, transaction) {
  const unique = [...new Set((ids || []).filter(Boolean))];
  if (unique.length === 0) return [];
  return Person.findAll({
    attributes: ['id', 'personType', 'legalName', 'preferredName', 'taxIdNormalized', 'status'],
    where: { id: { [Op.in]: unique } },
    raw: true,
    transaction,
  });
}

async function getPerson(id, transaction) {
  const person = await Person.findByPk(id, {
    include: PERSON_INCLUDE,
    transaction,
  });
  if (!person) throw AppError.notFound('Pessoa não encontrada.', 'PERSON_NOT_FOUND');
  // Caderno (seção 16, "NAY Comercial" — "classifica qualidade do cadastro e documentos
  // faltantes"): derivado na leitura, não persistido. IMPORTANTE: `Model#toJSON()` do Sequelize
  // só serializa atributos reais — uma propriedade solta atribuída à instância (`person.x = y`)
  // é silenciosamente descartada por `res.json`/`JSON.stringify`. Por isso devolvemos um objeto
  // plano (`{ ...person.toJSON(), dataQuality }`), mesmo padrão já usado em `afterJson` em todo
  // o projeto (ex: opportunity.service.js), em vez de anexar a propriedade na instância.
  return projectForSession({ ...person.toJSON(), dataQuality: scorePersonDataQuality(person) }, transaction);
}

async function updatePerson(id, payload, actorUserId, transaction) {
  const person = await Person.findByPk(id, { transaction });
  if (!person) throw AppError.notFound('Pessoa não encontrada.', 'PERSON_NOT_FOUND');
  await assertBaseOwner(person, transaction); // DI-M9I-3: a base só muda pela empresa responsável

  const currentCritical = { legalName: person.legalName, taxIdNormalized: person.taxIdNormalized, birthOrFoundationDate: person.birthOrFoundationDate };
  const { legalName, preferredName, taxIdNormalized, birthOrFoundationDate, status, personType, riskFlagsJson } = payload;
  if (legalName !== undefined) person.legalName = legalName;
  if (preferredName !== undefined) person.preferredName = preferredName;
  if (personType !== undefined) {
    const normalizedType = String(personType).toUpperCase();
    if (!['PF', 'PJ'].includes(normalizedType)) {
      throw AppError.badRequest('O campo "personType" deve ser "PF" ou "PJ".', 'PERSON_VALIDATION');
    }
    person.personType = normalizedType;
  }
  if (taxIdNormalized !== undefined) {
    const taxIdDigits = onlyDigits(taxIdNormalized) || null;
    assertValidTaxId(person.personType, taxIdDigits); // M3-01: a troca do CPF/CNPJ também confere o dígito verificador
    person.taxIdNormalized = taxIdDigits;
    person.taxIdNormalizedHash = hashTaxId(taxIdDigits);
  }
  if (birthOrFoundationDate !== undefined) person.birthOrFoundationDate = birthOrFoundationDate;
  if (status !== undefined) person.status = status;
  if (riskFlagsJson !== undefined) person.riskFlagsJson = riskFlagsJson;
  // M9-D807: campo crítico (CPF/CNPJ, nome, nascimento) só muda com origem e comprovante, gravados na mesma transação.
  const patch = {};
  ['legalName', 'taxIdNormalized', 'birthOrFoundationDate'].forEach((field) => { if (payload[field] !== undefined) patch[field] = person[field]; });
  const entity = await personEntity(person, currentCritical, transaction);
  const assertion = await assertEvidenceForCriticalChange(entity, patch, payload.changeEvidence, { transaction, actorUserId });
  person.updatedBy = actorUserId || null;
  await person.save({ transaction });
  await recordFieldChangeEvidence(entity, assertion, { transaction, actorUserId });
  await publishPersonUpdated(person, transaction);
  return getPerson(id, transaction);
}

async function deletePerson(id, actorUserId, transaction) {
  await legalHold.assertPersonErasable(id, transaction); // M9-D912: pessoa (ou contrato, processo e arquivo dela) sob retenção legal não se apaga
  const person = await Person.findByPk(id, { transaction });
  if (!person) throw AppError.notFound('Pessoa não encontrada.', 'PERSON_NOT_FOUND');
  await assertBaseOwner(person, transaction); // DI-M9I-3: a vinculada desfaz o vínculo (POST /people/:id/unlink), não exclui a base
  person.deletedBy = actorUserId || null;
  try {
    await person.save({ transaction });
    await person.destroy({ transaction }); // soft delete (paranoid: true no model)
  } catch (err) {
    if (isLinkedElsewhereError(err)) throw linkedElsewhereError(); // gatilho persons_base_vinculada_nao_some
    throw err;
  }
  return { id };
}

module.exports = { createPerson, listPersons, summarizePersons, personNamesByIds, personCardsByIds, getPerson, updatePerson, deletePerson };
