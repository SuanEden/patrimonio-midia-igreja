// Backend do inventário e plano de compras — sincronizado pelo GitHub Actions.
const SPREADSHEET_NAME='Patrimônio da Mídia';
const SPREADSHEET_ID='1t4sq9QJ-I9REYP5O_jXXSul_pJV7ZFTsrswuz2-KviI';
const SHEETS={
 assets:{name:'Patrimônios',headers:['ID','Equipamento','Categoria','Quantidade','Número patrimonial','Conservação','Link','Observações','ID do item principal','URL da foto']},
 purchases:{name:'Compras',headers:['ID','Item','Prioridade','Quantidade','Valor unitário','Situação','Link','Observações','ID do item principal']}
};
function doGet(e){
 const p=e&&e.parameter||{},cb=p.callback;
 let result;
 try{
  if(p.action==='health'){
   const state=readState_();result={ok:true,apiVersion:'1.9.0',assets:state.assets.length,purchases:state.purchases.length};
  }else if(p.action==='patchStatus'){
   result=patchStatus_(p.operation);
  }else if(p.action==='getPhoto'){
   result={ok:true,image:getDrivePhoto_(p.fileId)};
  }else if(p.action==='photoStatus'){
   result=photoStatus_(p);
  }else if(p.action==='setPhoto'){
   result={ok:true,state:setPhoto_(p)};
  }else if(p.action==='linkQr'){
   result={ok:true,state:linkQr_(p)};
  }else if(p.action==='save'){
   const data=JSON.parse(p.data||'');
   saveState_(data);
   result={ok:true,savedAt:new Date().toISOString()};
  }else result={ok:true,state:readState_()};
 }catch(err){result={ok:false,error:String(err.message||err)};}
 const payload=JSON.stringify(result);
 if(validCallback_(cb,p.action))return ContentService.createTextOutput(cb+'('+payload+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
 return ContentService.createTextOutput(payload).setMimeType(ContentService.MimeType.JSON);
}
function saveState_(data){
 if(!Array.isArray(data.assets)||!Array.isArray(data.purchases))throw new Error('Estrutura inválida.');
 const lock=LockService.getScriptLock();lock.waitLock(20000);
 try{
  const ss=getSpreadsheet_();
  const existing=readState_();
  for(const kind of ['assets','purchases']){
   const old=new Map(existing[kind].map(r=>[r.id,r.parentId]));
   const ids=new Set(data[kind].map(r=>String(r.id)));
   for(const r of data[kind]){
    if(!Object.prototype.hasOwnProperty.call(r,'parentId'))r.parentId=old.get(String(r.id))||'';
    r.parentId=String(r.parentId||'');
    if(r.parentId===String(r.id)||!ids.has(r.parentId))r.parentId='';
   }
   const parents=new Map(data[kind].map(r=>[String(r.id),r.parentId]));
   for(const r of data[kind])if(r.parentId&&parents.get(r.parentId))throw new Error('A hierarquia permite apenas um nível de subitens.');
  }
  const oldPhotos=new Map(existing.assets.map(a=>[a.id,a.photoUrl]));
  const seen=new Set();
  for(const a of data.assets){
   const code=String(a.patrimony||'').trim().toUpperCase();
   if(code){if(seen.has(code)||Number(a.quantity)!==1)throw new Error('Patrimônio duplicado ou quantidade inválida: '+code);seen.add(code);}
   if(!Object.prototype.hasOwnProperty.call(a,'photoUrl'))a.photoUrl=oldPhotos.get(String(a.id))||'';
   if(a.photoUrl&&!/^https?:\/\//i.test(String(a.photoUrl)))throw new Error('URL de foto inválida.');
  }
  validateRows_(data);
  writeSheet_(ss,SHEETS.assets,data.assets.map(a=>[a.id||'',a.name||'',a.category||'',Number(a.quantity)||1,a.patrimony||'',a.condition||'Não informado',a.url||'',a.notes||'',a.parentId||'',a.photoUrl||'']));
  writeSheet_(ss,SHEETS.purchases,data.purchases.map(p=>[p.id||'',p.name||'',p.priority||'Média',Number(p.quantity)||1,Number(p.value)||0,p.status||'Pendente',p.url||'',p.notes||'',p.parentId||'']));
 }finally{lock.releaseLock();}
}
function doPost(e){
 try{
  const raw=e&&e.postData&&e.postData.contents;if(!raw)throw new Error('Corpo vazio.');
  const data=JSON.parse(raw);if(data.action==='patchState'){patchState_(data);return jsonOutput_({ok:true});}if(data.action==='uploadPhoto'){uploadDrivePhoto_(data);return jsonOutput_({ok:true});}
  saveState_(data);
  return jsonOutput_({ok:true,savedAt:new Date().toISOString()});
 }catch(err){return jsonOutput_({ok:false,error:String(err.message||err)});}
}

function readState_(){
 const ss=getSpreadsheet_();
 return {
  assets:readSheet_(ss,SHEETS.assets).map(r=>({id:String(r[0]),name:String(r[1]),category:String(r[2]),quantity:Number(r[3])||1,patrimony:String(r[4]||''),condition:String(r[5]||'Não informado'),url:String(r[6]||''),notes:String(r[7]||''),parentId:String(r[8]||''),photoUrl:String(r[9]||'')})),
  purchases:readSheet_(ss,SHEETS.purchases).map(r=>({id:String(r[0]),name:String(r[1]),priority:String(r[2]||'Média'),quantity:Number(r[3])||1,value:Number(r[4])||0,status:String(r[5]||'Pendente'),url:String(r[6]||''),notes:String(r[7]||''),parentId:String(r[8]||'')}))
 };
}
function getSpreadsheet_(){
 const ss=SpreadsheetApp.openById(SPREADSHEET_ID);
 Object.keys(SHEETS).forEach(k=>{
  const spec=SHEETS[k];
  let sh=ss.getSheetByName(spec.name);
  if(!sh)sh=ss.insertSheet(spec.name);
  if(sh.getLastRow()===0){
   sh.getRange(1,1,1,spec.headers.length).setValues([spec.headers]);
   sh.setFrozenRows(1);
   sh.getRange(1,1,1,spec.headers.length).setFontWeight('bold');
  }
 });
 return ss;
}
function writeSheet_(ss,spec,rows){
 const sh=ss.getSheetByName(spec.name);sh.clearContents();sh.getRange(1,1,1,spec.headers.length).setValues([spec.headers]);
 if(rows.length)sh.getRange(2,1,rows.length,spec.headers.length).setValues(sheetRows_(rows));
 sh.setFrozenRows(1);sh.getRange(1,1,1,spec.headers.length).setFontWeight('bold');sh.autoResizeColumns(1,spec.headers.length);
}
function readSheet_(ss,spec){const sh=ss.getSheetByName(spec.name);return !sh||sh.getLastRow()<2?[]:sh.getRange(2,1,sh.getLastRow()-1,spec.headers.length).getValues();}
function jsonOutput_(v){return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON);}
function testConnection(){const ss=getSpreadsheet_();Logger.log('Planilha: '+ss.getUrl());Logger.log('Abas: '+ss.getSheets().map(s=>s.getName()).join(', '));}

function linkQr_(p){
 const code=String(p.code||'').toUpperCase(),id=String(p.id||''),newId=String(p.newId||'');
 if(!/^MID-(00[0-9]{2}|0100)$/.test(code)||code==='MID-0000'||!id||!/^id-[a-z0-9]+$/.test(newId))throw new Error('Etiqueta ou identificador inválido.');
 const lock=LockService.getScriptLock();lock.waitLock(20000);
 try{
  const state=readState_(),assets=state.assets;
  const norm=v=>String(v||'').trim().toUpperCase();
  const target=assets.find(a=>a.id===id),owner=assets.find(a=>norm(a.patrimony)===code);
  // Idempotent retry after response loss, including split units.
  if(owner&&(owner.id===newId||owner.id===id&&Number(owner.quantity)===1))return state;
  if(!target)throw new Error('Equipamento não encontrado.');
  if((owner?owner.id:'')!==String(p.owner||'')||norm(target.patrimony)!==norm(p.old)||Number(target.quantity)!==Number(p.quantity))throw new Error('O cadastro mudou na planilha. Cancele e atualize antes de tentar novamente.');
  if(assets.some(a=>a.id===newId))throw new Error('Identificador já utilizado.');
  if(owner&&owner.id!==id)owner.patrimony='';
  if(Number(target.quantity)>1){target.quantity--;assets.push(Object.assign({},target,{id:newId,quantity:1,patrimony:code}));}else target.patrimony=code;
  const ss=getSpreadsheet_(),sh=ss.getSheetByName(SHEETS.assets.name);
  // Single range write, no clearing or rewriting purchases.
  const rows=[SHEETS.assets.headers,...assets.map(a=>[a.id,a.name,a.category,a.quantity,a.patrimony||'',a.condition,a.url||'',a.notes||'',a.parentId||'',a.photoUrl||''])];
  sh.getRange(1,1,rows.length,rows[0].length).setValues(sheetRows_(rows));SpreadsheetApp.flush();
  return readState_();
 }finally{lock.releaseLock();}
}

function setPhoto_(p){
 const id=String(p.id||''),photo=String(p.photo||''),old=String(p.old||'');
 if(!id||photo.length>600||photo&&!/^https?:\/\//i.test(photo))throw new Error('URL de foto inválida.');
 const lock=LockService.getScriptLock();lock.waitLock(20000);
 try{const ss=getSpreadsheet_(),sh=ss.getSheetByName(SHEETS.assets.name),rows=readSheet_(ss,SHEETS.assets),i=rows.findIndex(r=>String(r[0])===id);if(i<0)throw new Error('Equipamento não encontrado.');const current=String(rows[i][9]||'');if(current!==photo){if(current!==old)throw new Error('A foto mudou na planilha. Atualize antes de tentar novamente.');sh.getRange(1,10).setValue('URL da foto');sh.getRange(i+2,10).setValue(photo);SpreadsheetApp.flush();}return readState_();}finally{lock.releaseLock();}
}

function photoFolder_(){
 const props=PropertiesService.getScriptProperties(),saved=props.getProperty('PHOTO_FOLDER_ID');
 if(saved)return DriveApp.getFolderById(saved);
 const sheet=DriveApp.getFileById(SPREADSHEET_ID),parents=sheet.getParents(),parent=parents.hasNext()?parents.next():DriveApp.getRootFolder();
 const folder=parent.createFolder('Patrimônio da Mídia — Fotos dos equipamentos');
 props.setProperty('PHOTO_FOLDER_ID',folder.getId());return folder;
}
function drivePhotoRef_(id){return 'https://drive.google.com/file/d/'+id+'/view';}
function photoStatus_(p){
 const op=String(p.operation||''),id=String(p.id||'');if(!/^id-[a-z0-9]+$/.test(op))throw Error('Operação inválida.');
 const cache=CacheService.getScriptCache(),err=cache.get('photoError:'+op);if(err)return {ok:false,error:err};
 const state=readState_(),asset=state.assets.find(a=>a.id===id);if(!asset)throw Error('Equipamento não encontrado.');
 const match=String(asset.photoUrl||'').match(/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)\/view$/);
 if(!match)return {ok:true,done:false};
 const folderId=PropertiesService.getScriptProperties().getProperty('PHOTO_FOLDER_ID');if(!folderId)return {ok:true,done:false};
 const file=DriveApp.getFileById(match[1]),parents=file.getParents();let owned=false;while(parents.hasNext())if(parents.next().getId()===folderId)owned=true;
 if(!owned||file.getDescription()!=='patrimonio-photo:'+id+':'+op)return {ok:true,done:false};
 return {ok:true,done:true,state};
}
function uploadDrivePhoto_(p){
 const id=String(p.id||''),op=String(p.operation||''),image=String(p.image||''),old=String(p.old||'');
 if(!/^id-[a-z0-9]+$/.test(op)||!id||image.length>240000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image))throw Error('Imagem inválida.');
 const cache=CacheService.getScriptCache(),lock=LockService.getScriptLock();lock.waitLock(20000);
 let created=null;
 try{
  const ss=getSpreadsheet_(),sh=ss.getSheetByName(SHEETS.assets.name),rows=readSheet_(ss,SHEETS.assets),i=rows.findIndex(r=>String(r[0])===id);
  if(i<0)throw Error('Cadastre o equipamento primeiro.');
  const current=String(rows[i][9]||'');
  if(current!==old){if(photoStatus_(p).done)return;throw Error('A foto mudou na planilha. Atualize o cadastro.');}
  const bytes=Utilities.base64Decode(image.split(',')[1]);if(bytes.length<4||(bytes[0]&255)!==255||(bytes[1]&255)!==216)throw Error('JPEG inválido.');
  const folder=photoFolder_(),name=id.replace(/[^A-Za-z0-9_-]/g,'_')+'-'+op+'.jpg';
  const found=folder.getFilesByName(name);const file=found.hasNext()?found.next():(created=folder.createFile(Utilities.newBlob(bytes,'image/jpeg',name)));
  file.setDescription('patrimonio-photo:'+id+':'+op);
  sh.getRange(1,10).setValue('URL da foto');sh.getRange(i+2,10).setValue(drivePhotoRef_(file.getId()));SpreadsheetApp.flush();created=null;cache.remove('photoError:'+op);
 }catch(e){if(created){try{created.setTrashed(true);}catch(_){}}cache.put('photoError:'+op,String(e.message||e).slice(0,500),600);throw e;}finally{lock.releaseLock();}
}
function getDrivePhoto_(id){
 id=String(id||'');if(!/^[A-Za-z0-9_-]+$/.test(id))throw Error('Foto inválida.');
 if(!readState_().assets.some(a=>a.photoUrl===drivePhotoRef_(id)))throw Error('Foto não vinculada.');
 const folderId=PropertiesService.getScriptProperties().getProperty('PHOTO_FOLDER_ID');if(!folderId)throw Error('Pasta não configurada.');
 const file=DriveApp.getFileById(id),parents=file.getParents();let owned=false;while(parents.hasNext())if(parents.next().getId()===folderId)owned=true;
 if(!owned||file.getMimeType()!=='image/jpeg'||file.getSize()>180000)throw Error('Foto indisponível.');
 return 'data:image/jpeg;base64,'+Utilities.base64Encode(file.getBlob().getBytes());
}

