'use strict';

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { sequelize, User, Session, UserMembership } = require('../../models');
const AppError = require('../../utils/AppError');
const { signAccessToken, signRefreshToken, verifyRefreshToken } = require('../../utils/jwt');
const { getEffectiveAccess } = require('../memberships/effectivePermissions.service');
const { getSetting } = require('../settings/settings.service');
const { recordLoginFailure } = require('../analytics/tech-signals/record');


/**
 * hasSensitivePermission — critério de "permissão sensível" para o gate de
 * `mfaSetupRequired` no login (ver `login()` abaixo): qualquer permissão que comece com
 * "finance:" ou "legal:", ou o usuário ter o papel ADMIN.
 *
 * DECISÃO DE ENGENHARIA — não especificado no Caderno: o critério exato de "papel/permissão
 * sensível o bastante para exigir MFA" não é definido no documento; usamos o mesmo recorte já
 * citado na tarefa (prefixo "finance:", prefixo "legal:" ou papel ADMIN) — a confirmar/ampliar
 * com o cliente antes de produção (ex.: pode fazer sentido incluir outros domínios sensíveis
 * no futuro).
 */
function hasSensitivePermission({ roles, permissions }) {
  if ((roles || []).some((role) => role === 'ADMIN')) return true;
  return (permissions || []).some((code) => code.startsWith('finance:') || code.startsWith('legal:'));
}

function refreshTokenTtlMs() {
  // Espelha JWT_REFRESH_TTL apenas para calcular expires_at de core.sessions;
  // a validade "de fato" do token continua sendo controlada pelo próprio JWT.
  const ttl = process.env.JWT_REFRESH_TTL || '7d';
  const match = /^(\d+)([smhd])$/.exec(ttl);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const value = Number(match[1]);
  const unitMs = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 }[match[2]];
  return value * unitMs;
}

function hashRefreshToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Resolve o tenant ativo (group_id/company_id) a ser usado no login quando o cliente
 * não informa explicitamente `companyId`: usa o primeiro vínculo ACTIVE do usuário.
 * Fail closed: usuário sem nenhum vínculo ativo não consegue autenticar.
 *
 * Correção de segurança (achado ao provar RLS real sem superuser/BYPASSRLS): esta consulta
 * roda ANTES de existir group_id/company_id resolvido (é o próprio bootstrap do tenant), então
 * não pode depender da policy `tenant_isolation` de "core"."user_memberships" (baseada em
 * app.company_id — sempre NULL aqui). Por isso `transaction` é obrigatório aqui e o chamador
 * (login) já fez `SET LOCAL app.user_id` antes de chamar esta função — a policy
 * `self_membership_lookup` (SELECT apenas, `user_id = current_setting('app.user_id')`)
 * permite ao usuário autenticado enxergar somente os PRÓPRIOS vínculos, nunca os de terceiros.
 */
async function resolveActiveTenant(userId, requestedCompanyId, transaction) {
  const where = { userId, status: 'ACTIVE' };
  if (requestedCompanyId) where.companyId = requestedCompanyId;

  const membership = await UserMembership.findOne({ where, order: [['created_at', 'ASC']], transaction });
  if (!membership) {
    throw AppError.forbidden(
      requestedCompanyId
        ? 'Usuário não possui vínculo ativo com a empresa informada.'
        : 'Usuário não possui nenhum vínculo ativo (group/company). Login bloqueado (fail closed).',
      'NO_ACTIVE_MEMBERSHIP'
    );
  }
  return membership;
}

async function issueTokensForSession({ user, groupId, companyId, transaction, userAgent, ipAddress }) {
  const access = await getEffectiveAccess(user.id, companyId, transaction);

  const rawRefreshToken = crypto.randomUUID() + '.' + crypto.randomBytes(32).toString('hex');
  const refreshToken = signRefreshToken({ sub: user.id, group_id: groupId, company_id: companyId, jti: rawRefreshToken });

  // FIX ADV-12 (homologação 10/09/2026): a sessão precisa existir ANTES do access token ser
  // assinado — o token carrega `session_id` na claim pra que authMiddleware consiga checar, a
  // CADA requisição autenticada, se essa sessão específica já foi revogada (ver
  // src/middlewares/auth.middleware.js). Antes, revogar uma sessão (suspender usuário, logout
  // remoto) só bloqueava a RENOVAÇÃO do token — o access token já emitido continuava
  // funcionando normalmente até expirar sozinho (até 15 minutos), mesmo tendo sido revogado.
  const session = await Session.create(
    {
      userId: user.id,
      groupId,
      companyId,
      refreshTokenHash: hashRefreshToken(rawRefreshToken),
      userAgent: userAgent || null,
      ipAddress: ipAddress || null,
      expiresAt: new Date(Date.now() + refreshTokenTtlMs()),
      createdBy: user.id,
      updatedBy: user.id,
    },
    { transaction }
  );

  const claims = {
    sub: user.id,
    group_id: groupId,
    company_id: companyId,
    session_id: session.id,
    roles: access.roles.map((r) => r.name),
    permissions: access.permissions,
  };

  const accessToken = signAccessToken(claims);

  return { accessToken, refreshToken, session, claims };
}

