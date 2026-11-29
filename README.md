# Patrimônio da Mídia

Sistema de gestão patrimonial da equipe de mídia: inventário, conservação, identificação patrimonial e plano de compras.

## Arquitetura preparada nesta branch

- **Interface:** Google Apps Script HTML Service.
- **Backend:** Google Apps Script (runtime V8).
- **Dados:** Google Sheets.
- **Código-fonte e versionamento:** GitHub.
- **Publicação:** Google Apps Script; sincronização por `clasp`.

A branch `migration/gas-html-service` prepara a migração. A versão publicada não é alterada automaticamente por commits no GitHub.

## Estrutura

- `apps-script/Code.js`: rotas HTML Service, leitura/gravação, validação, controle de revisão e snapshots.
- `apps-script/index.html`: shell da interface.
- `apps-script/Styles.html`: estilos.
- `apps-script/Client.html`: lógica de interface e sincronização.
- `index.html`, `style.css`, `script.js`: versão web anterior, mantida durante a transição.

## Acesso e publicação — uso individual

Este sistema será utilizado somente pelo proprietário do projeto. Não haverá cadastro de operadores, perfis, convites ou uma camada adicional de autenticação dentro da aplicação.

Na implantação do Google Apps Script Web App, usar:
- **Executar como:** minha conta (proprietário do script).
- **Quem tem acesso:** somente eu.

Assim, a interface e as funções do servidor ficam restritas à conta Google proprietária. Não publicar como acesso público. O proprietário deve manter a planilha operacional na própria conta Google.

A proteção permanece simples: acesso privado pelo Google, validação dos dados no backend, controle de revisão para evitar sobrescrita entre abas/dispositivos e backups existentes. Não adicionar uma estrutura de permissões multiusuário desnecessária.

## Proteção de dados

A nova interface utiliza revisão otimista. Cada gravação informa a revisão que o dispositivo leu. Se outro dispositivo já tiver gravado uma revisão mais nova, o backend rejeita a gravação e devolve um conflito; ele não substitui silenciosamente os dados mais recentes.

Antes de publicar:
1. Confirme a propriedade de script `PATRIMONIO_SPREADSHEET_ID` apontando para a planilha existente.
2. Confirme que os backups pré-migração continuam preservados.
3. Não execute gravação inicial antes de comparar os dados.
4. Publique como nova versão do Web App e teste em uma cópia controlada primeiro.

## Desenvolvimento

Pré-requisitos: Node.js e `@google/clasp`.

```bash
cd apps-script
clasp login
clasp pull
clasp push
clasp deploy
```

A implantação exige autorização da conta Google proprietária do projeto. Não publique em produção sem concluir a homologação descrita em `MIGRACAO_GAS.md`.

## Backup conhecido em 28/11/2026

Foram localizadas duas cópias independentes intituladas **BACKUP — Patrimônio da Mídia — 2026-11-28 (pré-migração)**. Ambas contêm 21 tipos de equipamentos e 34 unidades, com o plano de compras vazio. A planilha operacional **Patrimônio da Mídia** apresenta os mesmos registros no conteúdo exportado. Mantenha essas cópias preservadas; não as sobrescreva.

## Funcionalidades em desenvolvimento nesta branch

- Sincronização por revisão otimista com serialização de gravações no cliente.
- Snapshots anteriores à gravação, rollback em falha parcial e restauração de versões.
- Validação de integridade no backend e antes de importar backups.
- Campos de localização e dados de aquisição dos equipamentos.
- Gráficos calculados com os registros reais de conservação, categoria e compras.
- Ficha patrimonial com QR Code, exportação CSV compatível com Excel e impressão para PDF.
- Histórico de versões com data, autoria quando disponibilizada pelo Google Apps Script e restauração controlada.
- Ordenação do inventário e seleção múltipla para exportação.

Os recursos desta branch ainda precisam de homologação em uma cópia de teste. Consulte `MIGRACAO_GAS.md` para separar implementação, validação e publicação.


## Evolução funcional e visual — 28/11/2026

- Painel de acompanhamento lista equipamentos danificados e em manutenção, incluindo quantidade e localização, com atualização pelos dados reais.
- Conflitos entre dispositivos agora apresentam as duas versões e permitem baixar backups separados antes da escolha.
- A equipe pode manter a versão local e enviá-la sobre a revisão atual ou adotar a versão da nuvem; ambas as rotas preservam um backup da versão substituída.
- Enquanto houver conflito, novas alterações continuam salvas localmente, mas a sincronização automática fica suspensa até a resolução explícita.
- Identidade visual recebeu estilos dedicados para alertas, estados e tema escuro.

Versão de interface: **1.5.0**.

- Formulários de cadastro, ficha QR e histórico agora aparecem integrados às próprias páginas, sem bloquear a navegação com janelas sobrepostas.
- Painel de atenção destaca equipamentos danificados e em manutenção.
- Conflitos de sincronização têm resolução explícita com backups locais e remotos.

- Modelo híbrido (v1.4.0): itens podem ser agrupados ou rastreados individualmente. Equipamentos individuais recebem ficha própria com patrimônio, número de série, conservação, localização, aquisição, fornecedor, valor e observações.
- A persistência das unidades ocorre em aba separada "Unidades patrimoniais", preservando a estrutura e os registros históricos da relação agrupada original.
- Os 21 tipos e 34 unidades da relação inicial continuam agrupados até que a equipe escolha quais devem ser individualizados; nenhuma unidade antiga recebe número patrimonial ou série inventados.

- QR Code por unidade: além da ficha do tipo patrimonial, cada unidade individual possui QR Code e link próprios para abrir sua ficha diretamente.
- Busca do inventário também encontra patrimônio, número de série e localização das unidades.
- A conservação individual alimenta os alertas do dashboard; quantidades individuais não podem ser alteradas por edição rápida, somente pela gestão das fichas.
- Reduções de quantidade e retorno ao controle agrupado exigem confirmação; as versões anteriores permanecem recuperáveis pelo histórico.

- Gestão de movimentações (v1.5.0): transferências individuais por unidade e transferências de lote completo para itens agrupados.
- Cada registro guarda data efetiva, origem, destino, responsável informado, observações, data/hora de registro e usuário Google que gravou quando disponibilizado pelo Apps Script.
- O histórico é append-only: o backend rejeita edição ou remoção de registros anteriores. Movimentações e localizações integram snapshots, backup JSON e sincronização por revisão.
- A restauração de snapshots preserva o livro de movimentações e reaplica as localizações registradas no ledger.
