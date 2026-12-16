(() => {
  "use strict";
  const STORAGE_KEY = "midia-patrimonio-v1";
  const C = window.SuanCore;
  const PURCHASE_VIEW_KEY = "midia-patrimonio-purchase-view-v2";
  const PURCHASE_ORDER_KEY = "midia-patrimonio-purchase-order";
  const APP_VERSION = "1.16.0";
  const API_URL = "https://script.google.com/macros/s/AKfycbyeusbADQDtOUV6pYsuim0LCqP4Sf8BL1rmKa_fgDFwHyL5-OhJGTS8Gk-WxWN7NsRrqQ/exec";
  let state = loadState();
  let inventoryView = "kanban";
  try { if (localStorage.getItem("midia-inventory-view") === "table") inventoryView = "table"; } catch (_) {}
  let purchaseView = "kanban";
  let draggedPurchaseId = null;
  try { purchaseView = localStorage.getItem(PURCHASE_VIEW_KEY) === "table" ? "table" : "kanban"; } catch (error) { /* Kanban é o padrão. */ }
  let toastTimer;
  const $ = (id) => document.getElementById(id);
  const money = (value) => Number(value || 0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const uid = () => "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2,7);
  function safeUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try { const parsed = new URL(raw); return ["http:","https:"].includes(parsed.protocol) ? parsed.href : ""; }
    catch { return ""; }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.assets) && Array.isArray(parsed.purchases)) return parsed;
      }
    } catch (error) { console.warn("Não foi possível ler os dados locais.", error); }
    return {assets: [], purchases: []};
  }
  let syncTimer;
  let bootComplete=false,verifiedOffline=false;
  function bootStatus(message,error=false,detail=""){$("bootMessage").textContent=message;$("bootDetail").textContent=detail;$("bootDetail").hidden=!detail;$("bootRetry").hidden=!error;$("bootBackup").hidden=!error||!(state.assets.length||state.purchases.length);$("bootOffline").hidden=!error||!verifiedOffline;$("bootLoader").hidden=error;}
  function endBoot(){if(bootComplete)return;bootComplete=true;$("bootOverlay").hidden=true;document.documentElement.removeAttribute("data-boot");document.querySelector(".app-shell").inert=false;}
  $("bootRetry").addEventListener("click",()=>{cloudRetryCount=0;bootStatus("Reconectando à planilha…");if(!syncInitialized){initializeJournal().then(ok=>{if(ok){if(syncQueue.length){restoreRefreshFolder();render();endBoot();syncToCloud();}else loadFromCloud();}else bootStatus(syncFault,true);});}else loadFromCloud();});
  $("bootBackup").addEventListener("click",()=>exportBackup());
  $("bootOffline").addEventListener("click",()=>{if(!verifiedOffline)return;try{restoreRefreshFolder();render();endBoot();syncIndicator();}catch(error){bootStatus("Não foi possível abrir a cópia local. Exporte-a para preservar os dados.",true,"Renderização: "+String(error.message||error));}});
  let cloudReady = false;
  let unsynced=false, savingCloud=false, editSerial=0;
  const REFRESH_CONTEXT_KEY="midia-refresh-context-v1";
  let refreshing=false;
  async function refreshSystem(){
    if(refreshing)return;
    if(!syncInitialized){showToast("Aguarde o armazenamento local.");return;}
    if(syncRunning||savingCloud||window.SuanUI.top()){showToast("Conclua a operação atual antes de atualizar.");return;}
    const button=$("appVersion");refreshing=true;button.disabled=true;
    const serial=editSerial;
    try{
      await persistJournal();
      if(serial!==editSerial||syncRunning||savingCloud||window.SuanUI.top()){showToast("Há uma nova operação. Tente atualizar novamente.");return;}
      const view=document.querySelector(".view.active")?.id?.replace("view-","")||"overview";
      const kind=view==="inventory"?"asset":view==="purchases"?"purchase":"";
      sessionStorage.setItem(REFRESH_CONTEXT_KEY,JSON.stringify({view,folder:kind?activeFolder[kind]:null,selection:[...selectedAssets]}));
      const url=new URL(location.href);
      ["aba","pasta","selecionados"].forEach(k=>url.searchParams.delete(k));
      url.searchParams.set("_refresh",String(Date.now()));location.replace(url.href);
    }catch(error){showToast("Atualização cancelada: não foi possível preservar o contexto e os dados locais. "+error.message);}
    finally{refreshing=false;button.disabled=false;}
  }
  $("appVersion").addEventListener("click",refreshSystem);
  const SYNC_DB="midia-sync-v190";
  let syncQueue=[],syncBase=null,syncPersist=Promise.resolve(),syncInitialized=false,syncFault="",syncAttempts=0,syncRunning=false;
  const clone=v=>JSON.parse(JSON.stringify(v));
  const canonical=(v)=>JSON.stringify(v??null);
  let syncDbPromise=null;
  function syncDb(){if(!syncDbPromise)syncDbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open(SYNC_DB,1);r.onupgradeneeded=()=>r.result.createObjectStore("data");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});return syncDbPromise;}
  async function dbRead(){const db=await syncDb();return new Promise((resolve,reject)=>{const t=db.transaction("data","readonly"),r=t.objectStore("data").get("journal");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
  function persistJournal(){
    const snapshot=clone({queue:syncQueue,base:syncBase,local:state});
    syncPersist=syncPersist.catch(()=>{}).then(async()=>{const db=await syncDb();await new Promise((resolve,reject)=>{const t=db.transaction("data","readwrite");t.objectStore("data").put(snapshot,"journal");t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error("Armazenamento cancelado"));});});
    return syncPersist;
  }
  function syncIndicator(){
    const el=document.querySelector(".save-state"),count=syncQueue.length;unsynced=!!count;
    const offline=navigator.onLine===false, fault=syncFault||cloudError;
    const kind=fault?"error":offline?"offline":syncRunning?"syncing":count?"pending":cloudReady?"confirmed":verifiedOffline?"offline":"connecting";
    const message=kind==="error"?"⚠ "+count+" pendente(s) · falha — clique para tentar":kind==="syncing"?"↻ Sincronizando · "+count+" pendente(s)":kind==="pending"?"◷ "+count+" alteração(ões) pendente(s)":kind==="confirmed"?"✓ Sincronizado com Google Sheets e Drive":kind==="offline"?"Cópia local · "+count+" pendente(s) · reconectar":"Conectando à nuvem…";
    el.textContent=message;el.dataset.syncState=kind;el.title=fault||"Clique para sincronizar novamente";
    const announcement=$("syncAnnouncement");if(announcement.textContent!==message)announcement.textContent=message;
    $("mobileSyncStatus").textContent=message;
    const banner=$("syncBanner");banner.dataset.syncState=kind;banner.hidden=!["error","offline","pending","syncing"].includes(kind);
    $("syncBannerText").textContent=kind==="error"?"Sincronização pendente. "+fault:message;
    $("syncBannerRetry").disabled=syncRunning||offline;
  }
  function queueRetry(){clearTimeout(syncTimer);if(syncAttempts<5)syncTimer=setTimeout(syncToCloud,Math.min(60000,2000*Math.pow(2,syncAttempts)));}
  function markSyncFault(error,stage="armazenamento local"){syncFault=stage+": "+String(error?.message||error);syncAttempts++;syncIndicator();showToast(stage==="armazenamento local"?"Falha ao proteger os dados locais. Mantenha a página aberta e exporte um backup.":"Confirmação da planilha pendente. A fila será preservada para nova tentativa. "+syncFault);queueRetry();}
  function diffRows(before,after){
    const changes=[];
    for(const kind of ["assets","purchases"]){
      const old=new Map((before[kind]||[]).map(x=>[x.id,x])),next=new Map((after[kind]||[]).map(x=>[x.id,x]));
      for(const [id,record] of next){const prev=old.get(id);if(canonical(prev)!==canonical(record))changes.push({kind,id,before:prev||null,after:clone(record)});}
      for(const [id,record] of old)if(!next.has(id))changes.push({kind,id,before:clone(record),after:null});
    }return changes;
  }
  function appendOperation(op){syncQueue.push(op);syncBase=clone(state);syncFault="";syncAttempts=0;syncIndicator();persistJournal().then(()=>{clearTimeout(syncTimer);syncTimer=setTimeout(syncToCloud,150);}).catch(markSyncFault);}
  function saveState(){
    editSerial++;
    if(!syncInitialized||!syncBase){showToast("Aguarde o carregamento inicial antes de salvar.");return;}
    const changes=diffRows(syncBase,state);
    if(changes.length)appendOperation({type:"patch",operation:uid(),changes});
  }
  async function postOperation(payload){
    await fetch(API_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify(payload),signal:AbortSignal.timeout(45000)});
  }
  // A receipt is checked before repeating an operation whose POST may already
  // have reached Apps Script. The same operation ID is retained across reloads.
  async function confirmQueuedOperation(op,payload,statusQuery){
    if(op.attempted){
      const previous=await requestCloudState(statusQuery);
      if(previous?.ok&&previous.done)return previous;
      // An explicit server rejection can be retried with the same operation ID.
      // A transport failure throws above and does not trigger another POST.
    }
    op.attempted=true;
    await persistJournal();
    let sendError=null;
    try{await postOperation(payload);}catch(error){sendError=error;}
    for(let i=0;i<8;i++){
      const result=await requestCloudState(statusQuery);
      if(result?.ok&&result.done)return result;
      if(result?.error)throw Error(result.error);
      if(i<7)await new Promise(resolve=>setTimeout(resolve,1000));
    }
    throw Error(sendError?"Envio não confirmado; a operação continua na fila.":"Gravação ainda não confirmada.");
  }
  async function syncToCloud(){
    if(!syncInitialized||syncRunning||refreshing||!syncQueue.length)return;
    syncRunning=true;syncIndicator();
    let stage="armazenamento local";
    try{
      await persistJournal();
      stage="confirmação da planilha";
      while(syncQueue.length){
        const op=syncQueue[0];
        let result;
        if(op.type==="photo"){
          result=await confirmQueuedOperation(op,{action:"uploadPhoto",id:op.id,old:op.old,operation:op.operation,image:op.image},{action:"photoStatus",id:op.id,operation:op.operation});
          const remote=result.state.assets.find(a=>a.id===op.id);
          if(!remote)throw Error("Equipamento não localizado após envio.");
          // Rewrite queued references to the previous URL only when that photo was expected.
          for(const later of syncQueue.slice(1)){
            if(later.type==="photo"&&later.id===op.id&&later.old===op.old)later.old=remote.photoUrl;
            if(later.type==="patch")for(const ch of later.changes)if(ch.kind==="assets"&&ch.id===op.id){if(ch.before?.photoUrl===op.old)ch.before.photoUrl=remote.photoUrl;if(ch.after?.photoUrl===op.old)ch.after.photoUrl=remote.photoUrl;}
          }
          const item=state.assets.find(a=>a.id===op.id);if(item&&item.photoUrl===op.old)item.photoUrl=remote.photoUrl;
        }else{
          result=await confirmQueuedOperation(op,{action:"patchState",operation:op.operation,changes:op.changes},{action:"patchStatus",operation:op.operation});
        }
        syncQueue.shift();syncBase=clone(state);syncFault="";cloudError="";syncAttempts=0;cloudReady=true;
        stage="armazenamento local";await persistJournal();stage="confirmação da planilha";
        try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch(_){}
        syncIndicator();if(op.type==="photo")renderInventory();
      }
    }catch(e){markSyncFault(e,stage);}finally{syncRunning=false;syncIndicator();}
  }
  async function initializeJournal(){
    try{const saved=await dbRead();if(saved?.local&&saved.base){C.validateBackup(saved.local);C.validateBackup(saved.base);verifiedOffline=true;syncQueue=Array.isArray(saved.queue)?saved.queue:[];state=saved.local;syncBase=saved.base;cloudReady=!!syncQueue.length;}else syncBase=clone(state);syncInitialized=true;syncIndicator();return true;}
    catch(e){syncFault="Armazenamento local indisponível: "+e.message;syncIndicator();showToast(syncFault);return false;}
  }
  let cloudLoadPromise=null, cloudError="", cloudRetryTimer=null, cloudRetryCount=0;
  function requestJsonp(extra={}){
    return new Promise((resolve,reject)=>{
      const callback="midiaCloud_"+Date.now()+"_"+Math.random().toString(36).slice(2,8);
      const tag=document.createElement("script");let done=false;
      const finish=(error,response)=>{
        if(done)return;done=true;clearTimeout(timeout);tag.remove();
        // Late JSONP responses must not raise a missing-callback exception.
        window[callback]=()=>{};setTimeout(()=>delete window[callback],60000);
        if(error)reject(error);else resolve(response);
      };
      window[callback]=response=>finish(null,response);
      tag.onerror=()=>finish(new Error("Não foi possível acessar o Apps Script."));
      tag.onload=()=>{if(!done)finish(new Error("O servidor não retornou o callback esperado. Confira a publicação e as permissões."));};
      const timeout=setTimeout(()=>finish(new Error("Tempo de resposta excedido (30 s).")),30000);
      const url=new URL(API_URL);url.searchParams.set("callback",callback);url.searchParams.set("_",String(Date.now()));Object.entries(extra).forEach(([key,value])=>url.searchParams.set(key,String(value)));
      tag.src=url.href;document.head.appendChild(tag);
    });
  }
  // Only explicitly read-only actions may use both transports. The legacy
  // GET mutations (linkQr, setPhoto, save) must not be replayed on fallback.
  const READ_ONLY_ACTIONS=new Set(["health","patchStatus","photoStatus","getPhoto"]);
  async function requestCloudState(extra={}){
    if(Object.keys(extra).length&&!READ_ONLY_ACTIONS.has(extra.action))return requestJsonp(extra);
    try{
      const url=new URL(API_URL);url.searchParams.set("_",String(Date.now()));Object.entries(extra).forEach(([key,value])=>url.searchParams.set(key,String(value)));
      const response=await fetch(url.href,{method:"GET",mode:"cors",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error("HTTP "+response.status);
      const result=await response.json();
      if(typeof result?.ok!=="boolean")throw Error("Resposta JSON inválida.");
      return result;
    }catch(_){return requestJsonp(extra);}
  }
  function loadFromCloud(){
    if(syncQueue.length){syncToCloud();return Promise.resolve(true);}
    if(cloudReady)return Promise.resolve(true);
    if(cloudLoadPromise)return cloudLoadPromise;
    if(unsynced){cloudError="Existem alterações locais pendentes. Exporte um backup antes de reconectar.";return Promise.resolve(false);}
    clearTimeout(cloudRetryTimer);
    cloudError="";syncIndicator();
    cloudLoadPromise=(async()=>{
      let stage="comunicação";
      try{
        const response=await requestCloudState();
        stage="resposta da API";
        if(!response?.ok)throw new Error(response?.error||"Resposta inválida do servidor.");
        if(!Array.isArray(response.state?.assets)||!Array.isArray(response.state?.purchases))throw new Error("Formato de dados inválido.");
        if(unsynced)throw new Error("Alterações locais pendentes; não foi possível substituir os dados.");
        stage="validação dos registros";
        const next=C.validateBackup(response.state);
        stage="armazenamento local";
        const previousState=state,previousBase=syncBase;
        state=next;syncBase=clone(next);
        try{await persistJournal();}catch(error){state=previousState;syncBase=previousBase;throw error;}
        verifiedOffline=true;
        stage="renderização da interface";
        restoreRefreshFolder();render();
        cloudReady=true;cloudError="";cloudRetryCount=0;
        try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch(_){}
        endBoot();
        if($("scannerModal").classList.contains("hidden"))openPatrimonyFromUrl();
        syncIndicator();
        return true;
      }catch(error){
        cloudReady=false;cloudError=stage+": "+String(error.message||error);if(!bootComplete)bootStatus("Não foi possível abrir a base central. Tente novamente ou use as opções de recuperação disponíveis.",true,cloudError);
        syncIndicator();
        if(!unsynced&&cloudRetryCount<3){cloudRetryCount++;cloudRetryTimer=setTimeout(loadFromCloud,Math.min(15000,2000*cloudRetryCount));}
        return false;
      }finally{cloudLoadPromise=null;}
    })();
    return cloudLoadPromise;
  }
  function retrySync(){if(syncRunning||refreshing)return;clearTimeout(syncTimer);syncAttempts=0;syncFault="";cloudError="";if(syncQueue.length)syncToCloud();else{cloudRetryCount=0;cloudReady=false;loadFromCloud().then(ok=>{if(!ok)showToast(cloudError);});}}
  document.querySelector(".save-state").addEventListener("click",retrySync);
  $("syncBannerRetry").addEventListener("click",retrySync);
  $("retrySyncButton").addEventListener("click",()=>{closeModal("utilitiesModal");retrySync();});
  window.addEventListener("suan-preference-error",()=>showToast("Não foi possível persistir a preferência neste dispositivo."));
  window.addEventListener("offline",syncIndicator);
  window.addEventListener("online",()=>{syncAttempts=0;cloudRetryCount=0;cloudReady=false;cloudError="";syncIndicator();if(syncQueue.length)syncToCloud();else loadFromCloud();});
  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }
  // A single-level hierarchy preserves independent records, quantities and values.
  function isPurchaseFolder(p){return String(p.id||"").startsWith("folder-");}
  function purchaseProducts(){return state.purchases.filter(p=>!isPurchaseFolder(p));}
  function folderProducts(p){return purchaseProducts().filter(x=>x.parentId===p.id);}
  function folderTotal(p){return C.sumCents(folderProducts(p))/100;}
  function folderDone(p){const items=folderProducts(p);return items.length>0&&items.every(x=>x.status==="Comprado");}
  function parentOf(list, item) {
    return list.find(x => x.id === item.parentId && x.id !== item.id && !x.parentId);
  }
  function hierarchyOrder(rows, list) {
    const result=[];
    const visible=new Set(rows.map(x=>x.id));
    for(const item of rows){
      const parent=parentOf(list,item);
      if(parent && visible.has(parent.id))continue;
      result.push(item,...rows.filter(x=>parentOf(list,x)?.id===item.id));
    }
    return result;
  }
  // Filters select matching groups, never detach children from their parent.
  function visibleRoots(rows,list){
    const ids=new Set(rows.map(item=>(parentOf(list,item)||item).id));
    return list.filter(item=>!parentOf(list,item)&&ids.has(item.id));
  }
  function parentOptions(kind,id,selected="") {
    const list=kind==="asset"?state.assets:state.purchases;
    const field=$(kind+"Parent");
    const hasChildren=list.some(x=>x.parentId===id && id);
    field.innerHTML='<option value="">Item independente</option>'+ (hasChildren?"":list.filter(x=>x.id!==id&&!parentOf(list,x)).map(x=>'<option value="'+escapeHTML(x.id)+'">'+escapeHTML(x.name)+'</option>').join(""));
    field.value=selected||"";
    field.disabled=Boolean(hasChildren);
  }
  function hierarchyLabel(list,item) {
    const parent=parentOf(list,item);
    return parent?'<small class="subitem-label">↳ '+escapeHTML(parent.name)+'</small>':"";
  }
  const activeFolder={asset:"",purchase:""};
  const previousFolderView={asset:"",purchase:""};
  function currentFolder(kind){
    const list=kind==="asset"?state.assets:state.purchases;
    const item=list.find(x=>x.id===activeFolder[kind]);
    if(!item)activeFolder[kind]="";
    return item||null;
  }
  const inlineExpandedFolders=new Set();
  function folderExpansionKey(kind,id){return kind+":"+id;}
  function expandedFolderRows(list,rootRows,matchingRows,kind){
    return rootRows.flatMap(item=>inlineExpandedFolders.has(folderExpansionKey(kind,item.id))
      ? [item,...matchingRows.filter(x=>parentOf(list,x)?.id===item.id)] : [item]);
  }
  function inlineFolderTable(list,item,kind){
    const children=list.filter(x=>parentOf(list,x)?.id===item.id);
    if(!inlineExpandedFolders.has(folderExpansionKey(kind,item.id)))return "";
    const purchase=kind==="purchase";
    const heading=purchase?["Produto","Qtd.","Unitário","Total","Situação","Link","Editar"]:["Equipamento","Qtd.","Patrimônio","Conservação","Link","Editar"];
    const rows=children.map(x=>{
      const cells=[(purchase?"":selectionBox(x))+"<strong>"+escapeHTML(x.name)+"</strong>"+(purchase?"<small>"+escapeHTML(x.priority||"Média")+"</small>":""),String(Number(x.quantity))];
      if(purchase)cells.push(money(x.value),money(C.totalCents(x)/100),escapeHTML(x.status||"Pendente"));
      else cells.push(escapeHTML(x.patrimony||"—"),escapeHTML(x.condition||"Não informado"));
      cells.push(safeUrl(x.url)?'<a href="'+escapeHTML(safeUrl(x.url))+'" target="_blank" rel="noopener noreferrer" class="folder-item-link">Abrir ↗</a>':"—",'<button type="button" class="icon-button" data-subitem-kind="'+kind+'" data-subitem-id="'+escapeHTML(x.id)+'" aria-label="Editar '+escapeHTML(x.name)+'">✎</button>');
      return '<tr role="row">'+cells.map((value,i)=>'<td role="cell" data-label="'+heading[i]+'"><span class="folder-cell-value">'+value+'</span></td>').join("")+'</tr>';
    }).join("");
    return '<div class="inline-folder-detail"><div class="inline-folder-table-scroll"><table class="inline-folder-table" role="table" aria-label="'+escapeHTML((purchase?"Produtos de ":"Equipamentos de ")+item.name)+'"><thead role="rowgroup"><tr role="row">'+heading.map(t=>'<th scope="col" role="columnheader">'+t+'</th>').join("")+'</tr></thead><tbody role="rowgroup">'+rows+'</tbody></table></div>'+(!children.length?'<p>Nenhum subitem cadastrado.</p>':'')+'<div class="inline-folder-footer">'+(purchase?'<strong>Total: '+money(C.sumCents(children)/100)+'</strong>':'')+'<button type="button" class="secondary-button" data-open-folder="'+escapeHTML(item.id)+'" data-folder-kind="'+kind+'">Abrir pasta completa ↗</button></div></div>';
  }
  function childrenPanel(list,item,kind){
    const children=list.filter(x=>parentOf(list,x)?.id===item.id);
    if(!children.length&&!(kind==="purchase"&&isPurchaseFolder(item)))return "";
    const expanded=inlineExpandedFolders.has(folderExpansionKey(kind,item.id));
    return '<div class="folder-controls"><button type="button" class="folder-open-button" data-expand-folder="'+escapeHTML(item.id)+'" data-folder-kind="'+kind+'" aria-expanded="'+expanded+'"><span aria-hidden="true">▰</span><span>'+ (expanded?"Recolher lista":kind==="purchase"?"Expandir produtos":"Expandir acessórios") +'</span><span class="folder-item-count">'+children.length+'</span><span aria-hidden="true">'+(expanded?"⌃":"⌄")+'</span></button><button type="button" class="icon-button folder-full-open" data-open-folder="'+escapeHTML(item.id)+'" data-folder-kind="'+kind+'" aria-label="Abrir pasta completa" title="Abrir pasta completa">↗</button></div>';
  }
  function clearFolderFilters(kind){
    for(const id of kind==="asset"?["inventorySearch","categoryFilter","conditionFilter","patrimonyFilter"]:["purchaseSearch","priorityFilter","purchaseStatusFilter"])$(id).value="";
  }
  function openFolder(kind,id){
    const list=kind==="asset"?state.assets:state.purchases;
    if(!list.some(x=>x.id===id&&!x.parentId))return;
    previousFolderView[kind]=kind==="asset"?inventoryView:purchaseView;
    activeFolder[kind]=id;clearFolderFilters(kind);
    if(kind==="asset"){inventoryView="table";renderInventory();}else{purchaseView="table";renderPurchases();}
    window.scrollTo({top:0,behavior:window.SuanUI.reduced()?"auto":"smooth"});
  }
  function backFolder(kind){
    activeFolder[kind]="";clearFolderFilters(kind);
    if(kind==="asset"){inventoryView=previousFolderView.asset||inventoryView;renderInventory();}
    else{purchaseView=previousFolderView.purchase||purchaseView;renderPurchases();}
    window.scrollTo({top:0,behavior:"smooth"});
  }
  function renderFolderNavigation(kind,folder){
    const nav=$(kind+"FolderNav");nav.hidden=!folder;
    const section=$("view-"+(kind==="asset"?"inventory":"purchases"));
    section.classList.toggle("folder-open",Boolean(folder));
    if(!folder)return;
    const list=(kind==="asset"?state.assets:state.purchases).filter(x=>x.parentId===folder.id);
    $(kind+"FolderName").textContent=folder.name;
    $(kind+"FolderInfo").textContent=list.length+" "+(kind==="asset"?"equipamentos":"produtos")+(kind==="purchase"?" · "+money(C.sumCents(list)/100):"");
  }
  document.addEventListener("click",e=>{
    const expand=e.target.closest("[data-expand-folder]");
    if(expand){
      const kind=expand.dataset.folderKind,id=expand.dataset.expandFolder,key=folderExpansionKey(kind,id);
      if(inlineExpandedFolders.has(key))inlineExpandedFolders.delete(key);else inlineExpandedFolders.add(key);
      if(kind==="asset")renderInventory();else renderPurchases();
      const target=[...document.querySelectorAll("[data-expand-folder]")].find(b=>b.dataset.expandFolder===id&&b.dataset.folderKind===kind&&b.offsetParent!==null);
      if(target)target.focus({preventScroll:true});
      return;
    }
    const open=e.target.closest("[data-open-folder]");
    if(open){openFolder(open.dataset.folderKind,open.dataset.openFolder);return;}
    const back=e.target.closest("[data-folder-back]");
    if(back){backFolder(back.dataset.folderBack);return;}
    const add=e.target.closest("[data-folder-add]");
    if(add){
      const kind=add.dataset.folderAdd,folder=currentFolder(kind);if(!folder)return;
      if(kind==="asset"){resetAssetForm();$("assetParent").value=folder.id;openModal("assetModal");}
      else{resetPurchaseForm();$("purchaseParent").value=folder.id;openModal("purchaseModal");}
    }
  });
  $("addPurchaseFolder").addEventListener("click",()=>{
    const name=prompt("Nome da nova pasta de compras:");
    if(!name||!name.trim())return;
    state.purchases.push({id:"folder-"+uid(),name:name.trim().slice(0,90),priority:"Média",quantity:1,value:0,status:"Pendente",url:"",notes:"Pasta de organização; não representa uma compra.",parentId:""});
    saveState();render();showToast("Pasta enfileirada para sincronização.");
  });
  document.addEventListener("click",e=>{
    const button=e.target.closest("[data-remove-child]");
    if(!button)return;
    const kind=button.dataset.childKind;
    const list=kind==="asset"?state.assets:state.purchases;
    const item=list.find(x=>x.id===button.dataset.removeChild);
    if(kind==="asset"&&item&&patrimonyCodes.includes(normalizePatrimony(item.patrimony))){showToast("Preserve o cadastro patrimonial identificado.");return;}
    if(!item||!parentOf(list,item)||!confirm('Excluir o subitem "'+item.name+'"?'))return;
    const remaining=list.filter(x=>x.id!==item.id);
    if(kind==="asset")state.assets=remaining;else state.purchases=remaining;
    saveState();render();showToast("Exclusão enfileirada para sincronização.");
  });
  document.addEventListener("click",e=>{
    const button=e.target.closest("[data-subitem-id]");
    if(!button)return;
    if(button.dataset.subitemKind==="asset")editAsset(button.dataset.subitemId);
    else editPurchase(button.dataset.subitemId);
  });
  function categoryOptions() {
    const categories = [...new Set(state.assets.map(a => a.category).filter(Boolean))].sort();
    const select = $("categoryFilter");
    const current = select.value;
    select.innerHTML = '<option value="">Todas as categorias</option>' + categories.map(c => '<option value="' + escapeHTML(c) + '">' + escapeHTML(c) + '</option>').join("");
    select.value = categories.includes(current) ? current : "";
  }
  function setView(name) {
    const labels = {overview:"Visão geral",inventory:"Inventário",purchases:"Plano de compras"};
    if (!Object.prototype.hasOwnProperty.call(labels, name)) return;
    document.querySelectorAll(".view").forEach(view => {
      const active = view.id === "view-" + name;
      view.classList.toggle("active", active);
      view.setAttribute("aria-hidden", String(!active));
    });
    document.querySelectorAll("[data-view]").forEach(button => {
      const active = button.dataset.view === name;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    $("breadcrumbCurrent").textContent = labels[name];
    try{sessionStorage.setItem("midia-active-view",name);}catch(_){}
    $("sidebar").classList.remove("open");
    window.scrollTo({top:0,behavior:window.SuanUI.reduced()?"auto":"smooth"});
    if (document.body.classList.contains("presentation-mode")) exitPresentation();
  }
  document.addEventListener("click",e=>{const button=e.target.closest("[data-view],[data-go]");if(!button)return;e.preventDefault();setView(button.dataset.view||button.dataset.go);document.querySelector(".view.active h1")?.focus({preventScroll:true});});
  function conditionClass(condition) {
    return {"Bom":"condition-good","Regular":"condition-regular","Danificado":"condition-damaged","Em manutenção":"condition-maintenance"}[condition] || "condition-unknown";
  }
  const selectedAssets=new Set();
  function selectionBox(a){return '<label class="asset-selection"><input type="checkbox" data-select-asset="'+escapeHTML(a.id)+'" '+(selectedAssets.has(a.id)?"checked":"")+' aria-label="Selecionar '+escapeHTML(a.name)+'"><span>Selecionar</span></label>';}
  function selectionStatus(){const n=selectedAssets.size;$("scanPatrimony").textContent=n?"Escanear QR ("+n+")":"Escanear patrimônio";$("clearAssetSelection").hidden=!n;}
  function photoMarkup(a){
    const local=syncQueue.slice().reverse().find(op=>op.type==="photo"&&op.id===a.id);
    const url=local?.image||safeUrl(a.photoUrl);
    const driveRef=drivePhotoId(url);
    return '<div class="equipment-photo-frame'+(url?' has-photo':'')+'"><div class="equipment-photo-placeholder"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 6-6 4 4 3-3 5 5"/></svg><span>Sem foto</span></div>'+(url?'<img class="asset-photo" loading="lazy" referrerpolicy="no-referrer" src="'+escapeHTML(driveRef?"":url)+'" '+(driveRef?'data-drive-photo="'+escapeHTML(driveRef)+'"':"")+' alt="Foto de '+escapeHTML(a.name)+'">':'')+'</div>';
  }
  function drivePhotoId(url){const match=String(url||"").match(/^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)\/view$/);return match?match[1]:"";}
  const drivePhotoCache=new Map();
  function hydrateDrivePhotos(){document.querySelectorAll("img[data-drive-photo]").forEach(img=>{if(img.dataset.loading)return;img.dataset.loading="1";const id=img.dataset.drivePhoto;if(!drivePhotoCache.has(id))drivePhotoCache.set(id,requestCloudState({action:"getPhoto",fileId:id}).then(r=>{if(!r?.ok||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.image||""))throw Error(r?.error||"Foto indisponível");return r.image;}).catch(e=>{drivePhotoCache.delete(id);throw e;}));drivePhotoCache.get(id).then(src=>{img.src=src;}).catch(()=>{img.closest(".equipment-photo-frame")?.classList.remove("has-photo");img.hidden=true;});});}
  new MutationObserver(hydrateDrivePhotos).observe(document.body,{childList:true,subtree:true});
  document.addEventListener("error",e=>{if(e.target.matches?.("img.asset-photo")&&(!e.target.dataset.drivePhoto||e.target.getAttribute("src"))){e.target.closest(".equipment-photo-frame")?.classList.remove("has-photo");e.target.hidden=true;}},true);
  function updatePhotoPreview(){
    const url=safeUrl($("assetPhotoUrl").value);
    $("assetPhotoPreview").innerHTML=photoMarkup({name:$("assetName").value||"equipamento",photoUrl:url});
    if(pendingPhoto){const frame=$("assetPhotoPreview").querySelector(".equipment-photo-frame");frame.classList.add("has-photo");frame.querySelector("img")?.remove();const image=document.createElement("img");image.className="asset-photo";image.alt="Prévia da foto";image.src=pendingPhoto;frame.append(image);}
    $("removeAssetPhoto").disabled=!$("assetPhotoUrl").value&&!pendingPhoto;
    $("changeAssetPhoto").textContent=url?"Trocar foto":"Adicionar foto";
  }
  let pendingPhoto="",photoReading=false,photoUploadId="";
  $("assetPhotoUrl").addEventListener("input",()=>{pendingPhoto="";photoUploadId="";updatePhotoPreview();});
  async function choosePhoto(file){if(!file)return;if(file.size>20*1024*1024){showToast("Escolha uma imagem de até 20 MB.");return;}photoReading=true;const button=$("assetForm").querySelector("button[type=submit]");button.disabled=true;let bitmap;try{bitmap=await createImageBitmap(file);const canvas=document.createElement("canvas"),ratio=Math.min(1,960/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);let quality=.8,data=canvas.toDataURL("image/jpeg",quality);while(data.length>240000&&quality>.25){quality-=.1;data=canvas.toDataURL("image/jpeg",quality);}if(data.length>240000)throw Error("Foto ainda muito grande.");pendingPhoto=data;photoUploadId=uid();updatePhotoPreview();$("photoUploadStatus").textContent="Foto preparada. Salve para enviar ao Google Drive.";}catch(e){showToast("Não foi possível abrir a foto: "+e.message);}finally{bitmap?.close();photoReading=false;button.disabled=false;}}
  $("takeAssetPhoto").addEventListener("click",()=>$("assetCameraInput").click());$("chooseAssetPhoto").addEventListener("click",()=>$("assetGalleryInput").click());
  ["assetCameraInput","assetGalleryInput"].forEach(id=>$(id).addEventListener("change",e=>{choosePhoto(e.target.files[0]);e.target.value="";}));
  $("removeAssetPhoto").addEventListener("click",()=>{pendingPhoto="";photoUploadId="";$("assetPhotoUrl").value="";$("photoUploadStatus").textContent="";updatePhotoPreview();});
  $("changeAssetPhoto").addEventListener("click",()=>{$("assetPhotoUrl").focus();$("assetPhotoUrl").select();});
  function viewEquipment(id){
    const a=state.assets.find(x=>x.id===id);if(!a)return;
    $("patrimonyTitle").textContent=a.name;
    $("patrimonyContent").innerHTML='<div class="patrimony-info">'+photoMarkup(a)+'<p>'+escapeHTML(a.category)+' · '+escapeHTML(a.condition||"Não informado")+'</p><p>Quantidade: '+Number(a.quantity)+'</p><p>Patrimônio: '+escapeHTML(a.patrimony||"Não informado")+'</p><p>'+escapeHTML(a.notes||"")+'</p></div>';
    $("patrimonyActions").innerHTML='<button type="button" class="primary-button" data-edit-patrimony="'+escapeHTML(a.id)+'">Editar equipamento</button>';
    openModal("patrimonyModal");
  }
  document.addEventListener("click",e=>{const btn=e.target.closest("[data-view-asset]");if(btn)viewEquipment(btn.dataset.viewAsset);});

  document.addEventListener("change",e=>{const el=e.target;if(!el.matches("[data-select-asset]"))return;const id=el.dataset.selectAsset;if(el.checked)selectedAssets.add(id);else selectedAssets.delete(id);document.querySelectorAll("[data-select-asset]").forEach(x=>{if(x.dataset.selectAsset===id)x.checked=el.checked;});selectionStatus();});
  $("clearAssetSelection").addEventListener("click",()=>{selectedAssets.clear();renderInventory();});
  function renderInventory() {
    for(const id of selectedAssets)if(!state.assets.some(a=>a.id===id))selectedAssets.delete(id);selectionStatus();
    categoryOptions();
    const folder=currentFolder("asset");renderFolderNavigation("asset",folder);
    const query = $("inventorySearch").value.trim().toLocaleLowerCase("pt-BR");
    const category = $("categoryFilter").value;
    const condition = $("conditionFilter").value;
    const patrimonyFilter = $("patrimonyFilter").value;
    const rows = state.assets.filter(a =>
      (!folder || a.parentId===folder.id) && (!query || (a.name + " " + a.patrimony + " " + a.category).toLocaleLowerCase("pt-BR").includes(query)) &&
      (!category || a.category === category) && (!condition || a.condition === condition) && (!patrimonyFilter || (patrimonyFilter === "assigned") === Boolean(String(a.patrimony || "").trim()))
    );
    $("inventoryResultCount").textContent = rows.length + (rows.length === 1 ? " registro" : " registros");
    const activeInventoryFilters=["inventorySearch","categoryFilter","conditionFilter","patrimonyFilter"].filter(id=>$(id).value.trim()).length;
    $("resetInventoryFilters").hidden=activeInventoryFilters===0;
    $("resetInventoryFilters").textContent=activeInventoryFilters===1?"Limpar filtro":"Limpar "+activeInventoryFilters+" filtros";
    $("inventoryEmpty").classList.toggle("hidden", rows.length > 0);
    $("inventoryBody").innerHTML = (folder?rows:expandedFolderRows(state.assets,visibleRoots(rows,state.assets),rows,"asset")).map(a => `
      <tr data-asset-row="${escapeHTML(a.id)}" class="${parentOf(state.assets,a)?"subitem-row":""}">
        <td>${selectionBox(a)}<input class="inline-field patrimony-input" data-asset-field="patrimony" data-id="${escapeHTML(a.id)}" aria-label="Número patrimonial" value="${escapeHTML(a.patrimony || "")}" placeholder="Digitar patrimônio"></td>
        <td class="inventory-name-cell"><div class="inventory-name-fields"><input class="inline-field name-field" data-asset-field="name" data-id="${escapeHTML(a.id)}" aria-label="Nome do equipamento" value="${escapeHTML(a.name)}"><input class="inline-field note-field" data-asset-field="notes" data-id="${escapeHTML(a.id)}" value="${escapeHTML(a.notes || "")}" placeholder="Observação (opcional)" aria-label="Observações do equipamento">${childrenPanel(state.assets,a,"asset")}</div></td>
        <td><select class="inline-field" data-asset-field="category" data-id="${escapeHTML(a.id)}">${["Cabos e conexões","Computadores e periféricos","Vídeo e câmeras","Áudio","Energia","Mobiliário","Acessórios","Outros"].map(c=>'<option '+(a.category===c?'selected':'')+'>'+c+'</option>').join("")}</select></td>
        <td><input class="inline-field qty-input" data-asset-field="quantity" data-id="${escapeHTML(a.id)}" type="number" min="1" step="1" value="${Number(a.quantity)}" aria-label="Quantidade"></td>
        <td><select class="inline-field" data-asset-field="condition" data-id="${escapeHTML(a.id)}">${["Não informado","Bom","Regular","Danificado","Em manutenção"].map(c=>'<option '+((a.condition||"Não informado")===c?'selected':'')+'>'+c+'</option>').join("")}</select></td>
        <td><div class="link-editor"><input class="inline-field url-field" data-asset-field="url" data-id="${escapeHTML(a.id)}" type="url" value="${escapeHTML(a.url || "")}" placeholder="Colar link aqui"><a class="open-link ${a.url ? "" : "is-disabled"}" href="${a.url ? escapeHTML(a.url) : "#"}" target="_blank" rel="noopener noreferrer" ${a.url ? "" : 'aria-disabled="true"'}>↗ Abrir link</a></div></td>
        <td><div class="row-actions"><button type="button" class="icon-button" data-view-asset="${escapeHTML(a.id)}" title="Ver equipamento" aria-label="Ver equipamento">◉</button><button type="button" class="icon-button" data-subitem-kind="asset" data-subitem-id="${escapeHTML(a.id)}" title="Editar vínculo" aria-label="Editar equipamento">✎</button><button class="icon-button delete-button" data-delete-asset="${escapeHTML(a.id)}" title="Excluir" aria-label="Excluir">×</button></div></td>
      <td class="mobile-card-summary"><button type="button" class="mobile-card-toggle" aria-expanded="false"><span>${escapeHTML(a.name)}<small>${escapeHTML(a.patrimony || "Sem patrimônio")} · ${Number(a.quantity)} un. · ${escapeHTML(a.condition || "Não informado")}${state.assets.some(x=>parentOf(state.assets,x)?.id===a.id)?" · "+state.assets.filter(x=>parentOf(state.assets,x)?.id===a.id).length+" subitem(ns)":""}</small></span><span>⌄</span></button></td></tr>`).join("");
    $("inventoryNavCount").textContent = state.assets.length;
    renderInventoryKanban(rows);
    applyInventoryView();
  }
  const inventoryConditions = ["Bom","Regular","Danificado","Em manutenção","Não informado"];
  function applyInventoryView() {
    $("inventoryTableView").hidden = !activeFolder.asset && inventoryView !== "table";
    $("inventoryKanbanView").hidden = Boolean(activeFolder.asset) || inventoryView !== "kanban";
    document.querySelectorAll("[data-inventory-view]").forEach(b => {
      const active = b.dataset.inventoryView === inventoryView;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
  }
  function renderInventoryKanban(rows) {
    const normalized = a => inventoryConditions.includes(a.condition) ? a.condition : "Não informado";
    $("inventoryKanban").innerHTML = inventoryConditions.map((condition,index) => {
      const items = visibleRoots(rows,state.assets).filter(a => normalized(a) === condition);
      const cards = items.map(a => '<article class="kanban-card inventory-kanban-card" draggable="true" data-inventory-card="' + escapeHTML(a.id) + '">' +
        '<div class="kanban-card-top"><span class="kanban-drag-handle inventory-drag-handle" title="Arrastar equipamento" aria-label="Arrastar equipamento">⠿</span><span class="inventory-category-label">' + escapeHTML(a.category) + '</span><button type="button" class="kanban-edit" data-inventory-edit="' + escapeHTML(a.id) + '" aria-label="Editar equipamento">✎</button></div>' +
        selectionBox(a) + '<button type="button" class="equipment-photo-open" data-view-asset="'+escapeHTML(a.id)+'" aria-label="Ver equipamento">'+photoMarkup(a)+'</button>' + '<h3>' + escapeHTML(a.name) + '</h3>' + hierarchyLabel(state.assets,a) + childrenPanel(state.assets,a,'asset') + inlineFolderTable(state.assets,a,'asset') +
        (a.notes ? '<p class="kanban-note">' + escapeHTML(a.notes) + '</p>' : '') +
        '<div class="inventory-card-meta"><div><small>QUANTIDADE</small><strong>' + Number(a.quantity) + ' un.</strong></div><div><small>PATRIMÔNIO</small><strong>' + escapeHTML(a.patrimony || "Não informado") + '</strong></div></div>' +
        '<label class="inventory-condition-select">Conservação<select data-inventory-condition="' + escapeHTML(a.id) + '">' + inventoryConditions.map(v => '<option' + (v === normalized(a) ? ' selected' : '') + '>' + v + '</option>').join("") + '</select></label>' +
        (safeUrl(a.url) ? '<a class="open-link" href="' + escapeHTML(safeUrl(a.url)) + '" target="_blank" rel="noopener noreferrer">Abrir referência ↗</a>' : '') + '</article>').join("");
      return '<section class="kanban-column inventory-stage stage-' + index + '"><header><div><span class="kanban-dot"></span><strong>' + condition + '</strong></div><span class="kanban-count">' + items.length + '</span></header><div class="kanban-dropzone" data-inventory-stage="' + condition + '">' + (cards || '<p class="kanban-empty">Nenhum equipamento</p>') + '</div></section>';
    }).join("");
  }
  function moveInventoryCard(id, condition) {
    if (!inventoryConditions.includes(condition)) return;
    const asset = state.assets.find(a => a.id === id);
    if (!asset || asset.condition === condition) return;
    asset.condition = condition;
    saveState();
    render();
    showToast("Conservação atualizada localmente; confirmação da planilha pendente.");
  }
  function bindInventoryKanban() {
    const board = $("inventoryKanban");
    document.querySelectorAll("[data-inventory-view]").forEach(b => b.addEventListener("click", () => {
      inventoryView = b.dataset.inventoryView;
      try { localStorage.setItem("midia-inventory-view", inventoryView); } catch (_) {}
      renderInventory();
    }));
    board.addEventListener("click", e => { const b = e.target.closest("[data-inventory-edit]"); if (b) editAsset(b.dataset.inventoryEdit); });
    board.addEventListener("change", e => { if (e.target.matches("[data-inventory-condition]")) moveInventoryCard(e.target.dataset.inventoryCondition,e.target.value); });
    let dragging = null, touch = null;
    const clear = () => board.querySelectorAll(".is-over,.is-dragging").forEach(el => el.classList.remove("is-over","is-dragging"));
    board.addEventListener("dragstart", e => { const card=e.target.closest("[data-inventory-card]"); if (!card) return; dragging=card.dataset.inventoryCard; e.dataTransfer.setData("text/plain",dragging); e.dataTransfer.effectAllowed="move"; card.classList.add("is-dragging"); });
    board.addEventListener("dragover", e => { const zone=e.target.closest("[data-inventory-stage]"); if (!zone || !dragging) return; e.preventDefault(); zone.classList.add("is-over"); });
    board.addEventListener("dragleave", e => { const zone=e.target.closest("[data-inventory-stage]"); if(zone && !zone.contains(e.relatedTarget)) zone.classList.remove("is-over"); });
    board.addEventListener("drop", e => { const zone=e.target.closest("[data-inventory-stage]"); if (!zone || !dragging) return; e.preventDefault(); const id=dragging; dragging=null; clear(); moveInventoryCard(id,zone.dataset.inventoryStage); });
    board.addEventListener("dragend", () => { dragging=null; clear(); });
    board.addEventListener("pointerdown", e => { if(e.pointerType==="mouse" || !e.target.closest(".inventory-drag-handle")) return; const card=e.target.closest("[data-inventory-card]"); if(!card) return; touch={id:card.dataset.inventoryCard,pointer:e.pointerId}; e.target.setPointerCapture(e.pointerId); card.classList.add("is-dragging"); });
    board.addEventListener("pointermove", e => { if(!touch || touch.pointer!==e.pointerId) return; board.querySelectorAll(".is-over").forEach(el=>el.classList.remove("is-over")); const zone=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-inventory-stage]"); if(zone) zone.classList.add("is-over"); });
    board.addEventListener("pointerup", e => { if(!touch || touch.pointer!==e.pointerId) return; const id=touch.id; touch=null; const zone=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-inventory-stage]"); clear(); if(zone) moveInventoryCard(id,zone.dataset.inventoryStage); });
    board.addEventListener("pointercancel", () => { touch=null; clear(); });
  }
  function priorityClass(priority) { return {"Alta":"high","Média":"medium","Baixa":"low"}[priority] || "medium"; }
  const priorityValues=["Alta","Média","Baixa"];
  function priorityIcon(value){
    const path=value==="Alta"?"M6 15l6-6 6 6 M6 8l6-6 6 6":value==="Baixa"?"M6 9l6 6 6-6 M6 16l6 6 6-6":"M5 12h14";
    return '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  }
  function priorityControl(p){
    const value=priorityValues.includes(p.priority)?p.priority:"Média";
    return '<button type="button" class="priority-trigger priority-'+priorityClass(value)+'" data-priority-id="'+escapeHTML(p.id)+'" aria-label="Prioridade '+value+'. Alterar prioridade" aria-haspopup="true" aria-expanded="false" title="Prioridade '+value+'">'+priorityIcon(value)+'</button>';
  }
  let priorityMenu=null,priorityAnchor=null;
  function closePriorityMenu(restore=false){
    if(priorityMenu)priorityMenu.remove();
    if(priorityAnchor){priorityAnchor.setAttribute("aria-expanded","false");if(restore&&priorityAnchor.isConnected)priorityAnchor.focus();}
    priorityMenu=null;priorityAnchor=null;
  }
  function openPriorityMenu(button){
    const id=button.dataset.priorityId;
    const item=state.purchases.find(x=>x.id===id);
    if(!item)return;
    if(priorityAnchor===button){closePriorityMenu(true);return;}
    closePriorityMenu();
    priorityAnchor=button;button.setAttribute("aria-expanded","true");
    const menu=document.createElement("div");
    menu.className="priority-popup";
    menu.setAttribute("role","group");menu.setAttribute("aria-label","Selecionar prioridade");
    menu.innerHTML='<div class="priority-popup-title">Prioridade da compra</div>'+priorityValues.map(v=>'<button type="button" class="priority-choice priority-'+priorityClass(v)+'" data-priority-value="'+v+'" aria-pressed="'+String(item.priority===v)+'">'+priorityIcon(v)+'<span>'+v+'</span>'+(item.priority===v?'<span class="priority-selected" aria-hidden="true">✓</span>':'')+'</button>').join("");
    document.body.appendChild(menu);priorityMenu=menu;
    const viewport=window.visualViewport, left=viewport?.offsetLeft||0, top=viewport?.offsetTop||0, width=viewport?.width||document.documentElement.clientWidth, height=viewport?.height||innerHeight;
    menu.style.maxWidth=Math.max(0,width-16)+"px";
    menu.style.maxHeight=Math.max(80,height-16)+"px";
    const r=button.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
    menu.style.left=Math.max(left+8,Math.min(r.left,left+width-w-8))+"px";
    menu.style.top=Math.max(top+8,Math.min(top+height-h-8,r.bottom+h+8<=top+height?r.bottom+5:r.top-h-5))+"px";
    menu.addEventListener("click",e=>{
      const choice=e.target.closest("[data-priority-value]");
      if(!choice)return;
      const value=choice.dataset.priorityValue;
      if(!priorityValues.includes(value))return;
      closePriorityMenu();
      if(item.priority!==value){item.priority=value;saveState();renderPurchases();renderOverview();showToast("Prioridade alterada para "+value+".");}
      const next=[...document.querySelectorAll("[data-priority-id]")].find(b=>b.dataset.priorityId===id);
      if(next&&next.getClientRects().length)next.focus();
    });
    (menu.querySelector('[aria-pressed="true"]')||menu.querySelector("button")).focus();
  }
  document.addEventListener("click",e=>{
    const trigger=e.target.closest("[data-priority-id]");
    if(trigger){openPriorityMenu(trigger);return;}
    if(priorityMenu&&!priorityMenu.contains(e.target))closePriorityMenu();
  });
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&priorityMenu){e.preventDefault();closePriorityMenu(true);}});
  window.addEventListener("resize",()=>closePriorityMenu());
  window.visualViewport?.addEventListener("resize",()=>closePriorityMenu(true));
  document.addEventListener("scroll",e=>{if(priorityMenu&&!priorityMenu.contains(e.target))closePriorityMenu();},true);

  function renderPurchases() {
    closePriorityMenu();
    const folder=currentFolder("purchase");renderFolderNavigation("purchase",folder);
    const query = $("purchaseSearch").value.trim().toLocaleLowerCase("pt-BR");
    const priority = $("priorityFilter").value;
    const status = $("purchaseStatusFilter").value;
    const rows = state.purchases.filter(p => (!folder || p.parentId===folder.id) && (!isPurchaseFolder(p) || (!priority && !status && !folderProducts(p).length)) &&
      (!query || (p.name + " " + (p.notes || "") + " " + (parentOf(state.purchases,p)?.name||"")).toLocaleLowerCase("pt-BR").includes(query)) &&
      (!priority || p.priority === priority) && (!status || p.status === status)
    ).sort((a,b) => ({"Alta":0,"Média":1,"Baixa":2}[a.priority] - {"Alta":0,"Média":1,"Baixa":2}[b.priority]));
    $("purchasesBody").innerHTML = (folder?rows:expandedFolderRows(state.purchases,visibleRoots(rows,state.purchases),rows,"purchase")).map(p => {
      const total = C.totalCents(p)/100;
      if(isPurchaseFolder(p)){
        const items=folderProducts(p),done=items.filter(x=>x.status==="Comprado").length;
        return `<tr data-purchase-row="${escapeHTML(p.id)}" class="purchase-folder-row ${inlineExpandedFolders.has(folderExpansionKey("purchase",p.id))?"folder-is-expanded":""}"><td class="purchase-priority-cell" aria-label="Pasta organizacional">▰</td><td class="purchase-item-cell"><div class="purchase-item-fields"><input class="inline-field name-field" data-purchase-field="name" data-id="${escapeHTML(p.id)}" value="${escapeHTML(p.name)}" aria-label="Nome da pasta">${childrenPanel(state.purchases,p,"purchase")}</div></td><td>${items.length} itens</td><td>—</td><td class="money">${money(folderTotal(p))}</td><td>${done}/${items.length} adquiridos</td><td>—</td><td><button type="button" class="icon-button delete-button" data-delete-purchase="${escapeHTML(p.id)}" title="Excluir pasta e manter produtos" aria-label="Excluir pasta">×</button></td><td class="mobile-card-summary"><button type="button" class="mobile-card-toggle" aria-expanded="false"><span>${escapeHTML(p.name)}<small>${items.length} produtos · ${money(folderTotal(p))}</small></span><span>⌄</span></button><button type="button" class="folder-mobile-expand secondary-button" data-expand-folder="${escapeHTML(p.id)}" data-folder-kind="purchase" aria-expanded="${inlineExpandedFolders.has(folderExpansionKey("purchase",p.id))}">${inlineExpandedFolders.has(folderExpansionKey("purchase",p.id))?"Recolher lista ⌃":"Expandir lista ⌄"}</button></td></tr>`;
      }
      return `<tr data-purchase-row="${escapeHTML(p.id)}" class="${parentOf(state.purchases,p)?"subitem-row":""}">
        <td class="purchase-priority-cell">${priorityControl(p)}</td>
        <td class="purchase-item-cell"><div class="purchase-item-fields"><input class="inline-field name-field" data-purchase-field="name" data-id="${escapeHTML(p.id)}" value="${escapeHTML(p.name)}" aria-label="Nome do item"><input class="inline-field note-field" data-purchase-field="notes" data-id="${escapeHTML(p.id)}" value="${escapeHTML(p.notes || "")}" placeholder="Observação (opcional)" aria-label="Observações da compra">${childrenPanel(state.purchases,p,"purchase")}</div></td>
        <td><input class="inline-field qty-input" data-purchase-field="quantity" data-id="${escapeHTML(p.id)}" type="number" min="1" step="1" value="${Number(p.quantity)}" aria-label="Quantidade"></td>
        <td><input class="inline-field money-input" data-purchase-field="value" data-id="${escapeHTML(p.id)}" type="number" min="0" step="0.01" value="${Number(p.value)}" aria-label="Valor unitário em reais"></td>
        <td class="money" data-purchase-total="${escapeHTML(p.id)}">${money(total)}</td>
        <td><select class="inline-field" data-purchase-field="status" data-id="${escapeHTML(p.id)}"><option ${p.status==="Pendente"?"selected":""}>Pendente</option><option ${p.status==="Comprado"?"selected":""}>Comprado</option></select></td>
        <td><div class="link-editor"><input class="inline-field url-field" data-purchase-field="url" data-id="${escapeHTML(p.id)}" type="url" value="${escapeHTML(p.url || "")}" placeholder="Colar link aqui"><a class="open-link ${p.url ? "" : "is-disabled"}" href="${p.url ? escapeHTML(p.url) : "#"}" target="_blank" rel="noopener noreferrer" ${p.url ? "" : 'aria-disabled="true"'}>↗ Abrir link</a></div></td>
        <td><div class="row-actions"><button type="button" class="icon-button" data-subitem-kind="purchase" data-subitem-id="${escapeHTML(p.id)}" title="Editar vínculo" aria-label="Editar compra">✎</button><button class="icon-button delete-button" data-delete-purchase="${escapeHTML(p.id)}" title="Excluir" aria-label="Excluir">×</button></div></td>
      <td class="mobile-card-summary"><button type="button" class="mobile-card-toggle" aria-expanded="false"><span>${escapeHTML(p.name)}<small>${money(total)} · ${escapeHTML(p.priority)}${state.purchases.some(x=>parentOf(state.purchases,x)?.id===p.id)?" · "+state.purchases.filter(x=>parentOf(state.purchases,x)?.id===p.id).length+" subitem(ns)":""}</small></span><span>⌄</span></button></td></tr>`;
    }).join("");
    $("purchasesEmpty").classList.toggle("hidden", rows.length > 0);
    const resultProducts=rows.filter(p=>!isPurchaseFolder(p));
    $("purchaseResultCount").textContent = resultProducts.length + (resultProducts.length === 1 ? " produto" : " produtos");
    const activePurchaseFilters=["purchaseSearch","priorityFilter","purchaseStatusFilter"].filter(id=>$(id).value.trim()).length;
    $("resetPurchaseFilters").hidden=activePurchaseFilters===0;
    $("resetPurchaseFilters").textContent=activePurchaseFilters===1?"Limpar filtro":"Limpar "+activePurchaseFilters+" filtros";
    $("purchaseNavCount").textContent = purchaseProducts().length;
    const total = C.sumCents(purchaseProducts())/100;
    $("purchaseTotal").textContent = money(total);
    $("purchaseCount").textContent = purchaseProducts().length;
    $("highPriorityCount").textContent = purchaseProducts().filter(p => p.status !== "Comprado").length;
    $("purchasedCount").textContent = purchaseProducts().filter(p => p.status === "Comprado").length;
    renderPurchaseKanban(rows);
    applyPurchaseView();
  }
  function renderPurchaseKanban(rows) {
    let order = [];
    try { order = JSON.parse(localStorage.getItem(PURCHASE_ORDER_KEY) || "[]"); } catch (error) { order = []; }
    const orderIndex = new Map(order.map((id,index) => [id,index]));
    const ordered = [...rows].sort((a,b) => (orderIndex.get(a.id) ?? 999999) - (orderIndex.get(b.id) ?? 999999));
    const roots=visibleRoots(ordered,state.purchases).sort((a,b)=>(orderIndex.get(a.id)??999999)-(orderIndex.get(b.id)??999999));
    const pending = roots.filter(p => isPurchaseFolder(p)?!folderDone(p):p.status !== "Comprado");
    const purchased = roots.filter(p => isPurchaseFolder(p)?folderDone(p):p.status === "Comprado");
    const renderCard = p => {
      if(isPurchaseFolder(p))return '<article class="kanban-card purchase-folder-card"><h3>▰ '+escapeHTML(p.name)+'</h3><p class="kanban-note">'+folderProducts(p).length+' produtos · '+money(folderTotal(p))+'</p>'+childrenPanel(state.purchases,p,"purchase")+inlineFolderTable(state.purchases,p,"purchase")+'</article>';
      const total = C.totalCents(p)/100;
      return "<article class=\"kanban-card\" draggable=\"true\" data-kanban-card=\"" + escapeHTML(p.id) + "\">" +
        "<div class=\"kanban-card-top\"><span class=\"kanban-drag-handle\" aria-label=\"Arrastar cartão\" title=\"Arraste para mover\">⠿</span><span class=\"priority-pill priority-" + priorityClass(p.priority) + "\"><i></i>" + escapeHTML(p.priority || "Média") + "</span><button type=\"button\" class=\"kanban-edit\" data-edit-purchase=\"" + escapeHTML(p.id) + "\" aria-label=\"Editar item\" title=\"Editar\">✎</button></div>" +
        "<h3>" + escapeHTML(p.name) + "</h3>" + hierarchyLabel(state.purchases,p) + childrenPanel(state.purchases,p,"purchase") + inlineFolderTable(state.purchases,p,"purchase") +
        (p.notes ? "<p class=\"kanban-note\">" + escapeHTML(p.notes) + "</p>" : "") +
        "<div class=\"kanban-card-values\"><div><small>QUANTIDADE</small><strong>" + Number(p.quantity) + " <em>un.</em></strong></div><div><small>VALOR UNITÁRIO</small><strong>" + money(p.value) + "</strong></div><div class=\"kanban-total\"><small>TOTAL</small><strong>" + money(total) + "</strong></div></div>" +
        "<div class=\"kanban-card-footer\"><label class=\"kanban-status-label\"><span>Situação</span><select data-kanban-status=\"" + escapeHTML(p.id) + "\" aria-label=\"Situação de " + escapeHTML(p.name) + "\"><option " + (p.status !== "Comprado" ? "selected" : "") + ">Pendente</option><option " + (p.status === "Comprado" ? "selected" : "") + ">Comprado</option></select></label>" +
        (p.url ? "<a class=\"kanban-product-link\" href=\"" + escapeHTML(p.url) + "\" target=\"_blank\" rel=\"noopener noreferrer\">↗</a>" : "<span class=\"kanban-no-link\">—</span>") +
        "</div></article>";
    };
    $("purchaseKanban").innerHTML =
      "<section class=\"kanban-column pending-column\"><header><div><span class=\"kanban-dot pending-dot\"></span><div><strong>A comprar</strong><small>Itens aguardando aquisição</small></div></div><span class=\"kanban-count\">" + pending.length + "</span></header><div class=\"kanban-dropzone\" data-drop-status=\"Pendente\">" +
      (pending.length ? pending.map(renderCard).join("") : "<p class=\"kanban-empty\">Tudo em dia por aqui.</p>") + "</div></section>" +
      "<section class=\"kanban-column purchased-column\"><header><div><span class=\"kanban-dot purchased-dot\"></span><div><strong>Adquiridos</strong><small>Itens já comprados</small></div></div><span class=\"kanban-count\">" + purchased.length + "</span></header><div class=\"kanban-dropzone\" data-drop-status=\"Comprado\">" +
      (purchased.length ? purchased.map(renderCard).join("") : "<p class=\"kanban-empty\">Arraste os itens comprados para cá.</p>") + "</div></section>";
  }
  function applyPurchaseView() {
    const isKanban = !activeFolder.purchase && purchaseView === "kanban";
    $("purchaseTableView").hidden = isKanban;
    $("purchaseKanbanView").hidden = !isKanban;
    document.querySelectorAll("[data-purchase-view]").forEach(button => {
      const active = button.dataset.purchaseView === purchaseView;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  // Native SVG and CSS conic gradients: adapted from Atlas FinanceCharts.tsx.
  const mediaChartDefinitions=[
    {id:"budget",title:"Investimento por categoria",type:"donut",currency:true},
    {id:"condition",title:"Conservação dos equipamentos",type:"bar",currency:false},
    {id:"progress",title:"Andamento das compras",type:"donut",currency:false},
    {id:"priority",title:"Prioridade das compras",type:"bar",currency:false},
    {id:"identification",title:"Identificação patrimonial",type:"donut",currency:false}
  ];
  const mediaChartKey="midia-charts-v1";
  const mediaChartIds=mediaChartDefinitions.map(d=>d.id);
  let mediaLayout=C.normalizeLayout(null,mediaChartIds);
  try{mediaLayout=C.normalizeLayout(JSON.parse(localStorage.getItem(mediaChartKey)||"{}"),mediaChartIds);}catch(_){}
  let detailChart=null,chartDrag=null;
  const chartFmt=(d,n)=>d.currency?money(n/100):Number(n).toLocaleString("pt-BR");
  const chartColor=i=>"var(--chart-"+(i%8+1)+")";
  function chartVisual(d,rows,type){
    const total=rows.reduce((a,r)=>a+r.value,0),max=Math.max(1,...rows.map(r=>r.value));
    const trigger=(r,i,inner,cls="")=>'<button type="button" class="chart-select '+cls+'" data-chart-id="'+d.id+'" data-chart-key="'+escapeHTML(r.key)+'" aria-label="'+escapeHTML(r.label+": "+chartFmt(d,r.value)+", ver registros")+'">'+inner+'</button>';
    const legend='<div class="suan-chart-legend">'+rows.map((r,i)=>trigger(r,i,'<i style="background:'+chartColor(i)+'"></i><span>'+escapeHTML(r.label)+'</span><strong>'+escapeHTML(chartFmt(d,r.value))+'</strong>')).join("")+'</div>';
    if(!total)return '<p class="media-chart-empty">Nenhum valor disponível.</p>'+legend;
    if(type==="bar")return '<div class="suan-chart-bars">'+rows.map((r,i)=>trigger(r,i,'<span>'+escapeHTML(r.label)+'</span><strong>'+escapeHTML(chartFmt(d,r.value))+'</strong><span class="suan-bar-track"><span style="width:'+(r.value/max*100)+'%;background:'+chartColor(i)+'"></span></span>','chart-bar')).join("")+'</div>';
    let start=0;
    const positive=rows.map((r,i)=>({r,i})).filter(x=>x.r.value>0);
    const sectors=positive.map(({r,i})=>{
      const fraction=r.value/total,angle=start*2*Math.PI-Math.PI/2,end=(start+fraction)*2*Math.PI-Math.PI/2;
      const point=a=>[50+42*Math.cos(a),50+42*Math.sin(a)].join(" ");
      const desc=escapeHTML(r.label+": "+chartFmt(d,r.value)+", ver registros");
      let shape;
      if(type==="donut"){shape='<circle cx="50" cy="50" r="36" fill="none" stroke="'+chartColor(i)+'" stroke-width="18" pathLength="100" stroke-dasharray="'+(fraction*100)+' '+(100-fraction*100)+'" stroke-dashoffset="'+(-start*100)+'" transform="rotate(-90 50 50)"/>';}
      else if(fraction>=0.999999){shape='<circle cx="50" cy="50" r="42" fill="'+chartColor(i)+'"/>';}
      else shape='<path d="M 50 50 L '+point(angle)+' A 42 42 0 '+(fraction>.5?1:0)+' 1 '+point(end)+' Z" fill="'+chartColor(i)+'"/>';
      start+=fraction;return '<g role="button" tabindex="0" data-chart-id="'+d.id+'" data-chart-key="'+escapeHTML(r.key)+'" aria-label="'+desc+'">'+shape+'<title>'+desc+'</title></g>';
    }).join("");
    return '<div class="suan-chart-circle"><svg viewBox="0 0 100 100" aria-label="'+escapeHTML(d.title)+'">'+sectors+'</svg>'+(type==="donut"?'<div class="suan-chart-center"><small>Total</small><strong>'+escapeHTML(chartFmt(d,total))+'</strong></div>':'')+'</div>'+legend;
  }
  function renderMediaCharts(){
    const board=$("mediaCharts");if(!board)return;
    board.innerHTML=mediaLayout.order.map(id=>{const d=mediaChartDefinitions.find(x=>x.id===id),rows=C.chartGroups(state,id),cfg=mediaLayout.charts[id]||{},type=cfg.type||d.type,i=mediaLayout.order.indexOf(id);
      return '<article class="panel media-chart-card '+(cfg.wide?"media-chart-wide":"")+'" data-chart-card="'+id+'"><header><div><span class="eyebrow">ANÁLISE</span><h3>'+escapeHTML(d.title)+'</h3></div><div class="media-chart-tools"><button type="button" draggable="true" class="icon-button chart-drag" data-chart-drag="'+id+'" aria-label="Arrastar '+escapeHTML(d.title)+'" title="Arrastar ou usar as setas">⠿</button><button type="button" class="icon-button" data-chart-move="-1" data-chart-target="'+id+'" '+(i===0?"disabled":"")+' aria-label="Mover para antes">↑</button><button type="button" class="icon-button" data-chart-move="1" data-chart-target="'+id+'" '+(i===mediaLayout.order.length-1?"disabled":"")+' aria-label="Mover para depois">↓</button><select aria-label="Tipo de gráfico de '+escapeHTML(d.title)+'" data-chart-type="'+id+'">'+[["bar","Barras"],["donut","Rosca"],["pie","Pizza"]].map(([v,n])=>'<option value="'+v+'"'+(type===v?" selected":"")+'>'+n+'</option>').join("")+'</select><button type="button" class="icon-button" data-chart-width="'+id+'" aria-pressed="'+String(!!cfg.wide)+'" aria-label="Alternar largura do gráfico" title="Alternar largura">↔</button></div></header>'+chartVisual(d,rows,type)+'<details class="media-chart-details"><summary>Ver valores detalhados</summary><div>'+rows.map(r=>'<button type="button" class="chart-select" data-chart-id="'+id+'" data-chart-key="'+escapeHTML(r.key)+'"><span>'+escapeHTML(r.label)+'</span><strong>'+escapeHTML(chartFmt(d,r.value))+'</strong></button>').join("")+'</div></details></article>';
    }).join("");
  }
  function saveMediaChartConfig(focusSelector){try{localStorage.setItem(mediaChartKey,JSON.stringify(mediaLayout));}catch(_){showToast("Não foi possível salvar a configuração neste dispositivo.");}renderMediaCharts();if(focusSelector)$( "mediaCharts").querySelector(focusSelector)?.focus({preventScroll:true});}
  function openChartDetail(id,key){
    const d=mediaChartDefinitions.find(x=>x.id===id);if(!d)return;
    const rows=C.chartGroups(state,id),g=rows.find(r=>r.key===key);if(!g)return;
    detailChart={id,key};
    const total=rows.reduce((n,r)=>n+r.value,0),pct=C.percentage(g.value,total);
    $("chartDetailTitle").textContent=g.label;
    $("chartDetailSummary").textContent=chartFmt(d,g.value)+" de "+chartFmt(d,total)+(pct===null?" · percentual indisponível":" · "+pct.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%")+" · "+g.records.length+" registro(s)";
    $("chartDetailRows").innerHTML=g.records.length?g.records.map(r=>'<tr><td>'+escapeHTML(r.name)+'</td><td>'+escapeHTML(chartFmt(d,r.value))+'</td></tr>').join(""):'<tr><td colspan="2">Nenhum registro neste recorte.</td></tr>';
    $("chartDetailExport").disabled=!g.records.length;openModal("chartDetailModal");
  }
  $("chartDetailExport").addEventListener("click",()=>{
    if(!detailChart)return;const {id,key}=detailChart,d=mediaChartDefinitions.find(x=>x.id===id),g=C.chartGroups(state,id).find(x=>x.key===key);if(!g)return;
    const cell=v=>{let s=String(v);if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
    const content=[["ID","Nome",d.currency?"Valor (BRL)":"Contribuição"],...g.records.map(r=>[r.id,r.name,d.currency?(r.value/100).toFixed(2):r.value])].map(row=>row.map(cell).join(";")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\ufeff"+content],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="detalhe-"+id+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  $("mediaCharts").addEventListener("change",e=>{const id=e.target.dataset.chartType;if(!mediaChartIds.includes(id))return;mediaLayout.charts[id]={...mediaLayout.charts[id],type:e.target.value};saveMediaChartConfig('[data-chart-type="'+id+'"]');});
  $("mediaCharts").addEventListener("click",e=>{
    const select=e.target.closest("[data-chart-key]");if(select){openChartDetail(select.dataset.chartId,select.dataset.chartKey);return;}
    const move=e.target.closest("[data-chart-move]");if(move){const id=move.dataset.chartTarget;mediaLayout.order=C.moveLayout(mediaLayout.order,id,Number(move.dataset.chartMove));saveMediaChartConfig('[data-chart-drag="'+id+'"]');return;}
    const b=e.target.closest("[data-chart-width]");if(b){const id=b.dataset.chartWidth;mediaLayout.charts[id]={...mediaLayout.charts[id],wide:!mediaLayout.charts[id]?.wide};saveMediaChartConfig('[data-chart-width="'+id+'"]');}
  });
  $("mediaCharts").addEventListener("keydown",e=>{const el=e.target.closest('g[data-chart-key]');if(el&&["Enter"," "].includes(e.key)){e.preventDefault();openChartDetail(el.dataset.chartId,el.dataset.chartKey);}});
  $("mediaCharts").addEventListener("dragstart",e=>{const handle=e.target.closest("[data-chart-drag]");if(!handle)return;chartDrag=handle.dataset.chartDrag;e.dataTransfer.setData("text/plain",chartDrag);e.dataTransfer.effectAllowed="move";});
  $("mediaCharts").addEventListener("dragover",e=>{if(chartDrag&&e.target.closest("[data-chart-card]"))e.preventDefault();});
  $("mediaCharts").addEventListener("drop",e=>{const target=e.target.closest("[data-chart-card]")?.dataset.chartCard;if(!chartDrag||!target||chartDrag===target)return;e.preventDefault();const id=chartDrag,from=mediaLayout.order.indexOf(id),to=mediaLayout.order.indexOf(target);mediaLayout.order.splice(from,1);mediaLayout.order.splice(to,0,id);chartDrag=null;saveMediaChartConfig('[data-chart-drag="'+id+'"]');});
  $("mediaCharts").addEventListener("dragend",()=>{chartDrag=null;});
  $("resetCharts").addEventListener("click",()=>{mediaLayout=C.normalizeLayout(null,mediaChartIds);saveMediaChartConfig();$("resetCharts").focus();});
  function renderOverview() {
    renderMediaCharts();
    const assets = state.assets;
    $("statTypes").textContent = assets.length;
    $("statUnits").textContent = assets.reduce((n,a) => n + Number(a.quantity),0);
    $("statPending").textContent = assets.filter(a => !String(a.patrimony || "").trim()).length;
    $("statDamaged").textContent = assets.filter(a => ["Danificado","Em manutenção"].includes(a.condition)).length;
    const purchases = purchaseProducts().filter(p => p.status !== "Comprado").sort((a,b) => ({"Alta":0,"Média":1,"Baixa":2}[a.priority] - {"Alta":0,"Média":1,"Baixa":2}[b.priority])).slice(0,4);
    $("overviewPurchases").innerHTML = purchases.length ? purchases.map(p => `<div class="mini-row"><div><strong>${escapeHTML(p.name)}</strong><small>${escapeHTML(p.priority)} prioridade · ${Number(p.quantity)} un.</small></div><span class="mini-value">${money(C.totalCents(p)/100)}</span></div>`).join("") : '<div class="empty-hint">Nenhuma compra planejada. Cadastre as necessidades no plano de compras.</div>';
    const conditions = ["Bom","Regular","Danificado","Em manutenção","Não informado"];
    const total = assets.reduce((n,a) => n + Number(a.quantity),0) || 1;
    $("conditionSummary").innerHTML = conditions.map(c => {
      const count = assets.filter(a => (a.condition || "Não informado") === c).reduce((n,a) => n + Number(a.quantity),0);
      const label={"Bom":"Bom estado","Regular":"Estado regular","Danificado":"Danificado","Em manutenção":"Em manutenção","Não informado":"Não avaliado"}[c];
      const style={"Bom":"good","Regular":"regular","Danificado":"damaged","Em manutenção":"maintenance","Não informado":"unrated"}[c];
      return `<div class="condition-line condition-${style}"><span class="condition-name">${label}</span><div class="track" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${count}"><span style="width:${Math.round(count/total*100)}%"></span></div><b>${count}</b></div>`;
    }).join("");
  }

  const patrimonyCodes=Array.from({length:100},(_,i)=>"MID-"+String(i+1).padStart(4,"0"));
  const patrimonyBase="https://suaneden.github.io/patrimonio-midia-igreja/";
  const normalizePatrimony=v=>String(v||"").trim().toUpperCase();
  const patrimonyLink=code=>patrimonyBase+"?patrimonio="+encodeURIComponent(code);
  function assignedPatrimony(code){return state.assets.find(a=>normalizePatrimony(a.patrimony)===code);}
  function validPatrimony(record){
    const code=normalizePatrimony(record.patrimony);
    if(!code)return true;
    if(Number(record.quantity)!==1){showToast("Cada patrimônio identifica uma única unidade. Use Etiquetas QR para separar uma unidade.");return false;}
    if(state.assets.some(a=>a.id!==record.id&&normalizePatrimony(a.patrimony)===code)){showToast("Número patrimonial já utilizado.");return false;}
    return true;
  }
  function labelQr(target,code){
    if(typeof window.QRCode!=="function"){target.textContent="QR Code indisponível. Recarregue com internet.";return;}
    new window.QRCode(target,{text:patrimonyLink(code),width:112,height:112,colorDark:"#111111",colorLight:"#ffffff",correctLevel:window.QRCode.CorrectLevel.M});
  }
  function exportPatrimonyCsv(){
    const quote=v=>'"'+String(v??"").replaceAll('"','""')+'"';
    const lines=[["Patrimônio","Link QR Code","Equipamento"],...patrimonyCodes.map(code=>[code,patrimonyLink(code),assignedPatrimony(code)?.name||""])];
    const blob=new Blob(["\ufeff"+lines.map(row=>row.map(quote).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});
    const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download="etiquetas-patrimoniais-MID-0001-0100.csv";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
  }
  function renderPatrimonyLabels(){
    $("patrimonyTitle").textContent="Etiquetas QR · 100 patrimônios";
    const used=patrimonyCodes.filter(code=>assignedPatrimony(code)).length;
    $("patrimonyContent").innerHTML='<p>'+used+' vinculados · '+(patrimonyCodes.length-used)+' disponíveis. Associe cada etiqueta à unidade física correta.</p><div class="patrimony-label-grid">'+patrimonyCodes.map(code=>{const a=assignedPatrimony(code);return '<button type="button" class="patrimony-label-button" data-patrimony-code="'+code+'"><strong>'+code+'</strong><span>'+escapeHTML(a?a.name:"Disponível")+'</span></button>';}).join("")+'</div>';
    $("patrimonyActions").innerHTML='<button type="button" class="secondary-button" id="exportPatrimonyCsv">Exportar 100 links (CSV)</button><button type="button" class="primary-button" id="printPatrimonyLabels">Imprimir etiquetas</button>';
  }
  function showPatrimony(code,lookupOnly=false){
    if(!patrimonyCodes.includes(code))return;
    const a=assignedPatrimony(code);
    $("patrimonyTitle").textContent=code;
    const available=state.assets.filter(x=>!String(x.patrimony||"").trim()&&Number(x.quantity)>0);
    $("patrimonyContent").innerHTML='<div class="patrimony-qr-label"><div class="patrimony-qr" id="singlePatrimonyQr"></div><strong>'+code+'</strong><small>DEPARTAMENTO DE MÍDIA</small></div><a class="folder-item-link" href="'+escapeHTML(patrimonyLink(code))+'">Link permanente</a>'+(a?'<div class="patrimony-info">'+photoMarkup(a)+'<h3>'+escapeHTML(a.name)+'</h3><p>'+escapeHTML(a.category)+' · '+escapeHTML(a.condition||"Não informado")+'</p><p>'+escapeHTML(a.notes||"")+'</p></div>':lookupOnly?'<p>Etiqueta disponível, ainda não associada.</p>':'<p>Etiqueta disponível, ainda não associada.</p><label>Associar a uma unidade<select id="patrimonyAssetSelect"><option value="">Escolher equipamento</option>'+available.map(x=>'<option value="'+escapeHTML(x.id)+'">'+escapeHTML(x.name)+' ('+Number(x.quantity)+' disponíveis)</option>').join("")+'</select></label>');
    $("patrimonyActions").innerHTML='<button type="button" class="secondary-button" id="backPatrimonyLabels">Ver todas</button>'+(a?'<button type="button" class="primary-button" data-edit-patrimony="'+escapeHTML(a.id)+'">Editar equipamento</button>':lookupOnly?'':'<button type="button" class="primary-button" data-assign-patrimony="'+code+'">Vincular etiqueta</button>');
    if(typeof window.QRCode==="function")labelQr($("singlePatrimonyQr"),code);else window.addEventListener("load",()=>{const target=$("singlePatrimonyQr");if(target&&$("patrimonyTitle").textContent===code)labelQr(target,code);},{once:true});
    openModal("patrimonyModal");
  }
  function openPatrimonyFromUrl(){
    const code=normalizePatrimony(new URLSearchParams(location.search).get("patrimonio"));
    if(patrimonyCodes.includes(code))showPatrimony(code);
  }
  function assignPatrimony(code,id){
    if(!cloudReady){showToast("Conecte à planilha antes de vincular etiquetas.");return;}
    const a=state.assets.find(x=>x.id===id);
    if(!a||a.patrimony||assignedPatrimony(code)||!patrimonyCodes.includes(code))return;
    if(!confirm("Vincular "+code+" permanentemente a uma unidade de "+a.name+"?"))return;
    if(Number(a.quantity)>1){
      a.quantity=Number(a.quantity)-1;
      state.assets.push({...a,id:uid(),quantity:1,patrimony:code});
    }else a.patrimony=code;
    saveState();render();showPatrimony(code);
  }
  function printPatrimonyLabels(){
    if(typeof window.QRCode!=="function"){showToast("Biblioteca QR indisponível.");return;}
    const old=$("patrimonyPrintSheet");if(old)old.remove();
    const sheet=document.createElement("div");sheet.id="patrimonyPrintSheet";
    for(const code of patrimonyCodes){
      const label=document.createElement("div");label.className="print-patrimony-label";
      const qr=document.createElement("div");label.append(qr);
      const info=document.createElement("div");info.innerHTML="<small>ASSEMBLEIA DE DEUS<br>DEPARTAMENTO DE MÍDIA</small><strong>"+code+"</strong>";label.append(info);sheet.append(label);labelQr(qr,code);
    }
    document.body.append(sheet);window.print();sheet.remove();
  }
  $("openPatrimonyLabels").addEventListener("click",()=>{renderPatrimonyLabels();openModal("patrimonyModal");});
  $("patrimonyModal").addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.patrimonyCode)showPatrimony(b.dataset.patrimonyCode);
    if(b.dataset.assignPatrimony)assignPatrimony(b.dataset.assignPatrimony,$("patrimonyAssetSelect").value);
    if(b.dataset.editPatrimony){closeModal("patrimonyModal");editAsset(b.dataset.editPatrimony);}
    if(b.id==="backPatrimonyLabels")renderPatrimonyLabels();
    if(b.id==="exportPatrimonyCsv")exportPatrimonyCsv();
    if(b.id==="printPatrimonyLabels")printPatrimonyLabels();
  });

  let scannerStream=null,scannerGeneration=0,scannerMode="lookup",scannerFrame=0,scannerPhotoBusy=false;

  function stopScanner(){scannerGeneration++;cancelAnimationFrame(scannerFrame);if(scannerStream)scannerStream.getTracks().forEach(t=>t.stop());scannerStream=null;$("scannerVideo").srcObject=null;scannerPhotoBusy=false;$("scannerPhoto").disabled=false;$("scannerPhotoInput").value="";}
  function openScannerDialog(){openModal("scannerModal");}
  function decodeQrPixels(source,width,height,maxEdge=1920){
    if(typeof window.jsQR!=="function"||!width||!height)return "";
    const canvas=$("scannerCanvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
    if(!ctx)return "";
    const scale=Math.min(1,maxEdge/Math.max(width,height));
    canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const data=ctx.getImageData(0,0,canvas.width,canvas.height);
    return window.jsQR(data.data,data.width,data.height,{inversionAttempts:"attemptBoth"})?.data||"";
  }
  async function readQrPhoto(file){
    if(!file||scannerPhotoBusy)return;
    if(file.size>20*1024*1024){$("scannerStatus").textContent="Imagem muito grande. Escolha uma foto de até 20 MB.";$("scannerPhotoInput").value="";return;}
    const generation=scannerGeneration;scannerPhotoBusy=true;$("scannerPhoto").disabled=true;
    const objectUrl=URL.createObjectURL(file);
    try{
      $("scannerStatus").textContent="Lendo QR Code da imagem…";
      const image=new Image();
      await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=objectUrl;});
      if(generation!==scannerGeneration)return;
      let raw=decodeQrPixels(image,image.naturalWidth,image.naturalHeight,2400);
      if(!parseScannedPatrimony(raw)&&"BarcodeDetector" in window){try{const detector=new window.BarcodeDetector({formats:["qr_code"]});const hits=await Promise.race([detector.detect(image),new Promise(resolve=>setTimeout(()=>resolve([]),700))]);raw=window.PatrimonyQr.selectQr(hits.map(x=>x.rawValue),()=>raw,parseScannedPatrimony);}catch(_){}}
      if(generation!==scannerGeneration)return;
      if(raw)acceptScannedPatrimony(raw);else $("scannerStatus").textContent="Nenhum QR reconhecido na imagem. Tente uma foto nítida ou digite o código.";
    }catch(_){if(generation===scannerGeneration)$("scannerStatus").textContent="Não foi possível ler a imagem. Use uma foto JPEG/PNG ou digite o código.";}
    finally{URL.revokeObjectURL(objectUrl);if(generation===scannerGeneration){scannerPhotoBusy=false;$("scannerPhoto").disabled=false;$("scannerPhotoInput").value="";}}
  }
  function parseScannedPatrimony(raw){return window.PatrimonyQr.parsePatrimony(raw,patrimonyBase);}
  let scanQueue=[],scanPosition=0,scanUsed=new Set(),scanPaused=false;
  function queueLabel(){const a=state.assets.find(x=>x.id===scanQueue[scanPosition]);return "Item "+(scanPosition+1)+" de "+scanQueue.length+" — "+(a?.name||"Item removido");}
  let qrSaving=false, pendingQr=null;
  async function commitQr(){
    if(qrSaving||!pendingQr)return;
    qrSaving=true;
    const op=pendingQr;
    $("scannerStatus").textContent="Gravando "+op.code+" na planilha…";
    $("scannerNext").hidden=true;
    try{
      const response=await requestCloudState(op);
      if(!response?.ok)throw new Error(response?.error||"Resposta inválida.");
      if(!Array.isArray(response.state?.assets)||!Array.isArray(response.state?.purchases))throw new Error("Resposta sem confirmação dos dados.");
      state=response.state;cloudReady=true;pendingQr=null;
      try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch(_){}
      scanUsed.add(op.code);selectedAssets.delete(op.id);render();scanPosition++;
      syncIndicator();
      if($("scannerModal").classList.contains("hidden")){showToast(op.code+" salvo na planilha.");return;}
      if(scanPosition>=scanQueue.length){closeModal("scannerModal");showToast("Vinculação concluída: "+scanPosition+" etiquetas confirmadas.");return;}
      scanPaused=true;$("scannerTitle").textContent=queueLabel();$("scannerStatus").textContent=op.code+" salvo na planilha. Retire a etiqueta anterior e clique em Continuar.";$("scannerNext").hidden=false;$("scannerManual").value="";
    }catch(error){
      scanPaused=true;$("scannerStatus").textContent="Não foi possível confirmar a gravação: "+error.message+". Clique em Reconectar para verificar/repetir a mesma operação.";
    }finally{qrSaving=false;}
  }
  function transferScanned(code){
    if(!syncInitialized){$("scannerStatus").textContent="Aguarde o armazenamento local.";return false;}
    const id=scanQueue[scanPosition],target=state.assets.find(x=>x.id===id),owner=assignedPatrimony(code);
    if(!target){$("scannerStatus").textContent="Item não encontrado. Cancele e selecione novamente.";return false;}
    if(scanUsed.has(code)){$("scannerStatus").textContent="Esta etiqueta já foi lida nesta sequência. Use outra.";return false;}
    if(owner&&owner.id!==id&&!confirm(code+" pertence a "+owner.name+". Transferir para "+target.name+"? O equipamento anterior ficará sem esse código.")){scanPaused=true;$("scannerStatus").textContent="Transferência cancelada."; $("scannerNext").hidden=false;return false;}
    if(target.patrimony&&normalizePatrimony(target.patrimony)!==code&&!confirm(target.name+" já possui "+target.patrimony+". Substituir por "+code+"?")){scanPaused=true;$("scannerStatus").textContent="Substituição cancelada."; $("scannerNext").hidden=false;return false;}
    scanPaused=true;
    if(owner&&owner.id!==id)owner.patrimony="";
    if(Number(target.quantity)>1){target.quantity--;state.assets.push({...target,id:uid(),quantity:1,patrimony:code});}else target.patrimony=code;
    scanUsed.add(code);selectedAssets.delete(id);saveState();render();scanPosition++;
    if(scanPosition>=scanQueue.length){closeModal("scannerModal");showToast("Vinculação enfileirada; aguarde a confirmação da planilha.");return true;}
    $("scannerTitle").textContent=queueLabel();$("scannerStatus").textContent=code+" vinculado localmente. Retire a etiqueta anterior e clique em Continuar.";$("scannerNext").hidden=false;$("scannerManual").value="";return false;
  }
  $("scannerNext").addEventListener("click",()=>{scanPaused=false;$("scannerNext").hidden=true;$("scannerStatus").textContent=queueLabel()+" — escaneie a próxima etiqueta.";});
  function acceptScannedPatrimony(raw){
    if((scanPaused||qrSaving||pendingQr)&&scannerMode==="queue")return false;
    const code=parseScannedPatrimony(raw);
    if(!code){$("scannerStatus").textContent="QR inválido. Use uma etiqueta MID-0001 a MID-0100 deste sistema.";return false;}
    if(scannerMode!=="form"&&!cloudReady&&!syncBase){$("scannerStatus").textContent="Reconectando à planilha…";loadFromCloud().then(ok=>{if(!$("scannerModal").classList.contains("hidden"))$("scannerStatus").textContent=ok?"Conectado. Escaneie novamente ou confirme o código.":("Falha de conexão: "+cloudError+" — tente Reconectar.");});return false;}
    if(scannerMode==="queue")return transferScanned(code);
    const a=assignedPatrimony(code);
    if(scannerMode==="form"){
      const id=$("assetId").value;
      if(a&&a.id!==id){$("scannerStatus").textContent="Etiqueta já vinculada a "+a.name+". Escolha outra.";return false;}
      const old=state.assets.find(x=>x.id===id);
      if(old&&patrimonyCodes.includes(normalizePatrimony(old.patrimony))&&normalizePatrimony(old.patrimony)!==code){$("scannerStatus").textContent="Este equipamento já possui patrimônio permanente.";return false;}
      if(Number($("assetQuantity").value)!==1){$("scannerStatus").textContent="Selecione uma única unidade. Para separar itens agrupados, use Escanear patrimônio no inventário e vincule a etiqueta disponível.";return false;}
      $("assetPatrimony").value=code;
      $("assetModal").querySelector(".optional-fields").open=true;
      closeModal("scannerModal");showToast(code+" preenchido automaticamente. Salve o equipamento para vincular.");return true;
    }
    closeModal("scannerModal");showPatrimony(code,true);return true;
  }
  async function startScanner(mode){
    stopScanner();const generation=scannerGeneration;scannerMode=mode;
    scanPaused=false;$("scannerNext").hidden=true;
    $("scannerTitle").textContent=mode==="queue"?queueLabel():mode==="form"?"Escanear para vincular":"Escanear patrimônio";
    $("scannerManual").value="";$("scannerStatus").textContent="Permita o acesso à câmera. Você também pode digitar o código.";
    openScannerDialog();
    if(!navigator.mediaDevices?.getUserMedia){$("scannerStatus").textContent="Câmera indisponível neste navegador. Digite o código ou cole o link.";return;}
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}},audio:false});
      if(generation!==scannerGeneration){stream.getTracks().forEach(t=>t.stop());return;}
      scannerStream=stream;const video=$("scannerVideo");video.srcObject=stream;await video.play();
      if(generation!==scannerGeneration)return;
      let detector=null;try{if("BarcodeDetector" in window)detector=new window.BarcodeDetector({formats:["qr_code"]});}catch(_){}
      let last=0;
      $("scannerStatus").textContent="Posicione o QR Code dentro da câmera. Se necessário, aproxime a etiqueta ou use uma foto.";
      async function frame(now){
        if(generation!==scannerGeneration)return;
        const manual=$("scannerManual");
        const queueBlocked=scannerMode==="queue"&&(scanPaused||qrSaving||pendingQr);
        if(!scannerPhotoBusy&&!queueBlocked&&video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0&&now-last>250&&!(document.activeElement===manual&&manual.value.trim())){
          last=now;let hits=[];
          if(detector){let timer;try{const result=await Promise.race([detector.detect(video),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),450);})]);if(result===null)detector=null;else hits=result.map(x=>x.rawValue);}catch(_){detector=null;}finally{clearTimeout(timer);}}
          if(generation!==scannerGeneration)return;
          if(!scannerPhotoBusy){
            const raw=window.PatrimonyQr.selectQr(hits,()=>{try{return decodeQrPixels(video,video.videoWidth,video.videoHeight);}catch(_){return "";}},parseScannedPatrimony);
            if(raw&&acceptScannedPatrimony(raw))return;
            if(!detector&&typeof window.jsQR!=="function")$("scannerStatus").textContent="Leitor indisponível. Verifique a conexão ou digite o código.";
          }
        }
        if(generation===scannerGeneration)scannerFrame=requestAnimationFrame(frame);
      }
      scannerFrame=requestAnimationFrame(frame);
    }catch(_){if(generation===scannerGeneration){stopScanner();$("scannerStatus").textContent="Não foi possível abrir a câmera. Confira a permissão ou digite o código.";}}
  }
  $("scanPatrimony").addEventListener("click",()=>{if(pendingQr){openScannerDialog();commitQr();return;}scanQueue=[...selectedAssets].filter(id=>state.assets.some(a=>a.id===id));scanPosition=0;scanUsed=new Set();startScanner(scanQueue.length?"queue":"lookup");});
  $("scanAssetPatrimony").addEventListener("click",()=>startScanner("form"));
  $("scannerReconnect").addEventListener("click",async()=>{if(pendingQr){await commitQr();return;}cloudRetryCount=0;$("scannerStatus").textContent="Reconectando…";const ok=await loadFromCloud();$("scannerStatus").textContent=ok?"Conectado. Escaneie ou confirme o código.":"Falha: "+cloudError;});
  $("scannerPhoto").addEventListener("click",()=>$("scannerPhotoInput").click());
  $("scannerPhotoInput").addEventListener("change",e=>readQrPhoto(e.target.files[0]));
  $("scannerSubmit").addEventListener("click",()=>acceptScannedPatrimony($("scannerManual").value));
  $("scannerManual").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();acceptScannedPatrimony(e.target.value);}});
  window.addEventListener("pagehide",stopScanner);
  function render() { renderInventory(); renderPurchases(); renderOverview(); $("footerYear").textContent = new Date().getFullYear(); }
  function openModal(id){window.SuanUI.open(id);}
  function closeModal(id){if(id==="scannerModal")stopScanner();window.SuanUI.close(id);}
  function editAsset(id) {
    const a = state.assets.find(x => x.id === id);
    if (!a) return;
    $("assetModalTitle").textContent = "Editar equipamento";
    $("assetId").value = a.id; parentOptions("asset",a.id,a.parentId); $("assetName").value = a.name; $("assetCategory").value = a.category;
    pendingPhoto="";photoUploadId="";$("photoUploadStatus").textContent="";$("assetPhotoUrl").value = a.photoUrl || ""; updatePhotoPreview(); $("assetQuantity").value = a.quantity; $("assetPatrimony").value = a.patrimony || ""; $("assetUrl").value = a.url || "";
    $("assetCondition").value = a.condition || "Não informado"; $("assetNotes").value = a.notes || "";
    $("assetModal").querySelector(".optional-fields").open = Boolean(a.patrimony || a.url || a.notes || a.photoUrl);
    openModal("assetModal");
  }
  function editPurchase(id) {
    const p = state.purchases.find(x => x.id === id);
    if (!p) return;
    if(isPurchaseFolder(p)){openFolder("purchase",p.id);return;}
    $("purchaseModalTitle").textContent = "Editar compra";
    $("purchaseId").value = p.id; parentOptions("purchase",p.id,p.parentId); $("purchaseName").value = p.name; $("purchasePriority").value = p.priority;
    $("purchaseQuantity").value = p.quantity; $("purchaseValue").value = p.value;
    $("purchaseStatus").value = p.status; $("purchaseUrl").value = p.url || ""; $("purchaseNotes").value = p.notes || "";
    $("purchaseModal").querySelector(".optional-fields").open = Boolean(p.url || p.notes);
    updatePurchaseLiveTotal();
    openModal("purchaseModal");
  }
  async function uploadEquipmentPhoto(original){
    if(!cloudReady||unsynced||savingCloud||qrSaving||pendingQr||photoReading){showToast("Sincronize as alterações antes de enviar a foto.");return;}
    const button=$("assetForm").querySelector("button[type=submit]");button.disabled=true;savingCloud=true;const status=$("photoUploadStatus"),operation=photoUploadId;
    try{
      status.textContent="Enviando foto ao Google Drive…";
      await fetch(API_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify({action:"uploadPhoto",id:original.id,old:original.photoUrl||"",operation,image:pendingPhoto})});
      // The cross-origin POST response is opaque. Confirm the exact operation via JSONP.
      let result=null;
      for(let i=0;i<8;i++){result=await requestCloudState({action:"photoStatus",id:original.id,operation});if(result?.ok&&result.done)break;if(result?.error)throw Error(result.error);await new Promise(r=>setTimeout(r,1200));}
      if(!result?.done||!Array.isArray(result.state?.assets))throw Error("Envio não confirmado. Tente salvar novamente.");
      state=result.state;pendingPhoto="";photoUploadId="";try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch(_){}render();closeModal("assetModal");showToast("Foto salva no Google Drive.");
    }catch(e){status.textContent="Falha no envio: "+e.message;showToast(e.message);}finally{savingCloud=false;button.disabled=false;}
  }
  async function saveEquipmentPhoto(record,original){
    if(!cloudReady||unsynced||savingCloud||qrSaving||pendingQr){showToast("Sincronize as alterações pendentes antes de salvar a foto.");return;}
    const button=$("assetForm").querySelector("button[type=submit]");button.disabled=true;savingCloud=true;
    try{const response=await requestCloudState({action:"setPhoto",id:record.id,photo:record.photoUrl,old:original.photoUrl||""});if(!response?.ok||!Array.isArray(response.state?.assets))throw new Error(response?.error||"Resposta inválida.");state=response.state;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}catch(_){}render();closeModal("assetModal");showToast("Foto salva na planilha.");}catch(error){showToast("Não foi possível salvar a foto: "+error.message);}finally{savingCloud=false;button.disabled=false;}
  }
  function resetAssetForm() { pendingPhoto="";photoUploadId="";$("photoUploadStatus").textContent="";$("assetForm").reset(); updatePhotoPreview(); $("assetId").value = ""; parentOptions("asset",""); $("assetQuantity").value = 1; $("assetModalTitle").textContent = "Adicionar equipamento"; $("assetModal").querySelector(".optional-fields").open = false; }
  function resetPurchaseForm() { $("purchaseForm").reset(); $("purchaseId").value = ""; parentOptions("purchase",""); $("purchaseQuantity").value = 1; $("purchasePriority").value = "Média"; $("purchaseStatus").value = "Pendente"; $("purchaseModalTitle").textContent = "Adicionar compra"; $("purchaseModal").querySelector(".optional-fields").open = false; updatePurchaseLiveTotal(); }


  function formatInventoryForWhatsApp() {
    const assets = hierarchyOrder(state.assets,state.assets);
    const units = assets.reduce((sum, asset) => sum + Math.max(0, Number(asset.quantity) || 0), 0);
    const lines = [
      "*📦 INVENTÁRIO DA MÍDIA*",
      "*" + assets.length + " tipos de equipamentos · " + units + " unidades*",
      "━━━━━━━━━━━━━━━━━━━━"
    ];
    if (!assets.length) lines.push("Nenhum equipamento cadastrado.");
    let assetNumber=0;
    assets.forEach((asset) => {
      lines.push("", "*" + (parentOf(state.assets,asset)?"↳ Subitem: ":(++assetNumber)+". ") + (asset.name || "Equipamento sem nome") + "*");
      if (asset.category) lines.push("• Categoria: " + asset.category);
      lines.push("• Quantidade: " + (Number(asset.quantity) || 0));
      if (asset.patrimony) lines.push("• Patrimônio: " + asset.patrimony);
      lines.push("• Conservação: " + (asset.condition || "Não informado"));
      if (asset.notes) lines.push("• Observações: " + asset.notes);
      if (asset.url) lines.push("• Referência: " + asset.url);
    });
    return lines.join("\n");
  }

  function formatPurchasesForWhatsApp() {
    const purchases = hierarchyOrder([...state.purchases].sort((a, b) =>
      ({"Alta":0,"Média":1,"Baixa":2}[a.priority] ?? 3) -
      ({"Alta":0,"Média":1,"Baixa":2}[b.priority] ?? 3)
    ),state.purchases);
    const total = C.sumCents(purchases.filter(p=>!isPurchaseFolder(p)))/100;
    const lines = [
      "*🛒 PLANO DE COMPRAS DA MÍDIA*",
      "*" + purchases.filter(p=>!isPurchaseFolder(p)).length + " itens · Investimento previsto: " + money(total) + "*",
      "━━━━━━━━━━━━━━━━━━━━"
    ];
    if (!purchases.length) lines.push("Nenhuma compra cadastrada.");
    let purchaseNumber=0;
    purchases.forEach((item) => {
      if(isPurchaseFolder(item)){lines.push("", "*📁 "+item.name+"*");return;}
      const quantity = Math.max(0, Number(item.quantity) || 0);
      const unit = Math.max(0, Number(item.value) || 0);
      lines.push("", "*" + (parentOf(state.purchases,item)?"↳ Subitem: ":(++purchaseNumber)+". ") + (item.name || "Item sem nome") + "*");
      lines.push("• Prioridade: " + (item.priority || "Média"));
      lines.push("• Quantidade: " + quantity);
      lines.push("• Valor unitário: " + money(unit));
      lines.push("• Total: " + money(quantity * unit));
      lines.push("• Situação: " + (item.status || "Pendente"));
      if (item.notes) lines.push("• Observações: " + item.notes);
      if (item.url) lines.push("• Produto: " + item.url);
    });
    return lines.join("\n");
  }

  function formatAllListsForWhatsApp() {
    const now = new Date().toLocaleString("pt-BR", {dateStyle:"short",timeStyle:"short"});
    return [
      "*PATRIMÔNIO DA MÍDIA*",
      "*Relatório para compartilhamento*",
      "Atualizado em: " + now,
      "",
      formatInventoryForWhatsApp(),
      "",
      formatPurchasesForWhatsApp(),
      "",
      "_Informações organizadas pelo sistema Patrimônio da Mídia._"
    ].join("\n");
  }

  async function copyShareText(text, successMessage) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const field = document.createElement("textarea");
        field.value = text;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("A cópia não foi autorizada pelo navegador.");
      }
      showToast(successMessage);
    } catch (error) {
      showToast("Não foi possível copiar. Verifique a permissão da área de transferência.");
    }
  }

  function buildShareUrl() {
    const activeView = document.querySelector(".view.active");
    const view = activeView ? activeView.id.replace("view-", "") : "overview";
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    if (view !== "overview") url.searchParams.set("view", view);
    return url.toString();
  }

  function openShareModal() {
    const url = buildShareUrl();
    $("shareLinkInput").value = url;
    $("shareQrCode").innerHTML = "";
    $("shareQrCode").classList.remove("qr-unavailable");
    if (window.QRCode) {
      new QRCode($("shareQrCode"), {
        text: url,
        width: 196,
        height: 196,
        colorDark: "#004561",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M
      });
    } else {
      $("shareQrCode").textContent = "QR Code indisponível. Atualize a página e tente novamente.";
      $("shareQrCode").classList.add("qr-unavailable");
    }
    openModal("shareModal");
  }

  $("shareButton").addEventListener("click", openShareModal);
  $("mobileSettings").addEventListener("click", () => openModal("utilitiesModal"));
  $("utilitiesModal").addEventListener("click", event => {
    const actionButton = event.target.closest("[data-utility-action]");
    if (!actionButton) return;
    const action = actionButton.dataset.utilityAction;
    closeModal("utilitiesModal");
    const target = $(action);
    if (target) target.click();
  });
  $("mobileMenu").addEventListener("click", () => openModal("utilitiesModal"));
  document.addEventListener("click", event => {
    const sidebar = $("sidebar");
    if (sidebar.classList.contains("open") &&
        !sidebar.contains(event.target) &&
        !$("mobileMenu").contains(event.target)) {
      sidebar.classList.remove("open");
    }
  });

  $("copyInventoryPageButton").addEventListener("click", () =>
    copyShareText(formatInventoryForWhatsApp(), "Inventário copiado e pronto para colar no WhatsApp.")
  );
  $("copyPurchasesPageButton").addEventListener("click", () =>
    copyShareText(formatPurchasesForWhatsApp(), "Plano de compras copiado e pronto para colar no WhatsApp.")
  );
  $("copyShareLinkButton").addEventListener("click", () =>
    copyShareText($("shareLinkInput").value, "Link do sistema copiado.")
  );

  $("appVersion").textContent = "v" + APP_VERSION;
  $("addAssetButton").addEventListener("click",() => { resetAssetForm(); if(currentFolder("asset"))$("assetParent").value=activeFolder.asset; openModal("assetModal"); });
  $("addPurchaseButton").addEventListener("click",() => { resetPurchaseForm(); if(currentFolder("purchase"))$("purchaseParent").value=activeFolder.purchase; openModal("purchaseModal"); });
  document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click",() => closeModal(b.dataset.close)));
  document.addEventListener("keydown", event => {
    if(event.key!=="Escape"||event.defaultPrevented)return;
    const modal=window.SuanUI.top();if(modal){event.preventDefault();closeModal(modal.id);}else if($("sidebar").classList.contains("open")){$("sidebar").classList.remove("open");$("mobileMenu").focus();}
  });
  document.querySelectorAll(".modal-backdrop").forEach(backdrop => backdrop.addEventListener("click",e => { if (e.target === backdrop) closeModal(backdrop.id); }));
  $("assetForm").addEventListener("submit",e => {
    e.preventDefault();
    const id = $("assetId").value;
    const record = {id:id || uid(),name:$("assetName").value.trim(),category:$("assetCategory").value,quantity:Math.max(1,Number($("assetQuantity").value)),patrimony:$("assetPatrimony").value.trim(),url:safeUrl($("assetUrl").value),condition:$("assetCondition").value,notes:$("assetNotes").value.trim(),photoUrl:safeUrl($("assetPhotoUrl").value),parentId:$("assetParent").value};
    if (!record.name || !record.category || !Number.isInteger(record.quantity) || record.quantity < 1) return;
    if($("assetPhotoUrl").value.trim()&&!record.photoUrl){showToast("Insira uma URL válida para a foto.");return;}
    const original=state.assets.find(a=>a.id===id);
    if(original&&patrimonyCodes.includes(normalizePatrimony(original.patrimony))&&normalizePatrimony(record.patrimony)!==normalizePatrimony(original.patrimony)){showToast("O número patrimonial permanente não pode ser alterado.");return;}
    record.patrimony=parseScannedPatrimony(record.patrimony)||normalizePatrimony(record.patrimony);if(!validPatrimony(record))return;
    if(!syncInitialized||!syncBase){showToast("Aguarde o carregamento inicial antes de salvar.");return;}
    if(pendingPhoto){if(!syncInitialized){showToast("Aguarde o armazenamento local.");return;}const image=pendingPhoto,operation=photoUploadId||uid();record.photoUrl=original?.photoUrl||"";if(id)state.assets=state.assets.map(a=>a.id===id?record:a);else state.assets.push(record);saveState();appendOperation({type:"photo",id:record.id,old:record.photoUrl,operation,image});pendingPhoto="";photoUploadId="";render();closeModal("assetModal");showToast("Foto enfileirada para envio ao Drive.");return;}
    if(original&&String(record.photoUrl||"")!==String(original.photoUrl||"")){if(syncQueue.some(op=>op.type==="photo"&&op.id===id)){showToast("Aguarde o envio da foto anterior antes de trocar ou remover.");return;}}
    if (id) state.assets = state.assets.map(a => a.id === id ? record : a); else state.assets.push(record);
    saveState(); render(); closeModal("assetModal"); showToast(id ? "Atualização enfileirada. Aguarde a sincronização." : "Cadastro enfileirado. Aguarde a sincronização.");
  });
  const updatePurchaseLiveTotal = () => {
    const quantity = Math.max(0, Number($("purchaseQuantity").value) || 0);
    const unitValue = Math.max(0, Number($("purchaseValue").value) || 0);
    try{$("purchaseLiveTotal").textContent=money(C.totalCents({quantity,value:unitValue})/100);}catch(_){$("purchaseLiveTotal").textContent="—";}
  };
  ["purchaseQuantity", "purchaseValue"].forEach(id => $(id).addEventListener("input", updatePurchaseLiveTotal));
  $("purchaseForm").addEventListener("submit",e => {
    e.preventDefault();
    const id = $("purchaseId").value;
    const record = {id:id || uid(),name:$("purchaseName").value.trim(),priority:$("purchasePriority").value,quantity:Math.max(1,Number($("purchaseQuantity").value)),value:Math.max(0,Number($("purchaseValue").value)),status:$("purchaseStatus").value,url:safeUrl($("purchaseUrl").value),notes:$("purchaseNotes").value.trim(),parentId:$("purchaseParent").value};
    if(!record.name)return;
    try{record.quantity=C.quantity($("purchaseQuantity").value);record.value=C.cents($("purchaseValue").value)/100;C.totalCents(record);}catch(error){showToast(error.message);return;}
    if (id) state.purchases = state.purchases.map(p => p.id === id ? record : p); else state.purchases.push(record);
    saveState(); render(); closeModal("purchaseModal"); showToast(id ? "Atualização enfileirada. Aguarde a sincronização." : "Compra enfileirada. Aguarde a sincronização.");
  });
  function savePatrimonyField(input, notify = false) {
    const asset = state.assets.find(a => a.id === input.dataset.id);
    if (!asset) return;
    const value = input.value.trim();
    if (asset.patrimony === value) return;
    asset.patrimony = value;
    saveState();
    renderOverview();
    if (notify) showToast("Número patrimonial salvo.");
  }
  // O número patrimonial é editado diretamente na célula, sem abrir o formulário do lápis.
  $("inventoryBody").addEventListener("input",e => {
    const input = e.target.closest('[data-asset-field="patrimony"]');
    if (input) savePatrimonyField(input);
  });
  $("inventoryBody").addEventListener("change",e => {
    const input = e.target.closest("[data-patrimony]");
    if (input) {
      savePatrimonyField(input, true);
      input.value = input.value.trim();
    }
  });
  $("inventoryBody").addEventListener("keydown",e => {
    const input = e.target.closest("[data-patrimony]");
    if (input && e.key === "Enter") {
      e.preventDefault();
      input.blur();
    }
  });
  function updateInlineField(kind, input) {
    const id = input.dataset.id;
    const field = input.dataset[kind + "Field"];
    const list = kind === "asset" ? state.assets : state.purchases;
    const record = list.find(item => item.id === id);
    if (!record || !field) return;
    let value = input.value;
    if (field === "url") {
      value = safeUrl(value);
      if (input.value.trim() && !value) {
        input.setCustomValidity("Insira um link começando com https:// ou http://");
        input.reportValidity();
        return;
      }
      input.setCustomValidity("");
    } else if (field === "quantity") {
      try{value=C.quantity(value);input.value=value;}catch(error){input.value=record[field];showToast(error.message);return;}
    } else if (field === "value") {
      try{value=C.cents(value)/100;input.value=value;}catch(error){input.value=record[field];showToast(error.message);return;}
    } else {
      value = String(value).trim();
    }
    if (field === "name" && !value) { input.value = record.name; return; }
    if(kind==="asset"&&(field==="patrimony"||field==="quantity")){
      if(field==="patrimony")value=normalizePatrimony(value);
      if(field==="patrimony"&&patrimonyCodes.includes(normalizePatrimony(record.patrimony))&&value!==normalizePatrimony(record.patrimony)){input.value=record[field];showToast("Número patrimonial permanente.");return;}
      if(!validPatrimony({...record,[field]:value})){input.value=record[field];return;}
    }
    if (record[field] === value) return;
    if(kind==="purchase"&&(field==="quantity"||field==="value")){try{C.totalCents({...record,[field]:value});}catch(error){input.value=record[field];showToast(error.message);return;}}
    record[field] = value;
    saveState();
    if (kind === "asset") renderOverview();
    else {
      const row = input.closest("tr");
      const totalCell = row && row.querySelector("[data-purchase-total]");
      if (totalCell) totalCell.textContent = money(C.totalCents(record)/100);
      const urlLink = row && row.querySelector(".open-link");
      if (urlLink && field === "url") {
        urlLink.href = value || "#";
        urlLink.classList.toggle("is-disabled", !value);
        urlLink.setAttribute("aria-disabled", value ? "false" : "true");
      }
      renderOverview();
      const total = C.sumCents(purchaseProducts())/100;
      $("purchaseTotal").textContent = money(total);
      $("highPriorityCount").textContent = purchaseProducts().filter(p => p.status !== "Comprado").length;
      $("purchasedCount").textContent = purchaseProducts().filter(p => p.status === "Comprado").length;
    }
    if (field === "url") {
      const row = input.closest("tr");
      const link = row && row.querySelector(".open-link");
      if (link) {
        link.href = value || "#";
        link.classList.toggle("is-disabled", !value);
        link.setAttribute("aria-disabled", value ? "false" : "true");
      }
    }
    const summary=input.closest("tr")?.querySelector(".mobile-card-toggle > span:first-child"); if(summary){summary.firstChild.textContent=record.name; const small=summary.querySelector("small"); if(small)small.textContent=kind==="asset"?record.quantity+" un. · "+record.condition:money(C.totalCents(record)/100)+" · "+record.priority;}
    showToast("Alteração salva.");
  }
  $("inventoryBody").addEventListener("change",e => {
    const input = e.target.closest("[data-asset-field]");
    if (input) updateInlineField("asset", input);
  });
  $("purchasesBody").addEventListener("change",e => {
    const input = e.target.closest("[data-purchase-field]");
    if (input) { updateInlineField("purchase", input); renderPurchases(); }
  });
  $("purchaseKanban").addEventListener("change", e => {
    const select = e.target.closest("[data-kanban-status]");
    if (!select) return;
    const purchase = state.purchases.find(item => item.id === select.dataset.kanbanStatus);
    if (!purchase) return;
    purchase.status = select.value;
    saveState();
    render();
    showToast("Situação atualizada localmente; confirmação da planilha pendente.");
  });
  $("purchaseKanban").addEventListener("click", e => {
    const edit = e.target.closest("[data-edit-purchase]");
    if (edit) editPurchase(edit.dataset.editPurchase);
  });

  let pointerDrag = null;
  function moveKanbanPurchase(id, destination, targetId) {
    const purchase = state.purchases.find(item => item.id === id);
    if (!purchase) return;
    const movedAcross = purchase.status !== destination;
    purchase.status = destination;
    let order = [];
    try { order = JSON.parse(localStorage.getItem(PURCHASE_ORDER_KEY) || "[]"); } catch (error) { order = []; }
    order = order.filter(itemId => itemId !== id);
    const destinationIds = order.filter(itemId => itemId !== id && state.purchases.some(item => item.id === itemId && item.status === destination));
    state.purchases.filter(item => item.status === destination && item.id !== id).forEach(item => { if (!destinationIds.includes(item.id)) destinationIds.push(item.id); });
    const targetIndex = targetId ? destinationIds.indexOf(targetId) : -1;
    if (targetIndex >= 0) destinationIds.splice(targetIndex, 0, id);
    else destinationIds.push(id);
    const others = state.purchases.map(item => item.id).filter(itemId => !destinationIds.includes(itemId) && itemId !== id);
    try { localStorage.setItem(PURCHASE_ORDER_KEY, JSON.stringify([...others, ...destinationIds])); } catch (error) {}
    if (movedAcross) saveState();
    renderPurchases();
    showToast(movedAcross ? "Compra movida localmente; confirmação da planilha pendente." : "Ordem dos cartões atualizada.");
  }
  $("purchaseKanban").addEventListener("pointerdown", e => {
    const handle = e.target.closest(".kanban-drag-handle");
    const card = e.target.closest("[data-kanban-card]");
    if (!handle || !card || e.button > 0 || e.pointerType !== "touch") return;
    pointerDrag = {id:card.dataset.kanbanCard,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,active:false,ghost:null};
    e.preventDefault();
  });
  document.addEventListener("pointermove", e => {
    if (!pointerDrag || e.pointerId !== pointerDrag.pointerId) return;
    const dx=e.clientX-pointerDrag.startX,dy=e.clientY-pointerDrag.startY;
    if (!pointerDrag.active && Math.hypot(dx,dy)<7) return;
    if (!pointerDrag.active) {
      pointerDrag.active=true;
      const source=Array.from(document.querySelectorAll("[data-kanban-card]")).find(el=>el.dataset.kanbanCard===pointerDrag.id);
      if (!source) return;
      const ghost=source.cloneNode(true);
      ghost.classList.add("kanban-drag-ghost");
      ghost.style.width=source.getBoundingClientRect().width+"px";
      document.body.appendChild(ghost);
      pointerDrag.ghost=ghost;
      source.classList.add("is-dragging");
    }
    if (!pointerDrag.ghost) return;
    pointerDrag.ghost.style.left=(e.clientX+12)+"px";
    pointerDrag.ghost.style.top=(e.clientY+12)+"px";
    document.querySelectorAll(".kanban-dropzone.is-over").forEach(el=>el.classList.remove("is-over"));
    const under=document.elementFromPoint(e.clientX,e.clientY);
    const zone=under && under.closest("[data-drop-status]");
    if(zone){const dropzone=zone.classList.contains("kanban-dropzone")?zone:zone.querySelector(".kanban-dropzone");if(dropzone)dropzone.classList.add("is-over");}
  },{passive:false});
  document.addEventListener("pointerup", e => {
    if (!pointerDrag || e.pointerId !== pointerDrag.pointerId) return;
    const drag=pointerDrag;
    pointerDrag=null;
    if(drag.ghost)drag.ghost.remove();
    document.querySelectorAll(".kanban-card.is-dragging,.kanban-dropzone.is-over").forEach(el=>el.classList.remove("is-dragging","is-over"));
    if(!drag.active)return;
    const under=document.elementFromPoint(e.clientX,e.clientY);
    const zone=under && under.closest("[data-drop-status]");
    if(!zone)return;
    const target=under.closest("[data-kanban-card]");
    moveKanbanPurchase(drag.id,zone.dataset.dropStatus,target && target.dataset.kanbanCard!==drag.id?target.dataset.kanbanCard:null);
  });
  document.addEventListener("pointercancel",()=>{if(pointerDrag&&pointerDrag.ghost)pointerDrag.ghost.remove();pointerDrag=null;document.querySelectorAll(".kanban-card.is-dragging,.kanban-dropzone.is-over").forEach(el=>el.classList.remove("is-dragging","is-over"));});
  $("purchaseKanban").addEventListener("dragstart", e => {
    const card = e.target.closest("[data-kanban-card]");
    if (!card) return;
    draggedPurchaseId = card.dataset.kanbanCard;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", draggedPurchaseId);
    requestAnimationFrame(() => card.classList.add("is-dragging"));
  });
  $("purchaseKanban").addEventListener("dragend", () => {
    draggedPurchaseId = null;
    document.querySelectorAll(".kanban-card.is-dragging,.kanban-dropzone.is-over").forEach(el => el.classList.remove("is-dragging","is-over"));
  });
  $("purchaseKanban").addEventListener("dragover", e => {
    const zone = e.target.closest("[data-drop-status]");
    if (!zone) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const dropzone = zone.classList.contains("kanban-dropzone") ? zone : zone.querySelector(".kanban-dropzone");
    if (dropzone) dropzone.classList.add("is-over");
  });
  $("purchaseKanban").addEventListener("drop", e => {
    const zone = e.target.closest("[data-drop-status]");
    if (!zone) return;
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || draggedPurchaseId;
    const purchase = state.purchases.find(item => item.id === id);
    if (!purchase) return;
    const destination = zone.dataset.dropStatus;
    const movedAcross = purchase.status !== destination;
    purchase.status = destination;
    let order = [];
    try { order = JSON.parse(localStorage.getItem(PURCHASE_ORDER_KEY) || "[]"); } catch (error) { order = []; }
    order = order.filter(itemId => itemId !== id);
    const targetCard = e.target.closest("[data-kanban-card]");
    const targetId = targetCard && targetCard.dataset.kanbanCard !== id ? targetCard.dataset.kanbanCard : null;
    const visibleIds = [...(zone.classList.contains("kanban-dropzone") ? zone : zone.querySelector(".kanban-dropzone")).querySelectorAll("[data-kanban-card]")].map(card => card.dataset.kanbanCard).filter(itemId => itemId !== id);
    const targetIndex = targetId ? visibleIds.indexOf(targetId) : -1;
    if (targetIndex >= 0) visibleIds.splice(targetIndex,0,id); else visibleIds.push(id);
    const others = state.purchases.map(item => item.id).filter(itemId => !visibleIds.includes(itemId) && itemId !== id);
    try { localStorage.setItem(PURCHASE_ORDER_KEY, JSON.stringify([...others,...visibleIds])); } catch (error) { /* Ordem local opcional. */ }
    if (movedAcross) saveState();
    renderPurchases();
    showToast(movedAcross ? "Compra movida localmente; confirmação da planilha pendente." : "Ordem dos cartões atualizada.");
  });

  document.querySelectorAll("[data-purchase-view]").forEach(button => button.addEventListener("click", () => {
    purchaseView = button.dataset.purchaseView === "kanban" ? "kanban" : "table";
    try { localStorage.setItem(PURCHASE_VIEW_KEY, purchaseView); } catch (error) { /* Preferência opcional. */ }
    applyPurchaseView();
  }));
  $("inventoryBody").addEventListener("keydown",e => {
    if (e.key === "Enter" && e.target.matches("[data-asset-field]")) {
      e.preventDefault(); e.target.blur();
    }
  });
  $("purchasesBody").addEventListener("keydown",e => {
    if (e.key === "Enter" && e.target.matches("[data-purchase-field]")) {
      e.preventDefault(); e.target.blur();
    }
  });

  $("inventoryBody").addEventListener("click",e => {
    const edit = e.target.closest("[data-edit-asset]");
    const del = e.target.closest("[data-delete-asset]");
    if (edit) editAsset(edit.dataset.editAsset);
    if (del) {
      const asset = state.assets.find(a => a.id === del.dataset.deleteAsset);
      if(asset&&patrimonyCodes.includes(normalizePatrimony(asset.patrimony))){showToast("Equipamento identificado: preserve o cadastro e registre a situação nas observações.");return;}
      if (asset && confirm('Excluir "' + asset.name + '" do inventário?')) {
        state.assets = state.assets.filter(a => a.id !== asset.id).map(a=>a.parentId===asset.id?{...a,parentId:""}:a); saveState(); render(); showToast("Exclusão enfileirada para sincronização.");
      }
    }
  });
  $("purchasesBody").addEventListener("click",e => {
    const edit = e.target.closest("[data-edit-purchase]");
    const del = e.target.closest("[data-delete-purchase]");
    if (edit) editPurchase(edit.dataset.editPurchase);
    if (del) {
      const purchase = state.purchases.find(p => p.id === del.dataset.deletePurchase);
      if (purchase && confirm('Excluir "' + purchase.name + '" do plano de compras?')) {
        state.purchases = state.purchases.filter(p => p.id !== purchase.id).map(p=>p.parentId===purchase.id?{...p,parentId:""}:p); saveState(); render(); showToast("Remoção enfileirada para sincronização.");
      }
    }
  });
  ["inventorySearch","categoryFilter","conditionFilter","patrimonyFilter"].forEach(id => $(id).addEventListener(id === "inventorySearch" ? "input" : "change",renderInventory));
  ["purchaseSearch","priorityFilter","purchaseStatusFilter"].forEach(id => $(id).addEventListener(id === "purchaseSearch" ? "input" : "change",renderPurchases));
  $("resetInventoryFilters").addEventListener("click",()=>{clearFolderFilters("asset");renderInventory();$("inventorySearch").focus();});
  $("resetPurchaseFilters").addEventListener("click",()=>{clearFolderFilters("purchase");renderPurchases();$("purchaseSearch").focus();});

  $("importBackupButton").addEventListener("click",() => $("importFile").click());
  $("backupButton").addEventListener("click",exportBackup);
  function exportBackup(){
    const blob = new Blob([JSON.stringify({app:"Patrimônio da Mídia",version:APP_VERSION,exportedAt:new Date().toISOString(),...state},null,2)],{type:"application/json"});
    const url = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = url; link.download = "backup-patrimonio-midia-" + new Date().toISOString().slice(0,10) + ".json"; link.click(); URL.revokeObjectURL(url);
    showToast("Backup exportado.");
  }
  $("importFile").addEventListener("change",async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if(!syncInitialized||!cloudReady||syncQueue.length||syncRunning)throw Error("Sincronize as alterações antes de importar.");
      const next=C.validateBackup(data),changes=diffRows(state,next);
      if(changes.length>200)throw Error("O backup excede 200 alterações por operação; divida a restauração com segurança.");
      if(!changes.length){showToast("O backup já corresponde à base atual.");return;}
      if(!confirm("Backup validado: "+next.assets.length+" equipamentos, "+next.purchases.length+" registros de compras e "+changes.length+" alterações. A restauração será sincronizada com a planilha central. Exporte o backup atual antes de continuar. Confirmar?"))return;
      state=next;saveState();render();showToast("Restauração enfileirada. Aguarde a confirmação da planilha.");
    } catch(error) { showToast("Importação não realizada: "+error.message); }
    finally { e.target.value = ""; }
  });

  function exitPresentation() {
    document.body.classList.remove("presentation-mode");
    const exit = document.querySelector(".presentation-exit"); if (exit) exit.remove();
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(()=>{});
  }
  $("presentationButton").addEventListener("click",async() => {
    document.body.classList.add("presentation-mode");
    const exit = document.createElement("button"); exit.className = "presentation-exit"; exit.textContent = "Sair da apresentação ×";
    exit.addEventListener("click",exitPresentation); document.body.appendChild(exit);
    try { if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen(); } catch(error) { /* Tela cheia pode não ser permitida pelo navegador. */ }
  });
  document.addEventListener("keydown",e => { if (e.key === "Escape" && document.body.classList.contains("presentation-mode") && !document.fullscreenElement) exitPresentation(); });
  document.addEventListener("fullscreenchange",() => { if (!document.fullscreenElement && document.body.classList.contains("presentation-mode")) exitPresentation(); });

  document.addEventListener("click", e => { const b=e.target.closest(".mobile-card-toggle"); if(!b)return; const row=b.closest("tr"); const expanded=row.classList.toggle("expanded"); b.setAttribute("aria-expanded",String(expanded)); });
  let refreshContext=null;
  function restoreRefreshView(){
    const params=new URLSearchParams(location.search);
    if(params.has("_refresh")){try{refreshContext=JSON.parse(sessionStorage.getItem(REFRESH_CONTEXT_KEY)||"null");sessionStorage.removeItem(REFRESH_CONTEXT_KEY);}catch(_){}}
    let view=refreshContext?.view||params.get("aba")||params.get("view");
    if(!view){try{view=sessionStorage.getItem("midia-active-view");}catch(_){}}
    setView(["overview","inventory","purchases"].includes(view)?view:"overview");
  }
  function restoreRefreshFolder(){
    const params=new URLSearchParams(location.search),view=refreshContext?.view||params.get("aba"),id=refreshContext?.folder||params.get("pasta");
    const kind=view==="inventory"?"asset":view==="purchases"?"purchase":"";
    if(kind&&id){const list=kind==="asset"?state.assets:state.purchases;if(list.some(x=>x.id===id&&!x.parentId)){previousFolderView[kind]=kind==="asset"?inventoryView:purchaseView;activeFolder[kind]=id;}}
    try{const ids=refreshContext?.selection||JSON.parse(params.get("selecionados")||"[]");if(Array.isArray(ids))ids.forEach(id=>{if(state.assets.some(a=>a.id===id))selectedAssets.add(id);});}catch(_){}
    // Remove one-time navigation parameters, retaining permanent QR links.
    refreshContext=null;
    if(params.has("aba")||params.has("pasta")||params.has("_refresh")||params.has("selecionados")){const url=new URL(location.href);["aba","pasta","_refresh","selecionados"].forEach(k=>url.searchParams.delete(k));try{history.replaceState(null,"",url.href);}catch(_){}}
  }
  bindInventoryKanban();
  restoreRefreshView();
  initializeJournal().then(ok=>{if(ok){if(syncQueue.length){restoreRefreshFolder();render();endBoot();syncToCloud();}else loadFromCloud();}else bootStatus(syncFault,true);});
})();