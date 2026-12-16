const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const html=fs.readFileSync("index.html","utf8");
const css=fs.readFileSync("suan-library-ui.css","utf8");
const js=fs.readFileSync("script.js","utf8");
test("versão candidata alinhada e CSS local sem dependência de runtime",()=>{
 assert.match(html,/v1\.16\.0<\/button>/);
 assert.match(js,/const APP_VERSION = "1\.16\.0";/);
 assert.match(html,/href="suan-library-ui\.css\?v=20261216-1"/);
 assert.doesNotMatch(css,/@import\s|url\s*\(\s*https?:|!important/);
});
test("Lucide inline e buscas/contagens acessíveis",()=>{
 assert.equal((html.match(/class="suan-search-icon"/g)||[]).length,2);
 for(const id of ["statTypes","statUnits","statPending","statDamaged"])assert.match(html,new RegExp('id="'+id+'"'));
 assert.equal((html.match(/class="stat-icon(?: warning-icon)?"><svg class="suan-icon"/g)||[]).length,4);
 for(const name of ["inventoryResultCount","purchaseResultCount"])assert.match(html,new RegExp('id="'+name+'" role="status" aria-live="polite"'));
});
test("limpar filtros não cria gravações",()=>{
 for(const id of ["resetInventoryFilters","resetPurchaseFilters"])assert.match(html,new RegExp('id="'+id+'" hidden'));
 for(const id of ["resetInventoryFilters","resetPurchaseFilters"])assert.match(js,new RegExp('\\$\\("'+id+'"\\)\\.addEventListener\\("click"'));
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/suan-library-enter/);
});
test("licenças da biblioteca conservadas",()=>{
 for(const name of ["UIVERSE","ANIMISTA","LUCIDE"])assert.ok(fs.readFileSync("docs/THIRD_PARTY_LICENSES/"+name+".txt","utf8").length>400);
 assert.match(fs.readFileSync("docs/LIBRARY_UI_ADOPTION.md","utf8"),/0bdee5ddae9a524a3a255969c8896a17b08522ce/);
});