/**
 * POST /v1/auth/login
 */
async function login({ email, password, companyId }, meta = {}) {
  if (!email || !password) {
    throw AppError.badRequest('E-mail e senha são obrigatórios.', 'AUTH_VALIDATION');
  }

  const user = await User.findOne({ where: { email: email.toLowerCase().trim() } });

  // Mensagem genérica propositalmente — não revela se o e-mail existe (evita user enumeration).
  const invalidCredentials = () =>
    AppError.unauthorized('Credenciais inválidas.', 'INVALID_CREDENTIALS');

  if (!user || user.status !== 'ACTIVE') {
    await recordLoginFailure({ email, ip: meta.ipAddress }); // M9-D628: sinal técnico (só hash), alimenta rm_tech_auth_failures
    throw invalidCredentials();
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    await recordLoginFailure({ email, ip: meta.ipAddress });
    throw invalidCredentials();
  }

  return sequelize.transaction(async (transaction) => {
    // Contexto de tenant progressivo dentro da MESMA transação (ver comentário de
    // resolveActiveTenant acima): primeiro só app.user_id (suficiente para a policy
    // self_membership_lookup encontrar o próprio vínculo), depois app.group_id/app.company_id
    // assim que resolvidos, para que o restante do login (roles/permissions/sessão) já rode
    // sob a policy tenant_isolation normal.
    await sequelize.query('SET LOCAL app.user_id = :userId', { replacements: { userId: user.id }, transaction });

    const membership = await resolveActiveTenant(user.id, companyId, transaction);

    await sequelize.query('SET LOCAL app.group_id = :groupId', {
      replacements: { groupId: membership.groupId },
      transaction,
    });
    await sequelize.query('SET LOCAL app.company_id = :companyId', {
      replacements: { companyId: membership.companyId },
      transaction,
    });

    const { accessToken, refreshToken, session, claims } = await issueTokensForSession({
      user,
      groupId: membership.groupId,
      companyId: membership.companyId,
      transaction,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });

    // M9-D242 (INT-015): com o provedor externo de identidade fora, o login local (identity-local) segue só para quem a política libera. Sem provedor externo, não muda nada.
    await require('../integrations/identity').assertLocalLoginAllowed(
      { groupId: membership.groupId, companyId: membership.companyId, userId: user.id },
      { userId: user.id, roles: claims.roles },
      transaction
    );

    user.lastLoginAt = new Date();
    user.updatedBy = user.id;
    await user.save({ transaction });

    // DECISÃO DE ENGENHARIA — não bloqueia o login: apenas SINALIZA `mfaSetupRequired: true`
    // quando o tenant tem `mfa.required_for_sensitive_roles` habilitado E o usuário tem uma
    // permissão sensível (finance:*/legal:*/ADMIN, ver hasSensitivePermission acima) mas ainda
    // não habilitou MFA. O front decide o que fazer com esse sinal (ex.: forçar tela de setup
    // logo após o login) — o Caderno não pede bloquear o próprio login por isso.
    const requiredForSensitiveRoles = await getSetting(
      'mfa.required_for_sensitive_roles',
      { groupId: membership.groupId, companyId: membership.companyId },
      transaction,
      false
    );
    const mfaSetupRequired = Boolean(
      requiredForSensitiveRoles && !user.mfaEnabled && hasSensitivePermission({ roles: claims.roles, permissions: claims.permissions })
    );

    // M9-D904: o sistema (antigo ou novo) em que este usuário opera é decidido aqui, pela flag do setor (canary da migração).
    const migration = await require('../migration-v2/canary/canary.login').routeForLogin(
      { groupId: membership.groupId, companyId: membership.companyId, userId: user.id }, user.id, transaction
    );

    return {
      accessToken,
      refreshToken,
      sessionId: session.id,
      migration,
      // BUG REAL CORRIGIDO (auditoria E2E ao vivo, Marco 6, Ciclo 6, 2026-10-06): login nunca
      // devolvia mfaEnabled — o front (app/painel/perfil/page.js) só inicializa o badge de
      // segurança a partir deste objeto cacheado no login, nunca refaz fetch depois. Resultado:
      // após qualquer login novo, "MFA não configurado" aparecia mesmo pra quem JÁ tinha MFA
      // habilitado, e clicar em "Configurar" gerava o erro confuso "MFA já está habilitado".
      user: { id: user.id, name: user.name, email: user.email, mfaEnabled: Boolean(user.mfaEnabled), onboardingPending: user.onboardingCompletedAt == null, preferences: user.preferences || {} },
      groupId: claims.group_id,
      companyId: claims.company_id,
      roles: claims.roles,
      permissions: claims.permissions,
      ...(mfaSetupRequired ? { mfaSetupRequired: true } : {}),
    };
  });
}

