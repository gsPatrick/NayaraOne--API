'use strict';

/**
 * Catálogo PADRÃO de modelos por provedor real, usado só no caminho "igual Clicksign" (settingsBackedAdapter.js), onde a
 * credencial vem de um setting e não há conexão no cofre para carregar `config_json.models`. Normalmente esse catálogo é
 * configuração por conexão (preço/região/retenção/safetyTier são decisões comerciais e de contrato — HttpModelAdapter deixa
 * isso fora do código de propósito). Aqui ele é um PADRÃO editável para a chave já valer sem o usuário ter que digitar JSON.
 *
 * Formato: o do config_json da conexão (connectionConfig.schema.js) — campos `maxInput`/`maxOutput`, que o adapter converte em
 * maxInputTokens/maxOutputTokens. Decisão do implementador (M9, "lacunas ficam com o implementador"): ids da família Claude
 * atual e preços de tabela como ponto de partida; o administrador ajusta conforme o contrato real com o fornecedor.
 */

// Claude (Anthropic). generate + visão + structured output + tool use; sem embeddings (o AnthropicAdapter só faz generate).
const ANTHROPIC_MODELS = [
  {
    model: 'claude-opus-5-5', classe: 'ADVANCED',
    generate: true, embed: false, transcribe: false, vision: true, structuredOutput: true, toolUse: true,
    maxInput: 200000, maxOutput: 64000, p95LatencyMs: 20000,
    dataRetention: 'NONE', region: 'global',
    pricePerMTokIn: 15, pricePerMTokOut: 75, safetyTier: 3, cheaperAlternative: 'claude-sonnet-5-5',
  },
  {
    model: 'claude-sonnet-5-5', classe: 'ADVANCED',
    generate: true, embed: false, transcribe: false, vision: true, structuredOutput: true, toolUse: true,
    maxInput: 200000, maxOutput: 64000, p95LatencyMs: 12000,
    dataRetention: 'NONE', region: 'global',
    pricePerMTokIn: 3, pricePerMTokOut: 15, safetyTier: 3, cheaperAlternative: 'claude-haiku-5-5',
  },
  {
    model: 'claude-haiku-5-5', classe: 'SMALL',
    generate: true, embed: false, transcribe: false, vision: true, structuredOutput: true, toolUse: true,
    maxInput: 200000, maxOutput: 32000, p95LatencyMs: 6000,
    dataRetention: 'NONE', region: 'global',
    pricePerMTokIn: 1, pricePerMTokOut: 5, safetyTier: 2,
  },
];

// OpenAI. Só modelos de geração no padrão (o adapter também sabe embeddings, mas um modelo EMBEDDING fica a cargo do admin).
const OPENAI_MODELS = [
  {
    model: 'gpt-4o', classe: 'ADVANCED',
    generate: true, embed: false, transcribe: false, vision: true, structuredOutput: true, toolUse: true,
    maxInput: 128000, maxOutput: 16384, p95LatencyMs: 15000,
    dataRetention: 'NONE', region: 'global',
    pricePerMTokIn: 2.5, pricePerMTokOut: 10, safetyTier: 2, cheaperAlternative: 'gpt-4o-mini',
  },
  {
    model: 'gpt-4o-mini', classe: 'SMALL',
    generate: true, embed: false, transcribe: false, vision: true, structuredOutput: true, toolUse: true,
    maxInput: 128000, maxOutput: 16384, p95LatencyMs: 8000,
    dataRetention: 'NONE', region: 'global',
    pricePerMTokIn: 0.15, pricePerMTokOut: 0.6, safetyTier: 2,
  },
];

const DEFAULT_MODELS_BY_PROVIDER = Object.freeze({
  anthropic: ANTHROPIC_MODELS,
  openai: OPENAI_MODELS,
});

/** Config_json padrão para a conexão sintética do caminho settings-backed. Vazio ([]) se o provedor não tem padrão. */
function defaultConnectionConfig(code) {
  const models = DEFAULT_MODELS_BY_PROVIDER[String(code)] || [];
  return { region: 'global', data_retention: 'NONE', models };
}

module.exports = { DEFAULT_MODELS_BY_PROVIDER, defaultConnectionConfig };
