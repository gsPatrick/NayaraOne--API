'use strict';

/**
 * Marco 10 — Promove a primeira-classe os campos do condomínio do sistema antigo (msys) que a
 * primeira versão do módulo havia deixado só dentro de attributes_json->'raw'.
 *
 * Motivo: a cliente troca de sistema e "não pode perder nada", e o módulo precisa ficar
 * "igual tem no do antigo" — editável no front, não só preservado em jsonb. Estas colunas espelham
 * 1:1 as colunas correspondentes de legado_msys.condominium (ver o levantamento read-only do msys
 * em Marco10/ — MODULO_CONDOMINIO_MSYS). Todas ADITIVAS e nullable: nenhuma coluna existente é
 * alterada ou removida, nenhum dado é tocado. Reversível.
 *
 * Mapa coluna nova  <-  coluna legada:
 *   register_status         <- ind_status_register   (condominium|launch|allotment|plant)
 *   address_observation     <- des_observation       (observação da linha de endereço)
 *   complement_condominium  <- des_observation_condominium
 *   apartment               <- num_apartment
 *   address_floor           <- num_floor
 *   address_block           <- num_block
 *   land_lot                <- num_land_lot
 *   land_block              <- num_land_block
 *   legacy_number           <- num_condominium
 *   has_many_ceps           <- flg_many_cep
 *   internal_ceps           <- num_internal_ceps
 *   has_many_towers         <- flg_many_towers
 *   no_visit_authorization  <- flg_authorization_visit     ("Não necessita de autorização para visita")
 *   no_plates_allowed       <- flg_not_allow_bands_plates   ("Não permite colocação de placas")
 *   photo_location          <- ind_photo_location   ('B' -> BEFORE | outro -> AFTER)
 *   street_latitude         <- num_latitude_street
 *   street_longitude        <- num_longitude_street
 *   street_heading          <- heading_street
 *   street_pitch            <- pitch_street
 *   street_zoom             <- zoom_street
 */
const COLS = [
  ['register_status', 'varchar(20) NULL'],
  ['address_observation', 'varchar(255) NULL'],
  ['complement_condominium', 'varchar(255) NULL'],
  ['apartment', 'varchar(32) NULL'],
  ['address_floor', 'varchar(32) NULL'],
  ['address_block', 'varchar(32) NULL'],
  ['land_lot', 'varchar(32) NULL'],
  ['land_block', 'varchar(32) NULL'],
  ['legacy_number', 'varchar(32) NULL'],
  ['has_many_ceps', 'boolean NOT NULL DEFAULT false'],
  ['internal_ceps', 'text NULL'],
  ['has_many_towers', 'boolean NOT NULL DEFAULT false'],
  ['no_visit_authorization', 'boolean NOT NULL DEFAULT false'],
  ['no_plates_allowed', 'boolean NOT NULL DEFAULT false'],
  ['photo_location', "varchar(10) NOT NULL DEFAULT 'BEFORE'"],
  ['street_latitude', 'numeric(10, 7) NULL'],
  ['street_longitude', 'numeric(10, 7) NULL'],
  ['street_heading', 'numeric(10, 4) NULL'],
  ['street_pitch', 'numeric(10, 4) NULL'],
  ['street_zoom', 'numeric(10, 4) NULL'],
];

module.exports = {
  up: async (queryInterface) => {
    const sequelize = queryInterface.sequelize;
    await sequelize.transaction(async (transaction) => {
      const q = (sql) => sequelize.query(sql, { transaction });
      for (const [name, type] of COLS) {
        await q(`ALTER TABLE real_estate.condominiums ADD COLUMN IF NOT EXISTS ${name} ${type}`);
      }
      await q(`ALTER TABLE real_estate.condominiums
        DROP CONSTRAINT IF EXISTS condominiums_register_status_chk,
        ADD CONSTRAINT condominiums_register_status_chk CHECK (
          register_status IS NULL OR register_status IN ('condominium', 'launch', 'allotment', 'plant')
        )`);
      await q(`ALTER TABLE real_estate.condominiums
        DROP CONSTRAINT IF EXISTS condominiums_photo_location_chk,
        ADD CONSTRAINT condominiums_photo_location_chk CHECK (photo_location IN ('BEFORE', 'AFTER'))`);
    });
  },

  down: async (queryInterface) => {
    const sequelize = queryInterface.sequelize;
    await sequelize.transaction(async (transaction) => {
      const q = (sql) => sequelize.query(sql, { transaction });
      await q('ALTER TABLE real_estate.condominiums DROP CONSTRAINT IF EXISTS condominiums_register_status_chk');
      await q('ALTER TABLE real_estate.condominiums DROP CONSTRAINT IF EXISTS condominiums_photo_location_chk');
      for (const [name] of COLS) {
        await q(`ALTER TABLE real_estate.condominiums DROP COLUMN IF EXISTS ${name}`);
      }
    });
  },
};
