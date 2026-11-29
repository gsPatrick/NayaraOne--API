'use strict';

const { DataTypes } = require('sequelize');

/** CondominiumPhoto — "real_estate"."condominium_photos". Foto (URL externa) de um condomínio (Marco 10). */
module.exports = (sequelize) => {
  const CondominiumPhoto = sequelize.define(
    'CondominiumPhoto',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, allowNull: false },
      groupId: { type: DataTypes.UUID, allowNull: false, field: 'group_id' },
      companyId: { type: DataTypes.UUID, allowNull: false, field: 'company_id' },
      condominiumId: { type: DataTypes.UUID, allowNull: false, field: 'condominium_id' },
      url: { type: DataTypes.TEXT, allowNull: false, field: 'url' },
      sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: 'sort_order' },
      hideOnSite: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'hide_on_site' },
    },
    {
      schema: 'real_estate',
      tableName: 'condominium_photos',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
      underscored: true,
    }
  );

  return CondominiumPhoto;
};
