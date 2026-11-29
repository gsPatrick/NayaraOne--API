'use strict';

const { DataTypes } = require('sequelize');

/** CondominiumTower — "real_estate"."condominium_towers". Torre de um condomínio (Marco 10). */
module.exports = (sequelize) => {
  const CondominiumTower = sequelize.define(
    'CondominiumTower',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, allowNull: false },
      groupId: { type: DataTypes.UUID, allowNull: false, field: 'group_id' },
      companyId: { type: DataTypes.UUID, allowNull: false, field: 'company_id' },
      condominiumId: { type: DataTypes.UUID, allowNull: false, field: 'condominium_id' },
      name: { type: DataTypes.STRING(120), allowNull: false, field: 'name' },
    },
    {
      schema: 'real_estate',
      tableName: 'condominium_towers',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
      underscored: true,
    }
  );

  return CondominiumTower;
};
