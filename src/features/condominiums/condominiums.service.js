'use strict';

const {
  Condominium,
  CondominiumTower,
  CondominiumCharacteristic,
  CondominiumPhoto,
} = require('../../models');
const AppError = require('../../utils/AppError');
const { registrarAuditoria } = require('../../engines/audit/auditLog.service');

const STATUSES = ['ACTIVE', 'INACTIVE'];

// Converte valor decimal/inteiro vindo do payload (number ou string) com segurança. Sequelize
// DECIMAL/INTEGER só entende ponto; o front já manda número via toNumber(), mas a fronteira ainda
// aceita string com ponto. Vírgula decimal residual é normalizada aqui para não gravar errado.
function toNullableNumber(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') return Number.isNaN(value) ? null : value;
  const normalized = String(value).trim().replace(/\./g, '').replace(',', '.');
  // Só normaliza milhar/vírgula BR quando há vírgula; caso contrário mantém o ponto decimal.
  const raw = String(value).includes(',') ? normalized : String(value).trim();
  const n = Number(raw);
  return Number.isNaN(n) ? null : n;
}

function toNullableInt(value) {
  const n = toNullableNumber(value);
  return n === null ? null : Math.trunc(n);
}

function normalizeStatus(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const normalized = String(value).toUpperCase();
  if (!STATUSES.includes(normalized)) {
    throw AppError.badRequest(`O campo "status" deve ser um de: ${STATUSES.join(', ')}.`, 'CONDOMINIUM_VALIDATION');
  }
  return normalized;
}

// Natureza do empreendimento (igual ao msys ind_status_register). Lista fechada; null é permitido.
const REGISTER_STATUSES = ['condominium', 'launch', 'allotment', 'plant'];
function normalizeRegisterStatus(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const normalized = String(value).trim().toLowerCase();
  if (!REGISTER_STATUSES.includes(normalized)) {
    throw AppError.badRequest(`O campo "registerStatus" deve ser um de: ${REGISTER_STATUSES.join(', ')}.`, 'CONDOMINIUM_VALIDATION');
  }
  return normalized;
}

// Onde as fotos do condomínio entram em relação às do imóvel (msys ind_photo_location).
const PHOTO_LOCATIONS = ['BEFORE', 'AFTER'];
function normalizePhotoLocation(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const normalized = String(value).trim().toUpperCase();
  if (!PHOTO_LOCATIONS.includes(normalized)) {
    throw AppError.badRequest(`O campo "photoLocation" deve ser um de: ${PHOTO_LOCATIONS.join(', ')}.`, 'CONDOMINIUM_VALIDATION');
  }
  return normalized;
}

function condominiumInclude() {
  return [
    { model: CondominiumTower, as: 'towers' },
    { model: CondominiumCharacteristic, as: 'characteristics' },
    { model: CondominiumPhoto, as: 'photos' },
  ];
}

