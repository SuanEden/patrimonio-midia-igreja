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

test("movimentações têm aba própria e são incluídas no estado sincronizado",()=>{
  assert.ok(backend.includes("name:'Movimentações'"));
  assert.ok(backend.includes("SHEETS.movements"));
  assert.ok(backend.includes("data.movements"));
  assert.ok(backend.includes("prepareMovements_"));
  assert.ok(client.includes("state.movements.push"));
  assert.ok(client.includes("function renderMovements"));
  assert.ok(html.includes('id="movementHistoryList"'));
});
test("movimentação individual exige unidade e registra origem, destino e responsável",()=>{
  for(const token of ["targetType==='unit'","m.unitId","m.fromLocation","m.toLocation","m.responsible","m.effectiveDate"])assert.ok(backend.includes(token),token);
  for(const token of ["movementUnitId","movementOrigin","movementDestination","movementResponsible","movementDate"])assert.ok(html.includes('id="'+token+'"'),token);
});
test("movimentação de item agrupado só permite transferir o lote completo",()=>{
  assert.ok(backend.includes("movimentação deve abranger todo o lote"));
  assert.ok(client.includes("Será movimentado o lote completo"));
});
test("histórico de movimentações é append-only e a autoria técnica vem do servidor",()=>{
  assert.ok(backend.includes("não podem ser alteradas ou removidas"));
  assert.ok(backend.includes("m.loggedBy=actor"));
  assert.ok(backend.includes("m.createdAt=new Date().toISOString()"));
});
test("restauração de snapshot preserva movimentações e reaplica a última localização",()=>{
  assert.ok(backend.includes("applyMovementLocations_"));
  assert.ok(backend.includes("target.movements = Array.isArray(previous.movements)"));
});

test("registra movimentação individual e gera autoria e timestamp no servidor",()=>{
  const previous=validState(); previous.movements=[];
  previous.assets[0].trackingMode="individual"; previous.assets[0].quantity=1;
  previous.assets[0].units=[{id:"unit-1",label:"01",location:"Cabine"}];
  const next=JSON.parse(JSON.stringify(previous)); next.assets[0].units[0].location="Sala de oração";
  next.movements=[{id:"move-1",targetType:"unit",assetId:"asset-1",unitId:"unit-1",equipmentName:"Câmera PTZ",quantity:1,fromLocation:"Cabine",toLocation:"Sala de oração",effectiveDate:"2026-11-28",responsible:"Suan",notes:"Transferência"}];
  context.Session={getActiveUser:()=>({getEmail:()=>"suan@example.com"})};
  context.prepareMovements_(next,previous);
  assert.equal(next.movements[0].loggedBy,"suan@example.com");
  assert.ok(next.movements[0].createdAt);
  assert.equal(next.movements[0].quantity,1);
  assert.doesNotThrow(()=>context.validateState_(next));
});
test("rejeita alteração ou remoção de movimentações antigas",()=>{
  const previous=validState();previous.movements=[{id:"move-1",targetType:"asset",assetId:"asset-1",equipmentName:"Câmera PTZ",quantity:1,fromLocation:"A",toLocation:"B",effectiveDate:"2026-11-28",responsible:"Suan",createdAt:"2026-11-28T10:00:00.000Z",loggedBy:"suan@example.com"}];
  const next=JSON.parse(JSON.stringify(previous));next.movements[0].notes="Registro adulterado";
  assert.throws(()=>context.prepareMovements_(next,previous),/não podem ser alteradas ou removidas/);
  next.movements=[];
  assert.throws(()=>context.prepareMovements_(next,previous),/não pode ser reduzido/);
});
test("rejeita origem divergente da localização anterior",()=>{
  const previous=validState();previous.movements=[];previous.assets[0].location="Cabine";
  const next=JSON.parse(JSON.stringify(previous));next.assets[0].location="Sala";
  next.movements=[{id:"move-1",targetType:"asset",assetId:"asset-1",equipmentName:"Câmera PTZ",quantity:1,fromLocation:"Depósito",toLocation:"Sala",effectiveDate:"2026-11-28",responsible:"Suan"}];
  assert.throws(()=>context.prepareMovements_(next,previous),/origem informada não corresponde/);
});
test("bloqueia transferência parcial de item agrupado",()=>{
  const previous=validState();previous.movements=[];previous.assets[0].quantity=4;previous.assets[0].location="Depósito";
  const next=JSON.parse(JSON.stringify(previous));next.assets[0].location="Sala";
  next.movements=[{id:"move-1",targetType:"asset",assetId:"asset-1",equipmentName:"Câmera PTZ",quantity:2,fromLocation:"Depósito",toLocation:"Sala",effectiveDate:"2026-11-28",responsible:"Suan"}];
  assert.throws(()=>context.prepareMovements_(next,previous),/movimentação deve abranger todo o lote/);
});
test("aceita transferência integral de item agrupado",()=>{
  const previous=validState();previous.movements=[];previous.assets[0].quantity=4;previous.assets[0].location="Depósito";
  const next=JSON.parse(JSON.stringify(previous));next.assets[0].location="Sala";
  next.movements=[{id:"move-1",targetType:"asset",assetId:"asset-1",equipmentName:"Câmera PTZ",quantity:4,fromLocation:"Depósito",toLocation:"Sala",effectiveDate:"2026-11-28",responsible:"Suan"}];
  context.prepareMovements_(next,previous);
  assert.equal(next.movements[0].fromLocation,"Depósito");
  assert.equal(next.movements[0].toLocation,"Sala");
  assert.doesNotThrow(()=>context.validateState_(next));
});
test("validação rejeita movimento sem data, origem, destino ou responsável",()=>{
  const data=validState();data.movements=[{id:"move-1",targetType:"asset",assetId:"asset-1",equipmentName:"Câmera PTZ",quantity:1,fromLocation:"",toLocation:"Sala",effectiveDate:"28/11/2026",responsible:""}];
  assert.throws(()=>context.validateState_(data),/Origem e destino inválidos/);
});
test("a aba de movimentações é gravada uma única vez por snapshot",()=>{
  assert.equal((backend.match(/writeSheet_\(ss, SHEETS\.movements/g)||[]).length,1);
});
