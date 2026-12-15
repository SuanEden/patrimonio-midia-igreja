# Adoção SUAN-MASTER 1.7 — Patrimônio da Mídia

Fonte canônica: https://docs.google.com/document/d/1ORuJD300-dV3BC6F5AUB49o2wZ8Hid5aEcNZdcZCytU/edit, revisão 1.7, 15/12/2026. Baseline oficial e96a833a1a601d649beb2e7eced12f8c7ca3cdee (1.13.0). Baseline retomada ec2c2e60bc8c34c7ea321da5558a88b11ca8a94d (1.14.0, PR 38, [CI 49521742687](https://github.com/SuanEden/patrimonio-midia-igreja/actions/runs/49521742687), syntax/browser PASS, central-read SKIPPED). Versão candidata 1.15.0. Identidade Deep Indigo, DM Sans/Manrope, logo e links permanentes preservados. HTML/CSS/JS estático, GitHub Pages main, Apps Script Sheets/Drive. Nenhum acesso de escrita à produção.

## ADOPT-004 / referências

| ID | Decisão | Prova/gatilho e alvo | Validação 1.15.0 |
|---|---|---|---|
| REF-001 | ACTIVE | Abertura compacta e bloqueio de dados não confirmados | NOT_RUN — regressão e aceite específico pendentes |
| REF-002 | ACTIVE | Transição circular com fallback | NOT_RUN — regressão e aceite específico pendentes |
| REF-003 | ACTIVE | Gráficos e detalhamento por chave estável | NOT_RUN — regressão e aceite específico pendentes |
| REF-004 | NOT_APPLICABLE | Não existe série cronológica nem timestamp de evento persistido; não inventar datas | N/A (justificativa a revisar conforme gatilho) |
| REF-005 | ACTIVE | Recorte e percentual com denominador explícito | NOT_RUN — regressão e aceite específico pendentes |
| REF-006 | NOT_APPLICABLE | Órbita não é necessária à identidade atual; sem efeito decorativo contínuo | N/A (justificativa a revisar conforme gatilho) |
| REF-007 | NOT_APPLICABLE | Não existe fluxo de datas civis ou períodos no domínio atual | N/A (justificativa a revisar conforme gatilho) |
| REF-008 | ACTIVE | Ordem e largura persistidas; drag e alternativas por botão | NOT_RUN — regressão e aceite específico pendentes |
| REF-009 | ACTIVE | Navegação responsiva compartilhada | NOT_RUN — regressão e aceite específico pendentes |
| REF-010 | ACTIVE | Scrollbar temática nativa e áreas de rolagem | NOT_RUN — regressão e aceite específico pendentes |
| REF-011 | ACTIVE | Cores semânticas e contraste; sem rebranding | NOT_RUN — regressão e aceite específico pendentes |
| REF-012 | NOT_APPLICABLE | Sem naming ou novo logotipo. | N/A (justificativa a revisar conforme gatilho) |
| REF-013 | ACTIVE | Shell, navegação, formulários, filtros, gráficos, listas, modais e matriz mobile inspirados no comportamento NEXO Bank; marca própria. | NOT_RUN — regressão e aceite específico pendentes |
| REF-014 | ACTIVE | Kanban de compras e inventário; polish visual e mensagem local. | NOT_RUN — regressão e aceite específico pendentes |
| REF-015 | ACTIVE | Pastas e subitens; reflow preservado. | NOT_RUN — regressão e aceite específico pendentes |
| REF-016 | ACTIVE | Tabela editável e alternância de visualização. | NOT_RUN — regressão e aceite específico pendentes |
| REF-017 | ACTIVE | Compartilhamento/QR de acesso; aparência compartilhada. | NOT_RUN — regressão e aceite específico pendentes |
| REF-018 | ACTIVE | Modo apresentação; sem alteração da autorização. | NOT_RUN — regressão e aceite específico pendentes |
| REF-019 | ACTIVE | Scanner existente; polish e homologação física pendente. | NOT_RUN — regressão e aceite específico pendentes |
| REF-020 | ACTIVE | Mídia existente; sem mudança de armazenamento. | NOT_RUN — regressão e aceite específico pendentes |
| REF-021 | ACTIVE | Estados visuais da fila; recibo durável e autorização pendentes. | NOT_RUN — regressão e aceite específico pendentes |
| REF-022 | ACTIVE | Versão e assets; preservar journal e contexto. | NOT_RUN — regressão e aceite específico pendentes |

