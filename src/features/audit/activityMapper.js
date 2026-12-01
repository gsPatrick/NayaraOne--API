'use strict';

// Mapeia uma linha crua de audit_log para uma ATIVIDADE legível por qualquer usuário:
// quem fez, o que fez, sobre qual entidade (com nome), categoria (p/ cor no front), ícone e detalhe.
// O log guarda ações variadas: uppercase (CREATE/UPDATE/...) e pontilhadas (dominio.entidade.verbo).

// Entidade -> rótulo + artigo (gênero) + categoria base + rota no front
const ENTITIES = {
  Property: { label: 'imóvel', article: 'o', category: 'property', href: (id) => `/painel/imoveis/${id}` },
  Person: { label: 'contato', article: 'o', category: 'people', href: () => '/painel/pessoas' },
  Opportunity: { label: 'oportunidade', article: 'a', category: 'crm', href: () => '/painel/crm' },
  PropertyRadar: { label: 'radar', article: 'o', category: 'crm', href: () => '/painel/radar' },
  Company: { label: 'empresa', article: 'a', category: 'company', href: () => '/painel/empresas' },
  User: { label: 'usuário', article: 'o', category: 'auth', href: () => '/painel/usuarios' },
  Contract: { label: 'contrato', article: 'o', category: 'legal', href: () => '/painel/contratos' },
  InsurancePolicy: { label: 'apólice', article: 'a', category: 'finance' },
  Task: { label: 'tarefa', article: 'a', category: 'crm' },
  PurchaseRequest: { label: 'requisição de compra', article: 'a', category: 'compras' },
  PurchaseOrder: { label: 'ordem de compra', article: 'a', category: 'compras' },
  GoodsReceipt: { label: 'recebimento', article: 'o', category: 'compras' },
  Message: { label: 'mensagem', article: 'a', category: 'crm' },
  RuleVersion: { label: 'regra', article: 'a', category: 'legal' },
  LeaseObligationCycle: { label: 'ciclo de locação', article: 'o', category: 'finance' },
  UtilityObligation: { label: 'obrigação', article: 'a', category: 'finance' },
  OwnershipTransferTask: { label: 'transferência de titularidade', article: 'a', category: 'finance' },
};

// Ações em maiúsculas (CRUD + login + status)
const UPPER = {
  CREATE: { verb: 'criou', category: 'create', icon: 'plus' },
  UPDATE: { verb: 'atualizou', category: 'update', icon: 'settings' },
  DELETE: { verb: 'excluiu', category: 'delete', icon: 'trash' },
  LOGIN: { verb: 'entrou no sistema', category: 'auth', icon: 'logout', noEntity: true },
  LOGOUT: { verb: 'saiu do sistema', category: 'auth', icon: 'logout', noEntity: true },
  STATUS_CHANGE: { verb: 'alterou o status', category: 'status', icon: 'shield' },
};

// Domínio (1º segmento da ação pontilhada) -> categoria + ícone
const DOMAIN = {
  billing: { category: 'finance', icon: 'money' },
  finance: { category: 'finance', icon: 'money' },
  crm: { category: 'crm', icon: 'chart' },
  legal: { category: 'legal', icon: 'document' },
  contracts: { category: 'legal', icon: 'document' },
  people: { category: 'people', icon: 'users' },
  procurement: { category: 'compras', icon: 'document' },
  marketing: { category: 'marketing', icon: 'chart' },
  integrations: { category: 'integration', icon: 'settings' },
  ai: { category: 'ia', icon: 'radar' },
  correspondent: { category: 'finance', icon: 'money' },
  governance: { category: 'governance', icon: 'shield' },
  security: { category: 'auth', icon: 'shield' },
  auth: { category: 'auth', icon: 'logout' },
  inventory: { category: 'estoque', icon: 'building' },
  properties: { category: 'property', icon: 'building' },
  condominium: { category: 'property', icon: 'building' },
};

// Verbos comuns no fim de ações pontilhadas -> texto legível (pt-BR)
const VERBS = {
  create: 'criou', created: 'criou', update: 'atualizou', updated: 'atualizou',
  delete: 'removeu', removed: 'removeu', cancelled: 'cancelou', canceled: 'cancelou',
  start: 'iniciou', started: 'iniciou', overdue: 'marcou como vencido',
  publish: 'publicou', published: 'publicou', confirmed: 'confirmou', confirm: 'confirmou',
  view: 'visualizou', read: 'consultou', export: 'exportou', list: 'listou',
  login: 'entrou no sistema', logout: 'saiu do sistema',
  sign: 'assinou', signed: 'assinou', reverse: 'estornou', reversed: 'estornou',
  transition: 'avançou', approve: 'aprovou', approved: 'aprovou', reject: 'rejeitou', rejected: 'rejeitou',
  send: 'enviou', sent: 'enviou', pay: 'pagou', paid: 'pagou', receive: 'recebeu', received: 'recebeu',
  recorded: 'registrou', opened: 'abriu', closed: 'fechou', completed: 'concluiu', generated: 'gerou',
  failed: 'falhou', skipped: 'pulou', uploaded: 'enviou', attached: 'anexou', moved: 'moveu', assigned: 'atribuiu',
  renewal_quote: 'cotou renovação', renewal_quote_skipped: 'pulou cotação de renovação',
  renewal_quote_failed: 'falhou ao cotar renovação', link_attempt: 'tentou vincular',
  deadline: 'registrou prazo', cancelled_window_expired: 'expirou a janela de cancelamento',
  task_create: 'criou tarefa', task_created: 'criou tarefa',
};

