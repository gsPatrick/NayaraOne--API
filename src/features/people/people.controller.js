'use strict';

const catchAsync = require('../../utils/catchAsync');
const { success } = require('../../utils/httpResponse');
const peopleService = require('./person.service');
const contactsService = require('./personContacts.service');
const documentsService = require('./personDocuments.service');
const rolesService = require('./personRoles.service');
const addressesService = require('./personAddresses.service');
const consentsService = require('./personConsents.service');
const mergeService = require('./personMerge.service');
const photoService = require('./personPhoto.service');
const dedupService = require('./personDedup.service');
const documentIngestionService = require('./documentIngestion.service');
const { OVERRIDE_PERMISSION } = require('./personDedupGate');

// Teto padrão da listagem HTTP de pessoas: quando o cliente NÃO envia paginação, o endpoint ainda
// pagina (limite 50) em vez de baixar as milhares de pessoas da base — o que travava o servidor
// (~25s+ com 6k pessoas). Clientes que paginam explicitamente mandam o próprio `limit` (teto 200).
const DEFAULT_PEOPLE_PAGE_LIMIT = 50;

// --- Persons ---

// Deduplicação ANTES de criar (livro §4, CRMX-010; DI-M3PE-3/4): o portão roda dentro de createPerson. Pela tela, o cadastro parecido
// (match fraco) só é criado com similarReviewed=true e o match médio só com a exceção auditada (motivo + people:dedup:override).
const create = catchAsync(async (req, res) => {
  const payload = { ...req.body, groupId: req.auth.groupId, companyId: req.auth.companyId };
  const options = { podeForcarDuplicidade: req.auth.permissions.includes(OVERRIDE_PERMISSION), modoSemelhante: 'EXIGIR' };
  const person = await req.withTenantTransaction((transaction) =>
    peopleService.createPerson(payload, req.auth.userId, transaction, options).catch((err) => {
      // DI-M9I-2: a tela oferece "vincular a esta empresa" só a quem tem a permissão people:link (CPF/CNPJ ou contato de outra empresa do grupo).
      if (err && ['PERSON_TAX_ID_IN_GROUP', 'PERSON_CONTACT_IN_GROUP'].includes(err.code)) {
        err.details = { ...(err.details || {}), podeVincular: req.auth.permissions.includes('people:link') };
      }
      throw err;
    })
  );
  return success(res, { statusCode: 201, data: person });
});

const list = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    // O service filtra por `personType` (o nome do campo no model) — passar `type` aqui fazia o
    // filtro de PF/PJ ser silenciosamente ignorado. Aceita os dois nomes na query string.
    peopleService.listPersons(transaction, {
      personType: req.query.personType || req.query.type,
      status: req.query.status,
      search: req.query.search || req.query.q,
      role: req.query.role,
      // PERF: a listagem HTTP SEMPRE pagina. Sem `limit` do cliente, aplica o teto padrão em vez de
      // devolver a base inteira (o que travava o servidor). Busca/abas continuam no servidor.
      limit: req.query.limit != null ? req.query.limit : DEFAULT_PEOPLE_PAGE_LIMIT,
      page: req.query.page,
      offset: req.query.offset,
    })
  );
  // O service pagina (limit sempre presente) e devolve { data, total, page, pageSize }.
  if (Array.isArray(result)) return success(res, { data: result });
  const { data, ...pagination } = result;
  return success(res, { data, pagination });
});

const listDuplicates = catchAsync(async (req, res) => {
  const pairs = await req.withTenantTransaction((transaction) => dedupService.listPotentialDuplicatePairs(transaction));
  return success(res, { data: pairs });
});

// PERF: resumo da base (contagens + recentes) para o painel, sem baixar todas as pessoas.
const summary = catchAsync(async (req, res) => {
  const data = await req.withTenantTransaction((transaction) => peopleService.summarizePersons(transaction));
  return success(res, { data });
});

// PERF: resolve nomes de um conjunto de ids (ex.: ?ids=a,b,c) para os cartões do painel.
const names = catchAsync(async (req, res) => {
  const ids = String(req.query.ids || '').split(',').map((s) => s.trim()).filter(Boolean);
  const data = await req.withTenantTransaction((transaction) => peopleService.personNamesByIds(ids, transaction));
  return success(res, { data });
});

// PERF: cartões de pessoa (nome + documento + tipo) para um conjunto de ids — telas que mostram
// nome e CPF/CNPJ de pessoas citadas em outros registros, sem baixar a base inteira.
const cards = catchAsync(async (req, res) => {
  const ids = String(req.query.ids || '').split(',').map((s) => s.trim()).filter(Boolean);
  const data = await req.withTenantTransaction((transaction) => peopleService.personCardsByIds(ids, transaction));
  return success(res, { data });
});

const getOne = catchAsync(async (req, res) => {
  const person = await req.withTenantTransaction((transaction) => peopleService.getPerson(req.params.id, transaction));
  return success(res, { data: person });
});

const update = catchAsync(async (req, res) => {
  const person = await req.withTenantTransaction((transaction) =>
    peopleService.updatePerson(req.params.id, req.body, req.auth.userId, transaction)
  );
  return success(res, { data: person });
});

const remove = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    peopleService.deletePerson(req.params.id, req.auth.userId, transaction)
  );
  return success(res, { data: result });
});

