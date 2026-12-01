'use strict';

const { Router } = require('express');
const { authMiddleware, requirePermission } = require('../../middlewares/auth.middleware');
const tenantMiddleware = require('../../middlewares/tenant.middleware');
const auditController = require('./audit.controller');

const auditRouter = Router();

auditRouter.use(authMiddleware, tenantMiddleware);

auditRouter.get('/audit-log', requirePermission('audit:read'), require('./audit.query.schema').validarListagemDaAuditoria, auditController.list);
// Atividade recente já ENRIQUECIDA (nome de quem fez, ação clara, nome da entidade, categoria/cor).
// Precisa vir antes de '/:id' para não ser capturado como um id.
auditRouter.get('/audit-log/feed', requirePermission('audit:read'), auditController.feed);
auditRouter.get('/audit-log/:id', requirePermission('audit:read'), auditController.getOne);

module.exports = auditRouter;
