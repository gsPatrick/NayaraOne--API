'use strict';

const { DataTypes } = require('sequelize');

/**
 * ContractTax — tabela "legal"."contract_taxes"
 * IPTU do contrato de locação (1:1 com o contrato). Campos espelham o legado
 * legado_msys.contract_iptu. Mesmo padrão do schema legal: paranoid (soft delete),
 * lock_version (concorrência otimista), auditoria created_by/updated_by/deleted_by.
 */
module.exports = (sequelize) => {
  const ContractTax = sequelize.define(
    'ContractTax',
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      groupId: { type: DataTypes.UUID, allowNull: false, field: 'group_id' },
      companyId: { type: DataTypes.UUID, allowNull: false, field: 'company_id' },
      contractId: { type: DataTypes.UUID, allowNull: false, field: 'contract_id' },
      registrationNumber: { type: DataTypes.STRING, allowNull: true, field: 'registration_number' },
      description: { type: DataTypes.TEXT, allowNull: true, field: 'description' },
      iptuValue: { type: DataTypes.DECIMAL(18, 2), allowNull: true, field: 'iptu_value' },
      annualValue: { type: DataTypes.DECIMAL(18, 2), allowNull: true, field: 'annual_value' },
      installments: { type: DataTypes.INTEGER, allowNull: true, field: 'installments' },
      paymentType: { type: DataTypes.STRING, allowNull: true, field: 'payment_type' },
      monthYear: { type: DataTypes.STRING, allowNull: true, field: 'month_year' },
      exemptionUntil: { type: DataTypes.DATEONLY, allowNull: true, field: 'exemption_until' },
      remainingInstallments: { type: DataTypes.INTEGER, allowNull: true, field: 'remaining_installments' },
      carriesToNextYear: { type: DataTypes.BOOLEAN, allowNull: true, field: 'carries_to_next_year' },
      observation: { type: DataTypes.TEXT, allowNull: true, field: 'observation' },
      lockVersion: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        field: 'lock_version',
      },
      createdBy: { type: DataTypes.UUID, allowNull: true, field: 'created_by' },
      updatedBy: { type: DataTypes.UUID, allowNull: true, field: 'updated_by' },
      deletedBy: { type: DataTypes.UUID, allowNull: true, field: 'deleted_by' },
    },
    {
      schema: 'legal',
      tableName: 'contract_taxes',
      timestamps: true,
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      paranoid: true,
      deletedAt: 'deleted_at',
      version: 'lockVersion',
      underscored: true,
    }
  );

  return ContractTax;
};
