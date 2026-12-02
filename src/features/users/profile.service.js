'use strict';

const { Company } = require('../../models');
const { getUser } = require('./users.service');
const { getEffectiveAccess } = require('../memberships/effectivePermissions.service');

/**
 * Monta o perfil do usuário para o cabeçalho/tela de conta. Reusa a resolução de
 * papéis/permissões efetivos do login (getEffectiveAccess) no contexto de tenant da sessão.
 * `lastLoginAt` vem da própria coluna core.users.last_login_at (preenchida no login).
 * Roda dentro da transação com contexto de tenant (RLS) aberta pelo controller.
 */
async function getProfile(userId, { companyId }, transaction) {
  const user = await getUser(userId);

  const access = await getEffectiveAccess(userId, companyId, transaction);

  let company = null;
  if (companyId) {
    const row = await Company.findByPk(companyId, { attributes: ['id', 'name'], transaction });
    if (row) company = { id: row.id, name: row.name };
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    status: user.status,
    createdAt: user.createdAt || null,
    lastLoginAt: user.lastLoginAt || null,
    avatarUrl: user.avatarUrl || null,
    onboardingPending: user.onboardingCompletedAt == null,
    preferences: user.preferences || {},
    roles: access.roles.map((r) => ({ name: r.name })),
    permissions: access.permissions,
    company,
  };
}

module.exports = { getProfile };
