# DR — Cenário 7: Deploy destrutivo / release ruim

> Marco 10, gate #15 (caderno §11). Partes: **trigger · incident commander · sequência · restore point · validação · comunicação**.
> Escopo: um release introduziu erro/latência acima do limite, smoke pós-deploy vermelho, migração destrutiva ou comportamento que corrompe/degrada o serviço. O foco é **reverter rápido sem novo deploy** (flag) e **rollback para o RC anterior imutável**.
>
> **Referências:** `docs/runbooks/CI_CD.md` (esteira, environments, deploy hooks, smoke dev, canary/aprovação de produção); `Marco10/backup-restore-dr/RUNBOOK_BACKUP_RESTORE_DR.md` §4 (cutover/promoção segura); `ops/incident-response/PLANO_IR.md`; `docs/runbooks/DR_CENARIOS_MARCO10.md` (Cenário F).

## 1. Trigger (detecção/alerta)
- Canary com erro/latência acima do limiar; smoke pós-deploy **vermelho** (`scripts/analytics/ci/smokeDev.js` e smokes de health).
- Métricas de erro/p95 estouram logo após uma promoção.
- Migração destrutiva detectada (coluna/tabela removida indevidamente, dado truncado).
- **Severidade:** **P0/P1** conforme o impacto (indisponibilidade x degradação com contorno).

## 2. Incident Commander
- **IC:** **quem fez o release** (dono natural do incidente — PLANO_IR §2 e DR_CENARIOS Cenário F).
- **Operador técnico:** executa flag/rollback.
- **Comunicação:** status se houver impacto a usuário.

## 3. Sequência de recuperação
1. **Desligar o recurso por feature flag / kill switch** — mitigação **sem novo deploy** (contenção imediata, PLANO_IR §3.2). Isso para a hemorragia antes do rollback.
2. **Rollback para o RC anterior imutável:** redeploy da release boa anterior pela esteira (`CI_CD.md` — `deploy-production` exige aprovação de revisor; em emergência, seguir o procedimento de rollback do environment).
3. **Se houve migração destrutiva de banco:** o rollback de código **não** desfaz dados perdidos — tratar como Cenário 1 (restore/PITR para o ponto imediatamente anterior à migração ruim). Migrações devem ser expand/contract; uma `contract` que apagou dados exige restore.
4. **Reprocessar/reconciliar** o que a janela ruim produziu (eventos, lançamentos) — idempotência evita duplicidade no reprocessamento.
5. **Validar** (seção 5) antes de reabrir o recurso/flag.

## 4. Restore point
- **Código:** **RC anterior imutável** (artefato/tag da release boa).
- **Flags:** estado anterior da feature flag (desligar o recurso novo).
- **Banco (se migração destrutiva):** último backup íntegro / PITR imediatamente antes da migração — Cenário 1.
- **Config/IaC:** repositório versionado.

## 5. Validação (ANTES de reabrir / promover)
- **Smoke:** smoke pós-deploy **verde** (`CI_CD.md`): `/health*`, `/version`, login (sem MFA no usuário de smoke), leitura de painel/módulo.
- **Canary/métricas:** erro e p95 voltam ao **baseline**.
- **Integridade:** se houve restore de banco, reconciliação + checksum (Cenário 1 / `RESTORE_REPLAY_RUNBOOK.md`).
- **Security:** RLS/grants intactos após o rollback; nenhum segredo trocado por engano.
- Reabrir a flag/promover só com os conjuntos verdes (caderno §11).

> **PENDENTE (handoff Patrick):** ligar o deploy e aprovar/promover em produção é passo do dono do repositório (Patrick) — ver `CI_CD.md` ("só o dono do repositório"). Aqui está o procedimento; **não** executar deploy/rollback em produção a partir desta frente.

## 6. Comunicação
- **Interno:** abrir incidente; IC = autor do release; registrar a linha do tempo.
- **Cliente:** se houve indisponibilidade/erro visível, informar e confirmar normalização.
- **Pós:** postmortem sem culpados; ação corretiva (ex.: gate de canary mais estrito, proibir `contract` destrutivo sem backup prévio) com dono e prazo; vira teste de regressão.
