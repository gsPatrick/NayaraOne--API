# Plano de Resposta a Incidentes (IR) — Nayara One

> Marco 10, gate #18 (caderno §15). Severidades, on-call, ciclo de resposta, canais, templates e LGPD. Versão 2 — 02/12/2026.
> Contatos nominais (on-call, IC, DPO, jurídico) são preenchidos pelo Patrick antes do GO — ver §8. Dados pessoais ficam fora do repo: no texto aparecem como `[a preencher pelo Patrick]`.

## 1. Severidades

A severidade é atribuída na triagem (§3.2) pelo primeiro respondente e pode ser reclassificada a qualquer momento pelo Incident Commander (IC). Na dúvida entre dois níveis, assume-se o mais grave até prova em contrário.

| Sev | Definição | Exemplos concretos (domínio Nayara) | Resposta alvo (ack / mitigação) |
|---|---|---|---|
| **P0** | Indisponibilidade total, perda/corrupção de dados ou vazamento de dados pessoais / entre empresas. | Banco de **produção fora do ar**; **vazamento entre empresas** (um tenant enxergando dados de outro por falha de RLS); exposição de PII/documentos; cobrança/pagamento indevido em massa; ransomware / credencial de admin comprometida. | ack ≤ 15 min · mitigação ≤ 1 h · **war room imediato** |
| **P1** | Função crítica indisponível/degradada **sem contorno**; risco financeiro ou de bloqueio de operação. | **Login quebrado** (ninguém entra); conciliação/boleto/assinatura de um fluxo fora; worker financeiro travado; integração de banco/cartório fora com impacto operacional. | ack ≤ 30 min · mitigação ≤ 4 h |
| **P2** | Função importante degradada **com contorno** disponível. | **Relatório lento** ou acima do p95; job atrasado que recupera sozinho; integração de portal fora com fila retomável; tela secundária com erro contornável. | ack ≤ 2 h · mitigação ≤ 1 dia útil |
| **P3** | Impacto baixo, isolado ou **cosmético**; sem bloqueio de trabalho. | **Erro cosmético** (rótulo/ícone errado, texto truncado); alerta ruidoso/falso-positivo; bug de borda sem bloqueio. | ack ≤ 1 dia útil · correção no próximo ciclo |

## 2. Papéis

- **Incident Commander (IC):** conduz o incidente, decide, define severidade e delega. É o dono do incidente do abrir ao post-mortem. Não executa a correção com as próprias mãos — coordena.
- **[Engenheiro on-call]:** primeiro respondente técnico; executa triagem, mitigação e containment seguindo os runbooks (DR/BCP). Vira IC interino até o bastão passar.
- **[Comunicação]:** cuida do status para cliente/usuários e stakeholders internos; em P0 com dados pessoais, aciona o **[DPO/LGPD]** e, se couber, o **[Jurídico]**.
- **[DPO/LGPD]:** avalia dever de comunicação à ANPD e aos titulares; conduz a parte legal (§7).
- **Escala on-call:** rotação semanal. O primeiro a receber o alerta assume como IC interino e abre o incidente; permanece IC até explicitamente passar o bastão a outra pessoa, registrando a troca no canal do incidente.

### Ladder de escalonamento

| Gatilho | Ação |
|---|---|
| Alerta disparado | Aciona **[Engenheiro on-call]** (IC interino) → abre incidente. |
| Sem ack dentro do SLA da severidade | Escalona para o **[On-call secundário / backup]**. |
| P0/P1, ou sem ack do secundário | Escalona para o **[Líder de engenharia]** e convoca war room. |
| P0 com dados pessoais | **[Comunicação]** aciona **[DPO/LGPD]** e, se couber, **[Jurídico]** em paralelo (não espera a mitigação terminar). |
| Decisão fora da alçada técnica (ex.: comunicar cliente/ANPD, parar faturamento) | Escalona para **[Gestor de produto / responsável pelo negócio]**. |

## 3. Fluxo do incidente

Fluxo operacional **detecção → triagem → mitigação → comunicação → resolução → post-mortem** (mapeado ao ciclo NIST de contenção → erradicação → recuperação).

