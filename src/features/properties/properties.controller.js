'use strict';

const catchAsync = require('../../utils/catchAsync');
const { success } = require('../../utils/httpResponse');
const propertiesService = require('./properties.service');
const propertyDedupService = require('./propertyDedup.service');
const ownersService = require('./propertyOwners.service');
const offersService = require('./propertyOffers.service');
const occurrencesService = require('./propertyInternalOccurrences.service');
const taxService = require('./propertyTax.service');
const mediaService = require('./propertyMedia.service');
const mediaQuality = require('./propertyMediaQuality.service');
const documentsService = require('./propertyDocuments.service');
const priceHistoryService = require('./propertyPriceHistory.service');
const publishService = require('./publish.service');

// Preço mínimo confidencial da oferta: só com a permissão específica (M3-07, DI-M3IM-4).
const confidentialOptions = (req) => {
  const canSee = (req.auth.permissions || []).includes(offersService.CONFIDENTIAL_PERMISSION);
  return { revealConfidential: canSee, canSeeConfidential: canSee };
};
// Quem age: o vínculo de arquivo confere a leitura do arquivo com as permissões da sessão (fileAccess.assertCanAttachFiles).
const actorOf = (req) => ({ auth: req.auth, actorUserId: req.auth.userId });

// --- Properties ---

// CRMX-010 ("imóvel semelhante exige revisão"): a checagem de endereço parecido NÃO bloqueia
// a criação (diferente de CRMX-003/matrícula exata, que bloqueia em properties.service.js) —
// só avisa. Por isso fica fora da transação de escrita e entra em `meta`, não em `data`: o
// front decide se confirma mesmo assim ou revisa antes.
const create = catchAsync(async (req, res) => {
  const payload = { ...req.body, groupId: req.auth.groupId, companyId: req.auth.companyId };
  const { property, similarPropertyWarnings } = await req.withTenantTransaction(async (transaction) => {
    const addressInput = payload.address || { addressLine: payload.addressLine, city: payload.city };
    const warnings = await propertyDedupService.findSimilarProperties(
      { groupId: payload.groupId, ...addressInput },
      transaction
    );
    const createdProperty = await propertiesService.createProperty(payload, req.auth.userId, transaction, req.auth);
    return { property: createdProperty, similarPropertyWarnings: warnings };
  });
  return success(res, { statusCode: 201, data: property, meta: { similarPropertyWarnings } });
});

const list = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    propertiesService.listProperties(transaction, {
      // O service filtra por publicationStatus/availabilityStatus (as duas colunas que
      // substituíram a antiga "status") — mandar `status`/`city` aqui fazia o filtro ser
      // silenciosamente ignorado.
      propertyType: req.query.propertyType,
      publicationStatus: req.query.publicationStatus,
      availabilityStatus: req.query.availabilityStatus,
      condominiumId: req.query.condominiumId,
      search: req.query.search || req.query.q,
      // PERF: paginação opcional — só ativa quando o cliente envia `limit` (retrocompatível).
      limit: req.query.limit,
      page: req.query.page,
      offset: req.query.offset,
    }, { ...confidentialOptions(req), lean: req.query.lean === '1' || req.query.lean === 'true' })
  );
  if (Array.isArray(result)) return success(res, { data: result });
  const { data, ...pagination } = result;
  return success(res, { data, pagination });
});

// PERF: projeção compacta para o painel/CRM (agregados + matching de radar), sem mídias nem
// hidratação pesada. Ver propertiesOverview em properties.service.js.
const overview = catchAsync(async (req, res) => {
  const data = await req.withTenantTransaction((transaction) => propertiesService.propertiesOverview(transaction));
  return success(res, { data });
});

const getOne = catchAsync(async (req, res) => {
  const property = await req.withTenantTransaction((transaction) => propertiesService.getProperty(req.params.id, transaction, confidentialOptions(req)));
  return success(res, { data: property });
});

const update = catchAsync(async (req, res) => {
  const property = await req.withTenantTransaction((transaction) =>
    propertiesService.updateProperty(req.params.id, req.body, req.auth.userId, transaction, req.auth, confidentialOptions(req))
  );
  return success(res, { data: property });
});

const remove = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    propertiesService.deleteProperty(req.params.id, req.auth.userId, transaction)
  );
  return success(res, { data: result });
});

// --- Owners ---

const createOwner = catchAsync(async (req, res) => {
  const owner = await req.withTenantTransaction((transaction) =>
    ownersService.createOwner(req.params.id, req.body, req.auth.userId, transaction)
  );
  return success(res, { statusCode: 201, data: owner });
});

const listOwners = catchAsync(async (req, res) => {
  const owners = await req.withTenantTransaction((transaction) => ownersService.listOwners(req.params.id, transaction));
  return success(res, { data: owners });
});

const updateOwner = catchAsync(async (req, res) => {
  const owner = await req.withTenantTransaction((transaction) =>
    ownersService.updateOwner(req.params.id, req.params.ownerId, req.body, req.auth.userId, transaction)
  );
  return success(res, { data: owner });
});

