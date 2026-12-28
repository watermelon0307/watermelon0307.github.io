// 匯出、匯入 CSV。匯入先給你看前幾筆，按了才放進來。
import { html, useState, useMemo, useLayoutEffect } from '../../core/lib.mjs';
import { me } from '../../core/account.mjs';
import { activeTarget,targetOf } from './capture-target.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { tr } from '../../core/lang.mjs';
import { titleOf } from '../../core/registry.mjs';
import { checkpoint } from '../../core/checkpoint.mjs';
import { Icon, Btn, Select, Field, Input, Check, confirm, sheet, toast, download, pickFiles, useMore } from '../../core/ui.mjs';
import {enqueue,pending,origins} from './review-data.mjs';
import {needsTime} from './checks.mjs';
import {currentDay} from './rollover.mjs';
import { statement, separate } from './statements.mjs';
import { fields, mapFields } from './columns.mjs';
import { fixRow } from './import-fix.mjs';
import { toEntries } from './import-model.mjs';
import { newId } from '../../core/id.mjs';
import { Currency } from './currency-select.mjs';
import { matchRefunds,batchProtection } from './link-refunds.mjs';
import { books } from './split.mjs';
import { shut,bookShut } from './lock.mjs';
import { scrubBankText } from './bank-model.mjs';
import { toDelimited } from '../../calc/delimited.mjs';
import * as L from './data.mjs';

export const SAY = { out: '支出', in: '收入', move: '轉帳' };
export {toEntries};
const HEAD = ['日期', '時間', '類型', '分類', '名稱', '金額', '幣別', '帳戶', '轉到', '備註', '店家', '標籤', '必要', '我的份', '發票', '匯率', '換算幣別','交易編號','原交易編號','轉入幣別','轉入金額','轉入日期','轉入編號','轉入發票'];
export function csvRows(l,{omitAccounts=false}={}) {
  const name = (id) => !omitAccounts&&id&&store.peek(id)?.kind==='account'&&!store.peek(id).hide?titleOf(store.peek(id)):'';
   return [HEAD, ...l.map((e) => [e.date, e.time || '', e.refundOf ? '退款' : SAY[e.type], e.type === 'move' ? '' : L.catOf(e.category, e.type).name, e.title || '', e.amount, e.currency || L.base(), name(e.account), name(e.to), e.note || '', e.shop || '', (e.tags || []).join('、'), e.type === 'out' ? (L.needOf(e) ? '必要' : '想要') : '', e.split ? L.round(L.mine(e), e.currency) : '', e.invoice || '', e.rate || '', e.rateTo || '',e.reference||'',e.originalRef||'',
     ...(e.type==='move'&&!omitAccounts&&name(e.to)&&name(e.account)?
       [e.targetCur||e.currency,e.targetAmount||e.amount,e.targetDate||e.date,e.targetReference||'',e.targetInvoice||'']:['','','','',''])
   ])];
}
export function exportCSV() {
  if(L.veiled())return toast('請先顯示金額，再匯出帳單。');
  const l = L.pick({}); if (!l.length) return toast('還沒有紀錄可以匯出');
  download('﻿' + toDelimited(csvRows(l), ',', { guard: true }), `收支-${today()}.csv`, 'text/csv;charset=utf-8'); toast(`匯出 ${l.length} 筆`);
}

