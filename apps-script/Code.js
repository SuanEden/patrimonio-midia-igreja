// Backend do inventário e plano de compras — sincronizado pelo GitHub Actions.
const SPREADSHEET_NAME='Patrimônio da Mídia';
const PROP_KEY='PATRIMONIO_SPREADSHEET_ID';
const SHEETS={
 assets:{name:'Patrimônios',headers:['ID','Equipamento','Categoria','Quantidade','Número patrimonial','Conservação','Link','Observações']},
 purchases:{name:'Compras',headers:['ID','Item','Prioridade','Quantidade','Valor unitário','Situação','Link','Observações']}
};
function doGet(e){
 const p=e&&e.parameter||{},cb=p.callback;
 let result;
 try{
  if(p.action==='save'){
   const data=JSON.parse(decodeURIComponent(p.data||''));
   saveState_(data);
   result={ok:true,savedAt:new Date().toISOString()};
  }else result={ok:true,state:readState_()};
 }catch(err){result={ok:false,error:String(err.message||err)};}
 const payload=JSON.stringify(result);
 if(cb&&/^[A-Za-z_$][0-9A-Za-z_$.]*$/.test(cb))return ContentService.createTextOutput(cb+'('+payload+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
 return ContentService.createTextOutput(payload).setMimeType(ContentService.MimeType.JSON);
}
function saveState_(data){
 if(!Array.isArray(data.assets)||!Array.isArray(data.purchases))throw new Error('Estrutura inválida.');
 const lock=LockService.getScriptLock();lock.waitLock(20000);
 try{
  const ss=getSpreadsheet_();
  writeSheet_(ss,SHEETS.assets,data.assets.map(a=>[a.id||'',a.name||'',a.category||'',Number(a.quantity)||1,a.patrimony||'',a.condition||'Não informado',a.url||'',a.notes||'']));
  writeSheet_(ss,SHEETS.purchases,data.purchases.map(p=>[p.id||'',p.name||'',p.priority||'Média',Number(p.quantity)||1,Number(p.value)||0,p.status||'Pendente',p.url||'',p.notes||'']));
 }finally{lock.releaseLock();}
}
function doPost(e){
 try{
  const raw=e&&e.postData&&e.postData.contents;if(!raw)throw new Error('Corpo vazio.');
  saveState_(JSON.parse(raw));
  return jsonOutput_({ok:true,savedAt:new Date().toISOString()});
 }catch(err){return jsonOutput_({ok:false,error:String(err.message||err)});}
}

function readState_(){
 const ss=getSpreadsheet_();
 return {
  assets:readSheet_(ss,SHEETS.assets).map(r=>({id:String(r[0]),name:String(r[1]),category:String(r[2]),quantity:Number(r[3])||1,patrimony:String(r[4]||''),condition:String(r[5]||'Não informado'),url:String(r[6]||''),notes:String(r[7]||'')})),
  purchases:readSheet_(ss,SHEETS.purchases).map(r=>({id:String(r[0]),name:String(r[1]),priority:String(r[2]||'Média'),quantity:Number(r[3])||1,value:Number(r[4])||0,status:String(r[5]||'Pendente'),url:String(r[6]||''),notes:String(r[7]||'')}))
 };
}
function getSpreadsheet_(){
 const props=PropertiesService.getScriptProperties();let id=props.getProperty(PROP_KEY),ss=null;
 if(id){try{ss=SpreadsheetApp.openById(id);}catch(err){ss=null;}}
 if(!ss){ss=SpreadsheetApp.create(SPREADSHEET_NAME);props.setProperty(PROP_KEY,ss.getId());}
 Object.keys(SHEETS).forEach(k=>{const spec=SHEETS[k];let sh=ss.getSheetByName(spec.name);if(!sh)sh=ss.insertSheet(spec.name);if(sh.getLastRow()===0){sh.getRange(1,1,1,spec.headers.length).setValues([spec.headers]);sh.setFrozenRows(1);sh.getRange(1,1,1,spec.headers.length).setFontWeight('bold');}});
 const first=ss.getSheets()[0];if(['Página1','Sheet1'].includes(first.getName())&&ss.getSheets().length>1)ss.deleteSheet(first);
 return ss;
}
function writeSheet_(ss,spec,rows){
 const sh=ss.getSheetByName(spec.name);sh.clearContents();sh.getRange(1,1,1,spec.headers.length).setValues([spec.headers]);
 if(rows.length)sh.getRange(2,1,rows.length,spec.headers.length).setValues(rows);
 sh.setFrozenRows(1);sh.getRange(1,1,1,spec.headers.length).setFontWeight('bold');sh.autoResizeColumns(1,spec.headers.length);
}
function readSheet_(ss,spec){const sh=ss.getSheetByName(spec.name);return !sh||sh.getLastRow()<2?[]:sh.getRange(2,1,sh.getLastRow()-1,spec.headers.length).getValues();}
function jsonOutput_(v){return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);}
function testConnection(){const ss=getSpreadsheet_();Logger.log('Planilha: '+ss.getUrl());Logger.log('Abas: '+ss.getSheets().map(s=>s.getName()).join(', '));}