1. **Detecção.** Origem: alerta de observabilidade/SLO (gate #17), chamado de usuário/cliente ou achado interno. Qualquer um pode declarar um incidente.
2. **Triagem.** O primeiro respondente abre o incidente: atribui **severidade** (§1), assume como **IC interino**, cria o **canal do incidente** (§6) e registra resumo, horário e impacto observado. Confirma se é incidente real ou falso-positivo (P3/encerra).
3. **Mitigação (contenção).** Limitar o dano primeiro, causa depois: `kill switch`/feature flag do módulo afetado (**sem deploy**), isolar o tenant, pausar worker/integração, bloquear a fonte do vazamento. Para pagamento incerto, seguir `docs/runbooks/banco-indisponivel-pagamento-incerto-estorno.md`. Em credencial exposta, rotacionar via `docs/runbooks/COFRE_DE_SEGREDOS.md`.
4. **Comunicação.** **[Comunicação]** publica a abertura no canal de status (§6) usando o template §9.1, e mantém atualizações no ritmo da severidade (P0: a cada 30 min; P1: a cada 1 h; P2/P3: ao mudar de estado). Em P0 com PII, aciona o **[DPO/LGPD]** (§7).
5. **Resolução (erradicação + recuperação).** Remover a causa-raiz (corrigir dado, aplicar patch, restaurar) e **recuperar** o serviço pelos runbooks de restore/DR (§6, §5). Antes de reabrir: smoke test + reconciliação. Comunicar o encerramento (template §9.1) quando estável e validado.
6. **Post-mortem (≤ 5 dias úteis).** Blameless (§9.2): linha do tempo, causa-raiz, impacto, o que funcionou, ações corretivas com dono e prazo. Cada ação vira item de backlog e, quando couber, teste de regressão para evitar reincidência.

## 4. Severidade vs. ritmo de atualização

| Sev | Cadência de atualização de status | Convoca war room? |
|---|---|---|
| P0 | a cada 30 min | Sim, imediato |
| P1 | a cada 1 h | Sob decisão do IC |
| P2 | a cada mudança de estado | Não |
| P3 | no encerramento | Não |

## 5. Gatilhos automáticos → runbook

| Alerta / cenário | Runbook |
|---|---|
| Banco indisponível / pagamento incerto | `docs/runbooks/banco-indisponivel-pagamento-incerto-estorno.md` |
| Banco corrompido (restore) | `docs/runbooks/dr/01-db-corrompido.md` |
| Região/cloud indisponível | `docs/runbooks/dr/02-regiao-indisponivel.md` |
| Conta cloud comprometida | `docs/runbooks/dr/03-conta-cloud-comprometida.md` |
| Storage/arquivos apagados | `docs/runbooks/dr/04-storage-apagado.md` |
| Broker/fila perdido | `docs/runbooks/dr/05-broker-perdido.md` |
| Segredo/credencial vazado | `docs/runbooks/dr/06-secret-vazado.md` + `docs/runbooks/COFRE_DE_SEGREDOS.md` (rotação) |
| Deploy destrutivo | `docs/runbooks/dr/07-deploy-destrutivo.md` |
| Ransomware / admin comprometido | `docs/runbooks/dr/08-ransomware-credencial-admin-comprometida.md` |
| Backup agendado falhou | `docs/runbooks/BACKUP_AGENDADO.md` |
| Visão geral de cenários DR | `docs/runbooks/DR_CENARIOS_MARCO10.md` + `docs/runbooks/dr/INDICE_DR_MARCO10.md` |

### BCP por domínio (continuidade de negócio)

| Domínio afetado | Runbook |
|---|---|
| Atendimento | `docs/runbooks/bcp/atendimento.md` |
| Correspondente bancário | `docs/runbooks/bcp/correspondente.md` |
| Financeiro | `docs/runbooks/bcp/financeiro.md` |
| Jurídico | `docs/runbooks/bcp/juridico.md` |
| Locação | `docs/runbooks/bcp/locacao.md` |
| Obras | `docs/runbooks/bcp/obras.md` |

## 6. Canais

- **Acionamento (alerta → on-call):** o alerta de observabilidade (gate #17) chama o **[Engenheiro on-call]** pelo canal de plantão — `[a preencher pelo Patrick: ferramenta/número de plantão]`.
- **Canal do incidente (war room):** criado na triagem, um por incidente — `[a preencher pelo Patrick: canal/sala]`. É o registro-fonte da linha do tempo.
- **Canal/página de status:** onde **[Comunicação]** publica abertura, atualizações e encerramento para cliente/usuários — `[a preencher pelo Patrick: canal/página de status]`.
- **Escalonamento:** contatos da ladder (§2) — `[a preencher pelo Patrick]`.
- **Runbooks:** índice técnico em `docs/runbooks/` (DR em `docs/runbooks/dr/`, BCP em `docs/runbooks/bcp/`). Ver §5 para o mapa alerta→runbook.

## 7. LGPD (incidente com dados pessoais)

- Classificar os dados afetados (ver `docs/governance/data-classification.json`).
- Em vazamento/acesso indevido de PII (incluindo vazamento entre empresas por falha de RLS): acionar o **[DPO/LGPD]**; avaliar comunicação à **ANPD** e aos **titulares** nos prazos legais; registrar tudo na cadeia de custódia (append-only).
- `legal-hold`/retenção: suspender expurgos sobre os dados sob investigação.
- A decisão de comunicar ANPD/titulares é do **[DPO/LGPD]** com **[Jurídico]**; o IC fornece a linha do tempo e o escopo de impacto.

## 8. Antes do GO (Patrick)

- Preencher a rotação de **on-call** (primário e secundário) e os contatos de **IC / [Comunicação] / [DPO/LGPD] / [Jurídico] / [Líder de engenharia] / [Gestor de produto]** — nominais, fora do repo.
- Preencher os canais de **acionamento**, **war room** e **status** (§6).
- Validar o canal de alerta (observability acceptance, gate #17): provocar um alerta crítico em LAB e cronometrar ack → runbook.

## 9. Templates

### 9.1. Comunicação de incidente

Uma mesma estrutura para abertura, atualização e encerramento — muda só o campo **Estado**.

```
[STATUS NAYARA ONE] <Investigando | Identificado | Monitorando | Resolvido> — Sev <P0|P1|P2|P3>

Título: <resumo em uma linha do impacto para o usuário>
Início: <data/hora>            Última atualização: <data/hora>
Impacto: <o que está afetado e quem sente — módulos/tenants/usuários>
Contorno: <existe alternativa? qual? ou "nenhum">
O que estamos fazendo: <ação atual, sem jargão interno>
Próxima atualização: <horário previsto, conforme §4>

[No encerramento, acrescentar:]
Resolvido em: <data/hora>   Duração: <tempo>
Causa (resumo): <uma ou duas linhas>
Próximos passos: <post-mortem até <data>>
```

### 9.2. Post-mortem (blameless)

Sem culpados: foca em sistema e processo, não em pessoas. Prazo ≤ 5 dias úteis após a resolução.

```
# Post-mortem — <título do incidente>

- Severidade: <P0|P1|P2|P3>        Incidente: <id/canal>
- IC: <papel>                       Autor do post-mortem: <papel>
- Data do incidente: <data>         Data do post-mortem: <data>
- Duração: <detecção → resolução>

## Resumo
<2-3 linhas: o que aconteceu e o impacto para o cliente/usuário.>

## Impacto
- Usuários/tenants afetados: <...>
- Dados afetados / LGPD: <sim/não; se sim, resultado da avaliação do DPO>
- Impacto financeiro/operacional: <...>

## Linha do tempo (horário local)
- <hh:mm> detecção — <como foi detectado>
- <hh:mm> triagem — severidade atribuída, IC
- <hh:mm> mitigação — <ação>
- <hh:mm> comunicação — <abertura/atualizações>
- <hh:mm> resolução — serviço validado e reaberto

## Causa-raiz
<análise técnica. Por que aconteceu, por que não foi barrado antes.>

## O que funcionou / o que faltou
- Funcionou: <...>
- Faltou: <detecção tardia, runbook incompleto, alerta ausente, etc.>

## Ações corretivas
| Ação | Dono (papel) | Prazo | Status |
|---|---|---|---|
| <ação, vira item de backlog / teste de regressão> | <papel> | <data> | <aberto> |
```
