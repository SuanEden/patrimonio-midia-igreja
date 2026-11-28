# Patrimônio da Mídia — Etapa 1: auditoria e proteção

**Data:** 28/11/2026  
**Status:** auditoria concluída; migração funcional ainda não iniciada  
**Branch de trabalho:** `feat/etapa-1-auditoria-protecao`  
**Branch de segurança:** `backup/pre-migration-2026-11-28`

## 1. Decisões vigentes

- Google Sheets é exclusivamente o banco de dados; não será a interface administrativa.
- Computadores e celulares devem operar simultaneamente.
- A aplicação será hospedada pelo Google Apps Script HTML Service.
- GitHub permanece como repositório e fonte do código.
- A sincronização deve aceitar operações simultâneas e offline, sem sobrescrita silenciosa.
- Alterações de produção só podem ocorrer após backup, migração e homologação.

## 2. Baseline preservado

- Repositório: `SuanEden/patrimonio-midia-igreja`.
- Branch de produção inspecionada: `main`.
- Commit de referência: `e1b338c907d0fcc48885ed00dd232551de899752`.
- Arquivos principais: `index.html`, `style.css`, `script.js`, `apps-script/Code.js`, `apps-script/appsscript.json` e `.github/workflows/apps-script.yml`.
- Criada a branch `backup/pre-migration-2026-11-28` a partir do commit de referência.
- Criada a branch de trabalho `feat/etapa-1-auditoria-protecao`.

Nenhum arquivo da branch `main` foi alterado nesta etapa.

## 3. Base de dados identificada e protegida

A propriedade de script `PATRIMONIO_SPREADSHEET_ID` foi consultada no projeto Apps Script e corresponde à planilha ativa chamada **Patrimônio da Mídia**. O ID foi omitido deste relatório público.

Estado lido da planilha:

- Aba `Patrimônios`: 21 registros de equipamentos.
- Aba `Compras`: somente cabeçalho, sem registros.
- Os 21 equipamentos correspondem à lista inicial declarada no frontend.
- Existe outra planilha chamada `PATRIMÔNIO DA MÍDIA — ADTC`, mas ela contém apenas uma aba vazia `Página1`; não foi tratada como base ativa nem modificada.

Foi criada uma cópia integral da planilha ativa com o título **BACKUP — Patrimônio da Mídia — 2026-11-28 (pré-migração)**. A estrutura e os 21 registros da aba `Patrimônios` foram conferidos na cópia.

**Limite da proteção:** a cópia da planilha protege os dados que já chegaram à nuvem. Ela não inclui alterações que ainda existam somente no `localStorage` de outros computadores ou celulares. Antes de consolidar os dados, exportar o backup JSON de cada dispositivo que possa conter alterações exclusivas.

## 4. Fluxo atual de dados

### Frontend

- Persistência local: `localStorage`, chave `midia-patrimonio-v1`.
- Preferência visual: `localStorage`, chave `midia-patrimonio-theme`.
- Cada navegador/dispositivo mantém sua própria cópia local.
- O frontend carrega primeiro o estado local e depois consulta a nuvem por JSONP.
- Se a resposta remota contiver registros, o estado remoto substitui o estado local.
- Se a resposta remota vier vazia, o frontend envia o estado local completo para a nuvem.
- Cada salvamento local agenda uma sincronização do estado inteiro após 700 ms.
- O backup exportado contém `assets`, `purchases`, versão e data de exportação.
- A importação atual verifica somente se `assets` e `purchases` são arrays; não valida completamente campos, IDs, duplicidades ou integridade referencial.

### Backend no repositório

- `doGet(e)` lê o estado e responde em JSON ou JSONP.
- `doPost(e)` aceita um corpo JSON com os arrays completos de equipamentos e compras.
- `saveState_`/rotina equivalente grava o snapshot integral.
- `writeSheet_` executa `clearContents()` antes de regravar cabeçalho e registros.
- `LockService` serializa a seção de gravação, mas não resolve conflitos lógicos entre versões de dispositivos.
- Se a propriedade da planilha não puder ser aberta, `getSpreadsheet_()` cria uma planilha nova. Esse comportamento deve ser removido: falha de acesso ao ID configurado deve interromper a operação, sem criar uma base substituta.

## 5. Falhas e riscos confirmados

