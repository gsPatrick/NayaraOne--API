# DR — Cenário 5: Broker / fila / cache perdido (Outbox, eventos, DLQ)

> Marco 10, gate #15 (caderno §11). Partes: **trigger · incident commander · sequência · restore point · validação · comunicação**.
> Escopo: perda/indisponibilidade do broker de mensagens, fila ou cache (Redis) que transporta eventos. Pela arquitetura, o **Outbox é append-only e idempotente no banco** — a fonte da verdade é o Postgres, não o broker; nada se perde, reprocessa sem duplicar.
>
> **Referências:** `Maturacao/RESTORE_REPLAY_RUNBOOK.md` (reprocessamento Outbox/DLQ, idempotência pós-restore); `ops/incident-response/PLANO_IR.md`; `docs/runbooks/COFRE_DE_SEGREDOS.md` §4 (reprocessar entregas FAILED por falha transitória, ex.: `reprocessarEntregasCampanha.js`); `docs/runbooks/DR_CENARIOS_MARCO10.md` (Cenário E).

## 1. Trigger (detecção/alerta)
- Eventos param de despachar; **backlog/lag** do dispatcher crescente (caderno §14: monitorar DLQ, backlog).
- Redis/broker fora do ar (healthcheck do componente).
- DLQ acumulando além do limiar.
- **Severidade:** geralmente **P1/P2** (função degradada com contorno — o Outbox segura os eventos no banco). Sobe para P0 se o acúmulo ameaçar TIER 0.

## 2. Incident Commander
- **IC inicial:** on-call (pode conduzir sem passar bastão — é mecânica conhecida/provada).
- **Operador técnico:** sobe o componente e dispara o reprocessamento controlado.

## 3. Sequência de recuperação
> A chave: o Outbox vive no Postgres (append-only, idempotency key). Perder o broker/cache **não perde eventos**; o dispatcher relê do banco.

1. **Confirmar o escopo:** broker/cache (transporte) e não o banco. Se o Postgres estiver íntegro, os eventos pendentes estão no Outbox.
2. **Subir o componente** (broker/Redis) novo ou reiniciar; restaurar config do IaC. Cache pode subir vazio (é reconstruível — TIER 2).
3. **Reprocessar o backlog de forma controlada:** o dispatcher relê o Outbox e reenvia; a **idempotency key** garante que a 2ª tentativa retorne 409/no-op (sem duplicar). Para entregas de campanha/e-mail que ficaram FAILED por falha transitória, usar o fluxo de `COFRE_DE_SEGREDOS.md` §4 (`reprocessarEntregasCampanha.js` com `REPROCESSAR=sim MOTIVO=... ESPERAR_S=...`).
4. **Drenar a DLQ** controladamente: inspecionar causas, reprocessar o que for transitório, isolar o que for defeito de payload para análise.
5. **Reconstruir read models** se o cache os alimentava e estavam defasados (reprojeção a partir da fonte — caderno §12).
6. **Validar** (seção 5) antes de considerar normalizado.

## 4. Restore point
- **Eventos:** **Outbox no Postgres** (append-only) — fonte da verdade, não precisa de "restore", precisa de reprocessamento.
- **Cache/read models:** reconstruíveis a partir do banco (reprojeção) — TIER 2, tolerância maior.
- **Broker config:** IaC versionado.
- Não há perda de dado transacional neste cenário quando o banco está íntegro.

## 5. Validação (ANTES de promover/normalizar)
- **Integridade/idempotência:** fila drenada a zero; **sem duplicidade** — reenvio do mesmo evento é rejeitado (409 / UNIQUE), conforme os failure drills verdes e `RESTORE_REPLAY_RUNBOOK.md`.
- **DLQ:** zerada ou com apenas itens isolados para análise (documentados).
- **Smoke:** disparar um evento de ponta a ponta e confirmar entrega única; `/health` dos workers.
- **Read models:** consistentes com a fonte após reprojeção.
- Normalizar só com os conjuntos verdes (caderno §11).

> **Nota:** a mecânica (retry idempotente, 409 na 2ª tentativa, reprocessamento Outbox/DLQ) já tem prova em staging/failure drills. **PENDENTE apenas** a repetição no ambiente/RC congelado de produção (passo do Patrick) — não finja que o drill de produção rodou.

## 6. Comunicação
- **Interno:** abrir incidente (sev conforme backlog); IC coordena o reprocessamento.
- **Cliente:** normalmente transparente (sem perda); se houve atraso perceptível em notificações/integrações, informar normalização.
- **Pós:** se o acúmulo foi grande, postmortem sobre capacidade/alerta de backlog.