export async function cloudStatement(){
  if(L.veiled())return toast('顯示金額後才能預覽檔案。');
  const owner=me.peek().id,allowed=()=>owner===me.peek().id&&!L.veiled();
  const {cloudFile}=await import('../../connect/cloud-file.mjs');
  if(!allowed())return;
  const f=await cloudFile('bill',allowed);
  if(f&&allowed())return importCSV(f);
}
export async function importCSV(input,{account,bookId,reconcile=false,beforePreview=()=>true}={}) {
  if(L.veiled()){toast('顯示金額後才能預覽檔案。');return false;}
  const owner=me.peek().id,scope=targetOf(bookId,account);
  // 已經遮蔽或失去授權的檔案必須重新選取。切回原帳號也不能讓退場中的視窗重新顯示。
  let expired=false;
  const current=()=>{
    if(owner!==me.value.id||!activeTarget(scope)||L.veiled())expired=true;
    return !expired;
  };
  if(!current()){toast('請確認帳本及帳戶是否可以使用。',{tone:'warn'});return false;}
  const [f]=input instanceof File?[input]:await pickFiles({accept:'.csv,.txt,.tsv,.xlsx,.pdf,.json,.jsonl,.ndjson,.qif,.ofx,.qfx,.mt940,.sta,.xml,text/csv,application/json'});
  if(!f||!current()||!beforePreview())return false;
  const pdf=/\.pdf$/i.test(f.name)||f.type==='application/pdf';
  const open=body=>{
    if(!current()||!body)return false;
    if(body.length<2)throw Error('沒有可讀的交易列。');
    if(body.length>50001)throw Error('最多匯入 50,000 筆，請分成幾份再試。');
    const a=account&&L.accounts().find(x=>x.id===account);
    if(account&&!a)throw Error('帳戶已封存或移除，請重新選擇。');
    const profile={...body.profile,reconcile,pdf,...(bookId&&{bookId,currency:body.profile?.currency||scope.currency}),...(a&&{account:a.id,currency:body.profile?.currency||a.currency})};
    const head=body[0].map(String),rows=body.slice(1);
    sheet(({close})=>html`<${Import} profile=${profile} currentOwner=${current} head=${head} rows=${rows} skipped=${body.skipped||0} close=${close}/>`,
      {title:'匯入帳單',sub:pdf?'PDF':body.worksheet||scrubBankText(f.name),icon:'upload',size:'l',privateArea:'money'});
    return true;
  };
  const failed=e=>{if(current())toast(e.message||'這個檔案讀不到，請改用 CSV。',{tone:'warn'});};
  try {
    if(pdf){
      if(f.size>25000000)throw Error('附件超過 25 MB，請先分段。');
      const {openPDFPicker}=await import('./pdf-picker.mjs');
      if(!current()||!beforePreview())return false;
      const ticket=openPDFPicker(f,current);
      ticket?.done?.then(open).catch(failed);
      return !!ticket;
    }
    const rows=await statement(f,{choose:async (pages,combine)=>{
      const {chooseWorkbookPage}=await import('./workbook-picker.mjs');
      return chooseWorkbookPage(pages,()=>current()&&beforePreview(),{combine});
    }});
    return beforePreview()&&open(rows);
  }catch(e){if(beforePreview())failed(e);return false;}
}

const inBook=id=>L.pick({book:id}).filter(x=>(x.bookId||'')===(id||''));
const draftsIn=id=>pending().filter(e=>(e.bookId||'')===(id||''));
// 退款有自己的匯率時依該筆換算。若缺少才取用原單，與待確認入帳的規則一致。
const withRate=(row,original)=>!row.rate&&original?.rate?
  {...row,rate:original.rate,rateTo:original.rateTo}:row;
export function saveBatch(list,origin='file'){
  if(!list.length||shut())return;
  const batchId=newId('batch'),bookId=list[0].bookId||null;
  if(list.some(x=>(x.bookId||null)!==bookId||!L.editable(x))||bookId&&!store.get(bookId)?.solo)
    throw Error('帳本資料已變動，請重新選擇檔案。');
  // 到期日未到的明細保留草稿，不動資產或預算。兩端到帳日不同時要等較晚的一端。
  const day=today(),later=list.filter(e=>needsTime(e,day)),ready=list.filter(e=>!needsTime(e,day));
  const {linked,over}=matchRefunds(ready,inBook(bookId));
  if(over.size)throw Error('有退款加總超出原金額，請先取消勾選並核對。');
  const saved=new Map();
  store.tx(`匯入 ${list.length} 筆收支`,()=>{
    if(later.length)enqueue(later,origin,batchId);
    for(const o of ready)if(!linked.has(o))saved.set(o,L.save({...o,batchId}));
    for(const [o,item] of linked){
      const e=saved.get(item)||item;
      L.save({...withRate(o,e),batchId,refundOf:e.id,category:e.category,categoryPath:e.categoryPath,
        account:o.account||e.account,shop:o.shop||e.shop,projectId:e.projectId});
    }
  });
  return batchId;
}

