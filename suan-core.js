/* SUAN 2.0: contratos de dados e análise independentes do DOM. */
(function(root){
  "use strict";
  function cents(value){
    const s=String(value??"").trim();
    if(!/^\d+(?:\.\d{1,2})?$/.test(s))throw Error("Valor monetário inválido (até duas casas decimais).");
    const [whole,fraction=""]=s.split(".");
    const n=Number(whole)*100+Number(fraction.padEnd(2,"0"));
    if(!Number.isSafeInteger(n))throw Error("Valor monetário fora do limite.");
    return n;
  }
  function quantity(value){
    const n=Number(value);
    if(!Number.isSafeInteger(n)||n<1||n>1000000)throw Error("Quantidade inteira inválida.");
    return n;
  }
  function totalCents(row){
    const n=cents(row.value)*quantity(row.quantity);
    if(!Number.isSafeInteger(n))throw Error("Total fora do limite.");
    return n;
  }
  function sumCents(rows){let n=0;for(const row of rows){n+=totalCents(row);if(!Number.isSafeInteger(n))throw Error("Total fora do limite.");}return n;}
  function isFolder(row){return String(row.id||"").startsWith("folder-");}
  function chartGroups(state,id){
    const products=state.purchases.filter(p=>!isFolder(p)),assets=state.assets;
    const map=new Map();
    function group(key,label){if(!map.has(key))map.set(key,{key,label,value:0,records:[]});return map.get(key);}
    function append(key,label,row,value){const g=group(key,label);g.value+=value;g.records.push({id:String(row.id),name:String(row.name),value});}
    if(id==="budget"){
      const folders=new Map(state.purchases.filter(isFolder).map(p=>[p.id,p.name]));
      for(const p of products){const key=folders.has(p.parentId)?String(p.parentId):"independent";append(key,folders.get(key)||"Compras independentes",p,totalCents(p));}
    }else if(id==="condition"){
      const categories=["Bom","Regular","Danificado","Em manutenção","Não informado"];
      for(const k of categories)group(k,k==="Não informado"?"Não avaliado":k);
      for(const a of assets){const k=categories.includes(a.condition)?a.condition:"Não informado";append(k,k==="Não informado"?"Não avaliado":k,a,quantity(a.quantity));}
    }else if(id==="progress"){
      group("Pendente","Pendentes");group("Comprado","Adquiridos");
      for(const p of products){const k=p.status==="Comprado"?"Comprado":"Pendente";append(k,k==="Comprado"?"Adquiridos":"Pendentes",p,1);}
    }else if(id==="priority"){
      for(const k of ["Alta","Média","Baixa"])group(k,k);
      for(const p of products){const k=["Alta","Média","Baixa"].includes(p.priority)?p.priority:"Média";append(k,k,p,1);}
    }else if(id==="identification"){
      group("assigned","Com patrimônio");group("unassigned","Sem patrimônio");
      for(const a of assets){const k=String(a.patrimony||"").trim()?"assigned":"unassigned";append(k,k==="assigned"?"Com patrimônio":"Sem patrimônio",a,1);}
    }else throw Error("Gráfico desconhecido.");
    const rows=[...map.values()];
    if(id==="budget")rows.sort((a,b)=>b.value-a.value||a.key.localeCompare(b.key));
    return rows;
  }
  function percentage(value,total){return total>0?value/total*100:null;}
  function normalizeLayout(raw,ids){
    const config=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw:{};
    const order=Array.isArray(config.order)?config.order.filter((x,i,a)=>ids.includes(x)&&a.indexOf(x)===i):[];
    for(const id of ids)if(!order.includes(id))order.push(id);
    const charts={};
    for(const id of ids){const c=config.charts?.[id]??config[id];if(c&&typeof c==="object")charts[id]={type:["bar","donut","pie"].includes(c.type)?c.type:undefined,wide:c.wide===true};}
    return {version:2,order,charts};
  }
  function moveLayout(order,id,step){const next=[...order],i=next.indexOf(id),j=i+step;if(i>=0&&j>=0&&j<next.length)[next[i],next[j]]=[next[j],next[i]];return next;}
  function validateBackup(data){
    if(!data||!Array.isArray(data.assets)||!Array.isArray(data.purchases))throw Error("Estrutura de backup inválida.");
    const result={assets:[],purchases:[]},patrimonies=new Set();
    const text=(v,limit=5000)=>{if(v==null)return "";if(typeof v!=="string"||v.length>limit)throw Error("Campo de texto inválido.");return v;};
    const url=v=>{v=text(v,2000);if(!v)return "";if(!/^https?:\/\/[^\s]+$/i.test(v))throw Error("URL inválida.");return v;};
    for(const kind of ["assets","purchases"]){
      if(data[kind].length>10000)throw Error("Backup excede o limite de registros.");
      const ids=new Set();
      for(const row of data[kind]){
        if(!row||typeof row!=="object"||Array.isArray(row))throw Error("Registro inválido.");
        const id=text(row.id,200),name=text(row.name,300).trim();
        if(!id||!name||ids.has(id))throw Error("Identificador duplicado ou nome ausente.");
        ids.add(id);
        const common={id,name,quantity:quantity(row.quantity),url:url(row.url),notes:text(row.notes),parentId:text(row.parentId,200)};
        if(kind==="assets"){
          const patrimony=text(row.patrimony,200).trim();
          if(patrimony){const code=patrimony.toUpperCase();if(patrimonies.has(code)||common.quantity!==1)throw Error("Patrimônio duplicado ou quantidade diferente de uma unidade.");patrimonies.add(code);}
          result.assets.push({...common,category:text(row.category,200),condition:text(row.condition,100)||"Não informado",patrimony,photoUrl:url(row.photoUrl)});
        }else{
          totalCents(row);
          result.purchases.push({...common,value:cents(row.value)/100,priority:text(row.priority,100)||"Média",status:text(row.status,100)||"Pendente"});
        }
      }
      const byId=new Map(result[kind].map(x=>[x.id,x]));
      for(const row of result[kind])if(row.parentId&&(!byId.has(row.parentId)||row.parentId===row.id||byId.get(row.parentId).parentId))throw Error("Hierarquia inválida.");
    }
    sumCents(result.purchases.filter(p=>!isFolder(p)));
    return result;
  }
  const api={cents,quantity,totalCents,sumCents,chartGroups,percentage,normalizeLayout,moveLayout,validateBackup};
  if(typeof module==="object"&&module.exports)module.exports=api;else root.SuanCore=api;
})(globalThis);