/**
 * POST /v1/auth/refresh
 * Troca um refresh token válido e não revogado por um novo access token (rotaciona também
 * o refresh token — reuse detection: o token antigo é revogado nesta operação).
 */
async function refresh({ refreshToken: rawToken }, meta = {}) {
  if (!rawToken) {
    throw AppError.badRequest('refreshToken é obrigatório.', 'AUTH_VALIDATION');
  }

  const decoded = verifyRefreshToken(rawToken);
  const tokenHash = hashRefreshToken(decoded.jti);

  // BUG REAL CORRIGIDO (auditoria Claude Browser, 13-14/10/2026, sessão caindo em ~15min mesmo
  // com renovação proativa implementada): "core"."sessions" tem RLS FORCE com a policy
  // `tenant_isolation` (company_id = current_setting('app.company_id')) — mas esta função fazia
  // o `Session.findOne` ANTES de qualquer `SET LOCAL app.company_id`, fora de transação. Numa
  // conexão sem BYPASSRLS (a de runtime), isso faz a policy filtrar TUDO, e a sessão recém-criada
  // no login nunca é encontrada — falha com SESSION_INVALID na primeira tentativa de renovação,
  // sempre, não é intermitente. O `company_id` já vem na claim do próprio refresh token (ver
  // `issueTokensForSession`), então dá pra configurar o contexto antes mesmo de abrir a sessão —
  // mesmo padrão já usado em `auth.middleware.js` para o access token.
  return sequelize.transaction(async (transaction) => {
    await sequelize.query('SET LOCAL app.company_id = :companyId', {
      replacements: { companyId: decoded.company_id },
      transaction,
    });

    const session = await Session.findOne({ where: { refreshTokenHash: tokenHash }, transaction });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw AppError.unauthorized('Sessão inválida, expirada ou revogada.', 'SESSION_INVALID');
    }

    const user = await User.findByPk(session.userId, { transaction });
    if (!user || user.status !== 'ACTIVE') {
      throw AppError.unauthorized('Usuário inválido ou inativo.', 'SESSION_USER_INVALID');
    }

    // Rotação: revoga a sessão usada e emite uma nova (mitigação de refresh token reuse — IAM-TS).
    session.revokedAt = new Date();
    session.updatedBy = user.id;
    await session.save({ transaction });

    const { accessToken, refreshToken: newRefreshToken, session: newSession, claims } = await issueTokensForSession({
      user,
      groupId: session.groupId,
      companyId: session.companyId,
      transaction,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      sessionId: newSession.id,
      groupId: claims.group_id,
      companyId: claims.company_id,
      roles: claims.roles,
      permissions: claims.permissions,
    };
  });
}

/**
 * POST /v1/auth/logout
 * Revoga a sessão associada ao refresh token informado (idempotente — refresh já revogado
 * ou inexistente não é erro, apenas confirma o estado final).
 */
async function logout({ refreshToken: rawToken }) {
  if (!rawToken) {
    throw AppError.badRequest('refreshToken é obrigatório.', 'AUTH_VALIDATION');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(rawToken);
  } catch (err) {
    // Token já inválido/expirado: logout é idempotente, não há sessão para revogar.
    return { revoked: false };
  }

  const tokenHash = hashRefreshToken(decoded.jti);
  const session = await Session.findOne({ where: { refreshTokenHash: tokenHash } });
  if (!session || session.revokedAt) {
    return { revoked: false };
  }

  session.revokedAt = new Date();
  await session.save();
  return { revoked: true };
}