// --- Photo (foto do contato) ---

const setPhoto = catchAsync(async (req, res) => {
  const data = await req.withTenantTransaction((transaction) =>
    photoService.setPhoto(req.params.id, req.body?.imageDataUrl, req.auth.userId, transaction)
  );
  return success(res, { data });
});

const removePhoto = catchAsync(async (req, res) => {
  const data = await req.withTenantTransaction((transaction) =>
    photoService.deletePhoto(req.params.id, req.auth.userId, transaction)
  );
  return success(res, { data });
});

// --- Contacts ---

const createContact = catchAsync(async (req, res) => {
  const contact = await req.withTenantTransaction((transaction) =>
    contactsService.createContact(req.params.id, req.body, req.auth.userId, transaction)
  );
  return success(res, { statusCode: 201, data: contact });
});

const listContacts = catchAsync(async (req, res) => {
  const contacts = await req.withTenantTransaction((transaction) => contactsService.listContacts(req.params.id, transaction));
  return success(res, { data: contacts });
});

const updateContact = catchAsync(async (req, res) => {
  const contact = await req.withTenantTransaction((transaction) =>
    contactsService.updateContact(req.params.id, req.params.contactId, req.body, req.auth.userId, transaction)
  );
  return success(res, { data: contact });
});

const removeContact = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    contactsService.deleteContact(req.params.id, req.params.contactId, req.auth.userId, transaction)
  );
  return success(res, { data: result });
});

// --- Documents ---

const createDocument = catchAsync(async (req, res) => {
  const document = await req.withTenantTransaction((transaction) =>
    documentsService.createDocument(req.params.id, req.body, req.auth.userId, transaction)
  );
  return success(res, { statusCode: 201, data: document });
});

const ingestDocument = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    documentIngestionService.ingestPersonDocument(
      { ...req.body, personId: req.params.id, groupId: req.auth.groupId, companyId: req.auth.companyId },
      req.auth.userId,
      transaction
    )
  );
  return success(res, {
    statusCode: 201,
    data: { document: result.personDocument, fileId: result.file.id, pendingTask: result.pendingTask },
  });
});

const listDocuments = catchAsync(async (req, res) => {
  const documents = await req.withTenantTransaction((transaction) => documentsService.listDocuments(req.params.id, transaction));
  return success(res, { data: documents });
});

const updateDocument = catchAsync(async (req, res) => {
  const document = await req.withTenantTransaction((transaction) =>
    documentsService.updateDocument(req.params.id, req.params.documentId, req.body, req.auth.userId, transaction)
  );
  return success(res, { data: document });
});

const removeDocument = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    documentsService.deleteDocument(req.params.id, req.params.documentId, req.auth.userId, transaction)
  );
  return success(res, { data: result });
});

// --- Roles ---

const createRole = catchAsync(async (req, res) => {
  const role = await req.withTenantTransaction((transaction) =>
    rolesService.createRole(req.params.id, req.body, req.auth.userId, transaction)
  );
  return success(res, { statusCode: 201, data: role });
});

const listRoles = catchAsync(async (req, res) => {
  const roles = await req.withTenantTransaction((transaction) => rolesService.listRoles(req.params.id, transaction));
  return success(res, { data: roles });
});

const updateRole = catchAsync(async (req, res) => {
  const role = await req.withTenantTransaction((transaction) =>
    rolesService.updateRole(req.params.id, req.params.roleId, req.body, req.auth.userId, transaction)
  );
  return success(res, { data: role });
});

const removeRole = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    rolesService.deleteRole(req.params.id, req.params.roleId, req.auth.userId, transaction)
  );
  return success(res, { data: result });
});

// --- Addresses ---

const createAddress = catchAsync(async (req, res) => {
  const address = await req.withTenantTransaction((transaction) =>
    addressesService.createAddress(req.params.id, req.body, req.auth.userId, transaction)
  );
  return success(res, { statusCode: 201, data: address });
});

const listAddresses = catchAsync(async (req, res) => {
  const addresses = await req.withTenantTransaction((transaction) => addressesService.listAddresses(req.params.id, transaction));
  return success(res, { data: addresses });
});

// --- Communication consents ---

const createConsent = catchAsync(async (req, res) => {
  const consent = await req.withTenantTransaction((transaction) =>
    consentsService.recordConsent(req.params.id, req.body, req.auth.userId, transaction)
  );
  return success(res, { statusCode: 201, data: consent });
});

const listConsents = catchAsync(async (req, res) => {
  const consents = await req.withTenantTransaction((transaction) => consentsService.listConsents(req.params.id, transaction));
  return success(res, { data: consents });
});

// --- Merge ---

const merge = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    mergeService.mergePersons(req.params.id, req.body.absorbedId, req.auth.userId, transaction)
  );
  return success(res, { data: result });
});

module.exports = {
  create,
  list,
  listDuplicates,
  summary,
  names,
  cards,
  getOne,
  update,
  remove,
  setPhoto,
  removePhoto,
  createContact,
  listContacts,
  updateContact,
  removeContact,
  createDocument,
  ingestDocument,
  listDocuments,
  updateDocument,
  removeDocument,
  createRole,
  listRoles,
  updateRole,
  removeRole,
  createAddress,
  listAddresses,
  createConsent,
  listConsents,
  merge,
};
