'use strict';

const bcrypt = require('bcryptjs');
const { User, Session, sequelize } = require('../../models');
const AppError = require('../../utils/AppError');
const { registrarAuditoria } = require('../../engines/audit/auditLog.service');

/**
 * revokeAllSessionsForUser — TEC-12 (homologação 10/09/2026): suspender ou excluir um usuário
 * não invalidava as sessões (refresh tokens) já emitidas — o usuário desligado continuava
 * conseguindo renovar o access token por até 7 dias (JWT_REFRESH_TTL) depois de "desligado".
 * Chamado sempre que o status deixa de ser ACTIVE ou o usuário é excluído — "break-glass"
 * (revogação de emergência) usa o mesmo caminho.
 *
 * FIX (14/09/2026, achado ao trocar o usuário de banco de superusuário para privilégio mínimo
 * — TEC-03/04): "core"."sessions" tem RLS por tenant. O `Session.update` original rodava sem
 * nenhum `SET LOCAL app.company_id`, então sob RLS real (sem bypass) o UPDATE combinava com
 * ZERO linhas silenciosamente — nenhum erro, nenhuma sessão revogada de verdade. TEC-12 nunca
 * funcionou em RLS real, só parecia funcionar porque a conexão era superusuário. Corrigido:
 * exige groupId/companyId do chamador (o tenant de quem está suspendendo/excluindo) e abre uma
 * transação curta com `SET LOCAL` antes do UPDATE.
 *
 * RESSALVA HONESTA: isso revoga sessões dentro do tenant do ator (groupId/companyId
 * informados). Se o usuário tiver sessões ativas em OUTRA empresa (múltiplos vínculos), essas
 * não são revogadas por esta chamada — não há como enxergar/revogar linhas de outro tenant sob
 * RLS real sem reintroduzir um bypass, o que anularia o propósito do TEC-03/04. Não encontrei
 * nenhum caso de teste ou uso real de usuário com sessão simultânea em múltiplas empresas nesta
 * base de código, mas é uma limitação real a documentar, não a esconder.
 */
async function revokeAllSessionsForUser(userId, { groupId, companyId } = {}) {
  if (!groupId || !companyId) {
    throw AppError.badRequest(
      'revokeAllSessionsForUser exige groupId e companyId do tenant do ator (RLS real não permite revogar sessão fora de um contexto de tenant).',
      'USER_REVOKE_SESSIONS_TENANT_CONTEXT_MISSING'
    );
  }
  return sequelize.transaction(async (transaction) => {
    await sequelize.query('SET LOCAL app.group_id = :groupId', { replacements: { groupId }, transaction });
    await sequelize.query('SET LOCAL app.company_id = :companyId', { replacements: { companyId }, transaction });
    const [count] = await Session.update(
      { revokedAt: new Date() },
      { where: { userId, revokedAt: null }, transaction }
    );
    return count;
  });
}

const BCRYPT_ROUNDS = 12;

/**
 * "core"."users" é identidade global (sem RLS — um usuário pode ter memberships em múltiplas
 * empresas). password_hash nunca é serializado na resposta HTTP — ver `toSafeJson`.
 */
