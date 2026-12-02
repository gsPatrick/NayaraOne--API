'use strict';

const { buildAdapterCtx } = require('../../integrations/registry/adapterCtx');
const { getServerEnvironment } = require('../../integrations');
const { SecretValue } = require('../../integrations/secrets');
const { getDecryptedSetting } = require('../../settings/settings.service');
const { settingKeyForProvider } = require('./providerKeys.settings');
const { defaultConnectionConfig } = require('./providerModelDefaults');

/**
 * Via "igual Clicksign" para a credencial de IA (M9-D202, decisão do dono): em vez de uma conexão com segredo no cofre, a chave
 * do provedor real vem de um setting criptografado da empresa (providerKeys.settings.js). Este módulo monta o adapter com o
 * mesmo `ctx` das integrações, só trocando o leitor de segredo para revelar a chave do setting — nada mais do fluxo muda
 * (hosts de saída, timeouts, cliente HTTP, auditoria de egress seguem idênticos).
 */

/** Hosts declarados pelo adapter (mesma leniência do adapterRegistry.resolve). */
function declaredHosts(AdapterClass) {
  try { return new AdapterClass(null).allowedHosts(); } catch { return []; }
}

/**
 * Monta o adapter real a partir da chave no setting, ou devolve null se a empresa não cadastrou chave para este provedor.
 * `AdapterClass` vem do ProviderRegistry (evita ciclo de require).
 */
async function settingsBackedAdapter(AdapterClass, code, tenant, transaction) {
  const settingKey = settingKeyForProvider(code);
  if (!settingKey) return null;
  const key = await getDecryptedSetting(settingKey, tenant, transaction, null);
  if (!key) return null;

  // Conexão sintética (sem id no banco, sem cofre): só o que o ctx das integrações precisa para IA.
  const connection = {
    id: `settings:${code}`,
    providerCode: String(code),
    environment: getServerEnvironment(),
    apiVersion: null,
    // Catálogo de modelos padrão (editável) para a chave valer sem precisar de uma conexão no cofre com config_json.models.
    configJson: defaultConnectionConfig(code),
    policyJson: {},
  };
  const ctx = await buildAdapterCtx(connection, tenant, transaction, { adapterHosts: declaredHosts(AdapterClass) });
  // O contrato esperado por AIProviderAdapter.apiKey(): (await ctx.secret()).value.reveal().
  const ctxComSegredo = Object.freeze({ ...ctx, secret: () => ({ value: new SecretValue(key) }) });
  return new AdapterClass(ctxComSegredo);
}

/** Só diz se existe chave configurada para o provedor (sem revelar o valor), para montar a lista de ativos. */
async function hasSettingsBackedKey(code, tenant, transaction) {
  const settingKey = settingKeyForProvider(code);
  if (!settingKey) return false;
  const key = await getDecryptedSetting(settingKey, tenant, transaction, null);
  return Boolean(key);
}

module.exports = { settingsBackedAdapter, hasSettingsBackedKey };
