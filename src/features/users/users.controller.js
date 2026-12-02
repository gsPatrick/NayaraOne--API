'use strict';

const AppError = require('../../utils/AppError');
const catchAsync = require('../../utils/catchAsync');
const { success } = require('../../utils/httpResponse');
const usersService = require('./users.service');
const avatarService = require('./avatar.service');
const profileService = require('./profile.service');
const { UserMembership } = require('../../models');

const create = catchAsync(async (req, res) => {
  const user = await usersService.createUser(req.body, req.auth.userId, {
    groupId: req.auth.groupId,
    companyId: req.auth.companyId,
  });
  return success(res, { statusCode: 201, data: user });
});

// users:read é concedido a perfis operacionais só para resolver nomes (custodiante, responsável,
// autor). E-mail e demais dados de cadastro ficam restritos a quem administra usuários
// (users:update): o aprovador de Compras via a lista inteira de usuários com e-mail no Painel
// (auditoria Marco 7 "final2", 18/10/2026).
function canSeeUserDetails(req) {
  return (req.auth?.permissions || []).includes('users:update') || req.auth?.userId === req.params?.id;
}

function toPublicUser(user) {
  const plain = typeof user?.toJSON === 'function' ? user.toJSON() : user;
  return { id: plain.id, name: plain.name, status: plain.status, avatarUrl: plain.avatarUrl ?? null, onboardingPending: plain.onboardingCompletedAt == null, preferences: plain.preferences || {} };
}

// Avatar: o próprio usuário (self) ou quem administra usuários (users:update) pode alterar.
function canManageAvatar(req) {
  return req.auth?.userId === req.params?.id || (req.auth?.permissions || []).includes('users:update');
}

const list = catchAsync(async (req, res) => {
  const users = await usersService.listUsers({ status: req.query.status });
  if (canSeeUserDetails(req)) return success(res, { data: users });
  // core.users é global (identidade, sem RLS): para quem não administra usuários, a lista se
  // limita a quem tem vínculo com a empresa da sessão — é o universo de responsáveis possíveis.
  const memberships = await req.withTenantTransaction((transaction) => UserMembership.findAll({
    where: { companyId: req.auth.companyId },
    attributes: ['userId'],
    transaction,
  }));
  const companyUserIds = new Set(memberships.map((m) => m.userId));
  return success(res, { data: users.filter((u) => companyUserIds.has(u.id)).map(toPublicUser) });
});

const getOne = catchAsync(async (req, res) => {
  const user = await usersService.getUserSafe(req.params.id);
  return success(res, { data: canSeeUserDetails(req) ? user : toPublicUser(user) });
});

const update = catchAsync(async (req, res) => {
  if (req.body && req.body.status !== undefined && String(req.body.status).toUpperCase() !== 'ACTIVE') {
    throw AppError.unprocessable('Para desativar o usuário use a ação Desativar, que mostra o impacto e pede confirmação.', 'GOV_CONFIRMATION_ROUTE_REQUIRED');
  }
  const user = await usersService.updateUser(req.params.id, req.body, req.auth.userId, {
    groupId: req.auth.groupId,
    companyId: req.auth.companyId,
  });
  return success(res, { data: user });
});

// M9-D852 linha 6: PATCH /users/:id/deactivate (a confirmação com impacto e o MFA já passaram na rota).
const deactivate = catchAsync(async (req, res) => {
  // INACTIVE (desativar) ou SUSPENDED (bloquear acesso, tela de Atividades); sem corpo vale INACTIVE.
  const status = req.body && req.body.status === 'SUSPENDED' ? 'SUSPENDED' : 'INACTIVE';
  const user = await usersService.updateUser(req.params.id, { status }, req.auth.userId, { groupId: req.auth.groupId, companyId: req.auth.companyId });
  return success(res, { data: user });
});

const remove = catchAsync(async (req, res) => {
  const result = await usersService.deleteUser(req.params.id, req.auth.userId, {
    groupId: req.auth.groupId,
    companyId: req.auth.companyId,
  });
  return success(res, { data: result });
});

const setPassword = catchAsync(async (req, res) => {
  const user = await usersService.setUserPassword(req.params.id, req.body.password, req.auth.userId, {
    groupId: req.auth.groupId,
    companyId: req.auth.companyId,
  });
  return success(res, { data: user });
});

// Onboarding de primeiro acesso: só a PRÓPRIA conta (self-only). O service recusa se o
// onboarding já estiver concluído (ONBOARDING_ALREADY_COMPLETED/409) — assim este endpoint não
// vira um atalho de troca de senha sem a senha antiga depois do primeiro acesso.
const completeOnboarding = catchAsync(async (req, res) => {
  if (req.auth?.userId !== req.params.id) {
    throw AppError.forbidden('Você só pode concluir o onboarding da sua própria conta.', 'ONBOARDING_FORBIDDEN');
  }
  const user = await usersService.completeOnboarding(
    req.params.id,
    { password: req.body?.password, name: req.body?.name, preferences: req.body?.preferences },
    req.auth.userId,
    { groupId: req.auth.groupId, companyId: req.auth.companyId }
  );
  return success(res, { data: user });
});

// PATCH /users/:id/preferences — o usuário atualiza as próprias preferências de interface (tema).
// Self-only: ninguém muda a preferência pessoal de outro. Sem permissão/MFA (não é dado sensível).
const updatePreferences = catchAsync(async (req, res) => {
  if (req.auth?.userId !== req.params.id) {
    throw AppError.forbidden('Você só pode alterar as preferências da sua própria conta.', 'PREFERENCES_FORBIDDEN');
  }
  const user = await usersService.updatePreferences(req.params.id, req.body?.preferences, req.auth.userId);
  return success(res, { data: user });
});

const setAvatar = catchAsync(async (req, res) => {
  if (!canManageAvatar(req)) {
    throw AppError.forbidden('Você não tem permissão para alterar o avatar deste usuário.', 'AVATAR_FORBIDDEN');
  }
  const data = await avatarService.setAvatar(req.params.id, req.body?.imageDataUrl);
  return success(res, { data });
});

const removeAvatar = catchAsync(async (req, res) => {
  if (!canManageAvatar(req)) {
    throw AppError.forbidden('Você não tem permissão para alterar o avatar deste usuário.', 'AVATAR_FORBIDDEN');
  }
  const data = await avatarService.deleteAvatar(req.params.id);
  return success(res, { data });
});

// Perfil: qualquer usuário autenticado do tenant pode ler (a rota já exige users:read, igual a
// GET /users). Roda no contexto de tenant (RLS) para resolver papéis/permissões e empresa.
const getProfile = catchAsync(async (req, res) => {
  const data = await req.withTenantTransaction((transaction) =>
    profileService.getProfile(req.params.id, { companyId: req.auth.companyId }, transaction)
  );
  return success(res, { data });
});

module.exports = { create, list, getOne, update, deactivate, remove, setPassword, completeOnboarding, updatePreferences, setAvatar, removeAvatar, getProfile };
