# DR — Cenário 8: Ransomware / credencial administrativa comprometida

> Marco 10, gate #15 (caderno §11). Partes: **trigger · incident commander · sequência · restore point · validação · comunicação**.
> Escopo: o pior caso combinado — **ransomware** (dados cifrados por atacante, nota de resgate) e/ou **credencial de administrador do aplicativo comprometida** usada para ação destrutiva/exfiltração. Exige isolamento, forense, restore de backup **imutável/offline pré-infecção** e rotação total de segredos.
>
> **Referências:** `ops/incident-response/PLANO_IR.md` (contenção/erradicação/forense/LGPD); `Marco10/backup-restore-dr/RUNBOOK_BACKUP_RESTORE_DR.md` (restore em ambiente isolado); `docs/runbooks/COFRE_DE_SEGREDOS.md` (rotação total); `Maturacao/RESTORE_REPLAY_RUNBOOK.md` (integridade pós-restore); `docs/runbooks/DR_CENARIOS_MARCO10.md` (Cenários C e D).

## 1. Trigger (detecção/alerta)
- Arquivos/registros cifrados, extensões alteradas, **nota de resgate**.
- Atividade anômala de massa (leitura/exclusão/escrita em volume); exfiltração/exportação massiva (caderno §8/§14).
- Uso indevido de **conta admin** do app (ações fora do padrão, horário/IP atípico), criação de usuários, grants indevidos.
- Alertas de RLS/auth failures, picos de export.
- **Severidade:** **P0** — PLANO_IR §1 (perda/vazamento + indisponibilidade).

## 2. Incident Commander
- **IC inicial:** on-call → **segurança** assume imediatamente.
- **Operador técnico:** executa isolamento e restore em ambiente limpo.
- **Comunicação + DPO + jurídico:** acionados desde o início (há forte probabilidade de PII e dever legal).

## 3. Sequência de recuperação
1. **Isolar/conter (imediato):** cortar acesso de rede do ambiente afetado, **revogar TODAS as sessões e tokens** (JWT fail-closed já corta tokens revogados), desabilitar a conta admin comprometida, `kill switch` dos módulos. Impedir que o atacante atue durante a resposta.
2. **Preservar evidência forense ANTES de qualquer restore:** imagem/snapshot do estado cifrado, logs do provedor, `audit_log` append-only, nota de resgate. Cadeia de custódia append-only (PLANO_IR §4). **Legal-hold** sobre os dados sob investigação.
3. **NÃO pagar resgate.** (DR_CENARIOS Cenário C.)
4. **Avaliar raio de ação** pelo `audit_log`: o que a credencial admin leu/alterou/exfiltrou; quais tenants; se os backups foram alcançados.
5. **Confirmar backup limpo:** identificar backup **imutável/offline anterior à infecção** (backups cifrados e segregados da conta operacional — caderno §9). Verificar checksum + `pg_restore --list` + data pré-evento.
6. **Restaurar em ambiente novo e isolado** (nunca sobre o ambiente infectado): `restoreRoles.js` → `restoreDatabase.js` → migrations (Cenário 1 / RUNBOOK Seção 2). Restaurar storage da cópia versionada pré-infecção (Cenário 4).
7. **Rotacionar TODOS os segredos** (`COFRE_DE_SEGREDOS.md`): `JWT_SECRET`, credenciais de banco, chaves de provedor, `BACKUP_ENCRYPTION_KEY`, chave mestra do cofre. Reverter grants/usuários criados pelo atacante.
8. **MFA step-up obrigatório** para perfis sensíveis/admin antes de reabrir.
9. **Validar** (seção 5) antes de promover.

## 4. Restore point
- **Banco:** backup **imutável/offline pré-infecção** (confirmado íntegro); PITR só até ponto comprovadamente anterior ao comprometimento.
- **Storage:** versão/réplica pré-infecção (Cenário 4).
- **Segredos:** reemitidos pós-rotação total.
- **Infra:** ambiente limpo recriado por IaC (não reaproveitar o infectado).

## 5. Validação (ANTES de promover o DR — crítica neste cenário)
- **Security + varredura:** antivírus/ClamAV + verificação de integridade sobre o restaurado (DR_CENARIOS Cenário C); nenhum artefato do atacante; todas as credenciais antigas inválidas; MFA ativo; grants revisados; confirmar bloqueio no `audit_log`.
- **Integridade:** contagens/somatórios origem × destino; reconciliação financeira/jurídica; replay idempotente rejeitado (`RESTORE_REPLAY_RUNBOOK.md`).
- **Smoke:** `/health*`, `/version`, login com MFA, leitura de módulo crítico no ambiente limpo.
- Promover **somente** com integridade + smoke + security verdes (caderno §11: "Promover DR somente após integridade/smoke/security checks").

> **PENDENTE (handoff Patrick/infra + segurança):** o restore do backup imutável em ambiente isolado, a varredura e a rotação total de segredos exigem o RC congelado + ambiente isolado/produção. Execução é passo do Patrick/infra. Este runbook é o "como"; nenhum drill de produção foi rodado aqui.

## 6. Comunicação
- **Interno:** war room P0; IC (segurança) coordena; jurídico e DPO desde o início.
- **Cliente:** comunicação formal conforme impacto; se admin **da cliente** foi comprometido, avisar diretamente e orientar rotação do lado dela.
- **LGPD/ANPD:** incidente com PII → DPO avalia comunicação à ANPD e aos titulares nos prazos legais; registrar tudo na cadeia de custódia (PLANO_IR §4).
- **Autoridades/forense:** avaliar acionamento conforme jurídico.
- **Pós:** postmortem detalhado; rotação de credenciais registrada; ações corretivas com dono e prazo.
