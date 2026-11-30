'use strict';

/**
 * Leitura paginada e agregada de lançamentos financeiros (Guia M4 §2). Extraído de financial-entry.service.js para manter
 * cada arquivo com uma responsabilidade e abaixo de 400 linhas (guard:file-size): aqui só a LISTA (com busca/paginação
 * retrocompatível) e o RESUMO para os cartões, sem baixar os ~20 mil lançamentos. A escrita (criar/editar/cancelar) fica no
 * serviço principal; o acesso a dados em infrastructure/repositories/financial-entry.repository.js.
 */
const { Op } = require('sequelize');
const entries = require('../../infrastructure/repositories/financial-entry.repository');

function parseEntryPageParams(filters = {}) {
  const limit = Number.parseInt(filters.limit, 10);
  if (!Number.isFinite(limit) || limit <= 0) return null;
  const safeLimit = Math.min(limit, 200);
  const page = Math.max(1, Number.parseInt(filters.page, 10) || 1);
  const offset = Number.isFinite(Number.parseInt(filters.offset, 10))
    ? Math.max(0, Number.parseInt(filters.offset, 10))
    : (page - 1) * safeLimit;
  return { limit: safeLimit, offset, page };
}

async function listFinancialEntries(transaction, filters = {}) {
  const where = {};
  if (filters.status) where.status = String(filters.status).toUpperCase();
  if (filters.nature) where.nature = String(filters.nature).toUpperCase();
  if (filters.bankAccountId) where.bankAccountId = filters.bankAccountId;
  if (filters.costCenterId) where.costCenterId = filters.costCenterId;
  if (filters.chartOfAccountId) where.chartOfAccountId = filters.chartOfAccountId;
  if (filters.isThirdPartyFunds !== undefined && filters.isThirdPartyFunds !== null && filters.isThirdPartyFunds !== '') {
    where.isThirdPartyFunds = filters.isThirdPartyFunds === true || filters.isThirdPartyFunds === 'true';
  }
  if (filters.competenceMonth) where.competenceMonth = String(filters.competenceMonth).trim();
  // Busca no servidor: por descrição do lançamento (case-insensitive), para a lista paginada.
  const term = typeof filters.search === 'string' ? filters.search.trim() : '';
  if (term) where.description = { [Op.iLike]: `%${term}%` };
  // Só vencidas (PENDING com vencimento antes de hoje) — alimenta o cartão "Vencidas" sem baixar tudo.
  if (filters.overdue === true || filters.overdue === 'true') {
    where.status = 'PENDING';
    where.dueAt = { [Op.lt]: new Date(new Date().toISOString().slice(0, 10)) };
  }

  const pageParams = parseEntryPageParams(filters);
  if (!pageParams) return entries.list(where, transaction); // retrocompatível
  const { rows, count } = await entries.list(where, transaction, pageParams);
  return { data: rows, total: count, page: pageParams.page, pageSize: pageParams.limit };
}

// PERF: agregados globais da empresa para os cartões do Financeiro, sem baixar os ~20 mil lançamentos.
async function summarizeFinancialEntries(transaction) {
  return entries.summarize(transaction);
}

module.exports = { parseEntryPageParams, listFinancialEntries, summarizeFinancialEntries };
