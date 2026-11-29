'use strict';

/**
 * Marco 10 — Estende core_extref_entity_chk para aceitar 'CONDOMINIUM'.
 *
 * core.external_refs preserva o ID legado (idt_condominium do msys) ligado ao registro novo. O
 * CHECK original (20260101000871) não listava CONDOMINIUM, então a carga do condomínio não teria
 * onde gravar a origem de forma canônica. Em vez de desviar para migracao_extra, estendemos o
 * catálogo de tipos de entidade de forma ADITIVA (só acrescenta um valor permitido; não remove
 * nenhum, não altera dado existente). Reversível.
 */
const ENTITY_TYPES = [
  'PERSON', 'PROPERTY', 'SUPPLIER', 'CONTRACT', 'FINANCIAL_ENTRY', 'LEAD', 'VISIT',
  'PROPOSAL', 'PROJECT', 'PROJECT_STAGE', 'LEGAL_CASE', 'LEGAL_DEADLINE',
];

function chkSql(values) {
  const list = values.map((v) => `'${v}'`).join(', ');
  return `ALTER TABLE core.external_refs
    DROP CONSTRAINT IF EXISTS core_extref_entity_chk,
    ADD CONSTRAINT core_extref_entity_chk CHECK (entity_type IN (${list}))`;
}

module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(chkSql([...ENTITY_TYPES, 'CONDOMINIUM']));
  },

  down: async (queryInterface) => {
    // Só volta ao catálogo anterior se não houver linha CONDOMINIUM (senão o CHECK recusaria).
    const [rows] = await queryInterface.sequelize.query(
      "SELECT 1 FROM core.external_refs WHERE entity_type = 'CONDOMINIUM' LIMIT 1"
    );
    if (rows.length === 0) {
      await queryInterface.sequelize.query(chkSql(ENTITY_TYPES));
    }
  },
};
