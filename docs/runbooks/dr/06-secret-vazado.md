# DR — Cenário 6: Segredo vazado (chave/credencial exposta)

> Marco 10, gate #15 (caderno §11). Partes: **trigger · incident commander · sequência · restore point · validação · comunicação**.
> Escopo: um **segredo específico** vazou — chave de API de provedor (assinatura, WhatsApp, banco, IA), `JWT_SECRET`, credencial de banco, `BACKUP_ENCRYPTION_KEY`, token de deploy — por commit indevido, log, canal errado ou terceiro. Difere do Cenário 3 (conta de nuvem inteira) e do 8 (admin do app).
>
> **Referências:** `docs/runbooks/COFRE_DE_SEGREDOS.md` (cofre, chave mestra, rotação, reprocessamento pós-rotação); `ops/incident-response/PLANO_IR.md` §3 (erradicação/rotação); `docs/runbooks/DR_CENARIOS_MARCO10.md` (Cenário D).

## 1. Trigger (detecção/alerta)
- Segredo encontrado em commit/PR/log/mensagem; alerta de secret scanning.
- Aviso do provedor de chave comprometida; uso anômalo de uma integração específica.
- Alerta de `auth failures` / uso de token revogado (caderno §14).
- **Severidade:** **P1** em geral; **P0** se o segredo for `JWT_SECRET`, credencial de banco ou `BACKUP_ENCRYPTION_KEY` (alcance amplo).

## 2. Incident Commander
- **IC inicial:** on-call → **segurança** se o alcance for amplo.
- **Operador técnico:** executa a rotação no cofre.
- **Comunicação + DPO:** se o segredo permitir acesso a PII.

## 3. Sequência de recuperação
1. **Identificar o alcance do segredo:** o que ele abre (um provedor? o banco? todos os tokens?). Isso define a severidade e o raio.
2. **Revogar imediatamente** a credencial exposta no provedor/origem (invalidar a chave antiga antes de criar a nova, quando possível).
3. **Rotacionar no cofre:** seguir `COFRE_DE_SEGREDOS.md` — gerar novo segredo, atualizar no cofre, propagar. Se for a **chave mestra** do cofre, seguir a seção 5 do runbook do cofre.
   - `JWT_SECRET`: rotacionar invalida tokens emitidos (fail-closed já corta tokens revogados) — usuários refazem login.
   - Credencial de banco: rotacionar a senha da role; atualizar `.env`/cofre; **não** expor em `argv`/logs (scripts passam por `PGPASSWORD`/env).
   - `BACKUP_ENCRYPTION_KEY`: rotacionar e **re-cifrar** backups futuros; a chave antiga ainda decifra os backups antigos — manter em escrow seguro e segregado (caderno §9).
4. **Expurgar o segredo da origem do vazamento:** remover do histórico de git/log se aplicável; o vazado é sempre considerado queimado (rotacionar mesmo que removido).
5. **Auditar o uso indevido:** `audit_log` append-only + logs do provedor para o período em que o segredo esteve exposto; reverter mudanças indevidas.
6. **Reprocessar entregas afetadas** se a falha do segredo deixou itens FAILED (ex.: `COFRE_DE_SEGREDOS.md` §4).
7. **Validar** (seção 5).

## 4. Restore point
- **Não há restore de dados** no caso puro: a recuperação é **rotação** — o novo segredo emitido no cofre é o "ponto bom".
- Só há restore de dados se o segredo foi usado para alterar/exfiltrar dados → combinar com Cenário 1 (banco) ou 4 (storage).
- Backups e chave de backup permanecem segregados da conta operacional.

## 5. Validação (ANTES de normalizar)
- **Security (prioritário):** chave antiga comprovadamente inválida; nova chave funcionando; `auth failures` normalizados; nenhum uso do token antigo após a revogação.
- **Smoke:** a integração afetada volta a operar (envio de teste); login funciona após rotação de `JWT_SECRET`; `/health*`.
- **Integridade:** se houve uso indevido, reconciliar os dados tocados.
- Normalizar só com os conjuntos verdes (caderno §11).

> **PENDENTE (handoff Patrick):** a rotação da chave mestra/segredos de produção e o re-cifrar de backups são passos do Patrick no ambiente real. Aqui está o procedimento.

## 6. Comunicação
- **Interno:** abrir incidente; IC coordena a rotação; registrar a rotação de credencial (PLANO_IR §3).
- **Provedor:** notificar se a chave era dele.
- **Cliente:** se `JWT_SECRET` foi rotacionado (relogin forçado), avisar; se houve exposição de PII, comunicação formal.
- **LGPD:** DPO avalia ANPD/titulares se PII acessível pelo segredo.
- **Pós:** postmortem; reforçar secret scanning / pre-commit para evitar recorrência.
