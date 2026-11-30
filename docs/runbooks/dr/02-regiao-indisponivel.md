# DR — Cenário 2: Região / provedor de nuvem indisponível

> Marco 10, gate #15 (caderno §11). Partes: **trigger · incident commander · sequência · restore point · validação · comunicação**.
> Escopo: indisponibilidade prolongada da região de nuvem / provedor gerenciado (Postgres, storage, entrada HTTP), sem corrupção de dados — a infra do local primário ficou inacessível.
>
> **Referências:** `Marco10/backup-restore-dr/RUNBOOK_BACKUP_RESTORE_DR.md` (restore em cluster novo, PITR, cutover Seção 4); `ops/incident-response/PLANO_IR.md`; `docs/runbooks/DR_CENARIOS_MARCO10.md` (Cenário B); `docs/runbooks/CI_CD.md` (deploy/promoção).

## 1. Trigger (detecção/alerta)
- Healthchecks externos falhando de forma generalizada (não um serviço só): `/health`, `/ping` inacessíveis.
- Status page do provedor indicando falha de região/zona; timeouts de rede para o host gerenciado.
- Alertas de observabilidade em todos os SLIs ao mesmo tempo (sinal de falha de infra, não de aplicação).
- **Severidade:** **P0** (indisponibilidade total) — PLANO_IR §1.

## 2. Incident Commander
- **IC inicial:** on-call → passa o bastão para **infra/plataforma**.
- **Operador técnico:** executa o provisionamento na região/segmento alternativo.
- **Comunicação:** status para cliente com janela e previsão.

## 3. Sequência de recuperação
1. **Confirmar o escopo:** é região/provedor (externo) e não defeito interno. Checar status page + conectividade de fora.
2. **Decisão de failover:** IC (infra) decide ativar o site alternativo quando a indisponibilidade ultrapassa o limiar acordado (congelar na POC de infra).
3. **Provisionar stack na região/segmento alternativo:** banco + storage + entrada, a partir do **último backup cifrado off-site** (segregado da conta/região operacional — caderno §9).
4. **Restaurar o banco** no cluster alternativo: `restoreRoles.js` → `restoreDatabase.js` → migrations (mesma mecânica do Cenário 1 / RUNBOOK Seção 2). Se houver WAL off-site, aplicar PITR até o último ponto consistente.
5. **Restaurar storage/documentos** da réplica/cópia versionada off-site (ver Cenário 4 para detalhe de storage).
6. **Repontar a entrada:** DNS / balanceador / deploy hook para a nova região (`CI_CD.md` — troca do alvo de deploy). TTL de DNS baixo acelera a convergência.
7. **Validar** (seção 5) antes de reabrir tráfego ao público.

## 4. Restore point
- **Banco:** último backup cifrado **off-site** (fora da região primária) + WAL off-site para PITR quando existir.
- **Storage:** cópia versionada/replicada off-site.
- **Config/IaC:** repositório versionado (recriar a stack a partir do IaC).
- **RPO/RTO:** metas por TIER — **a definir após POC de infra (gate #14 / terceiro)**; não inventar SLA.

## 5. Validação (ANTES de promover o DR)
- **Integridade:** contagens/somatórios origem × destino; reconciliação dos módulos TIER 0 (`verifyRestore*.js`).
- **Smoke:** `/health`, `/health/db`, `/health/pool`, `/version`, `/ping` + login + leitura de módulo crítico na nova região.
- **Security:** RLS FORCE, role runtime sem BYPASSRLS, segredos da nova região corretos no cofre, TLS/entrada OK.
- Só repontar o DNS público **depois** dos três conjuntos verdes (caderno §11).

> **PENDENTE (handoff Patrick/infra):** o failover de região exige produção + POC de infra (região alternativa, DNS, backup off-site real). Execução e congelamento de RTO/RPO são passo do Patrick/infra. Aqui está o procedimento, não um drill executado.

## 6. Comunicação
- **Interno:** war room P0; IC (infra) coordena; registro da linha do tempo.
- **Cliente:** aviso imediato de indisponibilidade com janela estimada e atualizações periódicas; confirmação de normalização após validação.
- **LGPD:** sem perda de dados não há incidente de PII, mas se o off-site envolver transferência atípica, registrar; DPO avalia.
- **Pós:** postmortem; reavaliar RTO/RPO medidos no evento real.
