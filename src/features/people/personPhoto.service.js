'use strict';

const AppError = require('../../utils/AppError');
const { Person } = require('../../models');
const { validateImageDataUrl } = require('../users/avatar.service');
const { assertBaseOwner } = require('./personView');

/**
 * Foto do contato (pessoa) — espelha o avatar do usuário (src/features/users/avatar.service.js):
 * guarda a imagem como data URL (base64) na coluna `photo_url`, com o mesmo validador de MIME e
 * teto de tamanho (reusa `validateImageDataUrl`). Diferente do avatar (core.users é global, sem
 * RLS), a pessoa vive em "people"."persons" com RLS por empresa e trava otimista (`lock_version`):
 * por isso roda dentro da transação de tenant já aberta (SET LOCAL app.company_id) e grava só o
 * `photo_url` com um UPDATE direcionado — não um load+save do registro inteiro —, evitando mexer
 * em `lock_version` (sem conflito de versão) e nas exigências de comprovante de campo crítico.
 * A base só é alterada pela empresa responsável por ela (assertBaseOwner, DI-M9I-3).
 */
async function setPhoto(personId, imageDataUrl, actorUserId, transaction) {
  const normalized = validateImageDataUrl(imageDataUrl);
  const person = await Person.findByPk(personId, { transaction });
  if (!person) throw AppError.notFound('Pessoa não encontrada.', 'PERSON_NOT_FOUND');
  await assertBaseOwner(person, transaction);
  await Person.update(
    { photoUrl: normalized, updatedBy: actorUserId || null },
    { where: { id: personId }, transaction }
  );
  return { photoUrl: normalized };
}

async function deletePhoto(personId, actorUserId, transaction) {
  const person = await Person.findByPk(personId, { transaction });
  if (!person) throw AppError.notFound('Pessoa não encontrada.', 'PERSON_NOT_FOUND');
  await assertBaseOwner(person, transaction);
  await Person.update(
    { photoUrl: null, updatedBy: actorUserId || null },
    { where: { id: personId }, transaction }
  );
  return { photoUrl: null };
}

module.exports = { setPhoto, deletePhoto };