// Último segmento de um entityType (pontilhado ou não) -> rótulo pt
const ENTITY_WORDS = {
  person: 'pessoa', people: 'pessoa', property: 'imóvel', properties: 'imóvel',
  opportunity: 'oportunidade', contract: 'contrato', policy: 'apólice', user: 'usuário',
  company: 'empresa', task: 'tarefa', message: 'mensagem', radar: 'radar',
  dlp: 'dado sensível', order: 'ordem', request: 'requisição', receipt: 'recebimento',
  condominium: 'condomínio',
};

function entityWord(entityType) {
  const last = String(entityType || '').split('.').pop().replace(/([a-z])([A-Z])/g, '$1_$2').split('_').pop().toLowerCase();
  return ENTITY_WORDS[last] || humanize(entityType);
}

function humanize(seg) {
  return String(seg || '').replace(/[._]+/g, ' ').trim();
}

function toTitleWords(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Converte UPPER_SNAKE (PURCHASE_REQUEST_CREATED) em algo legível
function humanizeUpperSnake(action) {
  const parts = action.toLowerCase().split('_');
  const last = parts[parts.length - 1];
  const verb = VERBS[last];
  if (verb) return { verb, rest: humanize(parts.slice(0, -1).join(' ')) };
  return { verb: humanize(action.toLowerCase()), rest: '' };
}

function interpret(action) {
  if (UPPER[action]) return { kind: 'upper', ...UPPER[action] };

  if (action.includes('.')) {
    const parts = action.split('.');
    const domain = DOMAIN[parts[0]] || { category: 'other', icon: 'document' };
    const verbKey = parts[parts.length - 1];
    const verb = VERBS[verbKey] || humanize(verbKey);
    const subject = parts.length >= 3 ? humanize(parts[parts.length - 2]) : '';
    return { kind: 'dotted', verb, subject, category: domain.category, icon: domain.icon };
  }

  if (/^[A-Z0-9_]+$/.test(action)) {
    const { verb, rest } = humanizeUpperSnake(action);
    return { kind: 'snake', verb, subject: rest, category: 'other', icon: 'document' };
  }

  return { kind: 'raw', verb: humanize(action), subject: '', category: 'other', icon: 'document' };
}

/**
 * Monta a atividade enriquecida.
 * @param {object} row linha do AuditLog (com id, userId, action, entityType, entityId, reason, occurredAt)
 * @param {object} ctx { actorName, entityName } nomes já resolvidos (ou null)
 */
function buildActivity(row, ctx = {}) {
  const info = interpret(row.action);
  const entity = ENTITIES[row.entityType] || null;
  const entityLabel = entity ? entity.label : (row.entityType ? entityWord(row.entityType) : '');
  const actorName = ctx.actorName || 'Sistema';
  const entityName = ctx.entityName || null;

  const category = info.category || (entity && entity.category) || 'other';
  const icon = info.icon || 'document';

  let title;
  if (info.kind === 'upper') {
    if (info.noEntity) {
      title = `${actorName} ${info.verb}`;
    } else {
      const alvo = `${entity ? entity.article + ' ' : ''}${entityLabel}`.trim();
      title = `${actorName} ${info.verb} ${alvo}${entityName ? ` ${entityName}` : ''}`;
    }
  } else {
    // ação pontilhada: usa o "assunto" (2º-a-último segmento) em pt quando houver
    const subjectWord = info.subject ? (ENTITY_WORDS[info.subject] || info.subject) : '';
    const alvo = entityName || (subjectWord ? '' : entityLabel);
    title = `${actorName} ${info.verb}${subjectWord ? ` ${subjectWord}` : ''}${alvo ? ` ${alvo}` : ''}`;
  }
  title = title.replace(/\s+/g, ' ').trim();

  return {
    id: row.id,
    occurredAt: row.occurredAt,
    action: row.action,
    category,
    icon,
    actor: row.userId ? { id: row.userId, name: actorName, avatarUrl: ctx.actorAvatarUrl || null } : null,
    actorName,
    title: toTitleWords(title),
    entity: row.entityType
      ? {
          type: row.entityType,
          id: row.entityId || null,
          label: entityLabel,
          name: entityName,
          href: entity && entity.href && row.entityId ? entity.href(row.entityId) : null,
        }
      : null,
    detail: row.reason || null,
  };
}

module.exports = { buildActivity, ENTITIES };
