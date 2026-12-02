'use strict';

const { ContractTax } = require('../../../models');
const AppError = require('../../../utils/AppError');
const { registrarAuditoria } = require('../../../engines/audit/auditLog.service');
const { getContract } = require('../contracts/application/contract.service');

const ERR = 'LEGAL_CONTRACT_IPTU_VALIDATION';

// Campos de negócio que o upsert aceita (espelham o legado contract_iptu).
const STRING_FIELDS = ['registrationNumber', 'description', 'paymentType', 'monthYear', 'observation'];
const DECIMAL_FIELDS = ['iptuValue', 'annualValue'];
const INTEGER_FIELDS = ['installments', 'remainingInstallments'];

function assertNonNegativeDecimal(field, value) {
  if (value === undefined || value === null || value === '') return;
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw AppError.badRequest(`"${field}" deve ser um número não negativo.`, ERR);
  }
}

function assertNonNegativeInteger(field, value) {
  if (value === undefined || value === null || value === '') return;
  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric < 0) {
    throw AppError.badRequest(`"${field}" deve ser um inteiro não negativo.`, ERR);
  }
}

function assertValidDate(field, value) {
  if (value === undefined || value === null || value === '') return;
  if ((typeof value !== 'string' && !(value instanceof Date)) || Number.isNaN(new Date(value).getTime())) {
    throw AppError.badRequest(`"${field}" deve ser uma data válida.`, ERR);
  }
}

function normalizeString(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

function normalizeNullableNumber(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  return value;
}

function normalizeBoolean(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  return Boolean(value);
}

/**
 * buildFields — valida e normaliza o payload do IPTU para colunas do model. Só os campos
 * presentes no payload são retornados (permite update parcial no upsert).
 */
function buildFields(payload) {
  const fields = {};
  for (const f of STRING_FIELDS) {
    if (payload[f] !== undefined) fields[f] = normalizeString(payload[f]);
  }
  for (const f of DECIMAL_FIELDS) {
    if (payload[f] !== undefined) {
      assertNonNegativeDecimal(f, payload[f]);
      fields[f] = normalizeNullableNumber(payload[f]);
    }
  }
  for (const f of INTEGER_FIELDS) {
    if (payload[f] !== undefined) {
      assertNonNegativeInteger(f, payload[f]);
      fields[f] = normalizeNullableNumber(payload[f]);
    }
  }
  if (payload.exemptionUntil !== undefined) {
    assertValidDate('exemptionUntil', payload.exemptionUntil);
    fields.exemptionUntil = payload.exemptionUntil === '' ? null : payload.exemptionUntil;
  }
  if (payload.carriesToNextYear !== undefined) {
    fields.carriesToNextYear = normalizeBoolean(payload.carriesToNextYear);
  }
  return fields;
}

/**
 * getContractIptu — IPTU do contrato (1:1). Retorna null quando o contrato ainda não tem
 * registro de IPTU (a seção no front mostra o formulário vazio nesse caso).
 */
async function getContractIptu(contractId, transaction) {
  await getContract(contractId, transaction); // valida existência + tenant (RLS)
  return ContractTax.findOne({ where: { contractId }, transaction });
}

/**
 * saveContractIptu — upsert do IPTU do contrato. Cria o registro na primeira gravação e
 * atualiza em diante (um por contrato). Dentro da transação com contexto de tenant (RLS).
 */
async function saveContractIptu(contractId, payload, actorUserId, transaction) {
  const contract = await getContract(contractId, transaction);
  const fields = buildFields(payload || {});

  const existing = await ContractTax.findOne({ where: { contractId }, transaction });

  if (!existing) {
    const created = await ContractTax.create(
      {
        groupId: contract.groupId,
        companyId: contract.companyId,
        contractId: contract.id,
        ...fields,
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
        action: 'legal.contract_iptu.create',
        entityType: 'ContractTax',
        entityId: created.id,
        afterJson: created.toJSON(),
        reason: `IPTU cadastrado para o contrato ${contract.id}.`,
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
      groupId: contract.groupId,
      companyId: contract.companyId,
      actorUserId,
      action: 'legal.contract_iptu.update',
      entityType: 'ContractTax',
      entityId: existing.id,
      beforeJson,
      afterJson: existing.toJSON(),
      reason: `IPTU do contrato ${contract.id} atualizado.`,
    },
    transaction
  );
  return existing;
}

module.exports = { getContractIptu, saveContractIptu };
