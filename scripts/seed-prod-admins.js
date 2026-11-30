'use strict';

// Bootstrap de PRODUÇÃO: cria o tenant "Nayara One" (group+company), o papel ADMIN com todas as permissões,
// e os 2 usuários admin (cliente + dev do Patrick) com SENHAS TEMPORÁRIAS FORTES. As senhas NUNCA são impressas
// no stdout — vão só para CREDS_OUT (arquivo local 600). Idempotente (findOrCreate). Rodar com DATABASE_URL apontando
// para a produção (como superuser nayaraone, para o bootstrap do primeiro tenant). Adaptado de scripts/seed-dev.js.

const crypto = require('node:crypto');
const fs = require('node:fs');
const bcrypt = require('bcryptjs');
const { sequelize, Group, Company, User, UserMembership, Role, Permission, RolePermission } = require('../src/models');
const { ALL_CODES: GOVERNANCE_CODES } = require('../src/features/core-governance/governance.permissions');
const { ADMIN_PERMISSIONS: BASE } = require('./seed-prod-admins.perms');

const CREDS_OUT = process.env.CREDS_OUT || `${process.env.HOME}/.nayara/prod-credenciais.txt`;
// Dados reais da empresa (fonte: registro da própria agência no sistema legado msys — PERSON pessoa 3).
const COMPANY = process.env.PROD_COMPANY_NAME || 'Nayara Negócios Imobiliários';
const LEGAL_NAME = 'Nayara Empreendimentos Imobiliários e Urbanismo Eireli';
const TAX_ID = '30892330000108'; // CNPJ 30.892.330/0001-08
const ADMINS = [
  { email: 'nayarafcteodoro@gmail.com', name: 'Nayara Teodoro', papel: 'Administradora (cliente)' },
  { email: 'patricksiqueira.developer@gmail.com', name: 'Patrick Siqueira', papel: 'Administrador (dev)' },
];

// Senha temporária forte e legível (evita 0/O/l/1), 16 chars com classes garantidas.
function tempPassword() {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#$%&*?-_'];
  const pick = (s) => s[crypto.randomInt(s.length)];
  let out = sets.map(pick); // garante 1 de cada classe
  const all = sets.join('');
  while (out.length < 16) out.push(pick(all));
  // embaralha
  for (let i = out.length - 1; i > 0; i -= 1) { const j = crypto.randomInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join('');
}

const ADMIN_PERMISSIONS = [...BASE, ...GOVERNANCE_CODES];

async function upsertPermissions() {
  const permissions = [];
  for (const code of ADMIN_PERMISSIONS) {
    const [permission] = await Permission.findOrCreate({
      where: { code },
      defaults: { code, description: `Permissão ADMIN: ${code}`, riskLevel: 'LOW' },
    });
    permissions.push(permission);
  }
  return permissions;
}

async function run() {
  await sequelize.authenticate();
  console.log('[seed-prod] conectado. Tenant:', COMPANY);

  const [group] = await Group.findOrCreate({
    where: { name: COMPANY },
    defaults: { name: COMPANY, legalName: LEGAL_NAME, status: 'ACTIVE' },
  });
  const permissions = await upsertPermissions();

  const creds = [];
  for (const a of ADMINS) {
    let user = await User.findOne({ where: { email: a.email } });
    let senha = null;
    if (!user) {
      senha = tempPassword();
      user = await User.create({ name: a.name, email: a.email, passwordHash: await bcrypt.hash(senha, 12), status: 'ACTIVE' });
    }
    creds.push({ ...a, userId: user.id, senha });
  }

  const { company, role } = await sequelize.transaction(async (transaction) => {
    await sequelize.query('SET LOCAL app.group_id = :g', { replacements: { g: group.id }, transaction });
    const [companyRow] = await Company.findOrCreate({
      where: { groupId: group.id, name: COMPANY },
      defaults: { groupId: group.id, name: COMPANY, legalName: LEGAL_NAME, taxId: TAX_ID, status: 'ACTIVE' },
      transaction,
    });
    await sequelize.query('SET LOCAL app.company_id = :c', { replacements: { c: companyRow.id }, transaction });
    const [roleRow] = await Role.findOrCreate({
      where: { groupId: group.id, companyId: companyRow.id, name: 'ADMIN' },
      defaults: { groupId: group.id, companyId: companyRow.id, name: 'ADMIN', description: 'Administrador do tenant (todas as permissões).', isSystem: true },
      transaction,
    });
    for (const permission of permissions) {
      await RolePermission.findOrCreate({ where: { roleId: roleRow.id, permissionId: permission.id }, transaction });
    }
    for (const c of creds) {
      await UserMembership.findOrCreate({
        where: { userId: c.userId, groupId: group.id, companyId: companyRow.id },
        defaults: { userId: c.userId, groupId: group.id, companyId: companyRow.id, roleId: roleRow.id, status: 'ACTIVE' },
        transaction,
      });
    }
    return { company: companyRow, role: roleRow };
  });

  // Credenciais: só para o arquivo local (600). Senha null = usuário já existia (não recriada).
  const linhas = [
    `# Credenciais admin de PRODUÇÃO — Nayara One. PRIVADO (600). Repasse por canal seguro; TROCAR no 1o acesso.`,
    `# Gerado em ${new Date().toISOString()}. Tenant group=${group.id} company=${company.id} roleADMIN=${role.id}`,
    ...creds.map((c) => `${c.papel}\temail: ${c.email}\tsenha: ${c.senha || '(já existia — não alterada)'}`),
    ``,
  ].join('\n');
  fs.writeFileSync(CREDS_OUT, linhas, { mode: 0o600 });

  console.log('[seed-prod] OK. group=%s company=%s role=%s. Usuarios: %s', group.id, company.id, role.id, creds.map((c) => c.email).join(', '));
  console.log('[seed-prod] Senhas (temporárias) gravadas SOMENTE em:', CREDS_OUT);
  await sequelize.close();
}

run().catch((err) => { console.error('[seed-prod] FALHA:', err.message); process.exitCode = 1; });
