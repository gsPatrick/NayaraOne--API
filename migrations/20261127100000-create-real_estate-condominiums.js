'use strict';

/**
 * Marco 10 — Módulo de Condomínio.
 *
 * Cria, no schema real_estate, o cadastro de condomínio (espelho do que a cliente usava no
 * sistema antigo msys: legado_msys.condominium*) e suas três tabelas filhas: torres,
 * características e fotos. Relaciona o imóvel ao condomínio com a FK aditiva
 * real_estate.properties.condominium_id (nullable).
 *
 * RLS: toda tabela multiempresa recebe ENABLE + FORCE ROW LEVEL SECURITY + política
 * tenant_isolation por company_id, com GRANT ao nayara_runtime (só se o role existir) — o mesmo
 * padrão inline usado nas demais tabelas de real_estate/core (ver
 * 20260101000029-create-real_estate-properties.js e 20260101000871-create-core-external-refs.js).
 * O helper governance.apply_tenant_rls NÃO é usado aqui porque ele recusa (RAISE EXCEPTION)
 * qualquer tabela fora do schema governance — ver a função em
 * 20260101000800-create-governance-schema-and-permissions.js. group_id/company_id são NOT NULL.
 *
 * Reversível. Idempotente no que dá (IF NOT EXISTS / IF EXISTS).
 */
module.exports = {
  up: async (queryInterface) => {
    const sequelize = queryInterface.sequelize;
    await sequelize.transaction(async (transaction) => {
      const q = (sql) => sequelize.query(sql, { transaction });

      // --- Tabela principal: condomínio ---
      await q(`CREATE TABLE IF NOT EXISTS real_estate.condominiums (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        group_id uuid NOT NULL REFERENCES core.groups(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        company_id uuid NOT NULL REFERENCES core.companies(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        name varchar(255) NOT NULL,
        condominium_type varchar(80) NULL,
        manager_name varchar(255) NULL,
        zip_code varchar(16) NULL,
        street varchar(255) NULL,
        number varchar(32) NULL,
        district varchar(128) NULL,
        city varchar(128) NULL,
        state varchar(64) NULL,
        observation text NULL,
        latitude numeric(10, 7) NULL,
        longitude numeric(10, 7) NULL,
        monthly_fee_amount numeric(14, 2) NULL,
        payment_day integer NULL,
        floors integer NULL,
        is_own boolean NOT NULL DEFAULT false,
        status varchar(30) NOT NULL DEFAULT 'ACTIVE',
        landing_page_slug varchar(255) NULL,
        send_to_site boolean NOT NULL DEFAULT false,
        external_id varchar(128) NULL,
        attributes_json jsonb NULL,
        lock_version integer NOT NULL DEFAULT 0,
        created_by uuid NULL,
        updated_by uuid NULL,
        deleted_by uuid NULL,
        deleted_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT condominiums_status_chk CHECK (status IN ('ACTIVE', 'INACTIVE')),
        CONSTRAINT condominiums_payment_day_chk CHECK (payment_day IS NULL OR (payment_day >= 1 AND payment_day <= 31))
      )`);
      await q('CREATE INDEX IF NOT EXISTS condominiums_company_idx ON real_estate.condominiums (company_id)');
      await q('CREATE INDEX IF NOT EXISTS condominiums_company_name_idx ON real_estate.condominiums (company_id, name)');

      // --- Torres ---
      await q(`CREATE TABLE IF NOT EXISTS real_estate.condominium_towers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        group_id uuid NOT NULL REFERENCES core.groups(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        company_id uuid NOT NULL REFERENCES core.companies(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        condominium_id uuid NOT NULL REFERENCES real_estate.condominiums(id) ON UPDATE CASCADE ON DELETE CASCADE,
        name varchar(120) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
      await q('CREATE INDEX IF NOT EXISTS condominium_towers_cond_idx ON real_estate.condominium_towers (condominium_id)');

      // --- Características ---
      await q(`CREATE TABLE IF NOT EXISTS real_estate.condominium_characteristics (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        group_id uuid NOT NULL REFERENCES core.groups(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        company_id uuid NOT NULL REFERENCES core.companies(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        condominium_id uuid NOT NULL REFERENCES real_estate.condominiums(id) ON UPDATE CASCADE ON DELETE CASCADE,
        description varchar(255) NOT NULL,
        information text NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
      await q('CREATE INDEX IF NOT EXISTS condominium_characteristics_cond_idx ON real_estate.condominium_characteristics (condominium_id)');

      // --- Fotos (URLs externas vindas do legado; não passam pelo módulo de arquivos) ---
      await q(`CREATE TABLE IF NOT EXISTS real_estate.condominium_photos (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        group_id uuid NOT NULL REFERENCES core.groups(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        company_id uuid NOT NULL REFERENCES core.companies(id) ON UPDATE CASCADE ON DELETE RESTRICT,
        condominium_id uuid NOT NULL REFERENCES real_estate.condominiums(id) ON UPDATE CASCADE ON DELETE CASCADE,
        url text NOT NULL,
        sort_order integer NOT NULL DEFAULT 0,
        hide_on_site boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
      await q('CREATE INDEX IF NOT EXISTS condominium_photos_cond_idx ON real_estate.condominium_photos (condominium_id)');

      // --- FK aditiva: imóvel -> condomínio (nullable; preserva o idt_condominium do legado) ---
      await q(`ALTER TABLE real_estate.properties
        ADD COLUMN IF NOT EXISTS condominium_id uuid NULL
        REFERENCES real_estate.condominiums(id) ON UPDATE CASCADE ON DELETE SET NULL`);
      await q('CREATE INDEX IF NOT EXISTS properties_condominium_idx ON real_estate.properties (condominium_id)');

      // --- RLS por empresa em cada tabela nova ---
      const tables = [
        'real_estate.condominiums',
        'real_estate.condominium_towers',
        'real_estate.condominium_characteristics',
        'real_estate.condominium_photos',
      ];
      for (const t of tables) {
         
        await q(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`);
         
        await q(`ALTER TABLE ${t} FORCE ROW LEVEL SECURITY`);
         
        await q(`DO $do$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = '${t}'::regclass AND polname = 'tenant_isolation') THEN
            CREATE POLICY tenant_isolation ON ${t}
              USING (company_id = NULLIF(current_setting('app.company_id', true), '')::uuid)
              WITH CHECK (company_id = NULLIF(current_setting('app.company_id', true), '')::uuid);
          END IF;
          IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nayara_runtime') THEN
            GRANT SELECT, INSERT, UPDATE, DELETE ON ${t} TO nayara_runtime;
          END IF;
        END $do$`);
      }
    });
  },

  down: async (queryInterface) => {
    const sequelize = queryInterface.sequelize;
    await sequelize.transaction(async (transaction) => {
      const q = (sql) => sequelize.query(sql, { transaction });
      await q('ALTER TABLE real_estate.properties DROP COLUMN IF EXISTS condominium_id');
      await q('DROP TABLE IF EXISTS real_estate.condominium_photos');
      await q('DROP TABLE IF EXISTS real_estate.condominium_characteristics');
      await q('DROP TABLE IF EXISTS real_estate.condominium_towers');
      await q('DROP TABLE IF EXISTS real_estate.condominiums');
    });
  },
};
