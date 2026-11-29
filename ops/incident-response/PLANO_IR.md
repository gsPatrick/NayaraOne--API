# Plano de Resposta a Incidentes (IR) — Nayara One

> Marco 10, gate #18 (caderno §15). Severidades, on-call, ciclo de resposta e LGPD. Versão 1 — 29/11/2026.
> Contatos nominais (on-call, DPO, jurídico) são preenchidos pelo Patrick antes do GO (dados pessoais fora do repo).

## 1. Severidades

| Sev | Definição | Exemplos | Resposta alvo (ack / mitigação) |
|---|---|---|---|
| **P0** | Indisponibilidade total ou perda/ível de dados; vazamento de dados pessoais | app fora do ar; banco corrompido; exposição de PII; pagamento em massa indevido | ack ≤ 15 min · mitigação ≤ 1 h · war room imediato |
| **P1** | Função crítica degradada sem contorno; risco financeiro | conciliação travada; assinatura/pagamento de um fluxo fora; RLS falho num tenant | ack ≤ 30 min · mitigação ≤ 4 h |
| **P2** | Função importante degradada com contorno | job atrasado; integração de portal fora; lentidão > p95 | ack ≤ 2 h · mitigação ≤ 1 dia útil |
| **P3** | Impacto baixo / cosmético | erro de rótulo; alerta ruidoso; bug sem bloqueio | ack ≤ 1 dia útil · próximo ciclo |

## 2. Papéis

- **Incident Commander (IC):** conduz, decide, comunica. É o dono do incidente até o postmortem.
- **Operador técnico:** executa mitigação/containment (segue os runbooks de DR/BCP).
- **Comunicação:** status para cliente/usuários e, em P0 com PII, aciona o **DPO/LGPD**.
- **On-call:** rotação semanal; o primeiro a receber o alerta vira IC até passar o bastão.

## 3. Ciclo (NIST): detecção → contenção → erradicação → recuperação → postmortem

1. **Detecção:** alerta (observabilidade/SLO), chamado ou achado. Abrir incidente (sev, IC, canal).
2. **Contenção:** limitar o dano — `kill switch`/feature flag do módulo afetado (sem deploy), isolar tenant, pausar worker/integração. Para pagamento incerto, seguir `docs/runbooks/banco-indisponivel-pagamento-incerto-estorno.md`.
3. **Erradicação:** achar e remover a causa (rotacionar segredo via `COFRE_DE_SEGREDOS.md` se credencial exposta; corrigir dado; aplicar patch).
4. **Recuperação:** restaurar serviço/dados (runbooks de restore/DR da seção §11/§12); validar com smoke test e reconciliação antes de reabrir.
5. **Postmortem (≤ 5 dias úteis):** sem culpados; linha do tempo, causa-raiz, impacto, ações corretivas com dono e prazo. Vira item de backlog e, se couber, teste de regressão.

## 4. LGPD (incidente com dados pessoais)

- Classificar os dados afetados (ver `docs/governance/data-classification.json`).
- Em vazamento/acesso indevido de PII: acionar o **DPO**; avaliar comunicação à ANPD e aos titulares nos prazos legais; registrar tudo na cadeia de custódia (append-only).
- `legal-hold`/retenção: suspender expurgos sobre os dados sob investigação.

## 5. Gatilhos automáticos → runbook

| Alerta | Runbook |
|---|---|
| Banco indisponível / pagamento incerto | `docs/runbooks/banco-indisponivel-pagamento-incerto-estorno.md` |
| Restaurar banco (corrupção/perda) | `docs/evidencias/RUNBOOK_RESTORE.md` + `scripts/restoreDatabase.js` |
| DR por domínio | `docs/runbooks/bcp/{financeiro,locacao,obras,juridico,correspondente,atendimento}.md` + `DR_CENARIOS_MARCO10.md` |
| Credencial exposta | `docs/runbooks/COFRE_DE_SEGREDOS.md` (rotação) |
| Backup agendado falhou | `docs/runbooks/BACKUP_AGENDADO.md` |

## 6. Antes do GO (Patrick)

- Preencher a rotação de **on-call** e os contatos de **IC/DPO/jurídico** (nominais, fora do repo).
- Validar o canal de alerta (observability acceptance, gate #17): provocar um alerta crítico em LAB e cronometrar ack → runbook.
