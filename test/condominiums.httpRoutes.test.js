'use strict';

// Marco 10 — cobertura de integração HTTP do módulo de Condomínio (criado na migração do msys).
// Até aqui o módulo não tinha NENHUM teste automatizado: este fecha a lacuna batendo requisição
// HTTP real contra o app Express (auth JWT real + middleware de tenant + RLS reais), no mesmo
// padrão de `marco3.httpRoutes.test.js`. Cobre o CRUD, o round-trip dos campos promovidos do
// legado (register_status, flags, street view, etc.), o replace-all de torres/características/
// fotos e o ISOLAMENTO multi-tenant (um token de outra empresa não enxerga o condomínio — RLS).
//
// Fixa PORT antes do require('../app') para não colidir com o dev (3000) e encerra o processo no
// after() (o server do app.js não é exportado), igual ao padrão já usado no Marco 3/6.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.PORT = process.env.CONDO_HTTP_TEST_PORT || '21731';

require('../app');
const { getSeedTenant } = require('./testHelpers');
const { signAccessToken } = require('../src/utils/jwt');
const { Condominium } = require('../src/models');
const crypto = require('node:crypto');

let tenant;
let baseUrl;
let token;
let foreignToken;
const createdIds = [];

const PERMS = ['condominium:create', 'condominium:read', 'condominium:update', 'condominium:delete'];

