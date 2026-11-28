const SPREADSHEET_NAME = 'Patrimônio da Mídia';
const PROP_KEY = 'PATRIMONIO_SPREADSHEET_ID';
const REVISION_KEY = 'PATRIMONIO_DATA_REVISION';
const SHEETS = {
  assets: {name:'Patrimônios', headers:['ID','Equipamento','Categoria','Quantidade','Número patrimonial','Conservação','Link','Observações','Localização','Data de aquisição','Fornecedor','Valor de aquisição','Controle']},
  units: {name:'Unidades patrimoniais', headers:['ID da unidade','ID do tipo','Identificação','Número patrimonial','Número de série','Conservação','Localização','Data de aquisição','Fornecedor','Valor de aquisição','Observações']},
  purchases: {name:'Compras', headers:['ID','Item','Prioridade','Quantidade','Valor unitário','Situação','Link','Observações']},
  history: {name:'Histórico', headers:['Revisão','Data/hora','Snapshot JSON','Usuário']}
};

function doGet(e) {
  const p = e && e.parameter || {};
  if (p.action === 'save') {
    return output_({ok:false,error:'Este endpoint legado não aceita mais gravações sem controle de revisão. Abra a aplicação hospedada no Google Apps Script.'}, p.callback);
  }
  // Compatibilidade com o frontend legado: chamadas JSONP continuam recebendo dados.
  if (p.callback) {
    try { return output_({ok:true,state:readState_(),revision:getRevision_()}, p.callback); }
    catch (err) { return output_({ok:false,error:String(err.message || err)}, p.callback); }
  }
  return HtmlService.createTemplateFromFile('index').evaluate()
    .setTitle('Patrimônio da Mídia')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function getStateForApp() {
  try {
    return {ok:true,state:readState_(),revision:getRevision_()};
  } catch (err) {
    return {ok:false,error:String(err.message || err)};
  }
}

/**
 * Salva somente se a revisão-base do cliente ainda for a revisão atual.
 * Um segundo dispositivo com dados antigos recebe conflito e não sobrescreve a nuvem.
 */
function saveStateForApp(data, baseRevision) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const currentRevision = getRevision_();
    if (Number(baseRevision) !== currentRevision) {
      return {ok:false,conflict:true,revision:currentRevision,state:readState_()};
    }
    validateState_(data);
    const previousState = readState_();
    const nextRevision = currentRevision + 1;
    appendSnapshot_(currentRevision, JSON.stringify(previousState));
    try {
      saveStateUnlocked_(data);
      PropertiesService.getScriptProperties().setProperty(REVISION_KEY, String(nextRevision));
    } catch (writeError) {
      try {
        saveStateUnlocked_(previousState);
        PropertiesService.getScriptProperties().setProperty(REVISION_KEY, String(currentRevision));
        return {ok:false,error:'A gravação ou atualização da revisão falhou; os dados anteriores foram restaurados: ' + String(writeError.message || writeError),rolledBack:true,revision:currentRevision};
      } catch (rollbackError) {
        return {ok:false,error:'Falha na gravação e também na restauração. O snapshot anterior foi preservado na aba Histórico. Erro: ' + String(writeError.message || writeError) + ' | Restauração: ' + String(rollbackError.message || rollbackError),rollbackFailed:true,revision:currentRevision};
      }
    }
    return {ok:true,revision:nextRevision,savedAt:new Date().toISOString()};
  } catch (err) {
    return {ok:false,error:String(err.message || err)};
  } finally {
    lock.releaseLock();
  }
}

function saveState_(data) {
  validateState_(data);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    saveStateUnlocked_(data);
  } finally {
    lock.releaseLock();
  }
}

