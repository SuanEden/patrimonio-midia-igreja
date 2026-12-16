# Release 1.11.1
Correção do leitor QR e adoção SUAN-MASTER 1.4. Branch de trabalho correcao/qr-suan-2-0; main e GitHub Pages inalterados. CI, revisão e validação de navegador/dispositivo exigidas antes de merge/publicação. Consulte docs/TESTING.md. Não executar deploy da API ou migração de dados.

## 1.12.0 — adoção transversal
Versão candidata; execução direta solicitada incluindo publicação, condicionada a DONE-001/SEC-001. Produção permanece na versão anterior até testes visuais/dispositivo, CI e decisão de autorização real. Ver SECURITY.md e TESTING.md.

## Preparação de release — 14/12/2026
Publicação incremental solicitada pelo proprietário. CI anterior aprovada (49353147255); corrigida compatibilidade do health check antes da integração. Não declarar adequação integral: autenticação da API preexistente, inspeção manual e QR físico não estão homologados. Não introduzir novos acessos nem modificar permissões.

## 1.12.1
Hotfix de inicialização, sem alteração de backend, esquema, dados ou credenciais. Preserva QR, tema, componentes e gráficos da 1.12.0. Abertura real e CI devem ser verificadas antes da conclusão.

## 1.12.2
Correção da confirmação de sincronização e recuperação de fila já existente. Sem mudanças de API, planilha, permissões, IDs ou armazenamento. Validação de escrita exclusivamente sintética; confirmação no dispositivo depende do reenvio da fila do usuário.

## 1.12.3
Correção incremental de interface: expansão de pastas Kanban e detalhe de indicadores sem overflow horizontal involuntário. Sem mudanças na API ou armazenamento. Publicação solicitada pelo proprietário, condicionada aos testes desta alteração. Pendências anteriores de autorização e câmera física continuam fora deste escopo.

## 1.12.4
Incremento de versão solicitado pelo proprietário. Atualiza APP_VERSION, versão exibida e referências de cache dos recursos locais previamente versionados no HTML. Nenhuma alteração funcional, de dados ou de API. Base 1.12.3: CI 49367210277 e GitHub Pages 49367206607 aprovados; validação da nova publicação a confirmar.

## 1.13.0
Adoção incremental de SUAN-MASTER 1.5, módulo MOBILE/REF-013. Sem alterações de API, regras de domínio ou armazenamento. Publicação condicionada à verificação dos testes de interface; registrar limites de homologação.

## 1.14.0
Refinamento visual global incremental com revisão 1.6. Sem alteração funcional de domínio, API ou armazenamento. Validar CI/capturas antes de integração, publicação conforme autorização e portões aplicáveis.

## 1.15.0 (candidata)
Adoção incremental de SUAN-MASTER 1.7, retomada de 1.14.0 sem perda do diff. Correções de cascata, foco, tema, contexto e status persistente. Rollback de código: manter main e deployment anteriores; nenhuma mudança de schema, dados, API ou permissões. Não publicar enquanto SEC-001 e requisitos de homologação obrigatórios estiverem pendentes. CI, inspeção visual e versão efetivamente servida ainda não comprovadas nesta candidata.

## 1.16.0 — candidata em branch de testes
Seleção da Biblioteca de Design e UI 2.0 (snapshot 0bdee5ddae9a524a3a255969c8896a17b08522ce): estilo institucional, busca com foco, cards e hierarquia, botões de limpar filtros, ícones SVG Lucide, movimento discreto Animista e foco/estados compartilhados. A versão 1.15.0 da PR #38 é a base de trabalho, sem integração. Não mudar backend, schema, dados, permissões ou deploy. Release não autorizada; manter main inalterada até aprovação explícita.
