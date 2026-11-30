'use strict';

// Permissões base do papel ADMIN (mesma lista do scripts/seed-dev.js; os governance:* entram pelo ALL_CODES no script principal).
const ADMIN_PERMISSIONS = [
  'groups:create', 'groups:read', 'groups:update', 'groups:delete',
  'companies:create', 'companies:read', 'companies:update', 'companies:delete',
  'units:create', 'units:read', 'units:update', 'units:delete',
  'users:create', 'users:read', 'users:update', 'users:delete',
  'memberships:create', 'memberships:read', 'memberships:update', 'memberships:delete',
  'roles:create', 'roles:read', 'roles:update', 'roles:delete',
  'people:create', 'people:read', 'people:update', 'people:delete',
  'properties:create', 'properties:read', 'properties:update', 'properties:delete', 'properties:internal',
  'crm:opportunities:create', 'crm:opportunities:read', 'crm:opportunities:update', 'crm:opportunities:delete',
  'crm:visits:create', 'crm:visits:read', 'crm:visits:update', 'crm:visits:delete',
  'crm:messages:create', 'crm:messages:read', 'crm:messages:update', 'crm:messages:delete',
  'crm:tasks:create', 'crm:tasks:read',
  'crm:proposals:create', 'crm:proposals:read', 'crm:proposals:update',
  'crm:dashboard:read',
  'crm:feedback:create', 'crm:feedback:read', 'crm:feedback:update',
  'crm:opportunities:export',
  'radar:create', 'radar:read', 'radar:update', 'radar:delete',
  'finance:read', 'finance:create', 'finance:update',
  'finance:settle', 'finance:approve', 'finance:reconcile', 'finance:bankAccounts',
  'legal:read', 'legal:create', 'legal:update',
  'legal:sign', 'legal:approve', 'contracts.version.approve', 'legal:deliverKeys', 'lease.keys.deliver', 'legal:waive', 'legal:evidence:export',
  'construction:read', 'construction:create', 'construction:update', 'construction:approve', 'construction:delete',
  'audit:read',
  'billing:create', 'billing:read', 'billing:update', 'billing:approve',
  'settings:read', 'settings:update',
  'inventory:create', 'inventory:read', 'inventory:update', 'inventory:approve',
  'procurement:create', 'procurement:read', 'procurement:approve',
];

module.exports = { ADMIN_PERMISSIONS };