function saveStateUnlocked_(data) {
  const ss = getSpreadsheet_();
  writeSheet_(ss, SHEETS.assets, data.assets.map(a => [
    a.id || '', a.name || '', a.category || '', Number(a.quantity) || 1,
    a.patrimony || '', a.condition || 'Não informado', a.url || '', a.notes || '',
    a.location || '', a.acquiredAt || '', a.supplier || '', Number(a.purchaseValue) || 0,
    a.trackingMode || 'grouped'
  ]));
  writeSheet_(ss, SHEETS.units, data.assets.flatMap(a => (a.trackingMode === 'individual' ? (a.units || []) : []).map(u => [u.id || '',a.id || '',u.label || '',u.patrimony || '',u.serialNumber || '',u.condition || 'Não informado',u.location || '',u.acquiredAt || '',u.supplier || '',Number(u.purchaseValue) || 0,u.notes || ''])));
  writeSheet_(ss, SHEETS.purchases, data.purchases.map(p => [
    p.id || '', p.name || '', p.priority || 'Média', Number(p.quantity) || 1,
    Number(p.value) || 0, p.status || 'Pendente', p.url || '', p.notes || ''
  ]));
}

function validateState_(data) {
  if (!data || !Array.isArray(data.assets) || !Array.isArray(data.purchases)) {
    throw new Error('Estrutura de dados inválida.');
  }
  const ids = new Set();
  const allUnitIds = new Set(), unitPatrimonies = new Set();
  data.assets.forEach((a, i) => {
    if (!a || typeof a !== 'object' || !String(a.id || '').trim() || !String(a.name || '').trim()) {
      throw new Error('Equipamento inválido na posição ' + (i + 1) + '.');
    }
    if (ids.has('a:' + a.id)) throw new Error('ID de equipamento duplicado: ' + a.id);
    ids.add('a:' + a.id);
    if (!String(a.category || '').trim()) throw new Error('Categoria ausente em ' + a.name + '.');
    if (a.condition && !['Bom','Regular','Danificado','Em manutenção','Não informado'].includes(a.condition)) throw new Error('Conservação inválida em ' + a.name + '.');
    if (!Number.isInteger(Number(a.quantity)) || Number(a.quantity) < 1) throw new Error('Quantidade inválida em ' + a.name + '.');
    if (a.purchaseValue !== undefined && (!Number.isFinite(Number(a.purchaseValue)) || Number(a.purchaseValue) < 0)) throw new Error('Valor de aquisição inválido em ' + a.name + '.');
    if (!['grouped','individual'].includes(a.trackingMode || 'grouped')) throw new Error('Tipo de controle inválido em ' + a.name + '.');
    if (a.trackingMode === 'individual') {
      if (!Array.isArray(a.units) || a.units.length !== Number(a.quantity)) throw new Error('A quantidade de unidades individuais deve corresponder à quantidade informada em ' + a.name + '.');
      a.units.forEach((u,j)=>{
        if(!u || typeof u!=='object' || !String(u.id||'').trim())throw new Error('Unidade sem identificador em '+a.name+', posição '+(j+1)+'.');
        if(allUnitIds.has(String(u.id)))throw new Error('Identificador de unidade duplicado: '+u.id+'.');
        allUnitIds.add(String(u.id));
        const patrimony=String(u.patrimony||'').trim().toLocaleUpperCase('pt-BR');
        if(patrimony&&unitPatrimonies.has(patrimony))throw new Error('Número patrimonial duplicado entre unidades: '+patrimony+'.');
        if(patrimony)unitPatrimonies.add(patrimony);
        if(u.condition && !['Bom','Regular','Danificado','Em manutenção','Não informado'].includes(u.condition))throw new Error('Conservação inválida na unidade '+(u.label||j+1)+' de '+a.name+'.');
        if(u.purchaseValue!==undefined&&(!Number.isFinite(Number(u.purchaseValue))||Number(u.purchaseValue)<0))throw new Error('Valor de aquisição inválido na unidade '+(u.label||j+1)+'.');
        if(u.acquiredAt&&!/^\d{4}-\d{2}-\d{2}$/.test(String(u.acquiredAt)))throw new Error('Data de aquisição inválida na unidade '+(u.label||j+1)+'.');
      });
    } else if (Array.isArray(a.units) && a.units.length) throw new Error('Itens agrupados não podem conter unidades individuais em ' + a.name + '.');
    if (a.acquiredAt && !/^\d{4}-\d{2}-\d{2}$/.test(String(a.acquiredAt))) throw new Error('Data de aquisição inválida em ' + a.name + '.');
  });
  data.purchases.forEach((p, i) => {
    if (!p || typeof p !== 'object' || !String(p.id || '').trim() || !String(p.name || '').trim()) {
      throw new Error('Compra inválida na posição ' + (i + 1) + '.');
    }
    if (ids.has('p:' + p.id)) throw new Error('ID de compra duplicado: ' + p.id);
    ids.add('p:' + p.id);
    if (!['Alta','Média','Baixa'].includes(p.priority)) throw new Error('Prioridade inválida em ' + p.name + '.');
    if (!['Pendente','Comprado'].includes(p.status)) throw new Error('Situação inválida em ' + p.name + '.');
    if (!Number.isInteger(Number(p.quantity)) || Number(p.quantity) < 1 || !Number.isFinite(Number(p.value)) || Number(p.value) < 0) {
      throw new Error('Quantidade ou valor inválido em ' + p.name + '.');
    }
  });
}

