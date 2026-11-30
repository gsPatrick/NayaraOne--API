# DR — Cenário 4: Object storage apagado / documentos perdidos

> Marco 10, gate #15 (caderno §11). Partes: **trigger · incident commander · sequência · restore point · validação · comunicação**.
> Escopo: perda do object storage / bucket de documentos (contratos assinados, fotos de obra/vistoria, anexos, exportações) — exclusão acidental, corrupção ou lifecycle mal configurado. O banco pode estar íntegro; as **referências** (`core.external_refs`, metadados) apontam para bytes ausentes.
>
> **Referências:** `Maturacao/RESTORE_REPLAY_RUNBOOK.md` (restore de arquivos/bytes + SHA-256, drill de obras com storage); `Marco10/backup-restore-dr/RUNBOOK_BACKUP_RESTORE_DR.md`; `ops/incident-response/PLANO_IR.md`.

## 1. Trigger (detecção/alerta)
- 404/erro ao baixar documentos que existem no banco; `storage errors` na observabilidade (caderno §14).
- Métrica de contagem de objetos do bucket cai abruptamente.
- Falha de verificação de integridade (SHA-256 do arquivo não confere ou arquivo vazio).
- **Severidade:** **P0** se atingir TIER 0 (contratos/assinaturas); senão **P1** — PLANO_IR §1.

## 2. Incident Commander
- **IC inicial:** on-call → **infra/plataforma** (dono do storage).
- **Operador técnico:** executa o restore do bucket a partir de versioning/réplica.
- **Comunicação + DPO:** se os documentos perdidos contiverem PII.

## 3. Sequência de recuperação
1. **Conter:** pausar jobs que escrevem/expiram no storage (lifecycle, limpeza) e qualquer worker que possa sobrescrever; `kill switch` de upload se necessário.
2. **Preservar evidência:** logs de acesso do bucket (quem/quando apagou) para a cadeia de custódia.
3. **Determinar o restore point:** versioning do bucket (restaurar versões anteriores), réplica/cópia off-site ou snapshot. Confirmar que a cópia cobre o período perdido.
4. **Restaurar os objetos** para o bucket (ou um bucket novo e repontar a aplicação). Preservar as **chaves/paths** exatos que o banco referencia (`core.external_refs` / metadados).
5. **Reconciliar banco × storage:** listar referências no banco e confirmar que cada uma tem o objeto correspondente (e vice-versa). Identificar órfãos nos dois sentidos.
6. **Validar** (seção 5) antes de reabrir downloads/uploads ao usuário.

## 4. Restore point
- **Primário:** **versioning** do object storage (restaurar versão anterior do objeto).
- **Secundário:** **réplica/cópia off-site** versionada (caderno §9: versioning/retention/replication conforme criticidade).
- **TIER 0** (contratos/assinaturas, documentos jurídicos): maior retenção/replicação.
- Banco: já íntegro neste cenário; se ambos foram perdidos, combinar com Cenário 1.

## 5. Validação (ANTES de promover o DR)
- **Integridade dos bytes:** SHA-256 de cada documento crítico confere com o registrado; arquivos **não vazios** (o drill de obras/jurídico em `RESTORE_REPLAY_RUNBOOK.md` compara bytes + assinaturas + relações).
- **Reconciliação banco × storage:** sem referências órfãs; assinaturas de contrato íntegras.
- **Smoke:** baixar um contrato assinado, uma foto de vistoria e uma exportação pela API; conferir permissões (RLS/grants) pós-restore.
- **Security:** ACL do bucket correta (privado), nenhum objeto público indevido.
- Promover só com os três conjuntos verdes (caderno §11).

> **PENDENTE (handoff Patrick/infra):** restore real do bucket a partir de versioning/réplica off-site depende do storage de produção + POC de infra. Execução e RTO/RPO são do Patrick/infra.

## 6. Comunicação
- **Interno:** abrir incidente; IC (infra) coordena.
- **Cliente:** se documentos ficaram indisponíveis, informar e confirmar recuperação; para contratos/assinaturas, atenção especial.
- **LGPD:** documentos com PII → DPO avalia.
- **Pós:** postmortem; revisar lifecycle/retention que causou a perda.
