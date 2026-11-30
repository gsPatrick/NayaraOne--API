# DR — Cenário 3: Conta de nuvem / provedor comprometida

> Marco 10, gate #15 (caderno §11). Partes: **trigger · incident commander · sequência · restore point · validação · comunicação**.
> Escopo: a **conta de nuvem/console do provedor** (não um usuário final do app) foi comprometida — acesso indevido ao painel de infra, chaves de API do provedor vazadas, recursos criados/apagados por terceiro. Difere do Cenário 8 (admin do aplicativo) e do Cenário 6 (segredo isolado).
>
> **Referências:** `ops/incident-response/PLANO_IR.md` (contenção, erradicação, forense); `docs/runbooks/COFRE_DE_SEGREDOS.md` (rotação de segredos); `Marco10/backup-restore-dr/RUNBOOK_BACKUP_RESTORE_DR.md` (restore em conta/ambiente limpo); `docs/runbooks/DR_CENARIOS_MARCO10.md` (Cenário D).

## 1. Trigger (detecção/alerta)
- Alerta de login/atividade anômala no console do provedor (geolocalização/horário/IP atípico).
- Recursos de infra criados, modificados ou destruídos sem change request.
- Uso indevido de chave de API do provedor; cobrança/consumo anômalo.
- Aviso do próprio provedor de credencial comprometida.
- **Severidade:** **P0** — PLANO_IR §1.

## 2. Incident Commander
- **IC inicial:** on-call → **segurança** assume.
- **Operador técnico:** executa revogação de chaves e reprovisionamento.
- **Comunicação + DPO:** acionados se houver suspeita de acesso a dados pessoais.

## 3. Sequência de recuperação
1. **Isolar/conter:** trocar a senha do dono da conta, **revogar todas as chaves de API/tokens do provedor**, encerrar sessões ativas do console, ativar/forçar MFA na conta de nuvem.
2. **Preservar evidência forense:** exportar logs do provedor (CloudTrail-equivalente), trilha de acesso e `audit_log` da aplicação **antes** de reconstruir (cadeia de custódia append-only — PLANO_IR §4).
3. **Avaliar o raio de ação:** o que foi lido/alterado/destruído; se os **backups** foram tocados (backups são cifrados e segregados da conta operacional — caderno §9; confirmar que a cópia off-site/imutável está intacta).
4. **Erradicar:** remover usuários/chaves/regras criados pelo atacante; revisar políticas IAM; fechar o vetor de entrada.
5. **Rotacionar TODOS os segredos da aplicação** que pudessem estar expostos pela conta: seguir `COFRE_DE_SEGREDOS.md` (chave mestra e segredos do cofre). Rotacionar também `BACKUP_ENCRYPTION_KEY` se houver suspeita de exposição.
6. **Reconstruir em ambiente limpo** se a integridade da infra estiver em dúvida: nova conta/projeto isolado, IaC do repositório, restore do banco/storage a partir de backup íntegro (Cenários 1/4).
7. **Validar** (seção 5) antes de reabrir.

## 4. Restore point
- **Infra:** IaC versionado (reprovisionar em ambiente limpo).
- **Banco:** último backup íntegro **off-site** / imutável, confirmado não-adulterado; PITR se WAL off-site intacto.
- **Storage:** cópia versionada off-site.
- **Segredos:** reemitidos no cofre após rotação (nunca reaproveitar os potencialmente expostos).

## 5. Validação (ANTES de promover o DR)
- **Security (prioritário aqui):** todas as chaves antigas revogadas e inativas; MFA ativo; IAM revisado; nenhum recurso órfão do atacante; confirmar no `audit_log` o bloqueio.
- **Integridade:** contagens/somatórios origem × destino do banco restaurado; backups verificados.
- **Smoke:** `/health*`, `/version`, login, leitura de módulo crítico no ambiente reconstruído.
- Promover só com os três conjuntos verdes (caderno §11).

> **PENDENTE (handoff Patrick/infra):** reconstrução em conta/ambiente limpo e verificação dos backups off-site dependem do ambiente real + POC de infra. Execução e congelamento de RTO/RPO são do Patrick/infra.

## 6. Comunicação
- **Interno:** war room P0; IC (segurança) coordena; jurídico ciente.
- **Provedor:** abrir ticket de segurança; confirmar origem do comprometimento.
- **Cliente:** comunicar conforme impacto em serviço/dados; evitar detalhes que ajudem o atacante.
- **LGPD:** se houve acesso a PII, DPO avalia ANPD/titulares nos prazos legais.
- **Pós:** postmortem + rotação de credenciais registrada.
