'use strict';

const { Op } = require('sequelize');
const { AuditLog, User, Property, Person, Company } = require('../../models');
const { buildActivity } = require('./activityMapper');

// Resolvedores de NOME por entityType (só os que têm nome legível; o resto cai no rótulo do tipo).
const NAME_RESOLVERS = {
  User: { model: User, field: 'name' },
  Property: { model: Property, field: 'title' },
  Person: { model: Person, field: 'legalName' },
  Company: { model: Company, field: 'name' },
};

async function resolveNamesByType(entityType, ids, transaction) {
  const resolver = NAME_RESOLVERS[entityType];
  if (!resolver || ids.length === 0) return new Map();
  const rows = await resolver.model.findAll({
    where: { id: { [Op.in]: ids } },
    attributes: ['id', resolver.field],
    transaction,
  });
  const map = new Map();
  for (const r of rows) map.set(r.id, r.get(resolver.field) || null);
  return map;
}

// Avatar do ator (id -> avatar_url) em lote. core.users é global (sem RLS próprio).
async function resolveActorAvatars(ids, transaction) {
  if (ids.length === 0) return new Map();
  const rows = await User.findAll({
    where: { id: { [Op.in]: ids } },
    attributes: ['id', 'avatarUrl'],
    transaction,
  });
  const map = new Map();
  for (const r of rows) map.set(r.id, r.get('avatarUrl') || null);
  return map;
}

/**
 * Lista a ATIVIDADE RECENTE já enriquecida (nome de quem fez, ação clara, nome da entidade,
 * categoria p/ cor, ícone, detalhe). Roda dentro da transação com contexto de tenant (RLS).
 */
// No feed do painel mostramos só ATIVIDADE DE NEGÓCIO: CRUD/login + domínios de negócio,
// escondendo eventos técnicos/sistema (ai, migration, governance, integrações internas) e leituras.
const BUSINESS_ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'STATUS_CHANGE'];
const BUSINESS_DOMAINS = ['crm', 'billing', 'finance', 'legal', 'contracts', 'people', 'properties', 'procurement', 'marketing', 'correspondent', 'inventory', 'condominium'];
const NOISE_PATTERNS = ['%.view', '%.read', '%.list'];

// Visualização de dado sensível (DLP): o rastro grava UMA linha por recurso (LGPD), então abrir uma lista
// gera uma rajada. Na EXIBIÇÃO, colapsamos as visualizações seguidas do mesmo usuário em uma linha só com a
// contagem (não apaga nada do audit_log; é só agrupamento de leitura). M45-RECONF DLP: "exibir uma vez".
const DLP_VIEW_ACTIONS = new Set(['governance.dlp.view', 'governance.dlp.view.blocked']);

function collapseDlpViews(rows) {
  const out = [];
  for (const row of rows) {
    const prev = out[out.length - 1];
    const isDlp = DLP_VIEW_ACTIONS.has(row.action);
    if (isDlp && prev && prev.action === row.action && prev.userId === row.userId && prev._dlpCount) {
      prev._dlpCount += 1; // mesma rajada do mesmo usuário: só conta, mantém a linha mais recente (prev)
      continue;
    }
    if (isDlp) {
      const clone = row.get ? row.get({ plain: true }) : { ...row };
      clone._dlpCount = 1;
      out.push(clone);
      continue;
    }
    out.push(row);
  }
  return out;
}

async function listActivityFeed(transaction, { limit = 30, filters = {}, meaningful = true } = {}) {
  const where = {};
  if (filters.userId) where.userId = filters.userId;
  if (filters.entityType) where.entityType = filters.entityType;
  if (filters.action) where.action = filters.action;
  if (filters.entityId) where.entityId = filters.entityId;
  if (filters.dateFrom || filters.dateTo) {
    where.occurredAt = {};
    if (filters.dateFrom) where.occurredAt[Op.gte] = new Date(filters.dateFrom);
    if (filters.dateTo) where.occurredAt[Op.lte] = new Date(filters.dateTo);
  }
  // No painel, só atividade HUMANA de negócio (evento automático do sistema não entra).
  if (meaningful && !filters.userId) {
    where.userId = { [Op.ne]: null };
  }
  if (meaningful && !filters.action) {
    where[Op.and] = [
      {
        [Op.or]: [
          { action: { [Op.in]: BUSINESS_ACTIONS } },
          ...BUSINESS_DOMAINS.map((d) => ({ action: { [Op.like]: `${d}.%` } })),
        ],
      },
      ...NOISE_PATTERNS.map((p) => ({ action: { [Op.notLike]: p } })),
    ];
  }

  const rawRows = await AuditLog.findAll({
    where,
    order: [['occurred_at', 'DESC']],
    limit: Math.min(Math.max(Number(limit) || 30, 1), 500),
    transaction,
  });
  const rows = collapseDlpViews(rawRows);

  // Atores (usuários) em lote — nome e avatar
  const userIds = [...new Set(rows.map((r) => r.userId).filter(Boolean))];
  const actorNames = await resolveNamesByType('User', userIds, transaction);
  const actorAvatars = await resolveActorAvatars(userIds, transaction);

  // Entidades por tipo, em lote
  const idsByType = new Map();
  for (const r of rows) {
    if (!r.entityType || !r.entityId || !NAME_RESOLVERS[r.entityType]) continue;
    if (!idsByType.has(r.entityType)) idsByType.set(r.entityType, new Set());
    idsByType.get(r.entityType).add(r.entityId);
  }
  const namesByType = new Map();
  for (const [type, idSet] of idsByType.entries()) {
    namesByType.set(type, await resolveNamesByType(type, [...idSet], transaction));
  }

  return rows.map((row) => {
    const actorName = row.userId ? actorNames.get(row.userId) : null;
    const activity = buildActivity(row, {
      actorName,
      actorAvatarUrl: row.userId ? actorAvatars.get(row.userId) || null : null,
      entityName:
        row.entityType && row.entityId && namesByType.has(row.entityType)
          ? namesByType.get(row.entityType).get(row.entityId) || null
          : null,
    });
    // Rajada de visualizações de dado sensível agrupada em uma linha (o audit_log segue completo).
    if (row._dlpCount && row._dlpCount > 1) {
      const nome = actorName || 'Alguém';
      activity.title = `${nome} visualizou ${row._dlpCount} dados sensíveis`;
      activity.detail = `${row._dlpCount} visualizações de dados sensíveis agrupadas (registro completo no log de auditoria).`;
      activity.aggregatedCount = row._dlpCount;
    }
    return activity;
  });
}

module.exports = { listActivityFeed };
