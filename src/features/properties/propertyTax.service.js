'use strict';

const { PropertyTax, Property } = require('../../models');
const AppError = require('../../utils/AppError');
const { registrarAuditoria } = require('../../engines/audit/auditLog.service');

// IPTU do imóvel (1:1). GET retorna o registro (ou null, imóvel sem IPTU cadastrado) e
// o upsert (PUT) cria na primeira vez e atualiza nas seguintes, dentro da transação de tenant.
// Multiempresa: a tabela tem RLS; group_id/company_id saem do próprio imóvel (como em propertyOffers).

const REGISTRATION_MAX = 120;

async function assertPropertyExists(propertyId, transaction) {
  const property = await Property.findByPk(propertyId, { transaction });
  if (!property) throw AppError.notFound('Imóvel não encontrado.', 'PROPERTY_NOT_FOUND');
  return property;
}

// Número opcional (valor/percentual): aceita número ou texto com número; rejeita o que não for numérico.
function toDecimal(value, field) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw AppError.badRequest(`O campo "${field}" deve ser um número.`, 'PROPERTY_TAX_VALIDATION');
  }
  return parsed;
}

function toInteger(value, field) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw AppError.badRequest(`O campo "${field}" deve ser um inteiro não negativo.`, 'PROPERTY_TAX_VALIDATION');
  }
  return parsed;
}

function toText(value, field, max) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const text = String(value).trim();
  if (max && text.length > max) {
    throw AppError.badRequest(`O campo "${field}" deve ter até ${max} caracteres.`, 'PROPERTY_TAX_VALIDATION');
  }
  return text;
}

function normalize(payload) {
  return {
    registrationNumber: toText(payload.registrationNumber, 'registrationNumber', REGISTRATION_MAX),
    description: toText(payload.description, 'description'),
    installmentValue: toDecimal(payload.installmentValue, 'installmentValue'),
    annualValue: toDecimal(payload.annualValue, 'annualValue'),
    installments: toInteger(payload.installments, 'installments'),
    percentage: toDecimal(payload.percentage, 'percentage'),
    observation: toText(payload.observation, 'observation'),
  };
}

async function getPropertyTax(propertyId, transaction) {
  await assertPropertyExists(propertyId, transaction);
  return PropertyTax.findOne({ where: { propertyId }, transaction });
}

/**
 * upsertPropertyTax — cria o IPTU na primeira vez e atualiza nas seguintes (1:1 com o imóvel).
 * Usa SELECT ... FOR UPDATE no registro existente para fechar corrida de duas atualizações
 * simultâneas (mesmo padrão FOR UPDATE do resto do módulo de imóveis).
 */
async function upsertPropertyTax(propertyId, payload, actorUserId, transaction) {
  const property = await assertPropertyExists(propertyId, transaction);
  const fields = normalize(payload);

  const existing = await PropertyTax.findOne({
    where: { propertyId },
    lock: transaction.LOCK.UPDATE,
    transaction,
  });

  if (!existing) {
    const created = await PropertyTax.create(
      {
        groupId: property.groupId,
        companyId: property.companyId,
        propertyId,
        ...fields,
        createdBy: actorUserId || null,
        updatedBy: actorUserId || null,
      },
      { transaction }
    );
    await registrarAuditoria(
      {
        groupId: property.groupId,
        companyId: property.companyId,
        actorUserId,
        action: 'property_tax.create',
        entityType: 'PropertyTax',
        entityId: created.id,
        afterJson: created.toJSON(),
        reason: `IPTU cadastrado para o imóvel "${property.title}".`,
      },
      transaction
    );
    return created;
  }

  const beforeJson = existing.toJSON();
  Object.assign(existing, fields);
  existing.updatedBy = actorUserId || null;
  await existing.save({ transaction });
  await registrarAuditoria(
    {
      groupId: property.groupId,
      companyId: property.companyId,
      actorUserId,
      action: 'property_tax.update',
      entityType: 'PropertyTax',
      entityId: existing.id,
      beforeJson,
      afterJson: existing.toJSON(),
      reason: `IPTU do imóvel "${property.title}" atualizado.`,
    },
    transaction
  );
  return existing;
}

module.exports = { getPropertyTax, upsertPropertyTax };
