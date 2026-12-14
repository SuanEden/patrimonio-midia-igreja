/* Leitor patrimonial compartilhado: sem acesso a dados ou rede. */
(function(root){
  "use strict";
  function parsePatrimony(raw,baseUrl){
    let code=String(raw??"").trim().toUpperCase();
    try{
      const u=new URL(String(raw).trim()),base=new URL(baseUrl);
      const path=p=>p.replace(/\/(?:index\.html)?$/,"");
      if(u.origin!==base.origin||path(u.pathname)!==path(base.pathname)||u.username||u.password)return "";
      const values=u.searchParams.getAll("patrimonio");
      if(values.length!==1)return "";
      code=values[0].trim().toUpperCase();
    }catch(_){}
    const short=code.match(/^(?:MID[\s-]*)?(\d{1,4})$/);
    if(!short)return "";
    const n=Number(short[1]);
    return n>=1&&n<=100?"MID-"+String(n).padStart(4,"0"):"";
  }
  function selectQr(nativeValues,fallback,parse){
    let invalid="";
    for(const raw of nativeValues){
      if(!raw)continue;
      if(parse(raw))return raw;
      if(!invalid)invalid=raw;
    }
    return fallback()||invalid;
  }
  const api={parsePatrimony,selectQr};
  if(typeof module==="object"&&module.exports)module.exports=api;else root.PatrimonyQr=api;
})(globalThis);
