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

## Implantação controlada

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

## Limites e pendências de homologação

- O código não foi implantado porque a publicação exige autorização no projeto Google Apps Script e confirmação da propriedade da planilha operacional.
- A revisão de concorrência impede sobrescrita silenciosa por clientes atualizados. Clientes antigos que tentarem gravar via JSONP receberão erro explícito.
- O snapshot é criado antes da escrita principal; em caso de falha parcial, a cópia fica disponível para recuperação manual. A recuperação automática ainda precisa de teste.
- A interface ainda precisa de testes reais de navegador e de duas sessões simultâneas.
- As etapas visuais, dashboard gerencial e funcionalidades patrimoniais (ficha, localização, QR Code, PDF/Excel) permanecem como fases posteriores e não devem ser consideradas concluídas.

## Próximas fases do produto

1. Estabilidade e segurança — implementação preparada; homologação pendente.
2. Identidade visual — padronização Lucide, tabelas, responsividade e tema.
3. Dashboard gerencial — gráficos reais por conservação, categoria e prioridade.
4. Gestão patrimonial — ficha individual, histórico, localização, QR Code e relatórios.
5. Homologação — testes automatizados, navegador, mobile, sincronização e recuperação.
