'use strict';

/** Migration: cria "real_estate"."property_taxes" — IPTU do imóvel (1:1 com property; um registro por imóvel). */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable(
      { tableName: 'property_taxes', schema: 'real_estate' },
      {
        id: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        group_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: { tableName: 'groups', schema: 'core' }, key: 'id' },
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        },
        company_id: {
          type: Sequelize.UUID,
          allowNull: false,
          references: { model: { tableName: 'companies', schema: 'core' }, key: 'id' },
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        },
        property_id: {
          type: Sequelize.UUID,
          allowNull: false,
          unique: true, // 1:1 — um IPTU por imóvel.
          references: { model: { tableName: 'properties', schema: 'real_estate' }, key: 'id' },
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        },
        registration_number: {
          type: Sequelize.STRING(120),
          allowNull: true,
        },
        description: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        installment_value: {
          type: Sequelize.DECIMAL(18, 2),
          allowNull: true,
        },
        annual_value: {
          type: Sequelize.DECIMAL(18, 2),
          allowNull: true,
        },
        installments: {
          type: Sequelize.INTEGER,
          allowNull: true,
        },
        percentage: {
          type: Sequelize.DECIMAL(8, 4),
          allowNull: true,
        },
        observation: {
          type: Sequelize.TEXT,
          allowNull: true,
        },
        lock_version: {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 0,
        },
        created_by: { type: Sequelize.UUID, allowNull: true },
        updated_by: { type: Sequelize.UUID, allowNull: true },
        deleted_by: { type: Sequelize.UUID, allowNull: true },
        deleted_at: { type: Sequelize.DATE, allowNull: true },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      }
    );

    // DB-002/DB-BLIND-002: toda tabela multiempresa tem RLS ENABLE + FORCE, política deny-by-default.
    await queryInterface.sequelize.query('ALTER TABLE "real_estate"."property_taxes" ENABLE ROW LEVEL SECURITY;');
    await queryInterface.sequelize.query('ALTER TABLE "real_estate"."property_taxes" FORCE ROW LEVEL SECURITY;');
    await queryInterface.sequelize.query(`
      CREATE POLICY tenant_isolation ON "real_estate"."property_taxes"
        USING (company_id = NULLIF(current_setting('app.company_id', true), '')::uuid);
    `);

    // Grant condicional para o papel de runtime (sem ele, o prod dá "permission denied").
    await queryInterface.sequelize.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nayara_runtime') THEN
          EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON real_estate.property_taxes TO nayara_runtime';
        END IF;
      END $$;
    `);
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query('DROP POLICY IF EXISTS tenant_isolation ON "real_estate"."property_taxes";');
    await queryInterface.sequelize.query('ALTER TABLE "real_estate"."property_taxes" DISABLE ROW LEVEL SECURITY;');
    await queryInterface.dropTable({ tableName: 'property_taxes', schema: 'real_estate' });
  },
};
