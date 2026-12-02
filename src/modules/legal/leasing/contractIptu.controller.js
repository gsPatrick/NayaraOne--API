'use strict';

const catchAsync = require('../../../utils/catchAsync');
const { success } = require('../../../utils/httpResponse');
const iptuService = require('./contractIptu.service');

/** GET /contracts/:id/iptu — IPTU do contrato (null quando ainda não cadastrado). */
const getContractIptu = catchAsync(async (req, res) => {
  const item = await req.withTenantTransaction((t) => iptuService.getContractIptu(req.params.id, t));
  return success(res, { data: item });
});

/** PUT /contracts/:id/iptu — upsert do IPTU do contrato (um por contrato). */
const saveContractIptu = catchAsync(async (req, res) => {
  const item = await req.withTenantTransaction((t) => iptuService.saveContractIptu(req.params.id, req.body || {}, req.auth.userId, t));
  return success(res, { data: item });
});

module.exports = { getContractIptu, saveContractIptu };
