// Browser smoke tests, using Chrome DevTools Protocol and synthetic data only.
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),http=require("node:http"),assert=require("node:assert/strict");
const {spawn,execFileSync}=require("node:child_process");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const root=process.cwd(),profile=fs.mkdtempSync(path.join(os.tmpdir(),"midia-ci-"));
const mock={assets:[{id:"a1",name:"Câmera fictícia",category:"Vídeo e câmeras",quantity:1,patrimony:"MID-0001",condition:"Bom"},{id:"a2",name:"Cabo fictício",category:"Cabos e conexões",quantity:3,condition:"Regular"}],purchases:[{id:"folder-1",name:"Áudio",quantity:1,value:0,priority:"Média",status:"Pendente"},{id:"p1",name:"Microfone fictício",parentId:"folder-1",quantity:3,value:0.1,priority:"Alta",status:"Pendente"},{id:"folder-2",name:"Identificação patrimonial de teste",quantity:1,value:0,priority:"Média",status:"Pendente"},{id:"p2",name:"Suporte fictício — etiquetas patrimoniais personalizadas com QR Code individual e identificação de equipamento",parentId:"folder-2",quantity:2,value:10.15,status:"Comprado",priority:"Baixa",url:"https://example.com/item"}]};
let origin,cloudRequests=0,unexpectedWrites=0,jsonReads=0,jsonpReads=0,postCount=0,statusJsonReads=0,statusJsonpReads=0,blockReceipts=true;
const receipts=new Set();
const live=process.env.MIDIA_LIVE_READ_ONLY==="1";
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,origin);
  if(url.pathname==="/mock-api"){
    if(req.method==="POST"){
      let raw="";for await(const chunk of req)raw+=chunk;
      const data=JSON.parse(raw);
      if(data.action!=="patchState"||data.changes.length!==1||data.changes[0].kind!=="purchases"||data.changes[0].after?.name!=="Compra teste sincronização"){unexpectedWrites++;res.writeHead(400);res.end();return;}
      postCount++;if(!receipts.has(data.operation)){receipts.add(data.operation);mock.purchases.push(data.changes[0].after);}
      res.setHeader("content-type","application/json");res.end('{"ok":true}');return;
    }
    if(req.method!=="GET"){unexpectedWrites++;res.writeHead(400);res.end();return;}
    const cb=url.searchParams.get("callback");
    if(url.searchParams.get("action")==="patchStatus"){
      if(cb)statusJsonpReads++;else statusJsonReads++;
      if(blockReceipts){res.writeHead(503);res.end("indisponível");return;}
      const data=JSON.stringify({ok:true,done:receipts.has(url.searchParams.get("operation"))});
      res.setHeader("content-type",cb?"application/javascript":"application/json");res.end(cb?cb+"("+data+");":data);return;
    }
    cloudRequests++;await wait(1200);
    if(!cb){jsonReads++;res.setHeader("content-type","application/json");res.end(jsonReads===1?"invalid-json":JSON.stringify({ok:true,state:mock}));}else{jsonpReads++;res.setHeader("content-type","application/javascript");res.end(cb+"("+JSON.stringify({ok:true,state:mock})+");");}return;
  }
  const file=path.join(root,url.pathname==="/"?"index.html":url.pathname.slice(1));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  let data=fs.readFileSync(file);
  if(file.endsWith("script.js")&&!live)data=String(data).replace(/const API_URL = "[^"]+";/,'const API_URL = "'+origin+'/mock-api";');
  if(file.endsWith("index.html"))data=String(data).replace(/<script src="https:[^"]+" defer><\/script>/g,"").replace(/<link [^>]*href="https:\/\/fonts\.[^"]+"[^>]*>/g,"");
  const mime={".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml"};res.setHeader("content-type",mime[path.extname(file)]||"application/octet-stream");res.end(data);
});
let chrome,ws;
(async()=>{
  await new Promise(r=>server.listen(0,"127.0.0.1",r));origin="http://127.0.0.1:"+server.address().port;
  let bin=process.env.CHROME_BIN;
  if(!bin)for(const name of ["google-chrome","chromium","chromium-browser"]){try{bin=execFileSync("which",[name],{encoding:"utf8"}).trim();break;}catch(_){}}
  assert.ok(bin,"Chrome/Chromium necessário.");
  const debugPort=await new Promise(resolve=>{const p=http.createServer();p.listen(0,"127.0.0.1",()=>{const port=p.address().port;p.close(()=>resolve(port));});});
  let chromeLog="",exitCode=null;
  chrome=spawn(bin,["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--no-zygote","--disable-background-networking","--no-first-run","--remote-debugging-address=127.0.0.1","--remote-debugging-port="+debugPort,"--user-data-dir="+profile,"about:blank"],{stdio:["ignore","ignore","pipe"]});
  chrome.stderr.on("data",b=>{chromeLog=(chromeLog+b).slice(-10000);});chrome.on("exit",code=>{exitCode=code;});chrome.on("error",e=>{chromeLog+=e.message;});
  let page=null;
  for(let i=0;i<200&&!page;i++){try{const targets=await (await fetch("http://127.0.0.1:"+debugPort+"/json/list",{signal:AbortSignal.timeout(1000)})).json();page=targets.find(x=>x.type==="page");}catch(_){}if(!page){if(exitCode!==null)break;await wait(100);}}
  if(!page)throw Error("Chromium não inicializou ("+bin+", exit="+exitCode+"): "+chromeLog);
  ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  const pending=new Map(),errors=[];let id=0,liveWrites=0;
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}if(m.method==="Runtime.exceptionThrown")errors.push(live?"runtime-exception":m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(live&&m.method==="Fetch.requestPaused"){const q=m.params,request=new URL(q.request.url),action=request.searchParams.get("action");const allowed=q.request.method==="GET"&&(!action||["health","getPhoto"].includes(action));if(!allowed)liveWrites++;ws.send(JSON.stringify({id:++id,method:allowed?"Fetch.continueRequest":"Fetch.failRequest",params:allowed?{requestId:q.requestId}:{requestId:q.requestId,errorReason:"BlockedByClient"}}));}};
  const cmd=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
  const evaluate=async expression=>{const r=await cmd("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  async function until(expr,ms=15000){const end=Date.now()+ms;while(Date.now()<end){if(await evaluate(expr))return;await wait(80);}throw Error("Timeout: "+expr);}
  const click=selector=>evaluate("(()=>{const el=document.querySelector("+JSON.stringify(selector)+");if(typeof el.click==='function')el.click();else el.dispatchEvent(new MouseEvent('click',{bubbles:true}));})()");
  await cmd("Page.enable");await cmd("Runtime.enable");await cmd("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
  await cmd("Page.addScriptToEvaluateOnNewDocument",{source:"Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{throw Error('synthetic permission denied')}}})"});
  await cmd("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  if(live){
    // Fresh profile, no existing journal, only GET to the actual central API.
    // No screenshots, payloads, names, links or raw records are logged or stored as artifacts.
    await cmd("Fetch.enable",{patterns:[{urlPattern:"https://script.google.com/macros/*"},{urlPattern:"https://script.googleusercontent.com/*"}]});
    await cmd("Page.navigate",{url:origin+"/"});
    await until("!!document.querySelector('#bootOverlay')",30000);
    const end=Date.now()+85000;
    while(Date.now()<end){
      const status=await evaluate("({opened:document.querySelector('#bootOverlay').hidden,error:!document.querySelector('#bootRetry').hidden,detail:document.querySelector('#bootDetail')?.textContent||'',assets:Number(document.querySelector('#statTypes').textContent),purchases:Number(document.querySelector('#purchaseNavCount').textContent)})");
      if(status.opened){assert.equal(liveWrites,0);assert.ok(Number.isFinite(status.assets)&&Number.isFinite(status.purchases));assert.deepEqual(errors,[]);console.log("PASS: actual central API, browser opened, assets="+status.assets+", purchase rows="+status.purchases+", no writes");return;}
      if(status.error){const phase=status.detail.split(":")[0];throw Error("Live initialization failed at "+(["comunicação","resposta da API","validação dos registros","armazenamento local","renderização da interface"].includes(phase)?phase:"unknown")+(status.detail.includes("callback")?" (callback)":status.detail.includes("30 s")?" (timeout)":status.detail.includes("Apps Script")?" (script transport)":""));}
      await wait(250);
    }
    throw Error("Live initialization timeout");
  }
  await cmd("Page.navigate",{url:origin+"/"});
  await until("!!document.querySelector('#bootOverlay')");assert.equal(await evaluate("document.querySelector('.app-shell').inert"),true);
  assert.equal(await evaluate("getComputedStyle(document.querySelector('#bootOverlay')).backgroundColor"),"rgba(0, 0, 0, 0)");
  assert.equal(await evaluate("document.querySelector('#statTypes').textContent"),"0");
  await until("document.querySelector('#bootOverlay').hidden");assert.equal(await evaluate("document.querySelector('#statUnits').textContent"),"4");assert.equal(await evaluate("document.querySelector('.app-shell').inert"),false);
  await click('[data-chart-id="budget"][data-chart-key="folder-1"]');assert.equal(await evaluate("document.querySelector('#chartDetailRows').textContent.includes('Microfone fictício')&&!document.querySelector('#chartDetailRows').textContent.includes('Suporte fictício')"),true);
  assert.equal(await evaluate("document.querySelector('.app-shell').inert"),true);
  await cmd("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});await cmd("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});await until("document.querySelector('#chartDetailModal').classList.contains('hidden')");
  await click('[data-chart-move="1"][data-chart-target="budget"]');assert.notEqual(await evaluate("document.querySelector('[data-chart-card]').dataset.chartCard"),"budget");
  await click('[data-chart-width="budget"]');assert.equal(await evaluate("document.querySelector('[data-chart-card=budget]').classList.contains('media-chart-wide')"),true);
  await click('#themeToggle');assert.equal(await evaluate("document.documentElement.dataset.theme"),"dark");
  await click('.nav [data-view="inventory"]');assert.equal(await evaluate("document.querySelector('#view-inventory').classList.contains('active')"),true);
  await click('#addAssetButton');await click('#scanAssetPatrimony');await until("!document.querySelector('#scannerModal').classList.contains('hidden')");
  await evaluate("document.querySelector('#scannerManual').value='MID-0100'");await click('#scannerSubmit');
  assert.equal(await evaluate("document.querySelector('#assetPatrimony').value"),"MID-0100");assert.equal(await evaluate("document.querySelector('#scannerModal').classList.contains('hidden')&&!document.querySelector('#assetModal').classList.contains('hidden')"),true);
  await click('[data-close="assetModal"]');assert.equal(await evaluate("document.querySelector('.app-shell').inert"),false);
  const dimensions=[320,375,430,768,1024,1440];fs.mkdirSync("browser-evidence",{recursive:true});
  for(const width of dimensions){
    await cmd("Emulation.setDeviceMetricsOverride",{width,height:width<500?760:900,deviceScaleFactor:1,mobile:false});
    for(const name of ["overview","inventory","purchases"]){
      await click((width<=760?".mobile-nav":".nav")+' [data-view="'+name+'"]');await wait(100);
      const size=await evaluate("({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})");
      if(size.scroll>size.width+2){const offenders=await evaluate("Array.from(document.querySelectorAll('body *')).filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>document.documentElement.clientWidth+2).slice(0,16).map(e=>({tag:e.tagName,id:e.id,className:String(e.className),right:Math.round(e.getBoundingClientRect().right)}))");throw Error(name+" overflow at "+width+": "+JSON.stringify({size,offenders}));}
      if([375,1440].includes(width)){const shot=await cmd("Page.captureScreenshot",{format:"png"});fs.writeFileSync("browser-evidence/"+name+"-"+width+"-dark.png",Buffer.from(shot.data,"base64"));}
    }
  }
  // Expand both purchase columns: this was the reported regression.
  const folderSelector=id=>'#purchaseKanban [data-expand-folder="'+id+'"]';
  for(const width of [320,375,768,1024,1280,1440]){
    await cmd("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false});
    await click((width<=760?".mobile-nav":".nav")+' [data-view="purchases"]');
    for(const id of ["folder-1","folder-2"]){
      const selector=folderSelector(id);
      if(await evaluate("document.querySelector("+JSON.stringify(selector)+").getAttribute('aria-expanded')==='false'"))await click(selector);
    }
    await wait(120);
    const layout=await evaluate("Array.from(document.querySelectorAll('#purchaseKanban .purchase-folder-card')).filter(x=>x.getClientRects().length).map(card=>{const col=card.closest('.kanban-column').getBoundingClientRect(),r=card.getBoundingClientRect(),foot=card.querySelector('.inline-folder-footer button').getBoundingClientRect(),scroll=card.querySelector('.inline-folder-table-scroll');return {inside:r.right<=col.right+1&&r.left>=col.left-1,button:foot.right<=r.right+1&&foot.left>=r.left-1,scroll:scroll.scrollWidth<=scroll.clientWidth+2}})");
    assert.equal(layout.length,2);
    for(const item of layout)assert.ok(item.inside&&item.button&&item.scroll,"expanded folder overflow at "+width+": "+JSON.stringify(item));
    if([375,1280].includes(width)){const shot=await cmd("Page.captureScreenshot",{format:"png"});fs.writeFileSync("browser-evidence/folders-"+width+".png",Buffer.from(shot.data,"base64"));}
    await click((width<=760?".mobile-nav":".nav")+' [data-view="overview"]');
    await click('[data-chart-id="budget"][data-chart-key="folder-2"]');
    const detail=await evaluate("(()=>{const m=document.querySelector('.chart-detail-modal'),t=m.querySelector('.chart-detail-scroll'),b=m.querySelector('#chartDetailExport');return {modal:m.scrollWidth<=m.clientWidth+2,table:t.scrollWidth<=t.clientWidth+2,button:b.getBoundingClientRect().right<=m.getBoundingClientRect().right+1}})()");
    assert.ok(detail.modal&&detail.table&&detail.button,"indicator overflow at "+width+": "+JSON.stringify(detail));
    if([375,1280].includes(width)){const shot=await cmd("Page.captureScreenshot",{format:"png"});fs.writeFileSync("browser-evidence/indicator-"+width+".png",Buffer.from(shot.data,"base64"));}
    await click('#chartDetailModal [data-close="chartDetailModal"]');
  }
  // Visual regression: semantic contrast pairs (computed values from actual theme).
  const contrastSource="(()=>{const css=getComputedStyle(document.documentElement);const parse=x=>{x=x.trim();if(/^#[0-9a-f]{3}$/i.test(x))x='#'+x.slice(1).split('').map(c=>c+c).join('');if(!/^#[0-9a-f]{6}$/i.test(x))throw Error('Invalid token '+x);return x.slice(1).match(/../g).map(c=>parseInt(c,16)/255)};const L=x=>parse(x).map(s=>s<=.04045?s/12.92:((s+.055)/1.055)**2.4).reduce((n,s,i)=>n+s*[.2126,.7152,.0722][i],0);return [['--text','--surface'],['--muted','--surface'],['--muted-2','--surface'],['--on-accent','--primary'],['--success','--success-soft'],['--warning','--warning-soft'],['--danger','--danger-soft']].map(([a,b])=>{const x=L(css.getPropertyValue(a)),y=L(css.getPropertyValue(b));return {pair:a+'/'+b,ratio:(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}})})()";
  for(const theme of ["dark","light"]){
    if(await evaluate("document.documentElement.dataset.theme")!==theme)await click("#themeToggle");
    const ratios=await evaluate(contrastSource);
    for(const pair of ratios)assert.ok(pair.ratio>=4.5,theme+" contrast "+JSON.stringify(pair));
    for(const route of ["overview","inventory","purchases"]){
      await click('.nav [data-view="'+route+'"]');await wait(120);
      const shot=await cmd("Page.captureScreenshot",{format:"png"});fs.writeFileSync("browser-evidence/polish-"+theme+"-"+route+"-1440.png",Buffer.from(shot.data,"base64"));
    }
  }
  // LEGACY / REF-002: two quick user actions return to the original theme and preference.
  const originalTheme=await evaluate("document.documentElement.dataset.theme");
  await evaluate("document.querySelector('#themeToggle').focus();document.querySelector('#themeToggle').click();document.querySelector('#themeToggle').click()");
  assert.equal(await evaluate("document.documentElement.dataset.theme"),originalTheme);
  assert.equal(await evaluate("localStorage.getItem('midia-patrimonio-theme')"),originalTheme);
  assert.equal(await evaluate("document.activeElement.id"),"themeToggle");
  // Scope menu and modal lifecycle to the true dialog.
  await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await evaluate("document.body.style.overflow='auto';document.querySelector('#mobileSettings').focus()");
  await click("#mobileSettings");
  assert.equal(await evaluate("document.querySelector('#mobileSettings').getAttribute('aria-expanded')"),"true");
  assert.equal(await evaluate("document.querySelector('#mobileSettings').getAttribute('aria-controls')"),"utilitiesModal");
  await click('#utilitiesModal [data-close="utilitiesModal"]');
  assert.equal(await evaluate("document.body.style.overflow"),"auto");
  assert.equal(await evaluate("document.querySelector('#mobileSettings').getAttribute('aria-expanded')"),"false");
  assert.equal(await evaluate("document.activeElement.id"),"mobileSettings");
  await evaluate("document.body.style.overflow=''");
  await cmd("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  // MOB-QA: mobile touch emulation, both themes, all routes and short landscape.
  const mobileCases=[[320,844],[360,844],[375,844],[390,844],[430,844],[760,844],[390,450],[740,420]];
  async function checkMobile(label,selector){
    const result=await evaluate("(()=>{const w=document.documentElement.clientWidth,el=document.querySelector("+JSON.stringify(selector)+"),r=el.getBoundingClientRect();return {width:w,scroll:document.documentElement.scrollWidth,left:r.left,right:r.right,visible:!!el.getClientRects().length}})()");
    assert.ok(result.visible&&result.scroll<=result.width+1&&result.left>=-1&&result.right<=result.width+1,label+" "+JSON.stringify(result));
  }
  await cmd("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
  for(const theme of ["dark","light"]){
    if(await evaluate("document.documentElement.dataset.theme")!==theme)await click("#themeToggle");
    for(const [width,height] of mobileCases){
      await cmd("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true,screenOrientation:{type:width>height?"landscapePrimary":"portraitPrimary",angle:width>height?90:0}});
      for(const route of ["overview","inventory","purchases"]){
        await click('.mobile-nav [data-view="'+route+'"]');await wait(80);
        await checkMobile(theme+" "+width+" "+route,".view.active");
        await checkMobile("topbar",".topbar");await checkMobile("navigation",".mobile-nav");if(route!=="overview"){const id=route==="inventory"?"addAssetButton":"addPurchaseButton";await checkMobile("primary action","#"+id);assert.ok(await evaluate("document.getElementById('"+id+"').getBoundingClientRect().height>=44"));}
        assert.equal(await evaluate("getComputedStyle(document.querySelector('#sidebar')).display"),"none");
        if(width===320||width===390){
          const dialog=route==="inventory"?"assetModal":route==="purchases"?"purchaseModal":null;
          if(dialog){
            await click(route==="inventory"?"#addAssetButton":"#addPurchaseButton");await checkMobile(dialog,"#"+dialog+" .modal");
            const sizes=await evaluate("Array.from(document.querySelectorAll('#"+dialog+" input:not([type=hidden],[type=file],[type=checkbox]),#"+dialog+" select')).filter(x=>x.getClientRects().length).map(x=>parseFloat(getComputedStyle(x).fontSize))");
            assert.ok(sizes.length&&sizes.every(x=>x>=16),"16px form fields");
            await click('#'+dialog+' [data-close="'+dialog+'"]');
          }
          if(width===390&&height===844){const shot=await cmd("Page.captureScreenshot",{format:"png"});fs.writeFileSync("browser-evidence/mobile-"+theme+"-"+route+".png",Buffer.from(shot.data,"base64"));}
        }
      }
      await click("#mobileSettings");await checkMobile("tools","#utilitiesModal .modal");await click('#utilitiesModal [data-close="utilitiesModal"]');
    }
  }
  await cmd("Emulation.setTouchEmulationEnabled",{enabled:false});
  await cmd("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  if(await evaluate("document.documentElement.dataset.theme")!=="light")await click("#themeToggle");
  assert.equal(await evaluate("document.documentElement.dataset.theme"),"light");
  await cmd("Page.reload",{ignoreCache:true});await until("document.querySelector('#bootOverlay')?.hidden");
  assert.equal(await evaluate("document.documentElement.dataset.theme"),"light");
  assert.equal(await evaluate("JSON.parse(localStorage.getItem('midia-charts-v1')).charts.budget.wide"),true);
  // Biblioteca SUAN 2.0: busca/limpar filtros nas duas rotas, sem tocar nos dados.
  await click('.nav [data-view="inventory"]');
  assert.equal(await evaluate("document.querySelector('#resetInventoryFilters').hidden"),true);
  await evaluate("document.querySelector('#inventorySearch').value='inexistente-999';document.querySelector('#inventorySearch').dispatchEvent(new Event('input',{bubbles:true}))");
  assert.equal(await evaluate("document.querySelector('#inventoryResultCount').textContent"),"0 registros");
  assert.equal(await evaluate("document.querySelector('#resetInventoryFilters').hidden"),false);
  await click("#resetInventoryFilters");
  assert.equal(await evaluate("document.querySelector('#inventorySearch').value"),"");
  assert.equal(await evaluate("document.activeElement.id"),"inventorySearch");
  assert.equal(await evaluate("document.querySelector('#resetInventoryFilters').hidden"),true);
  await click('.nav [data-view="purchases"]');
  assert.equal(await evaluate("document.querySelector('#resetPurchaseFilters').hidden"),true);
  await evaluate("document.querySelector('#purchaseSearch').value='inexistente-999';document.querySelector('#purchaseSearch').dispatchEvent(new Event('input',{bubbles:true}))");
  assert.equal(await evaluate("document.querySelector('#purchaseResultCount').textContent"),"0 produtos");
  assert.equal(await evaluate("document.querySelector('#resetPurchaseFilters').hidden"),false);
  await click("#resetPurchaseFilters");
  assert.equal(await evaluate("document.querySelector('#purchaseSearch').value"),"");
  assert.equal(await evaluate("document.activeElement.id"),"purchaseSearch");
  assert.equal(await evaluate("document.querySelector('#resetPurchaseFilters').hidden"),true);
  assert.ok(await evaluate("document.querySelector('link[href^=\"suan-library-ui.css\"]')!==null"));
  assert.equal(await evaluate("getComputedStyle(document.querySelector('#view-purchases')).animationName"),"none","reduced motion should disable view entry");
  await click('.nav [data-view="purchases"]');
  await click('#addPurchaseButton');
  await evaluate("document.querySelector('#purchaseName').value='Compra teste sincronização';document.querySelector('#purchaseQuantity').value='1';document.querySelector('#purchaseValue').value='12.50';document.querySelector('#purchaseForm').requestSubmit()");
  await until("document.querySelector('.save-state').textContent.includes('falha')");
  const journalExpr="new Promise((resolve,reject)=>{const r=indexedDB.open('midia-sync-v190',1);r.onsuccess=()=>{const db=r.result,g=db.transaction('data','readonly').objectStore('data').get('journal');g.onsuccess=()=>{resolve(g.result);db.close()};g.onerror=()=>reject(g.error)};r.onerror=()=>reject(r.error)})";
  assert.equal(await evaluate("document.querySelector('#syncBanner').hidden"),false);
  await wait(2800);
  assert.equal(await evaluate("document.querySelector('#syncBanner').hidden"),false,"Falha permanece após o toast");
  await cmd("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.ok(await evaluate("document.querySelector('#syncBannerRetry').getBoundingClientRect().width>0"));
  await cmd("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  const pendingJournal=await evaluate(journalExpr);
  assert.equal(pendingJournal.queue.length,1);
  assert.equal(pendingJournal.queue[0].attempted,true);
  assert.equal(postCount,1);
  assert.ok(statusJsonReads>=1&&statusJsonpReads>=1,"confirmação tentou JSON e JSONP");
  // Simulate recovery after a reload, with receipt already stored on mock server.
  blockReceipts=false;
  await click("#appVersion");
  await until("document.querySelector('#bootOverlay')?.hidden && document.querySelector('.save-state').textContent.includes('Sincronizado')",30000);
  assert.equal(await evaluate("new URL(location.href).searchParams.has('selecionados')||new URL(location.href).searchParams.has('pasta')"),false);
  assert.equal(await evaluate("document.querySelector('.view.active').id"),"view-purchases");
  await until("document.querySelector('.save-state').textContent.includes('Sincronizado')",20000);
  assert.equal((await evaluate(journalExpr)).queue.length,0);
  assert.equal(await evaluate("document.querySelector('#syncBanner').hidden"),true);
  assert.equal(postCount,1,"Não reenviar POST cuja confirmação já existe");
  assert.equal(mock.purchases.filter(x=>x.name==="Compra teste sincronização").length,1);
  assert.ok(statusJsonReads>=2);
  assert.equal(unexpectedWrites,0,"Nenhuma gravação fora da API sintética");
  assert.ok(cloudRequests>=3);assert.ok(jsonReads>=2&&jsonpReads>=1,"JSON normal e fallback JSONP");assert.deepEqual(errors,[],"Erros de execução JavaScript");
  console.log("PASS: bootstrap, dados sintéticos, gráficos/recorte/layout, tema, QR manual/modal, 18 verificações de reflow, persistência, fila offline, recuperação da confirmação sem POST duplicado; gravações apenas no mock.");
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{try{ws?.close();chrome?.kill("SIGKILL");server.close();await wait(200);fs.rmSync(profile,{recursive:true,force:true});}catch(_){}});