## EFFECT-QA-001 — avaliação individual

| ID | Efeito | Aplicabilidade | Alvo/decisão | Teste e evidência |
|---|---|---|---|---|
| EFFECT-01 | Fundo animado | OPTIONAL | Hero admite decoração, mas fundo estático escolhido por estabilidade visual. | TEST-EFFECT-01: Não selecionado; fallback estático a verificar |
| EFFECT-02 | Partículas | NOT_APPLICABLE | Não há componente decorativo que se beneficie de partículas. | TEST-EFFECT-02: N/A pelo gatilho |
| EFFECT-03 | Glassmorphism | ACTIVE | Backdrop de diálogo; fallback opaco e loading independente; teste individual pendente. | TEST-EFFECT-03: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-04 | Iluminação inteligente | OPTIONAL | Card interativo existe, mas brilho por cursor não adotado para evitar interferência no drag. | TEST-EFFECT-04: Não selecionado; fallback estático a verificar |
| EFFECT-05 | Transição circular | ACTIVE | Tema; concorrência de transição corrigida. | TEST-EFFECT-05: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-06 | Ícone de tema | ACTIVE | SVG sol/lua e nome acessível; animação própria ainda não comprovada. | TEST-EFFECT-06: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-07 | Entrada progressiva | ACTIVE | Entrada de rota .view; teste de re-render e movimento pendente. | TEST-EFFECT-07: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-08 | Títulos animados | OPTIONAL | Título prioriza leitura; entrada de rota já presente, sem animação própria. | TEST-EFFECT-08: Não selecionado; fallback estático a verificar |
| EFFECT-09 | Gradiente animado | OPTIONAL | Hero e total têm gradiente estático; não animar texto. | TEST-EFFECT-09: Não selecionado; fallback estático a verificar |
| EFFECT-10 | Cards interativos | ACTIVE | Kanban; geometria não altera em hover/drag. | TEST-EFFECT-10: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-11 | Brilho de botão | OPTIONAL | Botões acionáveis; feedback de cor escolhido, sem brilho decorativo. | TEST-EFFECT-11: Não selecionado; fallback estático a verificar |
| EFFECT-12 | Clique | OPTIONAL | Ação habilitada; resposta sem escala deliberada para estabilidade; verificar gesto único. | TEST-EFFECT-12: Não selecionado; fallback estático a verificar |
| EFFECT-13 | Campos iluminados | ACTIVE | Anel de foco compartilhado e erro; verificação individual pendente. | TEST-EFFECT-13: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-14 | Linhas interativas | ACTIVE | Tabela editável; hover/foco e ações; verificação individual pendente. | TEST-EFFECT-14: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-15 | Registro novo | OPTIONAL | Não destacar antes de confirmação; ausência de destaque individual confirmado documentada. | TEST-EFFECT-15: Não selecionado; fallback estático a verificar |
| EFFECT-16 | Mensagens animadas | ACTIVE | Toast transitório e banner persistente real; testar falha e recuperação. | TEST-EFFECT-16: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-17 | Modais | ACTIVE | Diálogo/foco/inert; restauração de scroll e menu corrigidas. | TEST-EFFECT-17: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-18 | Indicadores pulsantes | OPTIONAL | Atividade real existe; texto de estado imediato preferido, sem pulso contínuo. | TEST-EFFECT-18: Não selecionado; fallback estático a verificar |
| EFFECT-19 | Contadores | OPTIONAL | Valores patrimoniais e financeiros exatos, sem valores intermediários fictícios. | TEST-EFFECT-19: Não selecionado; fallback estático a verificar |
| EFFECT-20 | Barras | ACTIVE | Gráfico existente; domínio não negativo, animação individual ainda pendente. | TEST-EFFECT-20: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-21 | Circulares | ACTIVE | Pizza/rosca com denominador explícito; teste zero/incompatível pendente. | TEST-EFFECT-21: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-22 | Anéis dinâmicos | NOT_APPLICABLE | Sem anel decorativo independente aprovado; rosca analítica não deve girar. | TEST-EFFECT-22: N/A pelo gatilho |
| EFFECT-23 | Progresso | ACTIVE | Conservação e abertura; percentuais reais e loading indeterminado; teste individual pendente. | TEST-EFFECT-23: NOT_RUN individual completo; suíte de regressão candidata a executar |
| EFFECT-24 | Órbita | NOT_APPLICABLE | Sem órbita aprovada na identidade existente. | TEST-EFFECT-24: N/A pelo gatilho |