function readState_() {
  const ss = getSpreadsheet_();
  const result = {
    assets: readSheet_(ss, SHEETS.assets).map(r => ({
      id:String(r[0]), name:String(r[1]), category:String(r[2]), quantity:Number(r[3]) || 1,
      patrimony:String(r[4] || ''), condition:String(r[5] || 'Não informado'),
      url:String(r[6] || ''), notes:String(r[7] || ''), location:String(r[8] || ''),
      acquiredAt:String(r[9] || ''), supplier:String(r[10] || ''), purchaseValue:Number(r[11]) || 0,
      trackingMode:String(r[12] || 'grouped'),units:[]
    })),
    purchases: readSheet_(ss, SHEETS.purchases).map(r => ({
      id:String(r[0]), name:String(r[1]), priority:String(r[2] || 'Média'),
      quantity:Number(r[3]) || 1, value:Number(r[4]) || 0, status:String(r[5] || 'Pendente'),
      url:String(r[6] || ''), notes:String(r[7] || '')
    }))
  };
  const unitsByAsset = new Map();
  readSheet_(ss, SHEETS.units).forEach(r => {
    const assetId=String(r[1] || '');
    if(!unitsByAsset.has(assetId))unitsByAsset.set(assetId,[]);
    unitsByAsset.get(assetId).push({id:String(r[0]),label:String(r[2]||''),patrimony:String(r[3]||''),serialNumber:String(r[4]||''),condition:String(r[5]||'Não informado'),location:String(r[6]||''),acquiredAt:String(r[7]||''),supplier:String(r[8]||''),purchaseValue:Number(r[9])||0,notes:String(r[10]||'')});
  });
  result.assets.forEach(a=>{a.units=unitsByAsset.get(a.id)||[];});
  return result;
}

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty(PROP_KEY), ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (err) { ss = null; } }
  if (!ss) {
    throw new Error('Planilha vinculada não encontrada. Configure a propriedade de script ' + PROP_KEY + ' com o ID da planilha existente; nenhuma planilha nova será criada automaticamente.');
  }
  Object.keys(SHEETS).forEach(key => {
    const spec = SHEETS[key];
    let sh = ss.getSheetByName(spec.name);
    if (!sh) sh = ss.insertSheet(spec.name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1,1,1,spec.headers.length).setValues([spec.headers]);
      sh.setFrozenRows(1);
      sh.getRange(1,1,1,spec.headers.length).setFontWeight('bold');
    } else {
      const existing = sh.getRange(1,1,1,spec.headers.length).getValues()[0];
      const merged = spec.headers.map((header,index) => existing[index] || header);
      sh.getRange(1,1,1,spec.headers.length).setValues([merged]);
    }
  });
  return ss;
}

function writeSheet_(ss, spec, rows) {
  const sh = ss.getSheetByName(spec.name);
  const oldLast = sh.getLastRow();
  sh.getRange(1,1,1,spec.headers.length).setValues([spec.headers]);
  if (rows.length) sh.getRange(2,1,rows.length,spec.headers.length).setValues(rows);
  if (oldLast > rows.length + 1) sh.getRange(rows.length + 2,1,oldLast - rows.length - 1,spec.headers.length).clearContent();
  sh.setFrozenRows(1);
  sh.getRange(1,1,1,spec.headers.length).setFontWeight('bold');
  sh.autoResizeColumns(1,spec.headers.length);
}

function readSheet_(ss, spec) {
  const sh = ss.getSheetByName(spec.name);
  return !sh || sh.getLastRow() < 2 ? [] : sh.getRange(2,1,sh.getLastRow()-1,spec.headers.length).getValues();
}

