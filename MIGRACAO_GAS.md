# Migração para Google Apps Script HTML Service

## Decisão arquitetural

A interface será servida pelo Google Apps Script HTML Service. O GitHub permanece como repositório oficial. O Google Sheets continua como armazenamento; não há troca de banco de dados.

## Inventário de dados pré-migração

Em 28/11/2026 foram encontradas:
- Planilha operacional: **Patrimônio da Mídia**.
- Duas cópias independentes: **BACKUP — Patrimônio da Mídia — 2026-11-28 (pré-migração)**.
- Conteúdo comparado: 21 registros de equipamentos, 34 unidades e nenhuma compra cadastrada.
- Os três arquivos exportados apresentaram os mesmos registros do inventário.

Links:
- Operacional: https://docs.google.com/spreadsheets/d/1t4sq9QJ-I9REYP5O_jXXSul_pJV7ZFTsrswuz2-KviI/edit
- Backup A: https://docs.google.com/spreadsheets/d/1pxJN_m3G5GH_YgGgrs4LzDWPcfOKvDAcqjJ2hs3mnnI/edit
- Backup B: https://docs.google.com/spreadsheets/d/1fvILdqoi8uoGq1Qucp0IoXjaLNzNwK1H_OmFTsG2fpI/edit

Não editar ou apagar os backups.

## Implementado nesta branch

- HTML Service: `doGet()` serve `index.html`; CSS e JavaScript são incluídos por templates.
- Cliente usa `google.script.run` no Apps Script.
- Controle de revisão: gravação com revisão-base; revisão divergente resulta em conflito, sem sobrescrever dados da nuvem.
- Snapshot JSON por revisão na aba `Histórico`, com retenção das 50 últimas versões.
- Validação de IDs, nomes, quantidades e valores antes da gravação.
- Bloqueio de gravações pelo endpoint JSONP legado, sem controle de revisão.
- Proteção contra criação acidental de planilha vazia se a propriedade de vínculo não estiver configurada.
- A versão antiga continua no repositório durante a transição, mas não deve gravar após ativação do novo backend.

## Implantação controlada — acesso individual

O sistema será usado somente pelo proprietário. Não criar cadastro de usuários, papéis ou convites.

Na implantação do Web App, selecionar **Executar como: minha conta** e **Quem tem acesso: somente eu**. Não selecionar acesso público ou "qualquer pessoa".

1. No projeto Apps Script associado ao `.clasp.json`, confirme em **Configurações do projeto → Propriedades do script** que `PATRIMONIO_SPREADSHEET_ID` aponta para a planilha operacional acima.
2. Confirme que o ID de script no `.clasp.json` é o projeto que atualmente alimenta a aplicação.
3. Em ambiente de teste, sincronize os arquivos desta pasta com `clasp push`.
4. Execute `testConnection()` e confira no log a URL da planilha e as abas.
5. Implante como nova versão do Web App, sem substituir a versão anterior até concluir os testes.
6. Abra a URL do Web App e confira os 21 tipos, 34 unidades, situação do estabilizador e plano de compras vazio.
7. Teste edição simultânea em dois navegadores: o primeiro salva; o segundo deve receber conflito e preservar os dados locais.
8. Teste inclusão, edição, exclusão, exportação e importação de backup com registros fictícios em cópia de teste.
9. Teste desktop e celular.
10. Só depois da homologação, atualize o endereço oficial de acesso da equipe.

## Evolução implementada nesta branch

### Etapa 1 — Estabilidade e segurança
- Cliente mantém apenas uma gravação em trânsito; alterações feitas durante a gravação ficam enfileiradas para a próxima revisão.
- O cliente não usa mais o endpoint JSONP legado para gravar.
- A importação valida IDs, nomes, categorias, quantidades, valores e links antes de substituir o estado local.
- O backend registra o estado anterior antes da gravação, tenta restaurá-lo em falha parcial e mantém controle otimista de revisão.
- Histórico permite consultar versões e restaurar uma versão anterior como uma nova revisão.

### Etapa 2 — Identidade visual
- Ícones Lucide na navegação principal.
- Novos componentes de gráficos, fichas e histórico, mantendo a identidade azul-marinho e dourada.
- Ajustes responsivos e estilos específicos de impressão.

### Etapa 3 — Dashboard gerencial
- Gráfico de unidades por categoria.
- Gráfico de investimento pendente por prioridade.
- Indicadores de conservação já calculados a partir dos registros reais.
- Os valores dos gráficos não são fixos nem demonstrativos.

### Etapa 4 — Gestão patrimonial
- Campos de localização, data de aquisição, fornecedor e valor de aquisição.
- Ficha individual com QR Code que abre o registro na aplicação.
- Exportação CSV compatível com Excel.
- Relatório imprimível, que pode ser salvo como PDF pelo navegador.
- Histórico de versões com data, autoria quando disponibilizada pelo Google Apps Script e restauração controlada.
- Ordenação da tabela e seleção múltipla para exportar somente os equipamentos marcados.

