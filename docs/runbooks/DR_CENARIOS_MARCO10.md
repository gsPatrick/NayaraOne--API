# DR — Runbooks por cenário (Marco 10, gate #15 / caderno §11)

> Complementa os BCP por domínio (`docs/runbooks/bcp/*`) com os cenários de infraestrutura que faltavam.
> Cada cenário: gatilho · Incident Commander · sequência · restore point · validação · comunicação.
> Os RTO/RPO abaixo são **metas propostas** — congelados por TIER só após a POC de infra (gate #14, Patrick/infra).

## Cenário A — Banco corrompido / perda de dados

- **Gatilho:** erro de integridade, corrupção de página, DELETE/UPDATE em massa indevido.
- **IC:** on-call → DBA. **Sequência:** 1) kill switch de escrita do módulo; 2) identificar último backup/WAL íntegro; 3) restaurar em cluster novo (`scripts/restoreDatabase.js` + `restoreRoles.js` ANTES); 4) PITR até o timestamp seguro.
- **Restore point:** último WAL válido antes do evento. **Validação:** reconciliação + smoke test antes de reabrir escrita.
- **Prova:** drill de restore já exercitado (jurídico, 141/141). **Comunicação:** status aos usuários; se PII, DPO.

## Cenário B — Região / provedor indisponível

- **Gatilho:** região de nuvem fora, indisponibilidade prolongada.
- **IC:** on-call → infra. **Sequência:** 1) confirmar escopo; 2) subir em região/segmento alternativo a partir do último backup cifrado off-site; 3) repontar DNS/entrada; 4) smoke test.
- **RTO/RPO:** metas por TIER (a congelar). **Validação:** health + reconciliação. **Comunicação:** janela e previsão.

## Cenário C — Ransomware / dados cifrados por atacante

- **Gatilho:** arquivos/registros cifrados, nota de resgate, atividade anômala de massa.
- **IC:** on-call → segurança. **Sequência:** 1) **isolar** (cortar acesso, revogar sessões/tokens, `kill switch`); 2) preservar evidência forense; 3) **NÃO** pagar resgate; 4) restaurar de backup **imutável/offline** anterior à infecção (os backups são cifrados e segregados); 5) rotacionar TODOS os segredos (`COFRE_DE_SEGREDOS.md`).
- **Restore point:** backup imutável pré-infecção. **Validação:** varredura antivírus (ClamAV) + integridade. **Comunicação:** LGPD/ANPD se houver PII; jurídico.

## Cenário D — Conta/credencial comprometida (admin ou provedor)

- **Gatilho:** acesso suspeito, uso indevido de admin, vazamento de chave.
- **IC:** on-call → segurança. **Sequência:** 1) revogar sessões e a credencial (JWT fail-closed já corta tokens revogados); 2) rotacionar segredo no cofre; 3) auditar o audit_log append-only para o raio de ação; 4) reverter mudanças indevidas; 5) MFA step-up obrigatório para perfis sensíveis.
- **Validação:** revisar `core.external_refs`/auditoria; confirmar bloqueio. **Comunicação:** se admin da cliente, avisar; LGPD se PII acessada.

## Cenário E — Broker / fila / cache (outbox, eventos) fora do ar

- **Gatilho:** eventos não despacham, lag crescente.
- **IC:** on-call. **Sequência:** o outbox é **append-only e idempotente** — nada se perde: 1) subir o componente; 2) o dispatcher reprocessa o backlog sem duplicar (idempotency key); 3) confirmar drenagem. **Prova:** failure drills verdes (retry idempotente, 409 na 2ª tentativa). **Validação:** fila zerada, sem duplicidade.

## Cenário F — Deploy destrutivo / release ruim

- **Gatilho:** canary com erro/latência acima do limite, smoke pós-deploy vermelho.
- **IC:** quem fez o release. **Sequência:** 1) **kill switch**/feature flag desliga o recurso sem novo deploy; 2) rollback para o RC anterior; 3) smoke test; 4) postmortem. **Restore point:** RC anterior imutável. **Validação:** métricas de canary voltam ao baseline.

## Pendências de execução (ambiente)

Os cenários B/C (região, ransomware com restore off-site) e o congelamento de RTO/RPO por TIER exigem o
ambiente de produção e a POC de infra — execução e congelamento com o Patrick/infra. Os cenários A, D, E, F
têm a mecânica já provada em staging/drills (restore, revogação, idempotência, kill switch).
