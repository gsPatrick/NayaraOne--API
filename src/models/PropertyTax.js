'use strict';

const { DataTypes } = require('sequelize');

/**
 * PropertyTax — tabela "real_estate"."property_taxes"
 * IPTU do imóvel (1:1 com property). Campos vindos do legado legado_msys.property_iptu:
 * inscrição (registrationNumber), descrição (description), valor da parcela (installmentValue),
 * valor anual (annualValue), nº de parcelas (installments), percentual (percentage), observação (observation).
 */
module.exports = (sequelize) => {
  const PropertyTax = sequelize.define(
    'PropertyTax',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      groupId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'group_id',
      },
      companyId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'company_id',
      },
      propertyId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'property_id',
      },
      registrationNumber: {
        type: DataTypes.STRING(120),
        allowNull: true,
        field: 'registration_number',
        comment: 'Inscrição do IPTU (num_registration no legado).',
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'description',
      },
      installmentValue: {
        type: DataTypes.DECIMAL(18, 2),
        allowNull: true,
        field: 'installment_value',
        comment: 'Valor da parcela (val_iptu no legado).',
      },
      annualValue: {
        type: DataTypes.DECIMAL(18, 2),
        allowNull: true,
        field: 'annual_value',
        comment: 'Valor anual (val_annual no legado).',
      },
      installments: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'installments',
        comment: 'Nº de parcelas (num_parcels no legado).',
      },
      percentage: {
        type: DataTypes.DECIMAL(8, 4),
        allowNull: true,
        field: 'percentage',
        comment: 'Percentual (val_percentage_iptu no legado).',
      },
      observation: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'observation',
      },
      lockVersion: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: 'lock_version',
      },
      createdBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'created_by',
      },
      updatedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'updated_by',
      },
      deletedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'deleted_by',
      },
    },
    {
      schema: 'real_estate',
      tableName: 'property_taxes',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      version: 'lockVersion',
      underscored: true,
    }
  );

  return PropertyTax;
};