## Limites e pendências de homologação

- Nenhuma publicação foi realizada; a implantação exige autorização no projeto Google Apps Script e confirmação da propriedade da planilha operacional.
- A extensão de colunas na aba Patrimônios precisa ser conferida em uma cópia de teste antes de tocar na planilha operacional.
- GitHub Actions validado no último commit: sintaxe do backend e do cliente aprovada, includes do HTML Service verificados e 12 testes de integridade aprovados.
- QR Code depende de serviço externo de geração de imagem (QuickChart); o QR contém somente o link da ficha com o ID do equipamento.
- O relatório PDF é produzido pelo recurso de impressão do navegador; o CSV pode ser aberto no Excel.
- Testes reais de navegador, mobile, duas sessões simultâneas, restauração e comparação dos dados reais continuam obrigatórios.
- Não alterar os backups nem publicar/mesclar na main antes da homologação.

## Próxima fase operacional

1. Confirmar CI verde e corrigir falhas.
2. Homologar em cópia de teste da planilha, com dados fictícios.
3. Conferir os 21 tipos, 34 unidades e plano de compras vazio.
4. Testar concorrência, backup, restauração, QR, CSV e impressão em desktop e celular.
5. Só então preparar uma proposta separada de publicação.


## Atualização 28/11/2026 — resolução de conflitos e alertas

- Adicionado painel persistente de conflito no próprio fluxo da aplicação, sem modal adicional.
- Os backups local e remoto podem ser baixados separadamente antes de escolher a versão ativa.
- A escolha da versão local sincroniza contra a revisão remota mais recente; o backend preserva snapshot antes da gravação.
- A escolha da versão remota baixa primeiro um backup local e depois atualiza o navegador.
- Enquanto o conflito não for resolvido, alterações continuam no armazenamento local e não tentam sobrescrever a nuvem repetidamente.
- Dashboard agora lista equipamentos danificados ou em manutenção com quantidade e localização.
- Testes de regressão cobrem os novos elementos e a proteção de conflito.
- Versão de interface atualizada para 1.3.0.

A validação automatizada precisa ser executada após este commit. Homologação de navegador e concorrência real continua pendente.

### Ajustes de usabilidade — 28/11/2026
- Formulários de equipamento e compra, ficha patrimonial e histórico foram integrados ao fluxo da página; não usam mais janelas sobrepostas.
- O dashboard mostra uma lista de equipamentos danificados ou em manutenção.
- Conflitos mostram resumo das duas versões, permitem baixar cópias e exigem escolha explícita para manter local ou adotar nuvem.
- Novas alterações locais ficam protegidas enquanto o conflito não for resolvido.

### Modelo patrimonial híbrido — 28/11/2026
- Cada tipo patrimonial escolhe entre controle agrupado ou individual.
- Itens agrupados mantêm quantidade e dados gerais, adequados a cabos, conectores e acessórios.
- Itens individuais possuem registros por unidade: ID interno, etiqueta, número patrimonial, série, conservação, localização, aquisição, fornecedor, valor e observações.
- A persistência individual usa aba separada "Unidades patrimoniais"; a aba Patrimônios recebe apenas a coluna Controle. Os registros legados são interpretados como agrupados por padrão.
- Os 21 tipos e 34 unidades iniciais permanecem agrupados até classificação consciente pela equipe.
- Nenhum número patrimonial, serial, localização ou valor individual é inventado.

### Regras de integridade e identificação por unidade
- Cada unidade possui ID interno único; números patrimoniais preenchidos não podem se repetir entre unidades.
- O QR Code do tipo abre a ficha geral; QR Codes individuais abrem a unidade correspondente.
- Busca do inventário considera também etiqueta, patrimônio, série e localização individual.
- A quantidade de um item individual é derivada do número de fichas; a edição rápida da tabela não altera esse total.
- Ao reduzir unidades ou voltar ao agrupado, a interface pede confirmação e informa que os dados removidos do inventário ativo permanecem no histórico.

### Etapa 5 — Movimentação patrimonial
- Nova aba "Movimentações" no Google Sheets com ID, timestamp de registro, data efetiva, tipo de alvo, IDs patrimoniais, quantidade, origem, destino, responsável, autor técnico e observações.
- Para itens individuais, a transferência identifica uma unidade específica e atualiza somente sua localização.
- Para itens agrupados, a transferência ocorre pelo lote completo, pois o registro agrupado possui uma única localização. Para transferências parciais, é necessário individualizar os itens antes.
- O frontend oferece ação de movimentar no inventário e nas fichas de unidades, formulário com origem/destino/data/responsável/observações e histórico visível na página do inventário.
- O backend valida origem e destino contra o estado anterior e o novo, gera timestamp e autoria técnica, e rejeita alteração ou remoção de movimentações antigas.
- Movimentações fazem parte da sincronização por revisão, dos snapshots, da restauração e dos backups JSON.
- Ao restaurar snapshot antigo, o ledger atual de movimentações é preservado e suas últimas localizações são reaplicadas.
