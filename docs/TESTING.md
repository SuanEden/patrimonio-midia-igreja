# Validação — SUAN-MASTER 1.4 / Patrimônio da Mídia 1.11.1

Base: c06bfbf46433563d5881278d509fbfb26b5eb559. Escopo: leitor compartilhado, não reformulação geral. AI-BOOT: fonte canônica 1.4 recuperada; árvore e README examinados; não havia manifesto/AGENTS/contratos; módulos mapeados. Lacunas: espera nativa sem limite, fallback apenas quando nenhum raw nativo, câmera desabilitada por foco vazio no manual, Escape fecha primeiro modal, sem leitura por foto. Causa no aparelho não reproduzida. Alteração por diferença; Apps Script, esquema da planilha, dados, geração/URL de etiquetas e identidade não alterados.

| Requisito | Arquivos | Cenário | Estado |
|---|---|---|---|
| ADOPT-001/002/003 | manifesto/schema | JSON e mapeamento | schema extraído da revisão 1.4; JSON parse e verificação estrutural/semântica dos campos PASS; validador Draft 2020-12 completo NOT_RUN |
| QR-READER-001/TRACE-002 | qr-reader.js, tests/qr-reader.test.cjs | QR-001–004 | PASS: 16 testes Node 22.16.0 do módulo e teste local; CI PASS |
| COMP-BASE-001 / TEST-A11Y-001 | script.js/index.html/style.css | QR-005–010 | NOT_RUN: navegador, câmera/foto reais, toque, teclado, zoom, temas e viewports |
| SEC-001 | script.js/qr-reader.js | QR-002/010 | parser testado; ciclo de vida real NOT_RUN; API não modificada |
| REL-001/DONE-001 | versão 1.11.1, assets | sintaxe/CI/publicação | compilação sintática JS isolada PASS; CI PASS; publicação não autorizada |

Comandos: node --check script.js; node --check qr-reader.js; node --check ui-controls.js; node --check apps-script/Code.js; node --test tests/qr-reader.test.cjs. Sem build/typecheck/lint configurado (HTML/CSS/JS estáticos; verificação de sintaxe existente). Para validar manualmente, executar servidor estático local com dados sintéticos e interceptar API; não cadastrar dados de teste na planilha real. Testar câmera com HTTPS/localhost, Android Chrome e iOS Safari quando disponíveis, foto JPEG/PNG, QR antigo impresso, acesso negado, seleção múltipla e cancelamento. Não considerar homologado até essas verificações.

Limitações: clone direto indisponível por DNS. A API é descrita no README como execução pelo proprietário e acesso anônimo; segurança/controle de acesso global não auditados, nenhuma alteração de infraestrutura. Snapshot integral do manual não publicado em repositório público por conter contexto de outros projetos; link canônico e contrato local mantidos. Não há autorização explícita de deploy nesta demanda.

## Evidência CI — 14/12/2026

