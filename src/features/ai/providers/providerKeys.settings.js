'use strict';

/**
 * Chave de API dos provedores reais de IA guardada como setting criptografado da empresa (mesmo padrão da Clicksign e demais
 * integrações: `encrypted: true` em SETTINGS_SCHEMA, cifrada antes de tocar o banco, lida com getDecryptedSetting). É a via
 * "igual Clicksign" para cadastrar a credencial pela aba Integrações, em vez do cofre/conexão (M9-D202). O ProviderRegistry usa
 * esta chave para montar o adapter real sem depender de uma conexão no cofre (settingsBackedAdapter.js).
 *
 * Só quem tem ai:admin altera (prefixo `ai.` já cai sob AI_SETTING_PREFIXES em ai.settings.js + settingRestricted.js).
 */
const ANTHROPIC_API_KEY = 'ai.anthropic_api_key';
const OPENAI_API_KEY = 'ai.openai_api_key';

/** providerCode do catálogo -> chave de setting com a credencial. Só provedores reais entram aqui (o sandbox não tem chave). */
const SETTING_KEY_BY_PROVIDER = Object.freeze({
  anthropic: ANTHROPIC_API_KEY,
  openai: OPENAI_API_KEY,
});

const PROVIDER_KEY_SETTING_DEFAULTS = Object.freeze({
  [ANTHROPIC_API_KEY]: '',
  [OPENAI_API_KEY]: '',
});

const PROVIDER_KEY_SETTINGS_SCHEMA = {
  [ANTHROPIC_API_KEY]: { type: 'string', encrypted: true },
  [OPENAI_API_KEY]: { type: 'string', encrypted: true },
};

function settingKeyForProvider(code) {
  return SETTING_KEY_BY_PROVIDER[String(code)] || null;
}

module.exports = {
  ANTHROPIC_API_KEY,
  OPENAI_API_KEY,
  SETTING_KEY_BY_PROVIDER,
  PROVIDER_KEY_SETTING_DEFAULTS,
  PROVIDER_KEY_SETTINGS_SCHEMA,
  settingKeyForProvider,
};