// Preferências aceitas no onboarding e em PATCH /users/:id/preferences. Lista-branca: só tema,
// e só valores conhecidos — qualquer outra chave/valor é ignorado (não confia no corpo da request).
const ALLOWED_THEMES = ['default', 'escuro', 'onyx'];
function sanitizePreferences(input) {
  if (!input || typeof input !== 'object') return null;
  const out = {};
  if (typeof input.theme === 'string' && ALLOWED_THEMES.includes(input.theme)) {
    out.theme = input.theme;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function toSafeJson(user) {
  const json = user.toJSON();
  delete json.passwordHash;
  json.preferences = json.preferences || {};
  // onboardingPending: derivado de onboarding_completed_at (NULL = primeiro acesso pendente).
  // Campo de leitura para o front decidir se roteia o usuário para a tela de onboarding.
  json.onboardingPending = json.onboardingCompletedAt == null;
  return json;
}

// "core"."users" é global (sem groupId/companyId próprio — sem RLS), então a entrada de
// auditoria de ações sobre usuário é atribuída ao contexto de tenant de QUEM fez a ação
// (actorContext.groupId/companyId, vindo de req.auth de quem está logado como admin), não do
// usuário-alvo em si. Sem esse contexto (ex.: chamada de um script sem JWT), a auditoria é
// simplesmente pulada — nunca derruba a operação de negócio por falha de log.
async function createUser(payload, actorUserId, actorContext = {}) {
  const { name, email, password, status } = payload;
  if (!name || !email || !password) {
    throw AppError.badRequest('Os campos "name", "email" e "password" são obrigatórios.', 'USER_VALIDATION');
  }
  if (password.length < 8) {
    throw AppError.badRequest('A senha deve ter ao menos 8 caracteres.', 'USER_WEAK_PASSWORD');
  }

  const existing = await User.findOne({ where: { email: email.toLowerCase().trim() } });
  if (existing) {
    throw AppError.conflict('Já existe um usuário com este e-mail.', 'USER_EMAIL_TAKEN');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  // mfaEnabled/mfaMethod NUNCA vêm do payload de criação/edição — achado real (14/10/2026):
  // um usuário ficou com mfa_enabled=true em homologação sem nenhum MfaCredential confirmado
  // (tabela core.mfa_credentials vazia pra ele), porque esses campos aceitavam qualquer valor
  // vindo de fora aqui. O único jeito legítimo de mfaEnabled virar true é confirmMfa() (código
  // TOTP validado de verdade); de voltar a false é disableMfa() (idem). Mesmo padrão de bug já
  // corrigido antes pra "password" neste arquivo.
  const user = await User.create({
    name,
    email: email.toLowerCase().trim(),
    passwordHash,
    mfaEnabled: false,
    mfaMethod: null,
    status: status || 'ACTIVE',
    createdBy: actorUserId || null,
    updatedBy: actorUserId || null,
  });

  if (actorContext.groupId && actorContext.companyId) {
    await registrarAuditoria({
      groupId: actorContext.groupId,
      companyId: actorContext.companyId,
      actorUserId,
      action: 'user.create',
      entityType: 'User',
      entityId: user.id,
      afterJson: toSafeJson(user),
      reason: `Usuário "${user.name}" (${user.email}) criado.`,
    });
  }

  return toSafeJson(user);
}

// FIX (reportado pela cliente 18/09/2026): seletores de responsável/vendedor no front
// (processos jurídicos, CRM) buscavam TODOS os usuários sem filtro — usuário suspenso (ou de
// QA) podia ser pré-selecionado como padrão. Adiciona suporte a filtro por status, pra telas
// operacionais poderem pedir só ACTIVE.
async function listUsers(filters = {}) {
  const where = {};
  if (filters.status) where.status = String(filters.status).toUpperCase();
  const users = await User.findAll({ where, order: [['created_at', 'DESC']] });
  return users.map(toSafeJson);
}

async function getUser(id) {
  const user = await User.findByPk(id);
  if (!user) throw AppError.notFound('Usuário não encontrado.', 'USER_NOT_FOUND');
  return user;
}

async function getUserSafe(id) {
  return toSafeJson(await getUser(id));
}

async function updateUser(id, payload, actorUserId, actorContext = {}) {
  const user = await getUser(id);
  const beforeJson = toSafeJson(user);
  const { name, status } = payload;
  const statusChanged = status !== undefined && status !== user.status;
  if (name !== undefined) user.name = name;
  if (status !== undefined) user.status = status;
  // mfaEnabled/mfaMethod não são aceitos aqui — ver nota em createUser.
  user.updatedBy = actorUserId || null;
  await user.save();

  let revokedSessions = 0;
  if (statusChanged && status !== 'ACTIVE' && actorContext.groupId && actorContext.companyId) {
    revokedSessions = await revokeAllSessionsForUser(user.id, actorContext);
    // M9-D804: quem deixa de estar ativo perde as designações de owner/steward de dados e o administrador é avisado.
    await require('../core-governance/data-quality/stewardship.lifecycle').closeAssignmentsOfUserInGroup(actorContext.groupId, user.id, `usuário passou a ${status}`);
  }

  if (actorContext.groupId && actorContext.companyId) {
    await registrarAuditoria({
      groupId: actorContext.groupId,
      companyId: actorContext.companyId,
      actorUserId,
      action: statusChanged ? 'user.status_change' : 'user.update',
      entityType: 'User',
      entityId: user.id,
      beforeJson,
      afterJson: toSafeJson(user),
      reason: statusChanged
        ? `Status do usuário "${user.name}" alterado para "${status}".` +
          (revokedSessions > 0 ? ` ${revokedSessions} sessão(ões) ativa(s) revogada(s) imediatamente.` : '')
        : `Usuário "${user.name}" atualizado.`,
    });
  }

  return toSafeJson(user);
}

async function deleteUser(id, actorUserId, actorContext = {}) {
  const user = await getUser(id);
  const beforeJson = toSafeJson(user);
  user.deletedBy = actorUserId || null;
  await user.save();
  await user.destroy();
  const revokedSessions =
    actorContext.groupId && actorContext.companyId ? await revokeAllSessionsForUser(id, actorContext) : 0;

  if (actorContext.groupId && actorContext.companyId) {
    await registrarAuditoria({
      groupId: actorContext.groupId,
      companyId: actorContext.companyId,
      actorUserId,
      action: 'user.delete',
      entityType: 'User',
      entityId: id,
      beforeJson,
      reason: `Usuário "${user.name}" (${user.email}) excluído.` +
        (revokedSessions > 0 ? ` ${revokedSessions} sessão(ões) ativa(s) revogada(s) imediatamente.` : ''),
    });
  }

  return { id };
}

/**
 * setUserPassword — define/reseta a senha de outro usuário. Ação sensível (equivalente em
 * risco a conceder um papel — ambas dão acesso efetivo à conta): a rota exige `requireRecentMfa`
 * (ver users.routes.js), igual a `POST /memberships`. Antes desta função, o único jeito de um
 * usuário novo conseguir logar era definir a própria senha via algum fluxo de convite — que não
 * existe neste marco — deixando qualquer usuário criado pelo admin sem forma de acessar o
 * sistema. Revoga todas as sessões ativas do usuário-alvo (senha trocada invalida sessões
 * antigas, mesmo padrão de `updateUser` ao suspender).
 */
async function setUserPassword(id, password, actorUserId, actorContext = {}) {
  if (!password || password.length < 8) {
    throw AppError.badRequest('A senha deve ter ao menos 8 caracteres.', 'USER_WEAK_PASSWORD');
  }
  const user = await getUser(id);
  user.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  user.updatedBy = actorUserId || null;
  await user.save();

  const revokedSessions =
    actorContext.groupId && actorContext.companyId ? await revokeAllSessionsForUser(id, actorContext) : 0;

  if (actorContext.groupId && actorContext.companyId) {
    await registrarAuditoria({
      groupId: actorContext.groupId,
      companyId: actorContext.companyId,
      actorUserId,
      action: 'user.set_password',
      entityType: 'User',
      entityId: user.id,
      reason: `Senha do usuário "${user.name}" (${user.email}) definida/redefinida por um administrador.` +
        (revokedSessions > 0 ? ` ${revokedSessions} sessão(ões) ativa(s) revogada(s) imediatamente.` : ''),
    });
  }

  return toSafeJson(user);
}

/**
 * completeOnboarding — primeiro acesso do usuário criado por um administrador. Ação de
 * SELF-SERVICE sem senha antiga: por isso só é permitida UMA vez, enquanto o onboarding está
 * pendente (onboarding_completed_at IS NULL). A autorização self-only (req.auth.userId === :id)
 * e o estado pendente são conferidos no controller/aqui; definir senha sem a senha antiga só é
 * seguro no primeiro acesso — depois disso o caminho é /users/:id/set-password (com MFA) ou o
 * fluxo de "esqueci a senha". Hash de senha igual ao de createUser/setUserPassword (bcrypt).
 */
async function completeOnboarding(id, { password, name, preferences } = {}, actorUserId, actorContext = {}) {
  if (!password || password.length < 8) {
    throw AppError.badRequest('A senha deve ter ao menos 8 caracteres.', 'USER_WEAK_PASSWORD');
  }
  const user = await getUser(id);
  if (user.onboardingCompletedAt != null) {
    throw AppError.conflict(
      'O onboarding deste usuário já foi concluído.',
      'ONBOARDING_ALREADY_COMPLETED'
    );
  }

  user.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  if (typeof name === 'string' && name.trim().length > 0) {
    user.name = name.trim();
  }
  const prefs = sanitizePreferences(preferences);
  if (prefs) {
    user.preferences = { ...(user.preferences || {}), ...prefs };
  }
  user.onboardingCompletedAt = new Date();
  user.updatedBy = actorUserId || null;
  await user.save();

  if (actorContext.groupId && actorContext.companyId) {
    await registrarAuditoria({
      groupId: actorContext.groupId,
      companyId: actorContext.companyId,
      actorUserId,
      action: 'user.onboarding_complete',
      entityType: 'User',
      entityId: user.id,
      reason: `Usuário "${user.name}" (${user.email}) concluiu o onboarding de primeiro acesso (senha e perfil definidos).`,
    });
  }

  return toSafeJson(user);
}

/**
 * updatePreferences — atualiza as preferências pessoais de interface do usuário (ex.: tema).
 * Self-service, sem senha/MFA: é preferência de navegação, não dado sensível. A autorização
 * self-only é conferida no controller. Faz merge (não apaga chaves não enviadas) e só aceita
 * chaves/valores da lista-branca (sanitizePreferences).
 */
async function updatePreferences(id, preferences, actorUserId) {
  const prefs = sanitizePreferences(preferences);
  if (!prefs) {
    throw AppError.badRequest('Nenhuma preferência válida foi informada.', 'USER_PREFERENCES_INVALID');
  }
  const user = await getUser(id);
  user.preferences = { ...(user.preferences || {}), ...prefs };
  user.updatedBy = actorUserId || null;
  await user.save();
  return toSafeJson(user);
}

module.exports = {
  createUser,
  listUsers,
  getUser,
  getUserSafe,
  updateUser,
  setUserPassword,
  completeOnboarding,
  updatePreferences,
  deleteUser,
  revokeAllSessionsForUser,
  toSafeJson,
};
