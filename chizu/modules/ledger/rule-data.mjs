import { moneyValue } from './calc.mjs';
// 錢包前景的條件比對只做預覽。預覽和套用之間若帳單、規則或權限改變，整批回到預覽。
import {settings} from '../../core/settings.mjs';
import {store} from '../../core/store.mjs';
import {today,endOfMonth,addDays} from '../../core/time.mjs';
import {validDate,validAmount} from './checks.mjs';
import {checkedLabel} from './bank-model.mjs';
import {origins,pending,enqueue,review} from './review-data.mjs';
import {shut} from './lock.mjs';
import * as L from './data.mjs';

export const events={pending:'待確認帳單',entries:'本月交易',monthly:'每月固定收支',renew:'訂閱即將續費',monthEnd:'月度收支報告'};
export const operations={change:'套用分類',tag:'加標籤',flag:'標記待核對',draft:'建立待確認帳單',show:'顯示摘要'};
export const actionsFor=event=>event==='monthly'?['draft']:event==='entries'?['change','tag','flag']:event==='pending'?['change','tag']:['show'];
export const listRules=()=>shut()?[]:store.all('moneyrule',{archived:false}).filter(L.readable).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
const check=(ok,msg)=>{if(!ok||shut())throw Error(shut()?'請先解鎖錢包':msg);};
const plain=(s,max=50)=>checkedLabel(String(s??'').trim()).slice(0,max);
const dayOf=(s,n,min=1)=>{const raw=String(s).trim().normalize('NFKC');const d=/^\d+$/.test(raw)?Number(raw):NaN;check(Number.isInteger(d)&&d>=min&&d<=n,'請確認日期設定');return d;};
export function normalizeRule(v){
  const title=plain(v.title),event=v.event,action=v.action;
  check(title&&Object.hasOwn(events,event)&&actionsFor(event).includes(action),'請填寫規則名稱並選擇操作');
  const bookId=v.bookId||null,book=bookId&&store.get(bookId);
  check(!bookId||book?.kind==='lbook'&&book.solo&&!book.archived&&L.editable(book),'請確認這本帳可編輯');
  const type=v.type==='in'?'in':'out',currency=L.base();
  const hasAccount=!book?.financeProject&&event!=='monthEnd',account=hasAccount&&v.account||null;
  if(account)check(L.accounts().some(a=>a.id===account&&!L.isPoint(a.currency)&&a.type!=='due'),'請更換已停用的帳戶');
  const out={title,event,action,type,account,bookId,currency,source:'',category:'',shop:'',tag:'',min:null,max:null,
    assign:'',label:'',day:null,amount:null,lead:null,subject:''};
  const cats=L.cats(type);
  if(action==='change'||action==='draft'){
    check(cats.some(c=>c.id===v.assign),'請選擇套用的分類');
    out.assign=v.assign;
  }else if(action==='tag'){
    out.label=plain(v.label);
    check(out.label,'請填寫要加入的標籤');
  }
  if(event==='monthly'){
    out.subject=plain(v.subject);check(out.subject,'請填寫帳單名稱');
    out.amount=validAmount(moneyValue(v.amount,currency),currency,L.round);out.day=dayOf(v.day,31);
    check(!account||L.accOf(account).currency===currency,'請選擇與預設幣別相同的帳戶');
  }else if(event==='renew'){
    check(!bookId,'訂閱以個人帳戶為主');
    out.lead=dayOf(v.lead,90,0);
  }else if(event!=='monthEnd'){
    if(event==='pending'&&v.source){
      check(Object.hasOwn(origins,v.source),'請確認帳單來源');
      out.source=v.source;
    }
    out.shop=plain(v.shop);out.tag=plain(v.tag);
    if(v.category){check(cats.some(c=>c.id===v.category),'請確認原分類');out.category=v.category;}
    for(const k of ['min','max'])if(v[k]!=null&&String(v[k]).trim()!==''){
      const n=moneyValue(v[k],currency);
      check(Number.isFinite(n)&&n>=0,'金額範圍須為非負數');
      out[k]=n;
    }
    check(out.min==null||out.max==null||out.min<=out.max,'最低金額不能高於最高金額');
  }
  return out;
}
export function saveRule(v,id){
  const rule=normalizeRule(v);
  if(!id)return store.create('moneyrule',rule,{label:'儲存財務規則'});
  check(listRules().some(x=>x.id===id&&x.bookId===rule.bookId),'原規則已移除或帳本改變');
  return store.update(id,rule,{label:'修改財務規則'});
}
function matches(row,r){
  if((row.bookId||null)!==r.bookId||!L.editable(row)||row.type!==r.type||row.refundOf||row.split||row.adjust||row.transferHint||
     row.feeFor||row.incomeFeeFor||row.bankFeeFor||row.settle||L.isPoint(row.currency))return false;
  if(r.source&&row.origin!==r.source||r.account&&row.account!==r.account||r.category&&row.category!==r.category)return false;
  if(r.shop&&!String(row.shop||row.title||'').toLowerCase().includes(r.shop.toLowerCase())||r.tag&&!row.tags?.includes(r.tag))return false;
  if(r.min!=null||r.max!=null){
    const n=L.inBase(row);if(n==null||r.min!=null&&n<r.min||r.max!=null&&n>r.max)return false;
  }
  if(r.action==='tag')return !row.tags?.includes(r.label);
  if(r.action==='change')return row.category!==r.assign&&!L.refundsOf(row.id).length;
  return !row.reviewFlag;
}

