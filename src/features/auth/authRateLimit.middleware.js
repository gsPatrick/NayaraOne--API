'use strict';

// HARDENING #7 (Marco 10 §8): camada DEDICADA de limite nas rotas de autenticação (/auth/login, /auth/refresh),
// mais estrita que o limite genérico anônimo (60/min por IP) — defesa em profundidade contra brute force / credential
// stuffing. Reutiliza o MESMO contador compartilhado (governance.rate_limit_counters, janela fixa de 60 s) e as MESMAS
// regras de desligamento do limitador global: desligado em NODE_ENV=test (salvo API_RATE_LIMIT_ENABLED=true) e por
// API_RATE_LIMIT_DISABLED=true. Escopo próprio `auth:<ip>` (independente do `ip:<ip>` genérico). Limiar generoso o
// bastante para um escritório atrás de um único IP (padrão 30/min; ajustável por AUTH_RATE_LIMIT_PER_MIN). Se o contador
// falhar, a requisição PASSA (o limite nunca derruba o login) e o fato vai pro log — igual ao limitador global.

const logger = require('../../utils/logger');
const counter = require('../core-governance/api-governance/standards/rateLimit.counter');
const { rateLimited } = require('../core-governance/api-governance/standards/standards.errors');
const { disabledInProcess } = require('../core-governance/api-governance/standards/rateLimit.middleware');

const authLimitPerMinute = () => {
  const n = Number.parseInt(process.env.AUTH_RATE_LIMIT_PER_MIN, 10);
  return Number.isFinite(n) && n > 0 ? n : 30;
};

async function authRateLimitMiddleware(req, res, next) {
  if (disabledInProcess()) return next();
  const limit = authLimitPerMinute();
  try {
    const state = await counter.hit(`auth:${req.ip || 'sem-ip'}`);
    res.set({
      'X-RateLimit-Limit': String(limit),
      'X-RateLimit-Remaining': String(Math.max(0, limit - state.count)),
      'X-RateLimit-Reset': String(state.resetAt),
    });
    if (state.count > limit) {
      res.set('Retry-After', String(state.retryAfter));
      return next(rateLimited(state.retryAfter));
    }
    return next();
  } catch (err) {
    logger.warn({ err: err.message }, 'authRateLimit.counter.failed');
    return next();
  }
}

module.exports = { authRateLimitMiddleware, authLimitPerMinute };
