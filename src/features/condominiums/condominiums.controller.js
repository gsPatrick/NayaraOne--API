'use strict';

const catchAsync = require('../../utils/catchAsync');
const { success } = require('../../utils/httpResponse');
const condominiumsService = require('./condominiums.service');

const create = catchAsync(async (req, res) => {
  const payload = { ...req.body, groupId: req.auth.groupId, companyId: req.auth.companyId };
  const condominium = await req.withTenantTransaction((transaction) =>
    condominiumsService.createCondominium(payload, req.auth.userId, transaction)
  );
  return success(res, { statusCode: 201, data: condominium });
});

const list = catchAsync(async (req, res) => {
  const condominiums = await req.withTenantTransaction((transaction) =>
    condominiumsService.listCondominiums(transaction, { status: req.query.status })
  );
  return success(res, { data: condominiums });
});

const getOne = catchAsync(async (req, res) => {
  const condominium = await req.withTenantTransaction((transaction) =>
    condominiumsService.getCondominium(req.params.id, transaction)
  );
  return success(res, { data: condominium });
});

const update = catchAsync(async (req, res) => {
  const condominium = await req.withTenantTransaction((transaction) =>
    condominiumsService.updateCondominium(req.params.id, req.body, req.auth.userId, transaction)
  );
  return success(res, { data: condominium });
});

const remove = catchAsync(async (req, res) => {
  const result = await req.withTenantTransaction((transaction) =>
    condominiumsService.deleteCondominium(req.params.id, req.auth.userId, transaction)
  );
  return success(res, { data: result });
});

module.exports = { create, list, getOne, update, remove };
