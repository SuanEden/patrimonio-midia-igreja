const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const backend = fs.readFileSync("apps-script/Code.js", "utf8");
const context = {};
vm.runInNewContext(backend, context, {filename:"Code.js"});

const validState = () => ({
  assets:[{
    id:"asset-1",name:"Câmera PTZ",category:"Vídeo e câmeras",quantity:1,
    patrimony:"",condition:"Bom",url:"",notes:"",location:"Sala de mídia",
    acquiredAt:"2026-01-15",supplier:"Fornecedor",purchaseValue:1200
  }],
  purchases:[{
    id:"purchase-1",name:"Cabo HDMI",priority:"Média",quantity:2,value:30,
    status:"Pendente",url:"",notes:""
  }]
});

test("aceita um estado válido com os novos campos patrimoniais",()=>{
  assert.doesNotThrow(()=>context.validateState_(validState()));
});

test("rejeita estrutura sem listas",()=>{
  assert.throws(()=>context.validateState_({assets:[]}),/Estrutura de dados inválida/);
});

test("rejeita equipamento sem identificador",()=>{
  const data=validState(); data.assets[0].id="";
  assert.throws(()=>context.validateState_(data),/Equipamento inválido/);
});

test("rejeita IDs duplicados de equipamentos",()=>{
  const data=validState(); data.assets.push({...data.assets[0]});
  assert.throws(()=>context.validateState_(data),/ID de equipamento duplicado/);
});

test("rejeita quantidade zero ou fracionária",()=>{
  const data=validState(); data.assets[0].quantity=0;
  assert.throws(()=>context.validateState_(data),/Quantidade inválida/);
});

test("rejeita data de aquisição fora do formato ISO",()=>{
  const data=validState(); data.assets[0].acquiredAt="15/01/2026";
  assert.throws(()=>context.validateState_(data),/Data de aquisição inválida/);
});

test("rejeita valor de aquisição negativo",()=>{
  const data=validState(); data.assets[0].purchaseValue=-1;
  assert.throws(()=>context.validateState_(data),/Valor de aquisição inválido/);
});

test("rejeita compra sem nome",()=>{
  const data=validState(); data.purchases[0].name=" ";
  assert.throws(()=>context.validateState_(data),/Compra inválida/);
});

test("rejeita valor unitário de compra negativo",()=>{
  const data=validState(); data.purchases[0].value=-0.01;
  assert.throws(()=>context.validateState_(data),/Quantidade ou valor inválido/);
});

test("rejeita equipamento sem categoria",()=>{
  const data=validState(); data.assets[0].category="";
  assert.throws(()=>context.validateState_(data),/Categoria ausente/);
});

test("rejeita prioridade de compra desconhecida",()=>{
  const data=validState(); data.purchases[0].priority="Urgente";
  assert.throws(()=>context.validateState_(data),/Prioridade inválida/);
});

test("rejeita situação de compra desconhecida",()=>{
  const data=validState(); data.purchases[0].status="Em aberto";
  assert.throws(()=>context.validateState_(data),/Situação inválida/);
});

const client = fs.readFileSync("apps-script/Client.html","utf8");
const html = fs.readFileSync("apps-script/index.html","utf8");

test("conflitos de sincronização preservam as duas versões e exigem escolha explícita",()=>{
  for (const token of ["setSyncConflict","downloadStateBackup","resolveSyncConflict","keepLocalConflict","useRemoteConflict"]) assert.ok(client.includes(token),token);
  for (const token of ["syncConflictBanner","downloadLocalConflict","downloadRemoteConflict"]) assert.ok(html.includes(token),token);
  assert.ok(client.includes("pendingConflict"));
  assert.ok(client.includes("Conflito pendente"));
});

test("dashboard apresenta equipamentos danificados e em manutenção",()=>{
  for (const token of ["attentionCount","attentionList","Danificado","Em manutenção"]) assert.ok(client.includes(token),token);
  assert.ok(html.includes("attentionPanel") || html.includes('id="attentionList"'));
});

test("cadastros, histórico e fichas funcionam como painéis integrados, sem pop-ups",()=>{
  assert.ok(client.includes("mountInlinePanels"));
  assert.ok(client.includes('inventory.insertBefore($("assetModal")'));
  assert.ok(client.includes('purchases.insertBefore($("purchaseModal")'));
  assert.ok(client.includes('overview.insertBefore($("historyModal")'));
});

test("preserva o modelo legado como agrupado e permite cadastro híbrido",()=>{
  const data=validState(); data.assets[0].trackingMode="grouped"; data.assets[0].units=[];
  assert.doesNotThrow(()=>context.validateState_(data));
  data.assets[0].trackingMode="individual"; data.assets[0].units=[{id:"unit-1",label:"01",condition:"Bom",purchaseValue:500}];
  assert.doesNotThrow(()=>context.validateState_(data));
});
test("exige uma ficha por unidade no controle individual",()=>{
  const data=validState(); data.assets[0].trackingMode="individual"; data.assets[0].units=[];
  assert.throws(()=>context.validateState_(data),/quantidade de unidades individuais/);
});
test("rejeita unidades individuais com ID duplicado",()=>{
  const data=validState(); data.assets[0].trackingMode="individual"; data.assets[0].units=[{id:"unit-1"},{id:"unit-1"}]; data.assets[0].quantity=2;
  assert.throws(()=>context.validateState_(data),/Identificador de unidade duplicado/);
});
test("valida conservação e valor por unidade individual",()=>{
  const data=validState(); data.assets[0].trackingMode="individual"; data.assets[0].units=[{id:"unit-1",condition:"Destruído",purchaseValue:100}];
  assert.throws(()=>context.validateState_(data),/Conservação inválida na unidade/);
});
test("backend mantém aba separada para unidades e controle na ficha de patrimônio",()=>{
  assert.ok(backend.includes("Unidades patrimoniais")); assert.ok(backend.includes("SHEETS.units")); assert.ok(backend.includes("trackingMode"));
  assert.ok(client.includes("assetTrackingMode")); assert.ok(client.includes("unitEditorList")); assert.ok(client.includes("serialNumber"));
});

test("rejeita número patrimonial duplicado entre unidades individuais",()=>{
  const data=validState(); data.assets[0].trackingMode="individual"; data.assets[0].quantity=2;
  data.assets[0].units=[{id:"unit-1",patrimony:"PAT-001"},{id:"unit-2",patrimony:"pat-001"}];
  assert.throws(()=>context.validateState_(data),/Número patrimonial duplicado entre unidades/);
});
test("ficha e QR Code podem identificar uma unidade específica",()=>{
  assert.ok(client.includes("assetShareUrl(id,unitId)"));
  assert.ok(client.includes("data-copy-unit-link"));
  assert.ok(client.includes("unit-qr"));
  assert.ok(client.includes("unit=([^&]+)"));
});
test("alterações que removem fichas individuais pedem confirmação",()=>{
  assert.ok(client.includes("continuar?"));
  assert.ok(client.includes("fichas excedentes sairão do inventário ativo"));
});