// Monta os campos "achatados" do condomínio a partir do payload (compartilhado por create/update).
function pickScalarFields(payload) {
  const out = {};
  const assign = (key, value) => { if (value !== undefined) out[key] = value; };
  assign('name', payload.name);
  assign('condominiumType', payload.condominiumType);
  assign('managerName', payload.managerName);
  assign('zipCode', payload.zipCode);
  assign('street', payload.street);
  assign('number', payload.number);
  assign('district', payload.district);
  assign('city', payload.city);
  assign('state', payload.state);
  assign('observation', payload.observation);
  assign('landingPageSlug', payload.landingPageSlug);
  assign('externalId', payload.externalId);
  if (payload.latitude !== undefined) out.latitude = toNullableNumber(payload.latitude);
  if (payload.longitude !== undefined) out.longitude = toNullableNumber(payload.longitude);
  if (payload.monthlyFeeAmount !== undefined) out.monthlyFeeAmount = toNullableNumber(payload.monthlyFeeAmount);
  if (payload.paymentDay !== undefined) out.paymentDay = toNullableInt(payload.paymentDay);
  if (payload.floors !== undefined) out.floors = toNullableInt(payload.floors);
  if (payload.isOwn !== undefined) out.isOwn = Boolean(payload.isOwn);
  if (payload.sendToSite !== undefined) out.sendToSite = Boolean(payload.sendToSite);
  if (payload.attributesJson !== undefined) out.attributesJson = payload.attributesJson || null;
  // Campos promovidos do legado msys (igual ao sistema antigo).
  assign('addressObservation', payload.addressObservation);
  assign('complementCondominium', payload.complementCondominium);
  assign('apartment', payload.apartment);
  assign('addressFloor', payload.addressFloor);
  assign('addressBlock', payload.addressBlock);
  assign('landLot', payload.landLot);
  assign('landBlock', payload.landBlock);
  assign('legacyNumber', payload.legacyNumber);
  assign('internalCeps', payload.internalCeps);
  if (payload.registerStatus !== undefined) out.registerStatus = normalizeRegisterStatus(payload.registerStatus);
  if (payload.photoLocation !== undefined) out.photoLocation = normalizePhotoLocation(payload.photoLocation, 'BEFORE');
  if (payload.hasManyCeps !== undefined) out.hasManyCeps = Boolean(payload.hasManyCeps);
  if (payload.hasManyTowers !== undefined) out.hasManyTowers = Boolean(payload.hasManyTowers);
  if (payload.noVisitAuthorization !== undefined) out.noVisitAuthorization = Boolean(payload.noVisitAuthorization);
  if (payload.noPlatesAllowed !== undefined) out.noPlatesAllowed = Boolean(payload.noPlatesAllowed);
  if (payload.streetLatitude !== undefined) out.streetLatitude = toNullableNumber(payload.streetLatitude);
  if (payload.streetLongitude !== undefined) out.streetLongitude = toNullableNumber(payload.streetLongitude);
  if (payload.streetHeading !== undefined) out.streetHeading = toNullableNumber(payload.streetHeading);
  if (payload.streetPitch !== undefined) out.streetPitch = toNullableNumber(payload.streetPitch);
  if (payload.streetZoom !== undefined) out.streetZoom = toNullableNumber(payload.streetZoom);
  return out;
}

async function replaceChildren(condominium, payload, transaction) {
  const { groupId, companyId, id: condominiumId } = condominium;
  if (payload.towers !== undefined) {
    await CondominiumTower.destroy({ where: { condominiumId }, transaction });
    const rows = (payload.towers || []).filter((t) => t && (t.name || t)).map((t) => ({
      groupId, companyId, condominiumId, name: String(t.name || t).slice(0, 120),
    }));
    if (rows.length) await CondominiumTower.bulkCreate(rows, { transaction });
  }
  if (payload.characteristics !== undefined) {
    await CondominiumCharacteristic.destroy({ where: { condominiumId }, transaction });
    const rows = (payload.characteristics || []).filter((c) => c && (c.description || c)).map((c) => ({
      groupId, companyId, condominiumId,
      description: String(c.description || c).slice(0, 255),
      information: c.information != null && c.information !== '' ? String(c.information) : null,
    }));
    if (rows.length) await CondominiumCharacteristic.bulkCreate(rows, { transaction });
  }
  if (payload.photos !== undefined) {
    await CondominiumPhoto.destroy({ where: { condominiumId }, transaction });
    const rows = (payload.photos || []).filter((p) => p && (p.url || typeof p === 'string')).map((p, i) => ({
      groupId, companyId, condominiumId,
      url: String(p.url || p),
      sortOrder: p.sortOrder != null ? toNullableInt(p.sortOrder) || 0 : i,
      hideOnSite: Boolean(p.hideOnSite),
    }));
    if (rows.length) await CondominiumPhoto.bulkCreate(rows, { transaction });
  }
}

