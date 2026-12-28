// 只讀指定欄位。原始紀錄可能包含使用者、組織、金鑰或請求內容，不能帶入帳本或錯誤訊息。
import {parseDelimited} from '../../calc/delimited.mjs';
import {scrubBankText} from './bank-model.mjs';
import {dateIn} from './columns.mjs';
import {digits,resolveCurrency} from './currencies.mjs';

export const usageHeaders=['日期','模型','輸入 Token','輸出 Token','快取 Token','費用','幣別','對應功能','會員方案','虹幣用量'];
const names={
  date:['日期','使用日期','用量日期','帳單日期','记账日期','交易日期','date','day','start','startdate','starttime','timestamp','usagedate','dateutc'],
  model:['模型','模型或服務','模型名稱','模型名称','model','modelid','modelname','service','servicename'],
  input:['輸入','输入','輸入token','输入token','輸入tokens','input','inputtokens','prompttokens','prompttokencount'],
  output:['輸出','输出','輸出token','输出token','輸出tokens','output','outputtokens','completiontokens','candidatestokencount'],
  cache:['快取','缓存','快取token','缓存token','快取tokens','cache','cachedtokens','inputcachedtokens','cachedinputtokens','cachedcontenttokencount','cachereadinputtokens'],
  cost:['費用','费用','費用金額','金額','金额','實際費用','實付金額','cost','totalcost','amount','billedcost','costamount'],
  currency:['幣別','币别','幣種','币种','currency','currencycode'],
  feature:['對應功能','对应功能','功能','feature','operation'],
  tier:['會員方案','会员方案','tier','plan','servicetier'],
  coins:['虹幣用量','虹幣','虹币','coins','rainbowcoins']
};
const fields=new Map(Object.entries(names).flatMap(([field,labels])=>labels.map(l=>[l,field])));
const key=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[\s_().\-]/g,'');
const blank=v=>v==null||typeof v==='string'&&!v.trim();
const numeric=v=>typeof v==='number'||typeof v==='string';
const secret=/(?:\b(?:sk|rk|pk)-[a-z0-9_-]{8,}|bearer\s|api[_ -]?key|token\s*[:=]|https?:\/\/|[\r\n\t]|^[=@+]|••••)/i;
const safe=(x,n)=>{
  if(blank(x))return '';
  if(typeof x!=='string'||x.length>n||secret.test(x)||scrubBankText(x)!==x)return null;
  return x.trim();
};
const rejectSize=()=>{throw Error('用量檔過大，請分成每份 8 MB、50,000 列以內。');};
const headerError=()=>{throw Error('請保留日期、模型，以及費用或 Token 用量欄。');};
export const reasons={
  date:'日期無效',model:'模型名稱無效',columns:'欄位重複或位置不明',cost:'費用無效或為負值',currency:'幣別無效',
  count:'用量須為非負整數',private:'欄位可能含敏感內容',empty:'沒有可記的費用或用量',hit:'快取多於輸入',
  rate:'請填入模型單價',tiny:'低於幣別的最小單位',limit:'超出可記錄的範圍',zero:'帳單列為零元'
};
function numberString(x){
  if(!numeric(x))return '';
  const s=String(x).trim().normalize('NFKC');
  if(s.length>48)return '';
  return /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s)?s.replace(/,/g,''):s;
}
function count(x){
  if(blank(x))return 0;
  const s=numberString(x);
  return /^\d+(?:\.0+)?$/.test(s)&&Number.isSafeInteger(+s)?+s:null;
}
// 費用與每百萬 Token 的單價保留至小數第 12 位。整組加總後才依交易幣別四捨五入。
const scale=10n**12n, million=1000000n;
function decimal(v){
  let s=numberString(v);
  const e=/^(\d(?:\.\d+)?)e-(\d{1,2})$/i.exec(s);
  if(e&&+e[2]<=12&&+e[2]>0)s='0.'+'0'.repeat(+e[2]-1)+e[1].replace('.','');
  if(!/^(?:\d{1,13}(?:\.\d{1,12})?|\.\d{1,12})$/.test(s))return null;
  const [a,b='']=s.split('.');
  return BigInt(a||0)*scale+BigInt(b.padEnd(12,'0'));
}
function day(x){
  if(!numeric(x))return null;
  const s=String(x).trim();
  // Unix 秒、毫秒採 UTC。來源若列日期或帶時區的文字，沿用帳單寫的日期。
  if(/^\d{10}(?:\d{3})?$/.test(s))return new Date(+s*(s.length===10?1000:1)).toISOString().slice(0,10);
  if(!/^(?:\d{8}|\d{5}(?:\.\d+)?|(?:民國)?\d{3,4}[-年./]\d{1,2}[-月./]\d{1,2}日?)(?:[ T]\d{1,2}:\d{2}(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)?)?$/i.test(s))return null;
  return dateIn(s);
}
function mapping(labels){
  const map=new Map();
  for(const [i,name] of labels.entries()){
    const col=fields.get(key(name));
    if(!col)continue;
    if(map.has(col))return null;
    map.set(col,i);
  }
  return map;
}
const canRead=m=>m?.has('date')&&m.has('model')&&['cost','input','output','cache'].some(k=>m.has(k));
function cleanRow(r){
  const date=day(r.date);
  if(!date)return 'date';
  const model=safe(r.model,66),feature=safe(r.feature,48),tier=safe(r.tier,48);
  if([model,feature,tier].includes(null))return 'private';
  if(!model)return 'model';
  const explicit=!blank(r.cost);
  const amount=explicit?decimal(r.cost):null;
  if(explicit&&amount==null)return 'cost';
  if(amount===0n)return 'zero';
  if(amount>1000000000000n*scale)return 'limit';
  const currency=blank(r.currency)?'':typeof r.currency==='string'&&resolveCurrency(r.currency);
  if(currency==null||currency===false)return 'currency';
  const tokens=['input','output','cache','coins'].map(k=>count(r[k]));
  if(tokens.includes(null))return 'count';
  const [input,output,cache,coins]=tokens;
  if(!explicit&&!(input||output||cache))return 'empty';
  return {date,model,feature,tier,currency,input,output,cache,coins,amount};
}

