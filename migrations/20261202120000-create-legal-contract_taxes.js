'use strict';

/**
 * Migration: cria "legal"."contract_taxes" — IPTU do contrato de locação (1:1 com o contrato).
 *
 * Origem dos campos: legado legado_msys.contract_iptu (inscrição, descrição, valor, valor anual,
 * nº de parcelas, tipo de pagamento, mês/ano, isento até, parcelas restantes, passa p/ próximo
 * ano, observação). Um único registro de IPTU por contrato (UNIQUE em contract_id).
 *
 * DECISÃO DE ENGENHARIA (não extraída literalmente de doc): segue exatamente o estilo das
 * migrations do schema legal (ex.: 20260101000089-create-legal-guarantees.js) — RLS ENABLE+FORCE
 * com policy tenant_isolation idêntica, colunas de auditoria (created_by/updated_by/deleted_by +
 * soft delete via deleted_at) e lock_version para concorrência otimista.
 */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable(
      { tableName: 'contract_taxes', schema: 'legal' },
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
        contract_id: {
          type: Sequelize.UUID,
          allowNull: false,
          unique: true, // 1:1 — um registro de IPTU por contrato
          references: { model: { tableName: 'contracts', schema: 'legal' }, key: 'id' },
          onDelete: 'RESTRICT',
          onUpdate: 'CASCADE',
        },
        registration_number: { type: Sequelize.STRING, allowNull: true },
        description: { type: Sequelize.TEXT, allowNull: true },
        iptu_value: { type: Sequelize.DECIMAL(18, 2), allowNull: true },
        annual_value: { type: Sequelize.DECIMAL(18, 2), allowNull: true },
        installments: { type: Sequelize.INTEGER, allowNull: true },
        payment_type: { type: Sequelize.STRING, allowNull: true },
        month_year: { type: Sequelize.STRING, allowNull: true },
        exemption_until: { type: Sequelize.DATEONLY, allowNull: true },
        remaining_installments: { type: Sequelize.INTEGER, allowNull: true },
        carries_to_next_year: { type: Sequelize.BOOLEAN, allowNull: true },
        observation: { type: Sequelize.TEXT, allowNull: true },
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
    await queryInterface.sequelize.query('ALTER TABLE "legal"."contract_taxes" ENABLE ROW LEVEL SECURITY;');
    await queryInterface.sequelize.query('ALTER TABLE "legal"."contract_taxes" FORCE ROW LEVEL SECURITY;');
    await queryInterface.sequelize.query(`
      CREATE POLICY tenant_isolation ON "legal"."contract_taxes"
        USING (company_id = NULLIF(current_setting('app.company_id', true), '')::uuid);
    `);

    // GRANT condicional para o papel de runtime (quando existe neste banco).
    await queryInterface.sequelize.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nayara_runtime') THEN
          EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON legal.contract_taxes TO nayara_runtime';
        END IF;
      END $$;
    `);
  },

  down: async (queryInterface) => {
    await queryInterface.sequelize.query('DROP POLICY IF EXISTS tenant_isolation ON "legal"."contract_taxes";');
    await queryInterface.sequelize.query('ALTER TABLE "legal"."contract_taxes" DISABLE ROW LEVEL SECURITY;');
    await queryInterface.dropTable({ tableName: 'contract_taxes', schema: 'legal' });
  },
};