## LEGACY/TRACE — lotes e divergências

| Requisito | Causa / baseline | Alteração / teste | Estado |
|---|---|---|---|
| LEGACY-003/004 | style.css e suan-system.css duplicam hover, menu ativo, expansão e status | Consolidar origem, retirar !important de margem; browser-smoke reflow + estilo computado | IMPLEMENTADO; homologação completa NOT_RUN |
| LEGACY-005/EFFECT-05/06 | transições de tema concorrentes | ui-controls.js mantém intenção e cancela transição antiga; clique rápido e persistência | IMPLEMENTADO; CI pendente |
| COMP-DIALOG/EFFECT-17 | overflow original perdido; aria-controls apontava sidebar, não ferramentas | ui-controls.js restaura overflow; menu reflete modal; teste de foco | IMPLEMENTADO; CI pendente |
| COMP-UPDATE/REF-022 | seleção e pasta expostas na query; recarga com operação concorrente | script.js sessionStorage e journal antes de recarregar, proteção de contexto e legado de leitura | IMPLEMENTADO; CI pendente |
| COMP-SYNC/EFFECT-16 | status de conexão sobrescrito por vários handlers e falha invisível no mobile | script.js dono único; index.html e CSS banner persistente; testar recuperação | IMPLEMENTADO; CI pendente |
| SEC-001/P0 | Apps Script anônimo executado como proprietário | Bloqueado: identidade verificável e lista de membros/ambiente isolado não configurados. Preservar autorização atual até migração autorizada. | BLOCKED |
| COMP-SYNC/P0 | CacheService temporário para recibos e escrita em duas abas sem atomicidade comprovada | Não declarar idempotência durável. Precisa recibo persistente, transação/reconciliação e testes de expiração/concorrência em staging. | BLOCKED |
| MOB-QA/QA | Chrome sintético disponível; Safari, teclado virtual real, câmera física e leitor de tela ausentes | Matriz existente mais regressões; não substitui homologação em aparelho e integração real. | NOT_RUN parcial |
| REF-017/019/020 | QR/compartilhamento/fotos existentes | Manter contratos, autorização e testes físicos não comprovados. | NOT_RUN parcial |
| REL-003…005 | main publica automaticamente | Preservar main, sem mudança de dados. Rollback se autorizado: SHA oficial anterior/artefato compatível; sem restauração destrutiva. | BLOCKED pela segurança |

## ENV-001

Acesso de leitura/escrita GitHub, fonte Drive e CI disponível; screenshots de CI acessíveis. Acesso autenticado ao serviço real com identidade de membros, staging, dispositivos físicos e Safari não demonstrado. Não copiar o documento integral para repositório público sem autorização específica de exposição; fonte canônica indicada no AGENTS e manifesto. Não substituir homologação por presença de CSS. Rastreabilidade e critérios de todos os requisitos aplicáveis continuam em expansão; esta matriz registra as referências e efeitos individualmente, não certificação integral.

## DONE-001
IMPLEMENTADO: alterações desta candidata após commit. TESTADO: aguarda CI da candidata. HOMOLOGADO, INTEGRADO, PUBLICADO e VERIFICADO: não. CONCLUÍDO: não. Próxima etapa: solucionar autorização/recibos e executar QA individual e real restante.