const removeOwner = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    ownersService.deleteOwner(req.params.id, req.params.ownerId, req.auth.userId, transaction, req.body && req.body.changeEvidence, req.auth)
  );
  return success(res, { data: result });
});

// --- Offers ---

const createOffer = catchAsync(async (req, res) => {
  const offer = await req.withTenantTransaction((transaction) =>
    offersService.createOffer(req.params.id, req.body, req.auth.userId, transaction, confidentialOptions(req))
  );
  return success(res, { statusCode: 201, data: offer });
});

const listOffers = catchAsync(async (req, res) => {
  const offers = await req.withTenantTransaction((transaction) =>
    offersService.listOffers(req.params.id, transaction, { status: req.query.status, offerType: req.query.offerType }, confidentialOptions(req))
  );
  return success(res, { data: offers });
});

const updateOffer = catchAsync(async (req, res) => {
  const offer = await req.withTenantTransaction((transaction) =>
    offersService.updateOffer(req.params.id, req.params.offerId, req.body, req.auth.userId, transaction, confidentialOptions(req))
  );
  return success(res, { data: offer });
});

// --- IPTU (1:1 com o imóvel) ---

const getTax = catchAsync(async (req, res) => {
  const tax = await req.withTenantTransaction((transaction) => taxService.getPropertyTax(req.params.id, transaction));
  return success(res, { data: tax });
});

const saveTax = catchAsync(async (req, res) => {
  const tax = await req.withTenantTransaction((transaction) =>
    taxService.upsertPropertyTax(req.params.id, req.body, req.auth.userId, transaction)
  );
  return success(res, { data: tax });
});

// --- Internal occurrences (nunca expostas em rota pública) ---

const createOccurrence = catchAsync(async (req, res) => {
  const occurrence = await req.withTenantTransaction((transaction) =>
    occurrencesService.createOccurrence(req.params.id, req.body, req.auth.userId, transaction)
  );
  return success(res, { statusCode: 201, data: occurrence });
});

const listOccurrences = catchAsync(async (req, res) => {
  const occurrences = await req.withTenantTransaction((transaction) => occurrencesService.listOccurrences(req.params.id, transaction));
  return success(res, { data: occurrences });
});

// --- Media ---

const createMedia = catchAsync(async (req, res) => {
  const media = await req.withTenantTransaction((transaction) =>
    mediaService.createMedia(req.params.id, req.body, actorOf(req), transaction)
  );
  return success(res, { statusCode: 201, data: media });
});

const listMedia = catchAsync(async (req, res) => {
  const media = await req.withTenantTransaction((transaction) => mediaService.listMedia(req.params.id, transaction));
  return success(res, { data: media });
});

const removeMedia = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    mediaService.deleteMedia(req.params.id, req.params.mediaId, actorOf(req), transaction)
  );
  return success(res, { data: result });
});

// Livro §6/§7: revisão de qualidade da foto (aprovar/recusar com motivo); só foto aprovada conta para publicar.
const reviewMediaQuality = catchAsync(async (req, res) => {
  const media = await req.withTenantTransaction((transaction) =>
    mediaQuality.reviewMediaQuality(req.params.id, req.params.mediaId, req.body, req.auth.userId, transaction, req.auth)
  );
  return success(res, { data: media });
});

// --- Documents ---

const createDocument = catchAsync(async (req, res) => {
  const document = await req.withTenantTransaction((transaction) =>
    documentsService.createDocument(req.params.id, req.body, actorOf(req), transaction)
  );
  return success(res, { statusCode: 201, data: document });
});

const listDocuments = catchAsync(async (req, res) => {
  const documents = await req.withTenantTransaction((transaction) =>
    documentsService.listDocuments(req.params.id, transaction)
  );
  return success(res, { data: documents });
});

const removeDocument = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    documentsService.deleteDocument(req.params.id, req.params.documentId, actorOf(req), transaction)
  );
  return success(res, { data: result });
});

// --- Price history ---

const listPriceHistory = catchAsync(async (req, res) => {
  const history = await req.withTenantTransaction((transaction) =>
    priceHistoryService.listPriceHistoryByProperty(req.params.id, transaction)
  );
  return success(res, { data: history });
});

// --- Publish ---

const publishOffer = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    publishService.publishOffer(req.params.id, req.auth, req.auth.userId, transaction)
  );
  return success(res, { data: result });
});

module.exports = {
  create,
  list,
  overview,
  getOne,
  update,
  remove,
  createOwner,
  listOwners,
  updateOwner,
  removeOwner,
  createOffer,
  listOffers,
  updateOffer,
  getTax,
  saveTax,
  createOccurrence,
  listOccurrences,
  createMedia,
  reviewMediaQuality,
  listMedia,
  removeMedia,
  createDocument,
  listDocuments,
  removeDocument,
  listPriceHistory,
  publishOffer,
};
