# Patrimônio da Mídia

Sistema para organizar o inventário, a identificação patrimonial e o plano de compras dos equipamentos da equipe de mídia.

## Estrutura

- **Visão geral:** resumo do inventário, conservação e próximas aquisições.
- **Inventário:** cadastro dos equipamentos, quantidades, estado de conservação e número patrimonial editável diretamente na tabela.
- **Plano de compras:** prioridade, quantidade, valor unitário estimado, total calculado e situação da compra.

## Arquitetura

- **Frontend:** HTML, CSS e JavaScript publicados pelo GitHub Pages.
- **API:** Google Apps Script, implantado como aplicativo da Web.
- **Banco de dados:** Google Sheets, com as abas `Patrimônios` e `Compras`.
- **Armazenamento local:** cache e contingência do navegador; não é a base principal do sistema.

Celular e computador devem consultar a mesma planilha central. O frontend só deve habilitar gravações na nuvem depois de carregar os dados centrais com sucesso.

## Publicação

O GitHub Pages publica o conteúdo da branch `main`, pasta raiz.

O workflow `.github/workflows/apps-script.yml` publica o código do Apps Script e atualiza a implantação web existente, preservando o endereço público da API. O manifesto `apps-script/appsscript.json` define a execução como o proprietário e o acesso anônimo necessário para o frontend público.

## Dados

Os estados de conservação não informados são marcados como **Não informado**. O estabilizador permanece marcado como **Danificado**, conforme a descrição recebida.

Use **Exportar backup** para guardar uma cópia local dos dados. A importação substitui os dados do navegador e deve ser feita somente quando necessário.

## SUAN 2.0
Manifesto: docs/AI_PROJECT_MANIFEST.json; componentes e identidade: docs/DESIGN_SYSTEM.md; segurança: docs/SECURITY.md; testes: docs/TESTING.md. Versão candidata 1.12.0. Comandos: `node --test tests/*.test.cjs`. O acesso anônimo atual da API é um risco de autorização ainda não resolvido; não usar dados reais em testes.
