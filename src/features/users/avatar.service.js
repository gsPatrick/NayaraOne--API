'use strict';

const AppError = require('../../utils/AppError');
const { getUser, toSafeJson } = require('./users.service');

// Avatar como data URL base64. Formatos aceitos e teto de tamanho (decodificado).
const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const MAX_DECODED_BYTES = 400 * 1024; // 400 KiB
const DATA_URL_RE = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i;

/**
 * Valida o data URL recebido e devolve o base64 (ou lança 400 com código claro).
 */
function validateImageDataUrl(imageDataUrl) {
  if (typeof imageDataUrl !== 'string' || imageDataUrl.length === 0) {
    throw AppError.badRequest('O campo "imageDataUrl" é obrigatório.', 'AVATAR_REQUIRED');
  }
  const match = DATA_URL_RE.exec(imageDataUrl.trim());
  if (!match) {
    throw AppError.badRequest('O avatar deve ser um data URL base64 de imagem.', 'AVATAR_INVALID_DATA_URL');
  }
  const mime = match[1].toLowerCase();
  if (!ALLOWED_MIME.includes(mime)) {
    throw AppError.badRequest(
      `Formato de imagem não suportado (use PNG, JPEG ou WebP). Recebido: ${mime}.`,
      'AVATAR_UNSUPPORTED_TYPE'
    );
  }
  let decodedBytes;
  try {
    decodedBytes = Buffer.from(match[2], 'base64').length;
  } catch (_err) {
    throw AppError.badRequest('O avatar não é um base64 válido.', 'AVATAR_INVALID_DATA_URL');
  }
  if (decodedBytes <= 0) {
    throw AppError.badRequest('O avatar não é um base64 válido.', 'AVATAR_INVALID_DATA_URL');
  }
  if (decodedBytes > MAX_DECODED_BYTES) {
    throw AppError.badRequest(
      `A imagem do avatar excede o limite de ${Math.floor(MAX_DECODED_BYTES / 1024)} KB.`,
      'AVATAR_TOO_LARGE'
    );
  }
  return imageDataUrl.trim();
}

async function setAvatar(userId, imageDataUrl) {
  const normalized = validateImageDataUrl(imageDataUrl);
  const user = await getUser(userId);
  user.avatarUrl = normalized;
  await user.save();
  return { avatarUrl: toSafeJson(user).avatarUrl };
}

async function deleteAvatar(userId) {
  const user = await getUser(userId);
  user.avatarUrl = null;
  await user.save();
  return { avatarUrl: null };
}

module.exports = {
  setAvatar,
  deleteAvatar,
  validateImageDataUrl,
  ALLOWED_MIME,
  MAX_DECODED_BYTES,
};