- Commit de código: `9884ba39cb9b83043a9cf948073774de1c9062d0`.
- [Validate application — execução 49350692280](https://github.com/SuanEden/patrimonio-midia-igreja/actions/runs/49350692280): concluída com sucesso; etapas frontend e Apps Script aprovadas.
- Testes locais: 16/16 aprovados. Blobs Git locais conferem com os remotos: módulo `73e71d94cb07e322d6598c33f3329e02fb4e9dae`, teste `c6a365cc92c594e477fd841164f7cc6b23ab631f`.
- Manifesto remoto: verificações dos tipos, campos obrigatórios, enum, constantes, padrões, tamanho mínimo e formato básico URI aprovadas; ENG, RELEASE, UXUI, TOKENS e accessibility REQUIRED. Não equivale à certificação integral do JSON Schema.
- PR [#33](https://github.com/SuanEden/patrimonio-midia-igreja/pull/33) em rascunho. Homologação visual e câmera física NOT_RUN; não mesclar ou publicar antes do aceite. Esta atualização é documental e não muda os arquivos de código validados.

## Incremento transversal 1.12.0
Base 277744f373938d62ecbe399c56cf476f0b85b21e. AI-BOOT reexecutado com a revisão 1.4, manifesto, código e README. Auditoria: navegação duplicada; falta de contrato global de diálogo/scroll; tema inicial e loading; gráficos com agregação por nome, sem seleção de registros; importação sem validação estrutural; números monetários calculados com floats; API anônima. Alterações por diferença, identidade e infra intactas.

| Requisito | Implementação | Cenário | Estado inicial |
|---|---|---|---|
| COMP-DIALOG/NAV/THEME/SCROLL, REF-001/002/009/010 | ui-controls.js, script.js, index.html, suan-system.css | foco, modal aninhado, tema, abertura e scroll | NOT_RUN navegador |
| COMP-CHART, REF-003/005/008 | suan-core.js, script.js, CSS | pastas homônimas, recorte, zero, ordem/largura | testes Node programados |
| DATA-001/SEC-001 | suan-core.js, apps-script/Code.js | backup inválido, quantidades, duplicidade, URLs e fórmula | testes Node programados; autorização real PENDING |
| REL-001 | versão 1.12.0 | CI e branch | CI PENDING, publicação bloqueada |

Sem build/typecheck (JS estático). Executar node --test tests/*.test.cjs e CI. Inspeção visual, câmera física, teste de Apps Script em planilha isolada e segurança real não comprovados. REF-004/007 sem datas ou período; REF-006 decorativo sem gatilho. Não afirmar conformidade integral ou release enquanto houver bloqueio. Consulte DESIGN_SYSTEM.md e SECURITY.md.

### Segunda etapa de validação
CI do commit 464f57b7370ad433c42f2879246fbf5e8e943138: [49352281055](https://github.com/SuanEden/patrimonio-midia-igreja/actions/runs/49352281055) concluída com sucesso. Novos testes unitários de domínio e autoridade registrados. Adicionado teste real em Chromium via CDP, com API local sintética, nenhum POST para produção, validação de abertura, modal/QR manual, recorte, layout, tema e reflow em 320/375/430/768/1024/1440. Resultados dessa nova execução ainda PENDING; capturas geradas pelo teste não equivalem a inspeção visual humana. Câmera real continua NOT_RUN. Contingência: somente journal recuperado e validado pode permitir escolha explícita de uso da cópia local; sem carregar inventário inicial fictício. Retry persiste journal antes de transmitir.

## Evidência de regressão global — 14/12/2026
O commit c2b8f3a98512ed183b1a135bb0d35ef85c0695f0 passou na execução [49353147255](https://github.com/SuanEden/patrimonio-midia-igreja/actions/runs/49353147255): 36 testes unitários e job Chromium concluídos com sucesso. O cenário de navegador usa API isolada e dados sintéticos; testa abertura, recorte, ordem/largura de gráfico, tema, modal QR/manual, reflow nos seis viewports e persistência. Capturas disponíveis no artefato browser-evidence; inspeção visual manual e câmera física permanecem NOT_RUN. Na revisão pré-release foi encontrada incompatibilidade entre o filtro de callbacks e midiaHealth, usado no workflow de publicação; adicionada exceção restrita à ação health e teste de regressão. Nova CI ainda deve confirmar a mudança. Segurança: acesso anônimo preexistente não resolvido; a versão incremental não representa homologação SEC-001. Não houve mudança de permissões, base ou integração.

## Hotfix 1.12.1 — inicialização central
Relato de erro na abertura após 1.12.0. A consulta autorizada de leitura da planilha via Drive encontrou 26 registros de inventário e 27 linhas de compras; a validação estrita do snapshot equivalente passou. Não foi realizada escrita ou alteração de permissões. A mensagem anterior ocultava a fase de falha. O hotfix acrescenta leitura JSON com fallback JSONP somente em GET inicial, classificação de falha por fase, preservação da cópia anterior se journal falhar e exportação direta sem depender de clique em elemento inerte. Teste sintético cobre fallback e JSON normal; teste Chromium real somente leitura na branch de correção, sem capturas ou conteúdo real nos logs. Resultado de CI ainda pendente no momento do commit.

## Hotfix 1.12.2 — confirmação da fila de sincronização
O erro relatado ocorre no transporte JSONP usado pela confirmação de gravações. A versão 1.12.1 oferecia JSON/CORS somente para a carga inicial; patchStatus, photoStatus e getPhoto continuavam exclusivos de JSONP. A extensão para leituras explicitamente permitidas não altera mutações legadas via GET. IDs e journal existentes são preservados; a tentativa é persistida antes do POST, e uma confirmação anterior é consultada antes de reenviar após falha/reload. O estado de sincronização diferencia confirmação central de armazenamento local e oferece retry em Ferramentas no mobile. Regressão Chromium: POST exclusivamente em API sintética, falha nos dois transportes de status, journal preservado, reload e confirmação recuperada sem POST duplicado. CI a verificar. Nenhuma escrita em produção realizada nesta investigação.

## 1.12.3 — reflow de pastas e detalhe do indicador
AI-BOOT: revisão 1.4 vigente consultada, manifesto/AGENTS e design system lidos. Módulos UXUI, COMP, TOKENS, REF-010, ENG e RELEASE. Diagnóstico: largura mínima global das tabelas e grid implícita de dropzone, com conteúdo expandido extrapolando a coluna. Corrigido por limite de largura, trilha minmax(0,1fr), reflow em consulta de contêiner (até 650px), dados rotulados e rodapé empilhado. Tabela de indicador sem min-width global; nomes quebram linha e ações não cortam. Preservados vínculos, valores, links, edição, QR, sincronização e API. Teste Chromium com duas pastas expandidas e texto longo, 320/375/768/1024/1280/1440, verifica limites do card/rodapé e scroll; também valida modal. Dados exclusivamente sintéticos. CI pendente no momento do commit. Inspeção visual do artefato e publicação devem ser verificadas.

## 1.13.0 — adoção da revisão 1.5 (MOBILE/REF-013)
AI-BOOT: fonte canônica 1.5 consultada; MOB-001–012, MOB-BOOT e MOB-QA lidos; manifesto atualizado. Rotas: visão geral, inventário, compras; estados: menus, formulários, gráficos, pastas, abertura e sincronização existentes. Shell, safe areas, viewport, filtros, fontes 16px, controles, modais, cartões e overflow ajustados. Matriz Chromium: 320/360/375/390/430/760 × 844, 390×450 e 740×420, toque emulado, ambos temas, navegação em três rotas, ferramentas, formulários 320/390; testes anteriores incluem desktop/tablet, QR manual, gráficos e fila. CI e inspeção das capturas pendentes. Safari/iOS, teclado virtual físico, forced-colors, zoom 200%, estados vazio/muitos dados e todas as fronteiras adicionais NOT_RUN; não declarar homologação integral. Nenhum acesso à planilha real.

## 1.14.0 — refinamento visual global / SUAN-MASTER 1.6
AI-BOOT: revisão 1.6, código e manifesto lidos. Revisadas capturas de 1.13.0 em ambos temas. Escopo: shell, visão geral, inventário, compras, Kanban/pastas, tabela editável, gráficos, modais/formulários, ferramentas, QR e feedback. Contratos REF-014–022 registrados como ativos, sem alegar conformidade integral. Testes: contraste determinístico de pares selecionados; matriz anterior de Chromium, novos checks de ação principal e estados. Dados sintéticos, nenhuma escrita real. CI e inspeção visual pendentes; Safari, câmera física, autorização, recibo durável e cobertura integral pendentes.

## 1.15.0 — adoção 1.7 / LEGACY e RESUME
Baseline da candidata 1.14.0: ec2c2e60bc8c34c7ea321da5558a88b11ca8a94d, CI 49521742687 aprovada. Testes novos: contexto de atualização sem IDs na URL, menu aria-expanded e restauração de overflow/foco, alternância rápida do tema sem transição obsoleta, status persistente de erro em mobile/desktop e recuperação da fila. Testes sintéticos; CI nova pendente. Consulte docs/ADOPTION-1.7.md. A matriz de efeitos não equivale a homologação individual.

## 1.16.0 — SUAN Biblioteca de Design e UI 2.0
Adoção por diferença de Uiverse, Animista e Lucide; nenhuma biblioteca de runtime instalada. Critérios: (1) 37+ testes atuais continuam aprovados; (2) em inventário e compras, pesquisa e filtros expõem limpar com rótulo e foco, sem criar alterações na planilha; (3) resultados com aria-live; (4) 3 rotas em 320/360/375/390/430/760/768/1024/1440 e janelas baixas, temas claro/escuro; (5) modais completos, navegação, Kanban/pastas/indicadores, sem corte; (6) reduzido movimento remove a entrada da rota, controles 44px, foco e contraste; (7) screenshots efetivamente inspecionados. CI/inspeção/browser e validação física ainda dependem de execução. API anônima e recibos continuam problemas preexistentes: não atualizar produção nem declarar homologação de segurança.
