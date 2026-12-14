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
