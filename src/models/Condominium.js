'use strict';

const { DataTypes } = require('sequelize');

/**
 * Condominium — tabela "real_estate"."condominiums".
 * Cadastro de condomínio (Marco 10), espelho do legado_msys.condominium do sistema antigo.
 * attributes_json preserva, sem perda, os campos legados sem destino 1:1.
 */
module.exports = (sequelize) => {
  const Condominium = sequelize.define(
    'Condominium',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, allowNull: false },
      groupId: { type: DataTypes.UUID, allowNull: false, field: 'group_id' },
      companyId: { type: DataTypes.UUID, allowNull: false, field: 'company_id' },
      name: { type: DataTypes.STRING(255), allowNull: false, field: 'name' },
      condominiumType: { type: DataTypes.STRING(80), allowNull: true, field: 'condominium_type' },
      managerName: { type: DataTypes.STRING(255), allowNull: true, field: 'manager_name' },
      zipCode: { type: DataTypes.STRING(16), allowNull: true, field: 'zip_code' },
      street: { type: DataTypes.STRING(255), allowNull: true, field: 'street' },
      number: { type: DataTypes.STRING(32), allowNull: true, field: 'number' },
      district: { type: DataTypes.STRING(128), allowNull: true, field: 'district' },
      city: { type: DataTypes.STRING(128), allowNull: true, field: 'city' },
      state: { type: DataTypes.STRING(64), allowNull: true, field: 'state' },
      observation: { type: DataTypes.TEXT, allowNull: true, field: 'observation' },
      latitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true, field: 'latitude' },
      longitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true, field: 'longitude' },
      monthlyFeeAmount: { type: DataTypes.DECIMAL(14, 2), allowNull: true, field: 'monthly_fee_amount' },
      paymentDay: { type: DataTypes.INTEGER, allowNull: true, field: 'payment_day' },
      floors: { type: DataTypes.INTEGER, allowNull: true, field: 'floors' },
      isOwn: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'is_own' },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'ACTIVE', field: 'status', comment: 'ACTIVE|INACTIVE' },
      landingPageSlug: { type: DataTypes.STRING(255), allowNull: true, field: 'landing_page_slug' },
      sendToSite: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'send_to_site' },
      externalId: { type: DataTypes.STRING(128), allowNull: true, field: 'external_id' },
      // Campos promovidos do legado msys (20261127100300). Espelham legado_msys.condominium.
      registerStatus: { type: DataTypes.STRING(20), allowNull: true, field: 'register_status', comment: 'condominium|launch|allotment|plant' },
      addressObservation: { type: DataTypes.STRING(255), allowNull: true, field: 'address_observation' },
      complementCondominium: { type: DataTypes.STRING(255), allowNull: true, field: 'complement_condominium' },
      apartment: { type: DataTypes.STRING(32), allowNull: true, field: 'apartment' },
      addressFloor: { type: DataTypes.STRING(32), allowNull: true, field: 'address_floor' },
      addressBlock: { type: DataTypes.STRING(32), allowNull: true, field: 'address_block' },
      landLot: { type: DataTypes.STRING(32), allowNull: true, field: 'land_lot' },
      landBlock: { type: DataTypes.STRING(32), allowNull: true, field: 'land_block' },
      legacyNumber: { type: DataTypes.STRING(32), allowNull: true, field: 'legacy_number' },
      hasManyCeps: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'has_many_ceps' },
      internalCeps: { type: DataTypes.TEXT, allowNull: true, field: 'internal_ceps' },
      hasManyTowers: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'has_many_towers' },
      noVisitAuthorization: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'no_visit_authorization' },
      noPlatesAllowed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'no_plates_allowed' },
      photoLocation: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'BEFORE', field: 'photo_location', comment: 'BEFORE|AFTER' },
      streetLatitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true, field: 'street_latitude' },
      streetLongitude: { type: DataTypes.DECIMAL(10, 7), allowNull: true, field: 'street_longitude' },
      streetHeading: { type: DataTypes.DECIMAL(10, 4), allowNull: true, field: 'street_heading' },
      streetPitch: { type: DataTypes.DECIMAL(10, 4), allowNull: true, field: 'street_pitch' },
      streetZoom: { type: DataTypes.DECIMAL(10, 4), allowNull: true, field: 'street_zoom' },
      attributesJson: { type: DataTypes.JSONB, allowNull: true, field: 'attributes_json' },
      lockVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'lock_version' },
      createdBy: { type: DataTypes.UUID, allowNull: true, field: 'created_by' },
      updatedBy: { type: DataTypes.UUID, allowNull: true, field: 'updated_by' },
      deletedBy: { type: DataTypes.UUID, allowNull: true, field: 'deleted_by' },
    },
    {
      schema: 'real_estate',
      tableName: 'condominiums',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      version: 'lockVersion',
      underscored: true,
    }
  );

  return Condominium;
};
