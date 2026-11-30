# DR — Cenário 1: Banco de dados corrompido / perda de dados

> Marco 10, gate #15 (caderno §11). Runbook por cenário: **trigger · incident commander · sequência · restore point · validação · comunicação**.
> Escopo: corrupção lógica/física do PostgreSQL, perda de dados por DELETE/UPDATE em massa indevido, corrupção de página/índice, falha de disco.
>
> **Referências (não duplicar — seguir a mecânica detalhada lá):**
> - `Marco10/backup-restore-dr/RUNBOOK_BACKUP_RESTORE_DR.md` (backup, restore drill, PITR, validação) — fonte canônica de comandos.
> - `Maturacao/RESTORE_REPLAY_RUNBOOK.md` (restore/replay financeiro-jurídico com hash, idempotência pós-restore).
> - `ops/incident-response/PLANO_IR.md` (severidades P0–P3, papéis, ciclo NIST, LGPD).
> - `docs/runbooks/banco-indisponivel-pagamento-incerto-estorno.md` (pagamento incerto durante a janela).
> - `docs/runbooks/DR_CENARIOS_MARCO10.md` — Cenário A (resumo).

## 1. Trigger (detecção/alerta)
- Erros de integridade do Postgres: `could not read block`, `invalid page header`, checksum de página, `index contains unexpected zero page`.
- Falha de constraint/consistência em reconciliação financeira ou jurídica (somatórios não batem; `financial_entries` divergente).
- DELETE/UPDATE em massa detectado por auditoria (`audit_log` append-only) ou por alerta de volume anômalo de escrita.
- Alerta de `last-backup.json` / backup failure (observabilidade, gate #17).
- Healthcheck `/health/db` falhando de forma persistente.
- **Severidade:** normalmente **P0** (perda/ível de dados) — ver PLANO_IR §1.

## 2. Incident Commander
- **IC inicial:** on-call da semana (primeiro a receber o alerta vira IC — PLANO_IR §2).
- **Passagem de bastão:** IC → **DBA / responsável de dados** assume a condução técnica.
- **Operador técnico:** executa os scripts de restore/PITR.
- **Comunicação:** status para cliente/usuários; se houver PII afetada, aciona **DPO/LGPD**.
- IC é dono do incidente até o postmortem (≤ 5 dias úteis).

## 3. Sequência de recuperação
Comandos reais referenciados em `RUNBOOK_BACKUP_RESTORE_DR.md`. **Nunca restaurar sobre o banco principal** — `restoreDatabase.js` recusa `--target-db` igual ao banco de origem.

1. **Conter a escrita:** acionar o `kill switch`/feature flag do(s) módulo(s) afetado(s) **sem novo deploy** (PLANO_IR §3.2). Para pagamento em voo, seguir `banco-indisponivel-pagamento-incerto-estorno.md` (a `idempotencyKey` impede duplicidade no retry).
2. **Preservar evidência:** snapshot do estado corrompido / cópia dos logs e do `audit_log` para a cadeia de custódia (append-only) antes de qualquer restore.
3. **Identificar o último restore point íntegro:** conferir `last-backup.json` + checksum SHA-256 (`shasum -c`); o dump precisa passar `pg_restore --list` (dump que não lista = inválido). Se houver WAL/PITR, identificar o último WAL válido **antes** do evento.
4. **Provisionar cluster novo/limpo** (isolado — caderno §11: "ambiente de recuperação isolado"). Nunca restaurar no cluster corrompido.
5. **Criar as roles de apoio ANTES do restore:**
   `node scripts/restoreDrill/restoreRoles.js` (cria `nayara_migration`, `nayara_analytics_reader` e pertença; sem elas o `pg_restore` falha por role ausente).
6. **Restaurar:**
   `node scripts/restoreDatabase.js --file <BACKUP_DIR>/<arquivo>.dump --target-db <TARGET_DB_NAME>`
   (se o backup estiver cifrado: `node scripts/decryptBackup.js --in <arquivo.dump.enc> --out <arquivo.dump>` antes).
7. **PITR (se aplicável):** restaurar o base backup e aplicar WAL até o timestamp seguro imediatamente anterior ao evento (ver §3.2 do RUNBOOK_BACKUP_RESTORE_DR).
8. **Aplicar migrations pendentes** no destino: `npm run migrate:status` → `npm run migrate`.
9. **Validar** (seção 5) **antes** de promover.

## 4. Restore point
- **Primário:** último dump `pg_dump -Fc` íntegro (checksum OK, `pg_restore --list` OK) de `scheduledBackup.js`.
- **Ponto-no-tempo:** PITR via WAL archiving do Postgres gerenciado, até o timestamp seguro pré-incidente (TIER 0 — alvo de WAL contínuo).
- **Retenção:** cifrados ≤ `BACKUP_RETENTION_DAYS` (14d padrão), nunca menos que `BACKUP_MIN_KEEP` (3). Backups cifrados e segregados da conta operacional (caderno §9).

## 5. Validação (ANTES de promover o DR — caderno §11)
Promover somente após **integridade + smoke + security** verdes.
- **Integridade:** `restoreDatabase.js`/`verifyRestore*.js` — contagens e somatórios origem × destino; reconciliação financeira (586 lançamentos campo-a-campo no drill jurídico de referência).
- **Replay/idempotência:** reinserir lançamento com `idempotencyKey` existente deve ser **REJEITADO** pela UNIQUE (`RESTORE_REPLAY_RUNBOOK.md`).
- **Smoke:** API apontando ao banco restaurado: `/health`, `/health/pool`, `/health/db`, `/version`, `/ping` + login + leitura de um módulo crítico.
- **Security:** RLS `ENABLE + FORCE` nas tabelas de negócio; role de runtime **sem** BYPASSRLS; isolamento por tenant preservado.
- **Checklist "restore bem-sucedido"** da Seção 2.6 do RUNBOOK_BACKUP_RESTORE_DR — todos os itens ✅.

> **PENDENTE (handoff Patrick/infra):** executar o drill de restore/PITR no RC congelado + ambiente isolado/produção e **congelar RTO/RPO por TIER** após a POC de infra (gate #14). Este runbook descreve o "como"; a execução do drill no ambiente real não foi rodada aqui.

## 6. Comunicação
- **Interno:** abrir incidente (sev, IC, canal); war room em P0 (PLANO_IR §1). Operador ↔ IC ↔ DBA em canal único.
- **Cliente:** status com janela e previsão; na reabertura, confirmar reconciliação concluída.
- **LGPD:** se houver exposição/perda de PII, acionar DPO; avaliar ANPD/titulares nos prazos legais; `legal-hold` sobre os dados sob investigação (PLANO_IR §4).
- **Pós:** postmortem sem culpados com causa-raiz, impacto e ações corretivas com dono e prazo.
