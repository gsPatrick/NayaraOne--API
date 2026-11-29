'use strict';

const { Router } = require('express');
const { authMiddleware, requirePermission } = require('../../middlewares/auth.middleware');
const tenantMiddleware = require('../../middlewares/tenant.middleware');
const condominiumsController = require('./condominiums.controller');
const { validarCriacaoDeCondominio, validarAtualizacaoDeCondominio } = require('./condominiums.schema');

const condominiumsRouter = Router();

condominiumsRouter.use(authMiddleware, tenantMiddleware);

condominiumsRouter.post('/condominiums', requirePermission('condominium:create'), validarCriacaoDeCondominio, condominiumsController.create);
condominiumsRouter.get('/condominiums', requirePermission('condominium:read'), condominiumsController.list);
condominiumsRouter.get('/condominiums/:id', requirePermission('condominium:read'), condominiumsController.getOne);
condominiumsRouter.patch('/condominiums/:id', requirePermission('condominium:update'), validarAtualizacaoDeCondominio, condominiumsController.update);
condominiumsRouter.delete('/condominiums/:id', requirePermission('condominium:delete'), condominiumsController.remove);

module.exports = condominiumsRouter;
