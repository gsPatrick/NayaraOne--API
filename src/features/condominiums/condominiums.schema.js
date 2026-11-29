'use strict';

const { Condominium } = require('../../models');
const V = require('../../shared/validation/requestSchema');

/**
 * Tipo e tamanho dos campos de texto/identificador de POST/PATCH /condominiums conferidos na
 * porta (padrão DI-M9R-21). Esquema ABERTO; os limites de texto vêm do modelo (tamanho da
 * coluna). As regras de negócio continuam no serviço.
 */
const TEXTOS = ['name', 'condominiumType', 'managerName', 'zipCode', 'street', 'number', 'district', 'city', 'state', 'status', 'landingPageSlug', 'externalId',
  // Campos promovidos do legado msys (20261127100300).
  'registerStatus', 'addressObservation', 'complementCondominium', 'apartment', 'addressFloor', 'addressBlock', 'landLot', 'landBlock', 'legacyNumber', 'photoLocation'];

const campos = {
  ...Object.fromEntries(TEXTOS.map((c) => [c, V.textoDoModelo(Condominium, c)])),
  observation: V.texto(10000),
  internalCeps: V.texto(10000),
  latitude: V.numeroOuTexto(),
  longitude: V.numeroOuTexto(),
  monthlyFeeAmount: V.numeroOuTexto(),
  paymentDay: V.numeroOuTexto(),
  floors: V.numeroOuTexto(),
  streetLatitude: V.numeroOuTexto(),
  streetLongitude: V.numeroOuTexto(),
  streetHeading: V.numeroOuTexto(),
  streetPitch: V.numeroOuTexto(),
  streetZoom: V.numeroOuTexto(),
  isOwn: V.booleano(),
  sendToSite: V.booleano(),
  hasManyCeps: V.booleano(),
  hasManyTowers: V.booleano(),
  noVisitAuthorization: V.booleano(),
  noPlatesAllowed: V.booleano(),
  attributesJson: V.objeto(),
  towers: V.lista(),
  characteristics: V.lista(),
  photos: V.lista(),
};

const CRIAR = V.objetoAberto(campos);
const ATUALIZAR = V.objetoAberto(campos);

module.exports = {
  validarCriacaoDeCondominio: V.validarEntrada({ body: CRIAR }, 'CONDOMINIUM_VALIDATION'),
  validarAtualizacaoDeCondominio: V.validarEntrada({ body: ATUALIZAR }, 'CONDOMINIUM_VALIDATION'),
  ESQUEMAS: { CRIAR, ATUALIZAR },
};
