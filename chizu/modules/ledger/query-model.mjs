// 本機查帳。文字輸入與手動欄位共用同一份條件，送給模型的內容另外檢查權限。
import * as L from './data.mjs';
import {books} from './split.mjs';
import {toolAllows} from './ai-access.mjs';
import {validDate} from './checks.mjs';
import {amountRule,withinAmount} from './phrase.mjs';
import {queryKey,clause,omitName} from './query-language.mjs';

export const types=[
  {v:'',label:'全部收支'},{v:'out',label:'支出扣除退款'},{v:'in',label:'收入'},{v:'refund',label:'退款'}
];
const match=(s,x)=>!!x&&queryKey(s).includes(queryKey(x));
const mostSpecific=(items,text)=>items.filter(x=>x.title&&match(text,x.title))
  .sort((a,b)=>b.title.length-a.title.length)[0];
const contains=(e,x)=>[e.title,e.shop,e.note,e.cost?.model,L.catOf(e.category,e.refundOf?'out':e.type).name,
  ...(e.categoryPath||[]),...(e.tags||[]),...(e.items||[]).map(i=>i.name)].some(s=>match(s,x));
const hasWord=(e,word)=>{
  if(!word)return true;
  if(/^(衣服|衣物|服飾)$/.test(word))return ['衣服','襯衫','上衣','褲','外套','洋裝','裙','毛衣','外衣','服飾','T恤','shirt','pants','clothes','clothing','dress','jeans','coat','skirt','衣類','洋服','シャツ','ズボン','옷','의류','바지','셔츠'].some(x=>contains(e,x));
  if(/^(精華|serum|美容液|세럼)$/i.test(word))return ['精華','serum','美容液','세럼'].some(x=>contains(e,x));
  if(/^(ai|人工智慧|模型費|api)$/i.test(word))return ['api','image','tts','model3d'].includes(e.cost?.costKind)||
    /\bai\b|api|人工智慧|模型|chatgpt|claude|gemini|token/i.test([e.title,e.shop,e.note,...(e.tags||[])].join(' '));
  return contains(e,word);
};
export const choices=(ai=false)=>{
  const ok=o=>L.readable(o)&&(!ai||toolAllows(o));
  return {
    books:books().filter(b=>!b.financeProject&&ok(b)),
    accounts:L.accounts(true).filter(a=>!a.hide&&!L.isPoint(a.currency)&&ok(a)),
    cats:['out','in'].flatMap(type=>L.cats(type).map(c=>({title:c.name,id:c.id,type})))
  };
};
const typed=(s,field)=>s.match(new RegExp(field+'[是為:=]?\\s*[「"『]([^」"』]+)[」"』]'))?.[1].trim();
function named(items,field,text,rest){
  const value=typed(text,field);
  if(value){
    const found=items.filter(x=>queryKey(value)===queryKey(x.title));
    if(found.length!==1)throw Error('找不到唯一符合的'+field+'，請調整條件。');
    return found[0];
  }
  const best=mostSpecific(items,rest);
  if(best&&items.some(x=>x!==best&&queryKey(x.title)===queryKey(best.title)))throw Error(field+'有相同名稱，請手動選擇。');
  return best;
}
export function infer(q,from,to,source){
  const {text}=q;
  const tag=text.match(/#([^\s,，。；;「」#]+)/)?.[1]||typed(text,'標籤');
  let rest=clause(text);
  const shop=typed(text,'商家')||typed(text,'店家')||
    text.match(/在\s*「([^」]+)」/)?.[1]||rest.match(/在([^，,。\s]{2,24}?)(?:買|購買|消費|花了|花費|付款)/)?.[1];
  if(shop&&!text.includes('「'))rest=omitName(rest,shop);
  const namedBook=named(source.books,'帳本',text,rest);
  if(namedBook&&!typed(text,'帳本'))rest=omitName(rest,namedBook.title);
  else if(!namedBook&&/[\u3400-\u9fffA-Za-z0-9]帳本/.test(rest)&&!/我的帳本|個人帳本|年度帳本|[的查個人全看]帳本/.test(rest))
    throw Error('找不到指定帳本，請調整條件。');
  const acc=named(source.accounts,'帳戶',text,rest);
  if(acc&&!typed(text,'帳戶'))rest=omitName(rest,acc.title);
  // 已配對退款保留原支出的分類。只有明確指定「退款」分類時才查舊收入分類。
  const cat=named(source.cats.filter(c=>c.id!=='refund'||typed(text,'分類')),'分類',text,rest)
    || (/薪水|薪資|月薪/.test(rest) && source.cats.find(c=>c.id==='pay'&&c.type==='in'));
  // 有金額條件的查帳只使用帳本主幣別，避免混淆原幣與換算後的金額。
  const limits=amountRule(rest);
  if((limits.min!=null||limits.max!=null)&&
    (/US\$|USD/i.test(rest)&&L.base()!=='USD'||/NT\$|TWD/i.test(rest)&&L.base()!=='TWD'||/CN¥|CNY/i.test(rest)&&L.base()!=='CNY'||
      /¥/.test(rest)&&!['CNY','JPY'].includes(L.base())))throw Error('單筆金額請用主幣別 '+L.base()+' 填寫。');
  const type=cat?.id!=='refund'&&/退款/.test(rest)&&!/扣除退款|扣掉退款/.test(rest)?'refund':
    /收入/.test(rest)&&!/支出|收支/.test(rest)?'in':
    /支出|開銷|花了|消費/.test(rest)&&!/收入|收支/.test(rest)?'out':'';
  const term=text.replace(/(?:帳本|帳戶|分類|店家|商家|在|標籤)[是為:=]?\s*「[^」]*」/g,'').match(/「([^」]+)」/)?.[1];
  let word=typed(text,'關鍵字')||term||rest.match(/衣服|衣物|服飾|\bAI\b|人工智慧|模型費|API/i)?.[0]||
    q.keyword?.split(/[,，。]|(?:依|按|逐|每)(?:日|天|月|週|周|分類|商家|帳戶)|單筆/)[0]?.trim();
  if (!term && limits.min != null && limits.min === limits.max && /[0-9]\s*(元|塊|块)/.test(word)) word='';
  if(!term&&(word===cat?.title||word===shop))word='';
  if(!word&&!acc&&!cat&&!namedBook&&!shop&&!tag&&!type&&limits.min==null&&limits.max==null&&
    !/花|支出|開銷|收[入支]|消費|報[表告]|[週周月日年]報|統計|帳[本目]|記帳|明細|結餘|所有|月份|按[日月週周]|趨勢|半年|近(?:七|\d+|三十)天|商家|店家|支付|付款/.test(text))word=text;
  return {from,to,book:namedBook?.id||'',account:acc?.id||'',category:cat?.id||'',type,word:word||'',shop:shop||'',tag:tag||'',...limits};
}
export function validateQuery(filter,source=choices()){
  const f={...filter};
  if((!!f.from!==!!f.to)||f.from&&(!validDate(f.from)||!validDate(f.to)||f.from>f.to))
    throw Error('查不到這個日期範圍，請核對起訖日。');
  if(f.book&&!source.books.some(b=>b.id===f.book)||f.account&&!source.accounts.some(a=>a.id===f.account)||
    f.category&&!source.cats.some(c=>c.id===f.category)||!types.some(x=>x.v===f.type))
    throw Error('查帳條件已變更或無法使用，請重新選擇。');
  for(const k of ['min','max']){
    if(f[k]==null||f[k]===''){f[k]=null;continue;}
    if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(f[k]))||Number(f[k])>1e12||L.round(+f[k])!==+f[k])
      throw Error('請核對金額和幣別的小數位數');
    f[k]=+f[k];
  }
  if(f.min!=null&&f.max!=null&&(f.min>f.max||f.min===f.max&&(f.minOpen||f.maxOpen)))throw Error('金額下限不能大於上限，範圍須包含可查詢的金額。');
  for(const k of ['word','shop','tag'])f[k]=String(f[k]||'').trim().slice(0,180);
  return f;
}
export function findRows(filter,ai=false){
  const source=choices(ai),f=validateQuery(filter,source);
  const labels=[f.book&&source.books.find(x=>x.id===f.book).title,
    f.account&&source.accounts.find(x=>x.id===f.account).title,
    f.category&&source.cats.find(x=>x.id===f.category).title,f.type&&types.find(x=>x.v===f.type).label,
    f.shop&&'商家「'+f.shop+'」',f.tag&&'#'+f.tag,f.word&&'關鍵字「'+f.word+'」',
    f.min!=null&&!L.veiled()&&(f.min===f.max?'= ':f.minOpen?'> ':'≥ ')+L.fmt(f.min),
    f.max!=null&&f.max!==f.min&&!L.veiled()&&(f.maxOpen?'< ':'≤ ')+L.fmt(f.max)
  ].filter(Boolean);
  const amount=f.min!=null||f.max!=null;
  if(amount&&L.veiled())throw Error('金額已隱藏，請先在錢包顯示金額');
  let unknown=0;
  const rows=L.pick({from:f.from,to:f.to,book:f.book}).filter(e=>{
    if(e.type==='move'||L.isPoint(e.currency)||ai&&!toolAllows(e)||f.book&&e.split&&!L.mine(e))return false;
    if(f.account&&e.account!==f.account||f.category&&e.category!==f.category)return false;
    if(f.type==='in'&&(e.type!=='in'||e.refundOf)||f.type==='out'&&e.type!=='out'&&!e.refundOf||f.type==='refund'&&!e.refundOf)return false;
    if(f.shop&&!match(e.shop,f.shop)||f.tag&&!e.tags?.some(t=>queryKey(t)===queryKey(f.tag))||!hasWord(e,f.word))return false;
    if(!amount)return true;
    const base=L.inBase(e);
    if(base==null){unknown++;return false;}
    return withinAmount(L.round(base),f);
  });
  return {rows,labels,filter:f,unknown};
}