export function previewRule(id,date=today()){
  const saved=listRules().find(x=>x.id===id);
  check(saved&&validDate(date),'找不到規則或日期有誤');
  const r=normalizeRule(saved),month=L.monthKey(date),[from,to]=L.monthSpan(month);
  check(saved.currency===r.currency||r.amount==null&&r.min==null&&r.max==null,'預設幣別已變動，請先修改金額條件');
  let rows=[],warn='',flags=new Map();
  if(r.event==='monthly'){
    const y=date.slice(0,7),dd=Math.min(r.day,Number(endOfMonth(date).slice(-2)));
    const when=y+'-'+String(dd).padStart(2,'0'),key=id+'@'+y;
    const exists=store.all('moneydraft').some(x=>x.ruleKey===key)||store.all('expense').some(x=>x.ruleKey===key);
    const entry={type:r.type,title:r.subject,amount:r.amount,date:when,currency:r.currency,account:r.account,bookId:r.bookId,category:r.assign,ruleKey:key};
    if(exists)warn='這個月已經產生過這筆帳單。';
    else if(L.twin(entry)||pending().some(e=>e.title===entry.title&&e.amount===entry.amount&&e.date===when&&e.currency===entry.currency&&e.type===r.type&&(e.bookId||null)===r.bookId))warn='已有同名同額的帳單，請先核對。';
    else rows=[entry];
  }else if(r.event==='renew'){
    const end=addDays(date,r.lead);
    rows=L.subs().filter(s=>L.live(s)&&L.asOf(s)==='sub'&&!s.bookId&&s.next<=end&&(!r.account||r.account===s.account))
      .sort((a,b)=>a.next.localeCompare(b.next));
  }else{
    const drafts=r.event==='pending';
    const all=(drafts?pending():L.pick({book:r.bookId,from,to})).filter(x=>(x.bookId||null)===r.bookId&&x.type!=='move');
    if(r.event==='monthEnd')rows=all;
    else{
      rows=all.filter(x=>matches(x,r));
      if(drafts){
        flags=review(all);
        const count=rows.length;
        rows=rows.filter(x=>['ready','uncategorized'].includes(flags.get(x.id)?.state));
        if(count!==rows.length)warn='有 '+(count-rows.length)+' 筆可能重複或需核對，留在待確認中心。';
      }
    }
  }
  return {r,id,date,rows,warn,signature:JSON.stringify([saved.version,r,rows.map(x=>x.id?[x.id,x.version]:x)])};
}

export function applyRule(snapshot,chosen){
  check(!L.veiled(),'請先顯示金額。');
  if(snapshot.suggested)check(suggests(snapshot.id)&&snapshot.date===today(),'規則已關閉或日期變更，請重新核對。');
  const now=previewRule(snapshot.id,snapshot.date);
  const {r,rows}=now;
  check(snapshot.signature===now.signature,'資料已變更，請重新試跑。');
  check(r.action!=='show'&&rows.length,'沒有可套用的帳單。');
  const targets=r.action==='draft'?rows:rows.filter(x=>chosen.has(x.id));
  check(targets.length>0&&targets.length<=500,'每次請選擇 1 至 500 筆。');
  store.tx('手動套用財務規則',()=>{
    if(r.action==='draft'){
      const [d]=enqueue(targets,'fixed');
      store.update(d.id,{ruleKey:targets[0].ruleKey});
    }else{
      for(const x of targets){
        const patch=r.action==='flag'?{reviewFlag:true}:r.action==='tag'?{tags:[...new Set([...(x.tags||[]),r.label])]}:{category:r.assign,categoryPath:null};
        if(x.kind==='expense')L.verifyEntry({...x,...patch},x);
        store.update(x.id,patch);
      }
    }
    store.update(now.id,{lastRun:{at:new Date().toISOString(),count:targets.length}});
  },{source:'ledger:rule'});
  return targets.length;
}

// 這項同意獨立於規則與匯入的帳單。唯讀比對不會啟動背景工作。
const key='ledger.ruleSuggestions';
export const suggests=id=>!!settings.get(key,{})[id]?.on;
export function setSuggestion(id,on){
  check(!L.veiled()&&listRules().some(r=>r.id===id&&L.editable(r)),'請解鎖財務規則。');
  settings.set(key,(old={})=>{
    const next={...old};
    if(on)next[id]={on:true};else delete next[id];
    return next;
  });
}
export function skipToday(id){
  if(!suggests(id)||L.veiled())return;
  settings.set(key,old=>({...old,[id]:{on:true,skip:today()}}));
}
export function suggestions(date=today()){
  if(L.veiled())return [];
  const prefs=settings.get(key,{});
  if(!Object.keys(prefs).length)return [];
  const out=[];
  for(const r of listRules()){
    if(!prefs[r.id]?.on||prefs[r.id]?.skip===date||!L.editable(r)||r.account&&L.accOf(r.account)?.hide)continue;
    if(r.event==='monthEnd'&&date!==L.monthSpan(L.monthKey(date))[1])continue;
    if(r.event==='monthly'&&Number(date.slice(-2))<Math.min(r.day,Number(endOfMonth(date).slice(-2))))continue;
    try{
      const result=previewRule(r.id,date);
      if(result.rows.length)out.push({...result,suggested:true});
    }catch{
      // 帳本或條件有變時沿用編輯器檢查，不阻塞首頁。
    }
  }
  return out;
}
