'use strict';

const { randomUUID } = require('crypto');

/**
 * Marco 10 — Catálogo de permissões "condominium:*" + concessão ao papel ADMIN, na MESMA leva
 * das rotas que as exigem (requirePermission). Sem o seed + grant ao ADMIN, nenhum usuário (nem
 * admin) consegue usar os endpoints, mesmo com o código 100% funcional — mesma classe de bug já
 * corrigida nos módulos construction/finance/inventory/procurement (ver
 * 20260101000256-seed-and-grant-inventory-permissions.js). core.companies/core.roles têm FORCE
 * RLS: a concessão cross-tenant desliga o FORCE só durante a migration e o religa no finally.
 */
const CODES = [
  ['condominium:create', 'Cadastrar condomínios, torres, características e fotos.', 'MEDIUM'],
  ['condominium:read', 'Consultar condomínios e seus detalhes.', 'LOW'],
  ['condominium:update', 'Editar condomínios cadastrados.', 'MEDIUM'],
  ['condominium:delete', 'Excluir condomínios.', 'HIGH'],
];

module.exports = {
  up: async (queryInterface) => {
    const sequelize = queryInterface.sequelize;

    for (const [code, description, risk] of CODES) {
       
      await sequelize.query(
        `INSERT INTO core.permissions (id, code, description, risk_level, created_at, updated_at)
         SELECT :id, :code, :description, :risk, now(), now()
         WHERE NOT EXISTS (SELECT 1 FROM core.permissions WHERE code = :code)`,
        { replacements: { id: randomUUID(), code, description, risk } }
      );
    }

    await sequelize.query('ALTER TABLE core.companies NO FORCE ROW LEVEL SECURITY');
    await sequelize.query('ALTER TABLE core.roles NO FORCE ROW LEVEL SECURITY');
    try {
      await sequelize.query(
        `INSERT INTO core.role_permissions (id, role_id, permission_id, created_at, updated_at)
         SELECT gen_random_uuid(), r.id, p.id, now(), now()
         FROM core.roles r
         CROSS JOIN core.permissions p
         WHERE r.name = 'ADMIN'
           AND p.code = ANY(ARRAY[:codes])
           AND NOT EXISTS (
             SELECT 1 FROM core.role_permissions rp
             WHERE rp.role_id = r.id AND rp.permission_id = p.id
           )`,
        { replacements: { codes: CODES.map((c) => c[0]) } }
      );
    } finally {
      await sequelize.query('ALTER TABLE core.companies FORCE ROW LEVEL SECURITY');
      await sequelize.query('ALTER TABLE core.roles FORCE ROW LEVEL SECURITY');
    }
  },

  down: async () => {
    // Concessão/catálogo de permissão não é revertido automaticamente (mesmo padrão das demais).
  },
};