function patchStatus_(op){op=String(op||'');if(!/^id-[a-z0-9]+$/.test(op))throw Error('Operação inválida.');const value=CacheService.getScriptCache().get('patch:'+op);return value?JSON.parse(value):{ok:true,done:false};}
function normalizedField_(key,value){if(key==='quantity'||key==='value')return Number(value);return String(value??'');}
function patchState_(data){
 const op=String(data.operation||''),changes=data.changes,cache=CacheService.getScriptCache();
 if(!/^id-[a-z0-9]+$/.test(op)||!Array.isArray(changes)||changes.length>200)throw Error('Operação inválida.');
 const lock=LockService.getScriptLock();lock.waitLock(20000);
 try{
  if(patchStatus_(op).done)return;
  const state=readState_(),touched=new Set();
  for(const ch of changes){
   if(!['assets','purchases'].includes(ch.kind)||!ch.id)throw Error('Registro inválido.');
   const list=state[ch.kind],index=list.findIndex(x=>x.id===ch.id),current=index>=0?list[index]:null,before=ch.before,after=ch.after;
   const keys=ch.kind==='assets'?['id','name','category','quantity','patrimony','condition','url','notes','parentId','photoUrl']:['id','name','priority','quantity','value','status','url','notes','parentId'];
   const equal=(a,b)=>a&&b?keys.every(k=>normalizedField_(k,a[k])===normalizedField_(k,b[k])):a===b;
   if(!after){if(!current)continue;if(!equal(current,before))throw Error('Conflito ao excluir '+ch.id);list.splice(index,1);}
   else if(!before){if(current){if(equal(current,after))continue;throw Error('Identificador já existente.');}list.push(Object.fromEntries(keys.map(k=>[k,normalizedField_(k,after[k])])));}
   else{if(!current)throw Error('Registro excluído em outro dispositivo.');for(const k of keys){const old=normalizedField_(k,before[k]),next=normalizedField_(k,after[k]),now=normalizedField_(k,current[k]);if(old===next)continue;if(now!==old&&now!==next)throw Error('Conflito em '+current.name+' — '+k);current[k]=next;}}
   touched.add(ch.kind);
  }
  const seen=new Set();
  for(const a of state.assets){const code=String(a.patrimony||'').trim().toUpperCase();if(code){if(seen.has(code)||Number(a.quantity)!==1)throw Error('Patrimônio duplicado ou quantidade inválida: '+code);seen.add(code);}if(a.photoUrl&&!/^https?:\/\//i.test(a.photoUrl))throw Error('URL de foto inválida.');}
  for(const kind of touched){const list=state[kind],ids=new Map(list.map(r=>[r.id,r]));for(const r of list)if(r.parentId&&(!ids.has(r.parentId)||r.parentId===r.id||ids.get(r.parentId).parentId))throw Error('Vínculo inválido: '+r.name);}
  validateRows_(state);
  const ss=getSpreadsheet_();
  for(const kind of touched){const spec=SHEETS[kind],sh=ss.getSheetByName(spec.name),rows=[spec.headers,...state[kind].map(a=>kind==='assets'?[a.id,a.name,a.category,a.quantity,a.patrimony,a.condition,a.url,a.notes,a.parentId,a.photoUrl]:[a.id,a.name,a.priority,a.quantity,a.value,a.status,a.url,a.notes,a.parentId])];const previous=sh.getLastRow();sh.getRange(1,1,rows.length,spec.headers.length).setValues(sheetRows_(rows));if(previous>rows.length)sh.getRange(rows.length+1,1,previous-rows.length,spec.headers.length).clearContent();}
  SpreadsheetApp.flush();cache.put('patch:'+op,JSON.stringify({ok:true,done:true}),21600);
 }catch(e){cache.put('patch:'+op,JSON.stringify({ok:false,error:String(e.message||e).slice(0,500)}),600);throw e;}finally{lock.releaseLock();}
}

/* Validation at the existing server authority; does not replace authentication. */
function validateRows_(state){
 if(!state||!Array.isArray(state.assets)||!Array.isArray(state.purchases))throw Error('Estrutura inválida.');
 const used=new Set();
 for(const kind of ['assets','purchases']){
  const ids=new Map();
  for(const row of state[kind]){
   if(!row||typeof row!=='object'||Array.isArray(row))throw Error('Registro inválido.');
   const id=String(row.id||''),name=String(row.name||'').trim(),qty=Number(row.quantity);
   if(!id||id.length>200||ids.has(id)||!name||name.length>300||!Number.isSafeInteger(qty)||qty<1||qty>1000000)throw Error('Identificador, nome ou quantidade inválidos.');
   ids.set(id,row);
   for(const key of ['url','photoUrl'])if(row[key]&&(String(row[key]).length>2000||!/^https?:\/\/[^\s]+$/i.test(String(row[key]))))throw Error('URL inválida.');
   if(kind==='assets'){
    const code=String(row.patrimony||'').trim().toUpperCase();
    if(code){if(used.has(code)||qty!==1)throw Error('Patrimônio duplicado ou quantidade inválida.');used.add(code);}
   }else{
    const value=String(row.value??'');
    if(!/^\d+(?:\.\d{1,2})?$/.test(value)||!Number.isSafeInteger(Math.round(Number(value)*100)*qty))throw Error('Valor unitário inválido.');
   }
  }
  for(const row of state[kind])if(row.parentId&&(!ids.has(String(row.parentId))||String(row.parentId)===String(row.id)||ids.get(String(row.parentId)).parentId))throw Error('Hierarquia inválida.');
 }
}
function sheetCell_(v){return typeof v==='string'&&/^[\s]*[=+\-@]/.test(v)?"'"+v:v;}
function sheetRows_(rows){return rows.map(row=>row.map(sheetCell_));}

// Health callback is fixed by the existing release workflow; other requests use generated names.
function validCallback_(cb,action){return typeof cb==='string'&&(/^midiaCloud_[0-9]+_[a-z0-9]{1,12}$/.test(cb)||(action==='health'&&cb==='midiaHealth'));}