function getRevision_() {
  return Number(PropertiesService.getScriptProperties().getProperty(REVISION_KEY) || 0);
}

function getActor_() {
  try {
    const email = Session.getActiveUser().getEmail();
    return email || 'Não identificado pelo Google Apps Script';
  } catch (err) {
    return 'Não identificado pelo Google Apps Script';
  }
}

function appendSnapshot_(revision, snapshot) {
  const ss = getSpreadsheet_(), sh = ss.getSheetByName(SHEETS.history.name);
  sh.appendRow([revision, new Date(), snapshot, getActor_()]);
  const maxSnapshots = 50;
  const last = sh.getLastRow();
  if (last > maxSnapshots + 1) sh.deleteRows(2, last - maxSnapshots - 1);
}

function output_(value, callback) {
  const payload = JSON.stringify(value);
  if (callback && /^[A-Za-z_$][0-9A-Za-z_$.]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + payload + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(payload).setMimeType(ContentService.MimeType.JSON);
}


/** Retorna versões anteriores sem expor o JSON completo ao cliente. */
function getHistoryForApp(limit) {
  try {
    const ss = getSpreadsheet_();
    const sh = ss.getSheetByName(SHEETS.history.name);
    if (!sh || sh.getLastRow() < 2) return {ok:true,history:[]};
    const count = Math.min(Math.max(Number(limit) || 20,1),50,sh.getLastRow()-1);
    const start = sh.getLastRow() - count + 1;
    const rows = sh.getRange(start,1,count,4).getValues();
    return {ok:true,history:rows.reverse().map(r => {
      let snapshot = {};
      try { snapshot = JSON.parse(String(r[2] || '{}')); } catch (_) {}
      return {revision:Number(r[0]),savedAt:r[1] instanceof Date ? r[1].toISOString() : String(r[1]),actor:String(r[3]||'Não identificado'),assetCount:Array.isArray(snapshot.assets)?snapshot.assets.length:0,purchaseCount:Array.isArray(snapshot.purchases)?snapshot.purchases.length:0};
    })};
  } catch (err) { return {ok:false,error:String(err.message || err)}; }
}

/** Restaura um snapshot somente se o dispositivo ainda estiver na revisão atual. */
function restoreHistoryForApp(targetRevision, baseRevision) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const currentRevision = getRevision_();
    if (Number(baseRevision) !== currentRevision) return {ok:false,conflict:true,revision:currentRevision,state:readState_()};
    const ss = getSpreadsheet_(), sh = ss.getSheetByName(SHEETS.history.name);
    if (!sh || sh.getLastRow() < 2) throw new Error('Não há histórico disponível.');
    const rows = sh.getRange(2,1,sh.getLastRow()-1,4).getValues();
    const row = rows.find(r => Number(r[0]) === Number(targetRevision));
    if (!row) throw new Error('A versão solicitada não está mais disponível.');
    const target = JSON.parse(String(row[2] || '{}'));
    validateState_(target);
    const previous = readState_();
    appendSnapshot_(currentRevision, JSON.stringify(previous));
    const nextRevision = currentRevision + 1;
    try {
      saveStateUnlocked_(target);
      PropertiesService.getScriptProperties().setProperty(REVISION_KEY,String(nextRevision));
    } catch (writeError) {
      try {
        saveStateUnlocked_(previous);
        PropertiesService.getScriptProperties().setProperty(REVISION_KEY,String(currentRevision));
      } catch (rollbackError) {
        throw new Error('Restauração falhou e rollback também falhou. Snapshot atual preservado. ' + String(rollbackError.message || rollbackError));
      }
      throw new Error('Restauração cancelada; os dados atuais foram recuperados. ' + String(writeError.message || writeError));
    }
    return {ok:true,revision:nextRevision};
  } catch (err) { return {ok:false,error:String(err.message || err)}; }
  finally { lock.releaseLock(); }
}

function testConnection() {
  const ss = getSpreadsheet_();
  Logger.log('Planilha: ' + ss.getUrl());
  Logger.log('Abas: ' + ss.getSheets().map(s => s.getName()).join(', '));
  Logger.log('Revisão: ' + getRevision_());
}
