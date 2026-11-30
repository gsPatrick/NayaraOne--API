'use strict';

/**
 * Índice PARCIAL em finance.financial_entries (reversal_of_entry_id) — higiene/escalabilidade.
 *
 * A função finance.entry_realized_by_children(id) é chamada POR LINHA no scan de lançamentos em aberto e, para cada baixa
 * filha, soma os estornos que apontam para ela: `... WHERE x.reversal_of_entry_id = c.id ...`. As demais colunas quentes já
 * têm índice — parent_entry_id (financial_entries_parent_entry_idx, migration 006606) e a leitura do BI por
 * (company_id, nature, status, due_at|settled_at) — mas reversal_of_entry_id não tinha nenhum: a busca de estornos por
 * lançamento virava varredura.
 *
 * MEDIDO no staging (30/11/2026): aplicar este índice NÃO mudou o tempo de GET /finance/health (~1,5 s) nem de
 * /finance/nay/insights (~1,7 s) — porque hoje há POUCOS estornos, então essa subquery já era barata; o custo do relatório
 * está nas ~8 queries agregadas sequenciais sobre ledger/financial_entries (mesma transação de tenant, sem paralelizar). O
 * índice fica porque é correto e barato (coluna tipo-FK, parcial, ~zero na escrita) e passa a importar conforme os estornos
 * crescerem. NÃO altera nenhum número do relatório: só o plano de execução. Um ganho real exigiria um read-model/cache do
 * relatório semanal — mudança deliberada, fora do escopo desta migration.
 *
 * Tabela operacional quente: CONCURRENTLY, sem transação; índice inválido de uma criação interrompida é refeito.
 */
const NOME = 'financial_entries_reversal_of_entry_idx';
const COLUNAS = 'reversal_of_entry_id';
const FILTRO = 'reversal_of_entry_id IS NOT NULL';

module.exports = {
  async up(queryInterface) {
    const q = (sql) => queryInterface.sequelize.query(sql);
    const [[atual]] = await q(`SELECT i.indisvalid AS valido FROM pg_class c JOIN pg_index i ON i.indexrelid = c.oid
                                JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'finance' AND c.relname = '${NOME}'`);
    if (atual && atual.valido) return;
    if (atual) await q(`DROP INDEX CONCURRENTLY IF EXISTS finance.${NOME}`);
    await q(`CREATE INDEX CONCURRENTLY IF NOT EXISTS ${NOME} ON finance.financial_entries (${COLUNAS}) WHERE ${FILTRO}`);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`DROP INDEX CONCURRENTLY IF EXISTS finance.${NOME}`);
  },
};
