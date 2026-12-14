/* SUAN 2.0: navegação, tema, foco e modal canônico. */
(() => {
  "use strict";
  const root=document.documentElement, $=id=>document.getElementById(id), stack=[], original=new Map();
  const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
  const controls=modal=>[...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex="0"]')].filter(el=>el.getClientRects().length&&!el.closest("[inert]"));
  function top(){return stack.at(-1)?.modal;}
  function reconcile(){
    for(const [el,was] of original)el.inert=was;
    if(!stack.length){original.clear();document.body.style.overflow="";return;}
    for(const el of document.body.children){if(el.tagName==="SCRIPT"||el.tagName==="STYLE")continue;if(!original.has(el))original.set(el,el.inert);el.inert=el!==top();}
    document.body.style.overflow="hidden";
  }
  function open(id){
    const modal=$(id);if(!modal)return;
    if(top()===modal)return;
    const existing=stack.findIndex(x=>x.modal===modal);if(existing>=0)return;
    stack.push({modal,trigger:document.activeElement});
    modal.classList.remove("hidden");reconcile();
    const title=modal.querySelector("h2");if(title){title.tabIndex=-1;title.focus({preventScroll:true});}
    else controls(modal)[0]?.focus({preventScroll:true});
  }
  function close(id){
    const index=stack.findIndex(x=>x.modal.id===id);if(index<0)return;
    const entry=stack[index],wasTop=entry.modal===top();stack.splice(index,1);entry.modal.classList.add("hidden");reconcile();
    if(wasTop){if(entry.trigger?.isConnected&&!entry.trigger.closest("[inert]")&&entry.trigger.getClientRects().length)entry.trigger.focus({preventScroll:true});else (top()?.querySelector("h2")||document.querySelector("[data-view].active"))?.focus({preventScroll:true});}
  }
  document.addEventListener("keydown",e=>{
    if(e.key!=="Tab"||!top())return;
    const items=controls(top());if(!items.length){e.preventDefault();return;}
    const i=items.indexOf(document.activeElement);
    if(e.shiftKey&&i<=0){e.preventDefault();items.at(-1).focus();}
    else if(!e.shiftKey&&(i<0||i===items.length-1)){e.preventDefault();items[0].focus();}
  });
  function applyTheme(theme){
    const dark=theme==="dark";root.dataset.theme=dark?"dark":"light";root.style.colorScheme=dark?"dark":"light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content",dark?"#111225":"#5145a8");
    const b=$("themeToggle");b.innerHTML=dark?"☀ <span>Tema claro</span>":"◐ <span>Tema escuro</span>";
    b.setAttribute("aria-label",dark?"Ativar tema claro":"Ativar tema escuro");b.setAttribute("aria-pressed",String(dark));b.title=dark?"Tema claro":"Tema escuro";
  }
  applyTheme(root.dataset.theme);
  $("themeToggle").addEventListener("click",()=>{
    const next=root.dataset.theme==="dark"?"light":"dark";
    const change=()=>{applyTheme(next);try{localStorage.setItem("midia-patrimonio-theme",next);}catch(_){window.dispatchEvent(new CustomEvent("suan-preference-error"));}};
    if(reduced()||!document.startViewTransition){change();return;}
    const r=$("themeToggle").getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,radius=Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
    if(!r.width){change();return;}
    try{const transition=document.startViewTransition(change);transition.ready.then(()=>root.animate({clipPath:["circle(0px at "+x+"px "+y+"px)","circle("+radius+"px at "+x+"px "+y+"px)"]},{duration:350,easing:"ease-out",pseudoElement:"::view-transition-new(root)"})).catch(()=>{});transition.finished.catch(()=>{});}catch(_){change();}
  });
  function syncMenu(){const b=$("mobileMenu"),sidebar=$("sidebar");b.setAttribute("aria-expanded",String(sidebar.classList.contains("open")));b.setAttribute("aria-controls","sidebar");}
  new MutationObserver(syncMenu).observe($("sidebar"),{attributes:true,attributeFilter:["class"]});syncMenu();
  window.SuanUI={open,close,top,reduced,applyTheme};
})();
