# Adoção seletiva da Biblioteca SUAN — Design e UI 2.0

- Projeto: Patrimônio da Mídia; arquitetura existente HTML/CSS/JS, GitHub Pages e Apps Script com Google Sheets/Drive.
- Padrão prioritário: [SUAN-MASTER 1.7](https://docs.google.com/document/d/1ORuJD300-dV3BC6F5AUB49o2wZ8Hid5aEcNZdcZCytU/edit) e [AGENTS.md local](../AGENTS.md).
- Biblioteca: [suan-biblioteca-design-ui](https://github.com/SuanEden/suan-biblioteca-design-ui/tree/0bdee5ddae9a524a3a255969c8896a17b08522ce), commit fixado `0bdee5ddae9a524a3a255969c8896a17b08522ce`.
- A biblioteca é referência, **não** é design system universal nem instala automaticamente pacotes. Inspecionados catálogo inteligente, AGENTS, README, COBERTURA, conhecimento 01–07 e arquivos originais abaixo.
- Escolha deliberada: manter identidade Deep Indigo e componentes funcionais; não copiar Uiverse Galaxy inteiro, TSX de React, Radix ou animações contínuas para vanilla JS.
- Produção: `main` inalterada; desenvolvimento em branch de testes derivada da PR #38 (1.15.0).

| Necessidade | Candidato original / autor | Licença | Adaptação no destino | Risco e decisão |
|---|---|---|---|---|
| Busca e filtros | [Uiverse / LeonKohli / little-bulldog-27](https://github.com/SuanEden/suan-biblioteca-design-ui/blob/0bdee5ddae9a524a3a255969c8896a17b08522ce/fontes/uiverse/Inputs/LeonKohli_little-bulldog-27.html) | MIT, arquivo UIVERSE.txt | Ícone SVG com aria-hidden, indicador de foco na borda por ::after, preservar input type=search e nome acessível | Não importar marcação de demonstração; sem placeholder como label |
| Cards institucionais | [Uiverse / LeryLey / silent-horse-11](https://github.com/SuanEden/suan-biblioteca-design-ui/blob/0bdee5ddae9a524a3a255969c8896a17b08522ce/fontes/uiverse/Cards/LeryLey_silent-horse-11.html) | MIT | Feedback só em borda/sombra sobre stat-card, panel, kanban-card | Descartado movimento -8px e animação da geometria em Kanban; sobras controladas |
| Ações | [Uiverse / 0x3ther / afraid-eagle-38](https://github.com/SuanEden/suan-biblioteca-design-ui/blob/0bdee5ddae9a524a3a255969c8896a17b08522ce/fontes/uiverse/Buttons/0x3ther_afraid-eagle-38.html) | MIT | Gradiente sutil do próprio token primário e foco existente, sem Tailwind | Descartados botões de rede social/gradientes saturados |
| Entrada de rota | [Animista / fade-in-bottom](https://github.com/SuanEden/suan-biblioteca-design-ui/blob/0bdee5ddae9a524a3a255969c8896a17b08522ce/fontes/animista/efeitos/entrances/fade-in/fade-in-bottom.css), Ana Travas e pacote Vikrant Yadav | FreeBSD + MIT da fonte intermediária, arquivos ANIMISTA*.txt | Keyframe próprio `suan-library-enter`: opacidade 0.94→1, translateY 6→0 em 190ms uma única vez | Nada de loops; reduzido movimento e modais/drag sem animação extra |
| Ícones | [Lucide SVG / colaboradores, Feather Cole Bemis](https://github.com/SuanEden/suan-biblioteca-design-ui/tree/0bdee5ddae9a524a3a255969c8896a17b08522ce/fontes/expansao/lucide/icons) | ISC + MIT para derivados, arquivo LUCIDE.txt | search, layout-dashboard, database, badge-question-mark e circle-exclamation-point incorporados inline | Sem dependência ou requisição de biblioteca; ícones decorativos ocultos para leitores |

## Implementação e invariantes
1. `suan-library-ui.css`: microinterações, raio, hierarquia, cards, tabelas, filtros, busca, modal; usa tokens existentes; nenhum `!important`; só o CSS deste incremento.
2. `index.html`: cinco SVG locais inline e busca acessível, botão de limpar filtros nos dois fluxos, resultados anunciados com aria-live. Nenhum ID, fluxo de salvamento, URL pública ou permissão alterado.
3. `script.js`: filtros ativos computados dos campos existentes; limpar redefine apenas os valores da tela e preserva seleções de patrimônio e registros; renderização reaproveitada.
4. `tests/library-ui.test.cjs` e `tests/browser-smoke.cjs`: validam contratos estáticos, filtros e redução de movimento; browser sintético não escreve na planilha central.
5. Acessibilidade alvo WCAG 2.2 AA, mas **não** certificado; Safari, leitor de tela, câmera física e API autorizada seguem pendentes. A autenticação anônima do Apps Script permanece bloqueio SEC-001 para release completa.

## Estado da validação
- Implementação: branch isolada.
- Teste estático/CI, browser, screenshots e contraste: executar e registrar link do run.
- Segurança da API, testes físicos/teclado virtual e aceitação humana: pendentes.
- Publicação: não autorizada neste pedido e não executada.