1. **Sobrescrita integral:** salvar um dispositivo pode apagar registros gravados por outro.
2. **Última gravação vence:** o lock evita execução simultânea na seção crítica, mas não detecta edição concorrente do mesmo registro.
3. **Substituição local:** a carga remota pode descartar alterações locais ainda não sincronizadas.
4. **JSONP para escrita:** o frontend envia o snapshot em uma requisição GET com os dados na URL, embora o backend também exponha POST.
5. **Ausência de idempotência:** não há ID de operação para impedir processamento duplicado após repetição de requisição.
6. **Importação pouco validada:** arrays válidos não garantem registros íntegros nem ausência de IDs duplicados.
7. **Criação automática de base:** ID inválido ou inacessível pode provocar criação silenciosa de outra planilha.
8. **Autenticação não demonstrada:** o fluxo atual não comprova identidade e autorização de cada operador no backend.

## 6. Implantação e automação

- O manifesto versionado no GitHub declara fuso `America/Sao_Paulo` e runtime `V8`.
- `.clasp.json` aponta para o projeto Apps Script correspondente ao projeto Patrimônio da Mídia.
- O workflow GitHub Actions executou `clasp push` com sucesso.
- O workflow de 28/11 às 14:01 UTC também executou `clasp deploy -i ...`, registrando `Deployed ... @3`.
- A inspeção visual do painel de implantações apresentou uma implantação do tipo **Library**, enquanto a URL `/exec` usada pelo frontend retornou HTTP 404 na consulta externa.
- As leituras automatizadas da tela do editor também retornaram conteúdo divergente entre si. Por isso, a versão do GitHub será a referência de código nesta etapa, e o estado efetivo das implantações deverá ser revalidado antes de qualquer publicação.
- Não foi comprovada uma implantação Web App funcional nem uma implantação HTML Service.

**Conclusão operacional:** não publicar nem alterar a implantação atual até confirmar o tipo, o ID e a versão do deployment. Uma implantação de biblioteca não substitui uma implantação Web App.

## 7. Contrato de API proposto — ainda não implementado

A comunicação da interface hospedada no HTML Service deverá ocorrer por `google.script.run`, com funções de servidor explícitas. O contrato abaixo é a proposta para a etapa de implementação:

### `getInitialState()`

Resposta:

```json
{
  "ok": true,
  "schemaVersion": 1,
  "serverRevision": 0,
  "data": {
    "assets": [],
    "purchases": []
  }
}
```

### `getChangesSince(revision)`

Retorna somente operações confirmadas depois da revisão solicitada, junto com a nova revisão do servidor.

### `submitOperations(batch)`

Entrada:

```json
{
  "clientId": "uuid-do-dispositivo",
  "requestId": "uuid-da-requisicao",
  "operations": [
    {
      "operationId": "uuid-da-operacao",
      "entity": "asset",
      "entityId": "uuid-do-registro",
      "action": "update",
      "baseVersion": 3,
      "payload": {
        "condition": "Bom"
      }
    }
  ]
}
```

Resposta:

```json
{
  "ok": true,
  "serverRevision": 12,
  "accepted": [],
  "conflicts": [],
  "rejected": []
}
```

Regras obrigatórias:

- Operações individuais; nunca substituir a planilha inteira a cada edição.
- `operationId` único e idempotente.
- Versão por registro e revisão global do servidor.
- Conflito explícito quando `baseVersion` estiver desatualizada.
- Validação de entidade, ação, ID e campos no servidor.
- LockService somente na seção curta de aplicação das operações.
- Erro ao abrir a planilha configurada deve interromper a gravação; nunca criar outra base automaticamente.
- Histórico de operações preservado para auditoria e recuperação.

## 8. Autenticação — requisito e validação pendente

O backend deverá autenticar o usuário e conferir uma lista de contas autorizadas antes de ler ou gravar dados.

Não confiar em e-mail enviado pelo frontend nem usar `Session.getActiveUser().getEmail()` como única garantia sem testar o contexto real de execução. A estratégia final deverá ser validada em uma implantação de teste com contas distintas, sem compartilhar a planilha central com todos os operadores.

## 9. Próximas ações

1. Reunir backups JSON dos dispositivos que possam conter alterações locais exclusivas.
2. Revalidar o conteúdo do projeto Apps Script e reconciliá-lo com o commit do GitHub.
3. Confirmar o tipo e o acesso das implantações existentes.
4. Criar uma implantação de teste do tipo Web App/HTML Service, sem substituir a produção.
5. Implementar e testar autenticação e contrato de API.
6. Só então iniciar operações versionadas, fila offline e resolução de conflitos.

## 10. Escopo executado nesta etapa

- Auditoria do repositório, frontend, backend, manifesto e workflow.
- Leitura da propriedade que identifica a planilha central.
- Conferência das abas e registros atuais.
- Cópia de segurança da planilha.
- Branch Git de segurança.
- Branch isolada de trabalho.
- Documentação do baseline, riscos e contrato proposto.

**Não executado:** alteração funcional do frontend/backend, mudança da planilha original, compartilhamento de dados, criação de deployment Web App ou publicação em produção.