export function batches({details=false}={}){
  if(shut())return [];
  const by=new Map(),all=store.all('expense');
  const reason=batchProtection(all,{items:store.all('possession'),orders:store.all('moneyorder'),days:store.all('moneyday'),
    drafts:store.all('moneydraft').filter(r=>!r.processed),canEdit:L.editable});
  for(const e of [...all,...pending()]){
    if(!e.batchId||!L.readable(e))continue;
    const b=by.get(e.batchId)||{id:e.batchId,date:e.createdAt,count:0,waiting:0,remove:[],...(details&&{entries:[]})};
    b.count++;
    if(e.kind==='moneydraft')b.waiting++;
    if(e.createdAt>b.date)b.date=e.createdAt;
    const keep=reason(e);
    if(!keep)b.remove.push(e.id);
    if(details)b.entries.push({e,keep});
    by.set(b.id,b);
  }
  return [...by.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
export function undoBatch(id,expected){
  if(shut())return 0;
  const batch=batches({details:!!expected}).find(x=>x.id===id);
  if(expected&&(batch?.remove.length!==expected.size||
    !batch.entries.every(({e,keep})=>keep||expected.has(e)))){
    throw Error('帳單有變動，請重新核對撤回明細。');
  }
  if(!batch?.remove.length)return 0;
  store.remove(batch.remove,{label:'撤銷帳單匯入'});
  return batch.remove.length;
}

const localTime=stamp=>{
  const d=new Date(stamp);
  if(!Number.isFinite(+d))return '';
  const pad=v=>String(v).padStart(2,'0');
  return d.getFullYear()+'.'+pad(d.getMonth()+1)+'.'+pad(d.getDate())+' · '+[d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join(':');
};
const source=e=>e.cost?.model&&e.tags?.includes('模型用量')?'模型用量':
  Object.hasOwn(origins,e.origin)?origins[e.origin]:'匯入帳單';
// 同一秒匯入的不同批次也應易於分辨。只顯示本次可移除項目，保持受遮蔽、帳本鎖與身分切換控制。
function UndoPreview({owner,expected}){
  if(owner!==me.value.id||L.veiled())return null;
  const few=[];
  for(const e of expected){
    if(!L.readable(e)||store.get(e.id)!==e)return null;
    few.push(e);
    if(few.length===3)break;
  }
  return html`<div class="le-undo-preview">
    ${few.map(e=>html`<div key=${e.id}><span translate="no">${L.nameOf(e)}</span>
      <b>${L.fmt(e.amount,e.currency)}</b></div>`)}
    ${expected.size>few.length&&html`<small>還有 ${expected.size-few.length} 筆</small>`}
  </div>`;
}
function HistoryGroup({batch:b}){
  const [expanded,open]=useState(false),[limit,more]=useMore(expanded?b.count:0,20);
  const veiled=L.veiled(),kept=b.count-b.remove.length;
  const first=b.entries[0].e,labels=[...new Set(b.entries.map(({e})=>source(e)))];
  const title=labels.length===1?labels[0]:'多種來源';
  const posted=b.entries.some(({e})=>e.draftId);
  const remove=async()=>{
    const owner=me.peek().id;
    const expected=new Set(b.entries.filter(x=>!x.keep).map(x=>x.e));
    const info=[tr(title),posted&&tr('核對入帳'),localTime(b.date)].filter(Boolean).join(' · ');
    const text=[info,tr(`會移動 ${expected.size} 筆到垃圾桶。`),kept&&tr(`另有 ${kept} 筆保留。`)].filter(Boolean).join(' ');
    const body=html`<${UndoPreview} owner=${owner} expected=${expected}/>`;
    if(!await confirm({title:'撤銷這批匯入？',text,body,ok:'撤銷匯入',danger:true}))return;
    if(me.peek().id!==owner||shut())return;
    try{
      const n=undoBatch(b.id,expected);
      if(n)toast(`已撤回 ${n} 筆`,{undo:true});
    }catch(e){toast(e.message,{tone:'warn'});}
  };
  return html`<section class="le-import-batch">
    <header>
      <div><b>${title}${posted&&' · 核對入帳'}</b><time dateTime=${b.date}>${localTime(b.date)}</time></div>
      <${Btn} size="s" disabled=${!b.remove.length} onClick=${remove}>撤回 ${b.remove.length} 筆</${Btn}>
    </header>
    <button type="button" class="le-batch-more" aria-expanded=${expanded} onClick=${()=>open(!expanded)}>
      <span>${b.count} 筆${b.waiting?' · 待確認 '+b.waiting+' 筆':''}${kept?' · 保留 '+kept+' 筆':''}</span>
      <span>${expanded?'收起明細':'查看明細'}</span>
    </button>
    ${!expanded&&!veiled&&html`<small translate="no">${L.nameOf(first)}${b.count>1?' …':''}</small>`}
    ${expanded&&html`<div class="le-batch-details">${b.entries.slice(0,limit).map(({e,keep})=>html`<div key=${e.id}>
      <div><b translate="no">${veiled?'••••':L.nameOf(e)}</b><span>${L.fmt(e.amount,e.currency)}</span></div>
      <small>${[e.date,e.kind==='moneydraft'?'待確認':e.refundOf?'退款':SAY[e.type],!veiled&&e.bookId&&store.get(e.bookId)?.title]
        .filter(Boolean).join(' · ')}</small>
      ${keep&&html`<strong>保留 · ${keep}</strong>`}
    </div>`)}${more}</div>`}
  </section>`;
}
function History(){
  const list=batches({details:true}),[n,more]=useMore(list.length,16);
  if(shut())return null;
  return html`<div class="le-main le-batch-list">
    <p class="cz-dim">只撤回未修改、沒有其他關聯的項目。草稿確認後，請從「核對入帳」那一批撤回。</p>
    ${list.slice(0,n).map(b=>html`<${HistoryGroup} key=${b.id} batch=${b}/>`)}${more}
    ${!list.length&&html`<p>沒有可撤銷的匯入紀錄</p>`}
  </div>`;
}
export const historySheet=()=>sheet(()=>html`<${History}/>`,
  {title:'帳單匯入紀錄',icon:'history',size:'m',privateArea:'money'});

const validRate=v=>/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(v).trim())&&Number.isFinite(+v)&&+v>0;
function Import({head,rows,skipped,close,profile,currentOwner}){
  const [map,setMap]=useState(()=>mapFields(head)), [config,setConfig]=useState({account:'',currency:L.base(),order:'ymd',rates:{},sign:'auto',bookId:'',...profile});
  const [page,setPage]=useState(0), [manual,setManual]=useState({}),[cats,categorize]=useState({}),[busy,wait]=useState(false);
  const [edits,change]=useState(()=>new Map()),[section,turn]=useState(0);
  // 隱藏金額或切換身份時結束整個預覽，避免下次顯示時又展開上一份帳單。
  const destination=useMemo(()=>targetOf(config.bookId,config.account),[config.bookId,config.account]);
  const active=()=>currentOwner()&&activeTarget(destination);
  const visible=active();
  useLayoutEffect(()=>{if(!visible)close();},[visible]);
  const eligible=books().filter(b=>b.solo&&!bookShut(b)&&b.role!=='view');
  const existing=inBook(config.bookId),waiting=draftsIn(config.bookId),day=currentDay();
  // 欄位輸入到一半也保留可核對的交易與幣別，避免輸入框跟著消失。
  const rates=Object.fromEntries(Object.entries(config.rates).filter(([,v])=>validRate(v)));
  const {out:parsed,bad,problems,error,sources,positions,signed,categoryTitles}=useMemo(()=>{
    if(!visible)return {};
    try{return toEntries(rows,map,{...config,rates},{edits});}
    catch(e){return {out:[],bad:0,problems:[],error:e.message};}
  },[rows,map,config,edits,visible,store.all('account').map(a=>a.id+a.version).join(),eligible.map(b=>b.id+b.version).join()]);
  if(!visible)return null;
  if(error)return html`<p role="alert">${error}</p>`;
  const repeats=new Set(separate(parsed,[...existing,...waiting],categoryTitles).repeats), on=i=>manual[positions[i]]??!repeats.has(parsed[i]);
  const selected=parsed.map((e,i)=>{
    const cat=cats[positions[i]];
    return cat?.type===(e.refundOf?'out':e.type)?{...e,category:cat.id}:e;
  });
  const out=selected.filter((e,i)=>on(i));
  const future=out.filter(e=>needsTime(e,day)),ready=out.filter(e=>!needsTime(e,day));
  const origin=config.account?'bank':'file';
  const {linked,over}=matchRefunds(out,existing);
  const omitLater=()=>{
    const next={...manual};
    parsed.forEach((e,i)=>{if(needsTime(e,day))next[positions[i]]=false;});
    setManual(next);
  };
  const options=[{v:-1,label:'沒有'},...head.map((h,i)=>({v:i,label:h||`第 ${i+1} 欄`}))];
  const foreign=[...new Set(parsed.filter(x=>x.currency!==L.base()).map(x=>x.currency))];
  const invalidRate=foreign.some(c=>config.rates[c]&&!validRate(config.rates[c]));
  const source=n=>rows[n].excelSource||'資料第 '+(rows[n].sourceRow??n+2)+' 列';
  const canFix=map.date>=0&&[map.amount,map.debit,map.credit].some(n=>n>=0);
  const fix=async n=>{
    if(!canFix||busy||!active())return;
    const paired=linked.get(selected[positions.indexOf(n)]);
    const original=paired&&{date:paired.date,currency:paired.currency,rate:paired.rate,rateTo:paired.rateTo};
    const delta=await fixRow({row:rows[n],where:source(n),map,config:{...config,rates},original,signed,patch:edits.get(n),active});
    if(!delta||!active())return;
    const revised=new Map(edits);
    if(Object.keys(delta).length)revised.set(n,delta);else revised.delete(n);
    // 用來源列而非畫面順序保留其他項目的勾選與分類。修正這列後重新判斷查重。
    const keep={...manual};
    if(keep[n]!==false)delete keep[n];
    setManual(keep);change(revised);
    const at=positions.findIndex(row=>row>=n);
    setPage(Math.floor((at<0?positions.length:at)/20));
  };
  const set=async(patch,field=false)=>{
    if(!active()||busy)return;
    const previous=field?map:config;
    if(Object.entries(patch).every(([key,v])=>previous[key]===v))return;
    if(edits.size&&(field||'order' in patch||'decimalComma' in patch)){
      if(!await confirm({title:'重新對應欄位？',text:'這會清除手動修正的 '+edits.size+' 列，依原檔重新判讀。',ok:'重新對應'})||!active())return;
      change(new Map());
    }
    if(field){
      const v=Object.values(patch)[0],old=Object.entries(map).find(([,i])=>i===v);
      setMap({...map,...(v>=0&&old&&{[old[0]]:-1}),...patch});
    }else setConfig({...config,...patch});
    if('rates' in patch)return;
    // 換帳本或調整收支方向後，重新查重，不要把已取消的列重新勾上。
    setManual(Object.fromEntries(Object.entries(manual).filter(([,v])=>v===false)));
    if(field)categorize({});
    setPage(0);turn(0);
  };
  const holding=config.reconcile||!ready.length&&future.length>0;
  const pages=Math.max(1,Math.ceil(parsed.length/20)), bill=holding?out:ready;
  const total=L.total(linked.size?bill.map(x=>withRate(x,linked.get(x))):bill);
  const currentPage=Math.min(page,pages-1);
  const groups=Math.max(1,Math.ceil(problems.length/20)),group=Math.min(section,groups-1);
  const defer=()=>{
    if(busy||invalidRate||!active())return;
    try{
      const rows=enqueue(out,origin,newId('batch'));
      toast('已保留 '+rows.length+' 筆待確認帳單',{undo:true,action:{label:'查看',run:()=>location.hash='#/ledger/review'}});
      close();
    }catch(e){toast(e.message,{tone:'warn'});}
  };
  const submit=async()=>{
    if(!active()||busy||invalidRate||!ready.length||future.length>2000||over.size||out.some(e=>e.transferHint)||config.reconcile)return;
    wait(true);
    try{
      await checkpoint('匯入收支之前');
      if(!active())return toast('請確認帳本及帳戶是否可以使用。',{tone:'warn'});
      const seen=new Set([...existing,...waiting]);
      const current=[...inBook(config.bookId),...draftsIn(config.bookId)];
      if(day!==today()||current.length!==seen.size||current.some(x=>!seen.has(x)))return toast('帳目剛有變動，請重新確認預覽。');
      if(saveBatch(out,origin)){
        toast('放進 '+ready.length+' 筆'+(future.length?' · 待確認 '+future.length+' 筆':''),
          {undo:true,icon:'check-circle',action:future.length?{label:'查看',run:()=>location.hash='#/ledger/review'}:null});
        close();
      }
    } catch(e){toast(e.message||'無法匯入，請稍後再試',{tone:'bad'});}
    finally{wait(false);}
  };
  return html`<div class="le-imp le-import">
    ${config.label&&html`<b>${config.label} · 相容欄位</b>`}
    <p class="cz-dim">檔案在本機整理。請核對欄位、幣別和收支方向，確認後才會記帳。</p>
    <label class="le-pairline"><span>先對帳，保留轉帳候選</span><input type="checkbox" checked=${!!config.reconcile} onChange=${e=>set({reconcile:e.target.checked})}/></label>
    ${config.reconcile&&html`<p class="cz-dim">相同交易預設略過。選取的交易會先存入待確認，可配對轉帳、退款和手續費。</p>`}
    <div class="le-fields">
      ${eligible.length>0&&html`<${Field} label="匯入帳本"><${Select} label="匯入帳本" value=${config.bookId}
        options=${[{v:'',label:'個人收支'},...eligible.map(b=>({v:b.id,label:b.title}))]}
        onChange=${bookId=>set({bookId,...(eligible.find(b=>b.id===bookId)?.financeProject&&{account:''}),currency:profile.currency||eligible.find(b=>b.id===bookId)?.currency||L.base()})}/></${Field}>`}
      ${eligible.find(b=>b.id===config.bookId)?.financeProject?html`<p class="cz-dim">明細只記入專案，不動個人帳戶。</p>`:html`<${Field} label="記入帳戶"><${Select} label="記入帳戶" value=${config.account} options=${[{v:'',label:'依帳戶名稱配對'},...L.accounts().filter(a=>!L.isPoint(a.currency)&&a.type!=='due').map(a=>({v:a.id,label:titleOf(a)}))]} onChange=${account=>set({account})}/></${Field}>`}
      <${Field} label="未填幣別時"><${Currency} value=${config.currency} onChange=${currency=>set({currency})}/></${Field}>
    </div>
    <details open=${!parsed.length}><summary>對應資料欄位</summary><div class="le-fields">
      ${fields.filter(([k])=>config.reconcile||k!=='to'&&!k.startsWith('target')).map(([k,n])=>html`<${Field} key=${k} label=${n}><${Select} label=${n} size="s" value=${map[k]} options=${options} onChange=${v=>set({[k]:v},true)}/></${Field}>`)}
      <${Field} label="日期順序"><${Select} label="日期順序" value=${config.order} options=${[{v:'ymd',label:'年 / 月 / 日'},{v:'mdy',label:'月 / 日 / 年'},{v:'dmy',label:'日 / 月 / 年'}]} onChange=${order=>set({order})}/></${Field}>
      <${Field} label="沒有收支欄時"><${Select} label="沒有收支欄時" value=${config.sign} options=${[{v:'auto',label:'自動判斷'},{v:'signed',label:'正收入、負支出'},{v:'expense',label:'全部支出'},{v:'income',label:'全部收入'}]} onChange=${sign=>set({sign})}/></${Field}>
    </div>
    <label class="le-pairline"><span>信用卡負數代表退款</span><input type="checkbox" checked=${!!config.card} onChange=${e=>set({card:e.target.checked})}/></label>
    <label class="le-pairline"><span>逗號表示小數點</span><input type="checkbox" checked=${config.decimalComma||false} onChange=${e=>set({decimalComma:e.target.checked})}/></label>
    </details>
    ${foreign.map(c=>html`<${Field} key=${c} row label=${`1 ${c} 換成 ${L.base()}`}
      hint=${parsed.some(e=>e.currency===c&&e.refundOf&&e.originalRef)?'選填。留空時，已配對退款優先沿用原單匯率。':'只用於沒有匯率的交易。'}>
      <${Input} class="le-in-s" inputmode="decimal" placeholder=${L.rateFor(c)?'常用 '+L.rateFor(c):'選填'} value=${config.rates[c]??''} onInput=${n=>set({rates:{...config.rates,[c]:n}})}/>
    </${Field}>`)}
    ${invalidRate&&html`<p class="le-warn" role="alert">請輸入大於零的匯率，或清空後使用預設值。</p>`}
    ${(bad+skipped)>0 && html`<details><summary>略過 ${bad+skipped} 列</summary>
      ${skipped>0&&html`<p class="cz-dim">${skipped} ${profile.pdf?'列未帶入，請對照 PDF 核對補列。':'列已取消、未完成或不計收支。'}</p>`}
      ${bad>0&&!canFix&&html`<p class="cz-dim">請先對應日期和金額欄位。</p>`}
      ${problems.slice(group*20,group*20+20).map(x=>html`<div key=${x.row} class="le-fix-problem">
        <p class="cz-dim">${source(x.row-2)} · ${x.why}</p>
        ${canFix&&!/轉帳|繳款|轉出|到帳/.test(x.why)&&html`<${Btn} size="s" disabled=${busy} aria-label=${'修正'+source(x.row-2)} onClick=${()=>fix(x.row-2)}>修正</${Btn}>`}
      </div>`)}
      ${groups>1&&html`<div class="le-pairline"><${Btn} size="s" disabled=${!group} onClick=${()=>turn(group-1)}>往前</${Btn}>
        ${group+1} / ${groups}<${Btn} size="s" disabled=${group===groups-1} onClick=${()=>turn(group+1)}>往後</${Btn}></div>`}
    </details>`}
    <p>${parsed.length} 筆可預覽 · 疑似重複 ${repeats.size} 筆</p>
    ${edits.size>0&&html`<small class="cz-dim" role="status">已修正 ${edits.size} 列，請核對勾選項目和合計。</small>`}
    ${future.length>0&&html`<div class="le-hold le-import-next">
      <small>${future.length} 筆尚未到入帳日，先留在待確認，到期後由你確認。</small>
      <${Btn} size="s" kind="plain" onClick=${omitLater}>略過未來的交易</${Btn}>
    </div>`}
    ${parsed.some(e=>e.refundOf)&&html`<p class="cz-dim">已配對 ${linked.size} 筆原交易。其餘退款會沖減指定分類。</p>`}
    ${over.size>0&&html`<p class="le-warn" role="alert">有 ${over.size} 筆退款超過原交易餘額，請先核對並取消勾選。</p>`}
    ${parsed.slice(currentPage*20,currentPage*20+20).map((e,n)=>{
      const i=currentPage*20+n, index=positions[i], t=e.refundOf?'out':e.type, paired=linked.get(selected[i]),c=paired?.category||selected[i].category;
      const clickable=canFix&&!e.transferHint&&e.type!=='move';
      const converted=L.inBase(withRate(e,paired));
      const Name=clickable?'button':'span';
      return html`<div class="le-preview" key=${index}>
        <${Check} on=${on(i)} label=${`匯入第 ${i+1} 筆`} disabled=${busy} onChange=${v=>setManual({...manual,[index]:v&&!repeats.has(e)?undefined:v})}/>
        <${Name} class="le-row-t" type=${clickable?'button':undefined}
          disabled=${clickable&&busy} aria-label=${clickable?'修正第 '+(i+1)+' 筆，'+L.nameOf(e):undefined}
          onClick=${clickable?()=>fix(index):undefined}>
          <span class="le-preview-name"><b translate=${e.title?'no':null}>${L.nameOf(e)}</b>${clickable&&html`<${Icon} n="pencil"/>`}
            ${edits.has(index)&&html`<small class="le-fix-flag">已修正</small>`}</span>
          <small>${e.date} · ${needsTime(e,day)?'未到期 · ':''}${e.transferHint?'可能是轉帳':e.refundOf?'退款':SAY[e.type]}${repeats.has(e)?' · 疑似重複':''}${paired?' · 已配對原交易':over.has(selected[i])?' · 超過可退金額':''}</small>
          ${sources?.[i]&&html`<small class="le-excel-source" translate="no">${sources[i]}</small>`}
        </${Name}>
        <span class="le-a"><b>${L.fmt(e.amount,e.currency)}</b>${e.targetAmount?html`<small>→ ${L.fmt(e.targetAmount,e.targetCur)}</small>`:e.currency!==L.base()&&html`<small>${converted!=null?L.fmt(converted):'缺匯率'}</small>`}</span>
        ${e.type==='move'?html`<small>${L.accOf(e.account)?.title} → ${L.accOf(e.to)?.title}</small>`:html`<${Select} label=${`第 ${i+1} 筆分類`} size="s" disabled=${busy||!!paired} value=${c} placeholder=${c||'未分類'} options=${L.cats(t).map(x=>({v:x.id,label:x.name}))} onChange=${id=>categorize({...cats,[index]:{type:t,id}})}/>`}
      </div>`;
    })}
    ${pages>1&&html`<div class="le-pairline"><${Btn} size="s" disabled=${currentPage===0} onClick=${()=>setPage(currentPage-1)}>上一頁</${Btn}>${currentPage+1} / ${pages}
      <${Btn} size="s" disabled=${currentPage===pages-1} onClick=${()=>setPage(currentPage+1)}>下一頁</${Btn}></div>`}
    <div class="le-hold"><${Btn} size=${holding?undefined:'s'} kind=${holding?'primary':'soft'} icon="inbox" disabled=${busy||invalidRate||!out.length||out.length>2000} onClick=${defer}>存到待確認</${Btn}>
      ${out.length>2000&&html`<small>待確認每批最多 2,000 筆。</small>`}
    </div>
    <footer><span class="cz-side">${holding?'暫不入帳 · ':''}支出 ${L.fmt(total.out)} · 收入 ${L.fmt(total.in)}${total.miss?` · ${total.miss} 筆未換算`:''}</span>
      <span class="sp"/>${!holding&&html`
        <${Btn} kind="primary" busy=${busy} disabled=${invalidRate||!ready.length||over.size>0||future.length>2000} onClick=${submit}>
          放進 ${ready.length} 筆${future.length?' · 保留 '+future.length+' 筆':''}
        </${Btn}>`}</footer>
  </div>`;
}
