const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const box={};vm.createContext(box);vm.runInContext(fs.readFileSync("apps-script/Code.js","utf8"),box);
const state={assets:[{id:"a1",name:"Câmera",quantity:1,patrimony:"MID-0100"}],purchases:[{id:"p1",name:"Cabo",quantity:2,value:10.15}]};
test("autoridade valida lote sintético",()=>assert.doesNotThrow(()=>box.validateRows_(state)));
test("autoridade rejeita quantidade inválida",()=>assert.throws(()=>box.validateRows_({...state,assets:[{...state.assets[0],quantity:0}]})));
test("autoridade rejeita patrimônio duplicado",()=>assert.throws(()=>box.validateRows_({...state,assets:[state.assets[0],{...state.assets[0],id:"a2"}]})));
test("autoridade rejeita URL executável e valor inválido",()=>{assert.throws(()=>box.validateRows_({...state,assets:[{...state.assets[0],url:"javascript:alert(1)"}]}));assert.throws(()=>box.validateRows_({...state,purchases:[{...state.purchases[0],value:0.001}]}));});
test("planilha protege texto com prefixo de fórmula",()=>{assert.equal(box.sheetCell_("=IMPORTXML(1)"),"'=IMPORTXML(1)");assert.equal(box.sheetCell_(12),12);assert.equal(box.sheetCell_("Câmera"),"Câmera");});

test("callback de saúde compatível com workflow e restrito à ação health",()=>{assert.equal(box.validCallback_("midiaHealth","health"),true);assert.equal(box.validCallback_("midiaHealth","save"),false);assert.equal(box.validCallback_("midiaCloud_123_abc",""),true);assert.equal(box.validCallback_("alert(1)","health"),false);});