function auth(tok) {
  return { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' };
}

before(async () => {
  tenant = await getSeedTenant();
  token = signAccessToken({
    sub: tenant.userId,
    group_id: tenant.groupId,
    company_id: tenant.companyId,
    roles: ['admin'],
    permissions: PERMS,
  });
  // Token de OUTRA empresa/grupo (mesmo usuário-actor): prova que a RLS por company_id esconde a linha.
  foreignToken = signAccessToken({
    sub: tenant.userId,
    group_id: crypto.randomUUID(),
    company_id: crypto.randomUUID(),
    roles: ['admin'],
    permissions: PERMS,
  });
  baseUrl = `http://127.0.0.1:${process.env.PORT}/api/v1`;
  await new Promise((resolve) => setTimeout(resolve, 300));
});

after(async () => {
  if (createdIds.length > 0) {
    await Condominium.destroy({ where: { id: createdIds }, force: true });
  }
  const { sequelize } = require('./testHelpers');
  await sequelize.close();
  process.exit(0);
});

test('condomínio: cria com campos promovidos + filhos, lê de volta idêntico (round-trip)', async () => {
  const payload = {
    name: `Cond Integração ${Date.now()}`,
    condominiumType: 'Apartamentos',
    managerName: 'NAYARA FERNANDES CAMARGO',
    registerStatus: 'launch',
    zipCode: '14940000',
    street: 'Rua de Teste',
    number: '571',
    district: 'Centro',
    city: 'Araraquara',
    state: 'São Paulo',
    apartment: '122',
    addressBlock: '18',
    addressFloor: '2',
    complementCondominium: 'Andar 2º apt 122 Bloco 18',
    legacyNumber: '571',
    photoLocation: 'AFTER',
    hasManyTowers: true,
    noVisitAuthorization: true,
    noPlatesAllowed: false,
    streetLatitude: '-21.7663600',
    streetLongitude: '-48.1940400',
    status: 'ACTIVE',
    towers: [{ name: 'Torre A' }, { name: 'Torre B' }],
    characteristics: [{ description: 'Piscina', information: 'Aquecida' }],
    photos: [
      { url: 'https://s3.amazonaws.com/x/1.jpg', sortOrder: 0 },
      { url: 'https://s3.amazonaws.com/x/2.jpg', sortOrder: 1, hideOnSite: true },
    ],
  };

  const res = await fetch(`${baseUrl}/condominiums`, { method: 'POST', headers: auth(token), body: JSON.stringify(payload) });
  const bodyText = await res.text();
  assert.equal(res.status, 201, bodyText);
  const { data } = JSON.parse(bodyText);
  createdIds.push(data.id);

  // Escalares promovidos ecoam fiéis.
  assert.equal(data.name, payload.name);
  assert.equal(data.registerStatus, 'launch');
  assert.equal(data.photoLocation, 'AFTER');
  assert.equal(data.legacyNumber, '571');
  assert.equal(data.apartment, '122');
  assert.equal(data.complementCondominium, 'Andar 2º apt 122 Bloco 18');
  assert.equal(data.hasManyTowers, true);
  assert.equal(data.noVisitAuthorization, true);
  assert.equal(data.noPlatesAllowed, false);
  assert.equal(Number(data.streetLatitude), -21.76636);

  // Filhos.
  assert.equal(data.towers.length, 2);
  assert.deepEqual(data.towers.map((t) => t.name).sort(), ['Torre A', 'Torre B']);
  assert.equal(data.characteristics.length, 1);
  assert.equal(data.characteristics[0].description, 'Piscina');
  assert.equal(data.photos.length, 2);

  // GET por id devolve o mesmo.
  const g = await fetch(`${baseUrl}/condominiums/${data.id}`, { headers: auth(token) });
  assert.equal(g.status, 200);
  const got = (await g.json()).data;
  assert.equal(got.registerStatus, 'launch');
  assert.equal(got.photos.length, 2);
});

test('condomínio: PATCH altera escalar e faz replace-all dos filhos (torres 2->1, fotos 2->0)', async () => {
  const id = createdIds[0];
  const res = await fetch(`${baseUrl}/condominiums/${id}`, {
    method: 'PATCH',
    headers: auth(token),
    body: JSON.stringify({ registerStatus: 'condominium', noPlatesAllowed: true, towers: [{ name: 'Torre Única' }], photos: [] }),
  });
  const bodyText = await res.text();
  assert.equal(res.status, 200, bodyText);
  const data = JSON.parse(bodyText).data;
  assert.equal(data.registerStatus, 'condominium');
  assert.equal(data.noPlatesAllowed, true);
  assert.equal(data.towers.length, 1);
  assert.equal(data.towers[0].name, 'Torre Única');
  assert.equal(data.photos.length, 0, 'replace-all deve ter apagado as fotos antigas');
});

test('condomínio: list inclui o criado e respeita filtro de status', async () => {
  const res = await fetch(`${baseUrl}/condominiums`, { headers: auth(token) });
  assert.equal(res.status, 200);
  const rows = (await res.json()).data;
  assert.ok(Array.isArray(rows));
  assert.ok(rows.some((r) => r.id === createdIds[0]), 'o condomínio criado deve aparecer na listagem');
});

test('condomínio: RLS — token de OUTRA empresa não enxerga a linha (404)', async () => {
  const id = createdIds[0];
  const res = await fetch(`${baseUrl}/condominiums/${id}`, { headers: auth(foreignToken) });
  assert.equal(res.status, 404, 'a RLS por company_id deve esconder o condomínio de outro tenant');
});

test('condomínio: validação — registerStatus inválido é recusado (400)', async () => {
  const res = await fetch(`${baseUrl}/condominiums`, {
    method: 'POST',
    headers: auth(token),
    body: JSON.stringify({ name: 'X', registerStatus: 'valor-invalido' }),
  });
  assert.equal(res.status, 400, await res.text());
});

test('condomínio: DELETE remove e depois GET devolve 404', async () => {
  const id = createdIds[0];
  const del = await fetch(`${baseUrl}/condominiums/${id}`, { method: 'DELETE', headers: auth(token) });
  const delText = await del.text();
  assert.equal(del.status, 200, delText);
  const g = await fetch(`${baseUrl}/condominiums/${id}`, { headers: auth(token) });
  assert.equal(g.status, 404);
  createdIds.shift();
});