async function createCondominium(payload, actorUserId, transaction) {
  const { groupId, companyId } = payload;
  if (!groupId) throw AppError.badRequest('Campo obrigatório ausente: groupId.', 'CONDOMINIUM_VALIDATION');
  if (!companyId) throw AppError.badRequest('Campo obrigatório ausente: companyId.', 'CONDOMINIUM_VALIDATION');
  if (!payload.name || String(payload.name).trim() === '') {
    throw AppError.badRequest('Campo obrigatório ausente: name.', 'CONDOMINIUM_VALIDATION');
  }

  const condominium = await Condominium.create(
    {
      groupId,
      companyId,
      ...pickScalarFields(payload),
      status: normalizeStatus(payload.status, 'ACTIVE'),
      createdBy: actorUserId || null,
      updatedBy: actorUserId || null,
    },
    { transaction }
  );

  await replaceChildren(condominium, payload, transaction);

  await registrarAuditoria(
    {
      groupId: condominium.groupId,
      companyId: condominium.companyId,
      actorUserId,
      action: 'condominium.create',
      entityType: 'Condominium',
      entityId: condominium.id,
      afterJson: condominium.toJSON(),
      reason: `Condomínio "${condominium.name}" cadastrado.`,
    },
    transaction
  );

  return getCondominium(condominium.id, transaction);
}

async function listCondominiums(transaction, filters = {}) {
  const where = {};
  if (filters.status) where.status = String(filters.status).toUpperCase();
  return Condominium.findAll({
    where,
    include: condominiumInclude(),
    order: [['name', 'ASC']],
    transaction,
  });
}

async function getCondominium(id, transaction) {
  const condominium = await Condominium.findByPk(id, { include: condominiumInclude(), transaction });
  if (!condominium) throw AppError.notFound('Condomínio não encontrado.', 'CONDOMINIUM_NOT_FOUND');
  return condominium;
}

async function updateCondominium(id, payload, actorUserId, transaction) {
  // Regra 2.1: trava só a linha principal (FOR UPDATE), nunca com include de hasMany.
  const condominium = await Condominium.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
  if (!condominium) throw AppError.notFound('Condomínio não encontrado.', 'CONDOMINIUM_NOT_FOUND');
  const beforeJson = condominium.toJSON();

  if (payload.name !== undefined && String(payload.name).trim() === '') {
    throw AppError.badRequest('O campo "name" não pode ficar vazio.', 'CONDOMINIUM_VALIDATION');
  }
  Object.assign(condominium, pickScalarFields(payload));
  if (payload.status !== undefined) condominium.status = normalizeStatus(payload.status, condominium.status);
  condominium.updatedBy = actorUserId || null;
  await condominium.save({ transaction });

  await replaceChildren(condominium, payload, transaction);

  await registrarAuditoria(
    {
      groupId: condominium.groupId,
      companyId: condominium.companyId,
      actorUserId,
      action: 'condominium.update',
      entityType: 'Condominium',
      entityId: condominium.id,
      beforeJson,
      afterJson: condominium.toJSON(),
      reason: `Condomínio "${condominium.name}" atualizado.`,
    },
    transaction
  );

  return getCondominium(id, transaction);
}

async function deleteCondominium(id, actorUserId, transaction) {
  const condominium = await Condominium.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
  if (!condominium) throw AppError.notFound('Condomínio não encontrado.', 'CONDOMINIUM_NOT_FOUND');
  const beforeJson = condominium.toJSON();
  condominium.deletedBy = actorUserId || null;
  await condominium.save({ transaction });
  await condominium.destroy({ transaction });

  await registrarAuditoria(
    {
      groupId: condominium.groupId,
      companyId: condominium.companyId,
      actorUserId,
      action: 'condominium.delete',
      entityType: 'Condominium',
      entityId: condominium.id,
      beforeJson,
      reason: `Condomínio "${condominium.name}" excluído.`,
    },
    transaction
  );

  return { id };
}

module.exports = {
  createCondominium,
  listCondominiums,
  getCondominium,
  updateCondominium,
  deleteCondominium,
  STATUSES,
};