function collector(){
  const rows=[],errors=[],ids=new Set();
  let repeats=0,num=0;
  function add(r,line){
    if(++num>50000)rejectSize();
    const row=r?cleanRow(r):'columns';
    if(typeof row==='string'){errors.push({line,reason:row});return;}
    const id=JSON.stringify({...row,amount:row.amount?.toString()??null});
    const repeated=ids.has(id);
    if(repeated)repeats++;
    ids.add(id);
    rows.push({...row,line,repeated});
  }
  return {add,finish:()=>({rows,errors,repeats})};
}

export function readUsageTable(table,lines=[]){
  const index=table.slice(0,24).findIndex(c=>canRead(mapping(c)));
  if(index<0)headerError();
  const head=table[index],cols=mapping(head),batch=collector();
  for(let i=index+1;i<table.length;i++){
    const cells=table[i];
    if(cells.every(blank))continue;
    const line=lines[i]??i+1;
    if(cells.length>head.length&&cells.slice(head.length).some(x=>!blank(x)))batch.add(null,line);
    else batch.add(Object.fromEntries([...cols].map(([field,n])=>[field,cells[n]])),line);
  }
  return batch.finish();
}

const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
function jsonReport(text){
  let json;
  try{json=JSON.parse(text);}catch{throw Error('無法讀取用量 JSON，請改用試算表。');}
  const list=Array.isArray(json)?json:json?.data;
  if(!Array.isArray(list))headerError();
  const batch=collector();
  let i=0;
  for(const bucket of list){
    const parts=Array.isArray(bucket?.results)?bucket.results:[bucket];
    for(const part of parts){
      i++;
      if(!object(part)){batch.add(null,i);continue;}
      const labels=Object.keys(part),cols=mapping(labels);
      if(!cols){batch.add(null,i);continue;}
      const row=Object.fromEntries([...cols].map(([field,n])=>[field,part[labels[n]]]));
      row.date??=bucket.start_time??bucket.date;
      row.cache??=part.input_tokens_details?.cached_tokens??part.prompt_tokens_details?.cached_tokens;
      if(object(row.cost)){
        if(row.currency&&row.cost.currency&&resolveCurrency(row.currency)!==resolveCurrency(row.cost.currency)){
          batch.add(null,i);continue;
        }
        row.currency??=row.cost.currency;
        row.cost=row.cost.value;
      }
      batch.add(row,i);
    }
  }
  return batch.finish();
}
export function readUsageText(source){
  if(source.length>8000000)rejectSize();
  const text=source.replace(/^\uFEFF/,'').trim();
  if(/^[\[{]/.test(text))return jsonReport(text);
  const data=parseDelimited(text);
  if(data.broken)throw Error('欄位引號沒有配對，請檢查用量檔。');
  return readUsageTable(data.rows);
}
export async function readUsageFile(file,{choose}={}){
  if(file.size>8000000)rejectSize();
  if(!/\.xlsx$/i.test(file.name))return readUsageText(await file.text());
  const {workbookPages}=await import('./workbook.mjs');
  const pages=workbookPages(new Uint8Array(await file.arrayBuffer()),readUsageTable,{usage:true});
  if(pages.length===1)return pages[0].read();
  if(choose)return choose(pages);
  throw Error('請只保留一張可見的用量工作表。');
}

export const modelKey=(name,code)=>JSON.stringify([name,code]);

export function usageGroups(rows,{currency,period='day',included=true,repeat=false}){
  const map=new Map(),tariffs=new Map();
  let ignored=0;
  for(const r of rows){
    if(r.repeated&&!repeat){ignored++;continue;}
    const code=r.currency||currency,estimated=r.amount===null;
    const key=JSON.stringify([period==='month'?r.date.slice(0,7):r.date,r.model,code,r.feature,r.tier,estimated]);
    const g=map.get(key)||{key,model:r.model,currency:code,feature:r.feature,tier:r.tier,estimated,from:r.date,date:r.date,
      first:r.line,count:0,exact:0n,input:0,output:0,cache:0,coins:0,problem:''};
    if(r.date>g.date)g.date=r.date;
    if(r.date<g.from)g.from=r.date;
    g.count++;
    if(included&&r.cache>r.input)g.problem='hit';
    g.input+=r.input+(included?0:r.cache);
    g.output+=r.output;g.cache+=r.cache;g.coins+=r.coins;
    if(![g.input,g.output,g.cache,g.coins].every(Number.isSafeInteger))g.problem='limit';
    if(!estimated)g.exact+=r.amount*million;
    else{
      const k=modelKey(r.model,code);
      if(!tariffs.has(k))tariffs.set(k,{key:k,model:r.model,currency:code});
    }
    map.set(key,g);
  }
  return {groups:[...map.values()],tariffs:[...tariffs.values()],ignored};
}

export function quoteGroup(group,prices={}){
  const g=group,code=g.currency;
  if(g.problem)return {problem:g.problem};
  if(!resolveCurrency(code))return {problem:'currency'};
  let total=g.exact;
  if(g.estimated){
    for(const [name,n] of [['input',g.input-g.cache],['output',g.output],['cache',g.cache]]){
      if(!n)continue;
      const rate=decimal(prices[name]);
      if(rate==null)return {problem:'rate'};
      total+=BigInt(n)*rate;
    }
  }
  const factor=10n**BigInt(digits(code));
  const minor=(total*factor+scale*million/2n)/(scale*million);
  if(!minor)return {problem:total?'tiny':'zero'};
  if(minor>1000000000000n*factor||minor>BigInt(Number.MAX_SAFE_INTEGER))return {problem:'limit'};
  return {amount:Number(minor)/Number(factor)};
}
