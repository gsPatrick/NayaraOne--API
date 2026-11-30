# Índice — Disaster Recovery por cenário (Marco 10, gate #15 / caderno §11)

> Um runbook por cenário do caderno §11, cada um com as 6 partes exigidas: **Trigger · Incident Commander · Sequência de recuperação · Restore point · Validação · Comunicação**.
> Regra do caderno §11: *"Ambiente de recuperação isolado"* e *"Promover DR somente após integridade/smoke/security checks"*.
> Papel de Incident Commander alinhado ao `ops/incident-response/PLANO_IR.md` (severidades P0–P3, ciclo NIST, LGPD).

## Mapa: cenário → arquivo

| # | Cenário (caderno §11) | Runbook |
|---|---|---|
| 1 | DB corrompido / perda de dados | [`01-db-corrompido.md`](./01-db-corrompido.md) |
| 2 | Região / provedor indisponível | [`02-regiao-indisponivel.md`](./02-regiao-indisponivel.md) |
| 3 | Conta cloud / provedor comprometida | [`03-conta-cloud-comprometida.md`](./03-conta-cloud-comprometida.md) |
| 4 | Storage apagado / documentos perdidos | [`04-storage-apagado.md`](./04-storage-apagado.md) |
| 5 | Broker / fila / cache perdido (Outbox, DLQ) | [`05-broker-perdido.md`](./05-broker-perdido.md) |
| 6 | Secret vazado (chave/credencial exposta) | [`06-secret-vazado.md`](./06-secret-vazado.md) |
| 7 | Deploy destrutivo / release ruim | [`07-deploy-destrutivo.md`](./07-deploy-destrutivo.md) |
| 8 | Ransomware / credencial admin comprometida | [`08-ransomware-credencial-admin-comprometida.md`](./08-ransomware-credencial-admin-comprometida.md) |

## Alvos de RTO/RPO por cenário

Os valores por **TIER** só são congelados após a POC de infra (gate #14 / terceiro) e teste de custo — caderno §10: *"não inventar SLA impossível"*. Abaixo, o TIER predominante de cada cenário; os números ficam como **a definir** onde não há medição real.

| # | Cenário | TIER predominante | RTO alvo | RPO alvo |
|---|---|---|---|---|
| 1 | DB corrompido | TIER 0 (financeiro/contratos/identidade) | a definir após POC de infra (gate #14/terceiro) — alvo prioritário (RUNBOOK §3.1: ≤ 1 h, **a congelar**) | a definir após POC de infra — alvo PITR contínuo/WAL (≤ 5 min, **a congelar**) |
| 2 | Região indisponível | TIER 0–1 | a definir após POC de infra (gate #14/terceiro) | a definir após POC de infra (depende do backup/WAL off-site) |
| 3 | Conta cloud comprometida | TIER 0 (segurança) | a definir após POC de infra (gate #14/terceiro) | a definir após POC de infra |
| 4 | Storage apagado | TIER 0 (contratos/assinaturas) / TIER 1 (fotos) | a definir após POC de infra (gate #14/terceiro) | a definir após POC de infra (depende de versioning/replicação) |
| 5 | Broker perdido | TIER 1–2 | a definir após POC de infra (gate #14/terceiro) | **~0 perda** — Outbox append-only/idempotente no banco (reprocessa sem duplicar); confirmar na POC |
| 6 | Secret vazado | TIER 0 se amplo (JWT/DB/backup key) | a definir após POC de infra (gate #14/terceiro) — recuperação por rotação, não por restore | n/a para dados (rotação); se houve uso indevido, ver cenário 1/4 |
| 7 | Deploy destrutivo | TIER 0–1 | a definir após POC de infra (gate #14/terceiro) — rollback para RC anterior imutável | a definir — ~0 se não houve migração destrutiva; se houve, ver cenário 1 (PITR) |
| 8 | Ransomware / admin comprometida | TIER 0 (pior caso) | a definir após POC de infra (gate #14/terceiro) | a definir após POC de infra (backup imutável/offline pré-infecção) |

## Documentos reutilizados (fonte canônica — não duplicados aqui)

- `Marco10/backup-restore-dr/RUNBOOK_BACKUP_RESTORE_DR.md` — backup (`backupDatabase.js`, `scheduledBackup.js`), restore (`restoreRoles.js`, `restoreDatabase.js`, `decryptBackup.js`), PITR, validação, cutover, RPO/RTO por TIER (a congelar).
- `Maturacao/RESTORE_REPLAY_RUNBOOK.md` — restore/replay financeiro-jurídico e de obras com hash SHA-256; idempotência pós-restore; reprocessamento Outbox/DLQ.
- `ops/incident-response/PLANO_IR.md` — severidades P0–P3, papéis (IC/operador/comunicação/on-call), ciclo NIST, LGPD, gatilhos → runbook.
- `docs/runbooks/banco-indisponivel-pagamento-incerto-estorno.md` — pagamento incerto/estorno durante a janela.
- `docs/runbooks/COFRE_DE_SEGREDOS.md` — cofre, chave mestra, rotação de segredos, reprocessamento de entregas FAILED.
- `docs/runbooks/CI_CD.md` — esteira, environments, deploy hooks, smoke, canary/aprovação de produção.
- `docs/runbooks/DR_CENARIOS_MARCO10.md` — versão-resumo (6 cenários agregados); estes 8 arquivos são a forma expandida por cenário.

## Estado / handoff

- **Pronto:** o "como" de cada cenário (procedimento, comandos reais onde existem, ponto de restore, critérios de validação, plano de comunicação).
- **PENDENTE (handoff Patrick/infra):** executar os drills de DR em **ambiente isolado + RC congelado/produção** e **congelar RTO/RPO por TIER** após a POC de infra (gate #14). Nenhum drill de produção foi executado nesta frente — não há resultado de execução registrado aqui.
- **Nota de processo:** "quem implementa nunca marca verificada" — nada neste conjunto está marcado como verificado/aprovado; a verificação é de um verificador independente.