async function setTenantContext(transaction, { userId, groupId, companyId }) {
  await sequelize.query(
    "SELECT set_config('app.user_id', :userId, true), set_config('app.group_id', :groupId, true), set_config('app.company_id', :companyId, true)",
    { replacements: { userId, groupId, companyId }, transaction }
  );
}

/**
 * GET /v1/auth/companies — empresas em que o usuário autenticado tem vínculo ATIVO (R9).
 * Lê somente os vínculos do próprio usuário (policy self_membership_lookup) e, para cada
 * um, abre o contexto daquele tenant para ler o nome da empresa e os papéis.
 */
async function listMyCompanies({ userId, currentCompanyId }) {
  const { Company } = require('../../models');
  return sequelize.transaction(async (transaction) => {
    await sequelize.query("SELECT set_config('app.user_id', :userId, true)", { replacements: { userId }, transaction });
    const memberships = await UserMembership.findAll({
      where: { userId, status: 'ACTIVE' },
      order: [['created_at', 'ASC']],
      transaction,
    });
    const seen = new Set();
    const items = [];
    for (const m of memberships) {
      if (seen.has(m.companyId)) continue;
      seen.add(m.companyId);
      await setTenantContext(transaction, { userId, groupId: m.groupId, companyId: m.companyId });
      const company = await Company.findOne({ where: { id: m.companyId }, transaction });
      if (!company) continue;
      const access = await getEffectiveAccess(userId, m.companyId, transaction);
      items.push({
        id: company.id,
        name: company.name,
        groupId: m.groupId,
        roles: access.roles.map((r) => r.name),
        current: m.companyId === currentCompanyId,
      });
    }
    return { companies: items };
  });
}

/**
 * POST /v1/auth/switch-company — troca a empresa ativa (R9). Só aceita empresa em que o
 * usuário tem vínculo ACTIVE (senão 403 NO_ACTIVE_MEMBERSHIP, sem revelar se a empresa
 * existe). Emite NOVA sessão/tokens com as permissões daquela empresa e revoga a sessão
 * atual, de modo que o token antigo deixa de valer. Não enfraquece MFA: o step-up segue
 * por usuário e as ações sensíveis continuam exigindo MFA recente.
 */
async function switchCompany({ auth, companyId }, meta = {}) {
  if (!companyId || typeof companyId !== 'string') {
    throw AppError.badRequest('companyId é obrigatório.', 'AUTH_VALIDATION');
  }
  if (companyId === auth.companyId) {
    throw AppError.badRequest('A empresa informada já é a empresa ativa.', 'ALREADY_ACTIVE_COMPANY');
  }
  return sequelize.transaction(async (transaction) => {
    await sequelize.query("SELECT set_config('app.user_id', :userId, true)", {
      replacements: { userId: auth.userId },
      transaction,
    });
    const user = await User.findByPk(auth.userId, { transaction });
    if (!user || user.status !== 'ACTIVE') {
      throw AppError.unauthorized('Usuário inválido ou inativo.', 'SESSION_USER_INVALID');
    }
    const membership = await resolveActiveTenant(user.id, companyId, transaction);
    await setTenantContext(transaction, { userId: user.id, groupId: membership.groupId, companyId: membership.companyId });

    const { accessToken, refreshToken, session, claims } = await issueTokensForSession({
      user,
      groupId: membership.groupId,
      companyId: membership.companyId,
      transaction,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });

    // Revoga a sessão da empresa anterior (contexto do tenant antigo).
    if (auth.sessionId) {
      await setTenantContext(transaction, { userId: user.id, groupId: auth.groupId, companyId: auth.companyId });
      await Session.update({ revokedAt: new Date(), updatedBy: user.id }, { where: { id: auth.sessionId }, transaction });
    }

    return {
      accessToken,
      refreshToken,
      sessionId: session.id,
      user: { id: user.id, name: user.name, email: user.email, mfaEnabled: Boolean(user.mfaEnabled), onboardingPending: user.onboardingCompletedAt == null, preferences: user.preferences || {} },
      groupId: claims.group_id,
      companyId: claims.company_id,
      roles: claims.roles,
      permissions: claims.permissions,
    };
  });
}

module.exports = { login, refresh, logout, listMyCompanies, switchCompany };
