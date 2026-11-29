'use strict';

const { DataTypes } = require('sequelize');

/** CondominiumCharacteristic — "real_estate"."condominium_characteristics". Característica de um condomínio (Marco 10). */
module.exports = (sequelize) => {
  const CondominiumCharacteristic = sequelize.define(
    'CondominiumCharacteristic',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true, allowNull: false },
      groupId: { type: DataTypes.UUID, allowNull: false, field: 'group_id' },
      companyId: { type: DataTypes.UUID, allowNull: false, field: 'company_id' },
      condominiumId: { type: DataTypes.UUID, allowNull: false, field: 'condominium_id' },
      description: { type: DataTypes.STRING(255), allowNull: false, field: 'description' },
      information: { type: DataTypes.TEXT, allowNull: true, field: 'information' },
    },
    {
      schema: 'real_estate',
      tableName: 'condominium_characteristics',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: false,
      underscored: true,
    }
  );

  return CondominiumCharacteristic;
};
