import {textFilter} from './text-filter.mjs';
import {bookWindow,dueIn} from './closing-model.mjs';
import {draftPlans} from './recurring.mjs';
import {pairScheduledDraft} from './scheduled.mjs';
import { moneyValue } from './calc.mjs';
import {RecordPages} from './records.mjs';
import {html,useState,useMemo} from '../../core/lib.mjs';
import {store} from '../../core/store.mjs';
import {currentDay} from './rollover.mjs';
import {dueOn,needsTime} from './checks.mjs';
import {usePane} from '../../core/router.mjs';
import {Btn,Field,Check,Input,Seg,Select,Search,DateField,Img,Empty,Toggle,sheet,toast,confirm,useMore} from '../../core/ui.mjs';
import {AccSelect,TYPES,RateRow} from './form.mjs';
import {Currency} from './currency-select.mjs';
import {CatIcon,iconFor,Due} from './parts.mjs';
import {pending,post,postFee,origins,ignore,saveDraft,review,combinePair,canPair,reconcile,reconcilable} from './review-data.mjs';
import {shut} from './lock.mjs';
import * as L from './data.mjs';

const ready=s=>s?.state==='ready'||s?.state==='refund';
const act=(fn,say)=>{
  try{fn();toast(say,{undo:true,icon:'check-circle'});}catch(e){toast(e.message||'無法儲存，請再核對一次。',{tone:'warn'});}
};
// 大批匯入也能選到舊消費。切頁或改搜尋詞時保留已選的原交易，不默默換成別筆。
function RefundSource({source,value,onChange}){
  const [q,search]=useState(''),match=textFilter(q);
  const found=match?source.filter(e=>match([e.title,e.shop,e.invoice,L.nameOf(e)],e.date)):source;
  const picked=source.find(e=>e.id===value);
  const show=rows=>{
    const choices=picked&&!rows.includes(picked)?[picked,...rows]:rows;
    const options=[{v:'external',label:'依編號自動配對或單獨沖減'},...choices.map(e=>({
      v:e.id,label:e.date+' · '+L.nameOf(e)+' '+L.fmt(e.amount,e.currency),sub:e.shop||e.invoice
    }))];
    return html`<${Select} label="配對原消費" value=${value} onChange=${onChange} options=${options}/>`;
  };
  return html`<${Field} label="配對原消費">
    ${(source.length>60||q)&&html`<${Search} value=${q} onInput=${search} placeholder="找原消費、日期、商家或發票"/>`}
    ${found.length?html`<${RecordPages} key=${q} list=${found} bottom=${false} show=${show}/>`:html`
      ${match&&html`<small class="cz-dim">找不到符合的消費</small>`}${show([])}`}
  </${Field}>`;
}

function EditDraft({id,close}){
  const r=store.get(id),[v,set]=useState(()=>({...r,amount:String(r?.amount||'')})),[issue,warn]=useState('');
  if(shut()||!L.editable(r)||r.processed)return null;
  const book=r.bookId&&store.get(r.bookId),project=book?.financeProject;
  const patch=p=>{set(old=>({...old,...p}));warn('');};
  const target=L.accOf(v.to),fx=v.type==='move'&&target&&target.currency!==v.currency;
  const reset={targetCur:null,targetAmount:null,targetDate:null,targetReference:null,targetInvoice:null};
  const change=type=>{if(type!==v.type)patch({type,category:null,transferHint:false,refundOf:null,moveFee:null,...reset});};
  const refund=v.type==='in'&&v.refundOf,group=refund?'out':v.type;
  const amount=moneyValue(v.amount,v.currency);
  const source=refund&&amount>0?L.pick({book:r.bookId,type:'out',to:v.date}).filter(e=>
    (e.bookId||'')===(r.bookId||'')&&e.currency===v.currency&&L.round(e.amount-L.refunded(e.id),e.currency)>=amount&&!e.split&&!e.adjust&&!e.secret&&!e.locked):[];
  const save=()=>{
    try{
      if(Number.isNaN(v.rate))throw Error('請輸入有效的正數匯率');
      if(v.version!==store.peek(id)?.version)throw Error('這筆草稿已變更，請重新開啟。');
      const orig=source.find(e=>e.id===v.refundOf);
      if(refund&&refund!=='external'&&!orig)throw Error('請重新選擇可供沖抵的原消費。');
      const data={...v,amount,targetAmount:fx?moneyValue(v.targetAmount,target.currency):null,
        moveFee:moneyValue(v.moveFee,v.currency),category:orig?.category||v.category,account:v.account||orig?.account,transferHint:false};
      if(data.type==='move'&&(!data.account||!data.to||data.to===data.account))throw Error('請選擇兩個不同的帳戶。');
      saveDraft(id,data);close();toast('已修改草稿',{undo:true});
    }catch(e){warn(e.message);}
  };
  return html`<form class="le-form" onSubmit=${e=>{e.preventDefault();save();}}>
    ${book&&html`<strong>${book.title}</strong>`}
    <${Seg} label="草稿類型" value=${v.type} options=${project?TYPES.slice(0,2):TYPES} onChange=${change} block/>
    <${Field} label="名稱"><${Input} value=${v.title} aria-label="草稿名稱" onInput=${title=>patch({title})} maxlength="80"/></${Field}>
    <div class="le-bank-pair">
      <${Field} label="金額"><${Input} value=${v.amount} inputmode="decimal" aria-label="草稿金額" onInput=${amount=>patch({amount})}/></${Field}>
      <${Field} label="幣別"><${Currency} value=${v.currency} onChange=${currency=>patch({currency,rate:null,rateTo:null,...reset})}/></${Field}>
    </div>
    <${RateRow} cur=${v.currency} rate=${v.rate} onRate=${rate=>patch({rate,rateTo:L.base()})}/>
    <${Field} row label="交易日期"><${DateField} label="交易日期" value=${v.date} onChange=${date=>patch({date})} clear=${false}/></${Field}>
    ${project?html`<p class="cz-dim">明細只記入專案，不動個人帳戶。</p>`:html`<${Field} row label=${v.type==='move'?'轉出帳戶':'帳戶'}><${AccSelect} value=${v.account} label="草稿帳戶" onChange=${account=>patch({account,...reset,...(v.type==='move'&&account?{currency:L.accOf(account)?.currency,rate:null,rateTo:null}:{})})}/></${Field}>`}
    ${v.type==='move'?html`<${Field} row label="轉入帳戶"><${AccSelect} value=${v.to} label="轉入帳戶" not=${v.account} onChange=${to=>patch({to,...reset})}/></${Field}>
      ${fx&&html`<${Field} label=${'實際到帳 · '+target.currency}>
        <${Input} aria-label="實際到帳" inputmode="decimal" value=${v.targetAmount??''} onInput=${targetAmount=>patch({targetAmount})}/>
      </${Field}>`}
      ${(r.origin==='manual'||r.moveFee)&&html`<${Field} row label="轉帳手續費" hint="另列支出">
        <${Input} aria-label="轉帳手續費" inputmode="decimal" class="le-in-s" value=${v.moveFee??''} placeholder="0" onInput=${moveFee=>patch({moveFee})}/>
      </${Field}>`}
      <${Field} row label="轉入日期"><${DateField} label="轉入日期" value=${v.targetDate||v.date} clear=${false} onChange=${targetDate=>patch({targetDate})}/></${Field}>`:html`
      ${v.type==='in'&&html`<${Field} row label="退款"><${Toggle} label="退款" on=${!!refund} onChange=${on=>patch({refundOf:on?'external':null,category:null})}/></${Field}>`}
      ${refund&&html`<${RefundSource} source=${source} value=${v.refundOf} onChange=${refundOf=>patch({refundOf})}/>`}
      <${Field} row label="分類"><${Select} label="草稿分類" value=${v.category} options=${L.cats(group).map(c=>({v:c.id,label:c.name,icon:c.icon}))}
        onChange=${category=>patch({category})}/></${Field}>
      <${Field} label="商家"><${Input} aria-label="草稿商家" value=${v.shop} onInput=${shop=>patch({shop})} maxlength="60"/></${Field}>
    `}
    <${Field} label="備註"><${Input} aria-label="草稿備註" value=${v.note} onInput=${note=>patch({note})} maxlength="500"/></${Field}>
    ${issue&&html`<p role="alert">${issue}</p>`}
    <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/><${Btn} type="submit" kind="primary">儲存草稿</${Btn}></footer>
  </form>`;
}
const edit=id=>sheet(({close})=>html`<${EditDraft} id=${id} close=${close}/>`,{title:'編輯待確認帳單',size:'m'});
const directions={out:'支出',in:'收入',move:'轉帳'};
const account=id=>L.accOf(id)?.title||'未指定帳戶';
const transferLine=r=>r.type==='move'&&!r.direction&&[
  '→ '+account(r.to),L.fmt(r.targetAmount||r.amount,r.targetCur||r.currency),
  r.targetDate&&r.targetDate!==r.date&&r.targetDate,
  r.moveFee&&'手續費 '+L.fmt(r.moveFee,r.currency),
  !L.veiled()&&r.reference&&'轉出末碼 '+String(r.reference).slice(-4),
  !L.veiled()&&r.targetReference&&'轉入末碼 '+String(r.targetReference).slice(-4)
].filter(Boolean).join(' · ');
const short=r=>[r.date,account(r.account),L.nameOf(r),L.fmt(r.amount,r.currency),transferLine(r)].filter(Boolean).join(' · ');
const extra=r=>[
  r.time,r.type==='move'?account(r.account)+' → '+account(r.to):L.catOf(r.category,r.refundOf?'out':r.type).name,
  r.shop,r.reference&&'單號末碼 '+String(r.reference).slice(-4),r.note
].filter(Boolean).join(' · ');
function verifyExisting(items,choose=false){
  if(L.veiled()||!items.length)return;
  return sheet(({close})=>{
    const [ids,select]=useState(()=>new Set(items.map(x=>x.d.id)));
    const [choice,pick]=useState(null);
    const selected=choose?items.filter(x=>x.selected===choice):items.filter(x=>ids.has(x.d.id));
    const apply=()=>{
      try{
        reconcile(selected);close();
        toast('已核對 '+selected.length+' 筆。帳戶餘額不變。',{undo:true,icon:'check-circle'});
      }catch(e){toast(e.message,{tone:'warn'});}
    };
    if(L.veiled()||items.some(x=>!L.editable(x.d)||x.records.some(e=>!L.editable(e))))return null;
    return html`<div class="le-form le-reconcile-existing">
      <p>確認銀行流水和已有交易相符後，會標記該帳戶已核對，並移除選取的草稿。收支和餘額不變。</p>
      ${choose?html`<strong>${short(items[0].d)}</strong>
        <small class="cz-dim">請依時間、帳戶和備註，選擇對應的交易。</small>
        <div class="le-cross-options" role="group" aria-label="選擇對應交易">
          ${items.map(({selected:id,records,account},i)=>html`<button key=${id} type="button" aria-pressed=${id===choice}
            onClick=${()=>pick(id)}>
            <b>第 ${i+1} 筆${records[0].checked?.[account]?' · 已核對':''}</b>
            ${records.map(e=>html`<span>${short(e)}</span><small>${extra(e)}</small>`)}
          </button>`)}
        </div>`:items.map(({d,records})=>html`<div key=${d.id} class="le-crosscheck">
        <${Check} on=${ids.has(d.id)} label=${'核對'+L.nameOf(d)} onChange=${on=>select(old=>{
          const next=new Set(old);if(on)next.add(d.id);else next.delete(d.id);return next;
        })}/>
        <div><b>${short(d)}</b>${records.map(e=>html`<small>帳內 · ${short(e)}${e.type==='move'?' → '+account(e.to):''}</small>`)}</div>
      </div>`)}
      <footer><${Btn} onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
        <${Btn} kind="primary" disabled=${!selected.length} onClick=${apply}>確認核對 ${selected.length} 筆</${Btn}></footer>
    </div>`;
  },{title:'核對已有交易',icon:'check-circle',size:'m'});
}
function ReviewLine({r,check,existing,plan,search}){
  const {state,match,pair,gap}=check;
  const related=plan!==undefined;
  const warning=plan===null?'有多筆相符的收支，請逐筆核對。':'可能是同一筆到期收支';
  const reason=related&&ready(check)?warning:check.reason;
  async function join(){
    const a=L.accOf(plan.account);
    if(!await confirm({title:'核對到期收支與草稿？',text:short(r)+'。這筆會記到「'+L.nameOf(plan)+'」，只建立一筆交易。',ok:'配對並入帳'}))return;
    act(()=>pairScheduledDraft(plan,r,a),'已配對並入帳');
  }
  const day=currentDay(),later=needsTime(r,day);
  const available=pair&&dueOn(pair)>dueOn(r)?dueOn(pair):dueOn(r);
  const waiting=available>day,suspect=waiting||related||!ready(check);
  const options=!L.veiled()&&check.options?.map(e=>reconcilable(r,check,e.id)).filter(Boolean);
  const confirmOne=async()=>{
    if(suspect&&!await confirm({title:'依然要入帳嗎？',text:reason+'。'+short(r),ok:'確認新增交易'}))return;
    act(()=>post([r.id],{allowReview:suspect,expected:new Set([r])}),'已確認入帳');
  };
  const pairUp=async()=>{
    const out=r.type==='out'?r:pair,other=r.type==='out'?pair:r;
    const expected=new Set([r,pair,L.accOf(r.account),L.accOf(pair.account)]);
    if(await confirm({title:'合併成一筆轉帳？',text:account(out.account)+' → '+account(other.account)+' · '+L.fmt(r.amount,r.currency)+
      '。會使用轉出日期 '+out.date+'，不列入收支。',ok:'合併為轉帳'}))
      act(()=>combinePair(r.id,pair.id,{expected}),'已合併成轉帳');
  };
  const recordFee=async()=>{
    if(await confirm({title:'只記手續費？',text:short(match)+'。保留原交易，只新增差額 '+L.fmt(gap,r.currency)+' 的帳戶費用。',ok:'記錄手續費'}))
      act(()=>postFee(r.id,match,gap),'已補記手續費');
  };
  return html`<article class="le-card le-check-row">
    <div class="le-draft-title"><${CatIcon} c=${iconFor(r)}/><div><strong translate=${r.title?'no':null}>${L.nameOf(r)}</strong><small>${r.date} · ${origins[r.origin]}</small></div>
      <b>${L.fmt(r.amount,r.currency)}</b></div>
    ${search&&!L.veiled()&&r.shop&&r.shop!==L.nameOf(r)&&html`<small translate="no">${r.shop}</small>`}
    <small>${[r.refundOf?'退款':directions[r.type],r.type==='move'?'':L.catOf(r.category,r.refundOf?'out':r.type).name,!store.get(r.bookId)?.financeProject&&account(r.account),
      transferLine(r),r.bookId&&store.get(r.bookId)?.title].filter(Boolean).join(' · ')}</small>
    ${r.cost?.model&&r.projectId&&!L.veiled()&&html`<details class="le-usage-breakdown">
      <summary>模型用量 · <span translate="no">${r.cost.model}</span></summary>
      <p translate="no">${[r.cost.feature,r.cost.tier].filter(Boolean).join(' · ')}</p>
      <p>輸入 ${r.cost.input||0} · 輸出 ${r.cost.output||0} · 快取 ${r.cost.cache||0}${r.cost.coins>0&&' · 虹幣 '+r.cost.coins}</p>
      ${r.note&&html`<p translate="no">${r.note}</p>`}
    </details>`}
    ${r.receipt&&!L.veiled()&&html`<details><summary>收據</summary><${Img} id=${r.receipt} alt="待確認收據"/></details>`}
    <div class=${'le-draft-say'+(suspect?' is-check':'')}>
      ${waiting?html`<b>未到期${available===r.date?'':' · '+available}</b>
        <small>${state==='ready'?'到期後才能確認入帳。':reason}</small>`:html`<b>${reason}</b>`}
      ${related&&!ready(check)&&html`<small>${warning}</small>`}
      ${plan&&html`<small>${L.nameOf(plan)} · ${plan.next}</small>
        ${state==='ready'&&!L.veiled()&&html`<${Btn} size="s" icon="calendar-days" onClick=${join}>核對固定收支</${Btn}>`}`}
      ${match&&(check.papers?.get(match)?.records||[match]).map(x=>html`<small>${short(x)}</small>`)}
      ${pair&&html`<small>${short(pair)}</small>`}
      ${options?.length>0&&html`<${Btn} size="s" icon="check-circle" onClick=${()=>verifyExisting(options,true)}>選擇對應交易</${Btn}>`}
      ${existing&&html`<${Btn} size="s" icon="check-circle" onClick=${()=>verifyExisting([existing])}>核對已有交易</${Btn}>`}
      ${state==='pair'&&!waiting&&!L.veiled()&&!r.receipt&&!pair.receipt&&!r.items?.length&&!pair.items?.length&&html`<${Btn} size="s" icon="arrow-right-left" onClick=${pairUp}>合併轉帳</${Btn}>`}
      ${state==='gap'&&!later&&html`<${Btn} size="s" icon="receipt" onClick=${recordFee}>只補手續費 ${L.fmt(gap,r.currency)}</${Btn}>`}
    </div>
    <div class="le-acts">
      <${Btn} size="s" kind="plain" onClick=${()=>act(()=>ignore([r.id]),'已忽略，可從回收站復原')}>忽略</${Btn}>
      <${Btn} size="s" onClick=${()=>edit(r.id)}>編輯</${Btn}>
      <${Btn} size="s" kind=${suspect?'soft':'primary'} disabled=${['transfer','excess'].includes(state)||later} onClick=${confirmOne}>確認入帳</${Btn}>
    </div>
  </article>`;
}

export function Review({query,at}){
  const pane=usePane(),[q,setQ]=useState(''),[mode,filter]=useState(query.t==='later'?'later':'all'),[source,setSource]=useState(''),[acc,setAcc]=useState(query.id||'');
  const rows=pending(),plans=L.waitingPlans(),existing=store.all('expense',{archived:false});
  const checks=useMemo(()=>review(rows),[existing,rows.map(d=>d.id+d.version).join(),L.missingEntries()]);
  // 保留完整的重複及配對索引。只把本人選定期間內的項目交給顯示與批次操作。
  const day=currentDay(),range=bookWindow(query.closing,L.monthSpan,day);
  const included=r=>!range||L.personal(r)&&dueIn(range,r);
  const relevant=rows.filter(included),subscriptions=plans.filter(included);
  const originsHere=Object.entries(origins).filter(([id])=>relevant.some(r=>r.origin===id));
  if(subscriptions.length)originsHere.push(['duePlan','到期安排']);
  const origin=originsHere.some(([id])=>source===id)?source:'';
  const count=relevant.length+subscriptions.length;
  const later=r=>needsTime(r,day),upcoming=relevant.some(later);
  const shown=mode==='later'&&!upcoming?'all':mode;
  const pairs=draftPlans(rows,plans,L.base(),L.expectedAmount);
  const status=r=>later(r)?'later':!pairs.has(r.id)&&ready(checks.get(r.id))?'ready':'check';
  const match=textFilter(q);
  const eligible=(r,state,from)=> (!acc||[r.account,r.to].includes(acc))&&(!origin||from===origin)
    &&(shown==='all'||shown===state)
    &&(!match||match([r.title,r.shop,r.note,r.service,r.invoice,...(r.tags||[])],r.date,r.targetDate,r.next));
  const found=relevant.filter(r=>eligible(r,status(r),r.origin));
  const due=subscriptions.filter(s=>eligible(s,'check','duePlan'));
  const visible=found.length+due.length;
  const showFilters=relevant.length>0||subscriptions.length>4||q||acc||source||shown!=='all';
  const [n,more]=useMore(found.length,24);
  const good=found.filter(r=>status(r)==='ready');
  const legs=L.veiled()?[]:relevant.filter(r=>canPair(r,checks.get(r.id)));
  const pickPair=legs.some(r=>r.type==='in')&&legs.some(r=>r.type==='out');
  const matches=new Map(),counts=new Map(),keys=m=>m.records.map(e=>e.id+'|'+m.account);
  if(!L.veiled())for(const row of rows){
    const candidate=reconcilable(row,checks.get(row.id));
    if(!candidate)continue;
    matches.set(row.id,candidate);
    for(const key of keys(candidate))counts.set(key,(counts.get(key)||0)+1);
  }
  const matched=found.map(r=>matches.get(r.id)).filter(m=>m&&keys(m).every(k=>counts.get(k)===1));
  const batch=async()=>{
    if(await confirm({title:'確認入帳 '+good.length+' 筆？',text:'只會將目前篩選結果中標為可確認的交易存入對應帳戶。其他草稿會保留。',ok:'批次確認'}))
      act(()=>post(good.map(x=>x.id),{expected:new Set(good)}),'已確認 '+good.length+' 筆交易');
  };
  return html`<div class="le-main le-review">
    <section class="le-card">
      <header><h2 aria-live="polite">待確認 · ${visible<count?visible+' / '+count:count} 筆</h2><${Btn} size="s" icon="upload" onClick=${()=>pane.go(at('import'))}>匯入中心</${Btn}></header>
      ${range&&html`<div class="le-closing-filter"><span>${range.from} – ${range.to}</span>
        <${Btn} size="s" kind="plain" onClick=${()=>pane.go(at('review'),{replace:true})}>清除期間</${Btn}></div>`}
      ${relevant.length>0&&html`<p class="cz-dim">確認後才會計入餘額、預算和統計。忽略的草稿可從回收站復原。</p>`}
      ${count>0&&showFilters&&html`
        <${Seg} value=${shown} label="核對狀態" block size="s" onChange=${filter} options=${[{v:'all',label:'全部'},{v:'ready',label:'可確認'},{v:'check',label:'需核對'},...(upcoming?[{v:'later',label:'未到期'}]:[])]}/>
        <${Search} placeholder="搜尋商家、名稱、日期" value=${q} onInput=${setQ}/>
        <div class="le-bank-pair">
          <${Select} size="s" label="帳單來源" value=${origin} onChange=${setSource} options=${[{v:'',label:'全部來源'},...originsHere.map(([v,label])=>({v,label}))]}/>
          <${AccSelect} label="篩選帳戶" value=${acc} none="全部帳戶" onChange=${setAcc}/>
        </div>
        ${pickPair&&html`<${Btn} icon="arrow-right-left"
          onClick=${()=>import('./review-transfer.mjs').then(m=>m.pairSheet(legs))}>配對轉帳</${Btn}>`}
        ${matched.length>1&&html`<${Btn} onClick=${()=>verifyExisting(matched)}>比對 ${matched.length} 筆已有交易</${Btn}>`}
        ${good.length>1&&html`<${Btn} onClick=${batch}>批次確認 ${good.length} 筆</${Btn}>`}
      `}
    </section>
    ${due.length>0&&html`<section class="le-card le-plan-review">
      <header><h2>到期的固定收支</h2></header>
      ${due.some(s=>s.autoBlocked)&&html`<p class="cz-dim">有安排無法自動入帳，已改為手動核對。</p>`}
      <${Due} list=${due} review/>
    </section>`}
    <div class="le-draft-list">
      ${found.slice(0,n).map(r=>html`<${ReviewLine} key=${r.id} r=${r} search=${!!match} check=${checks.get(r.id)} plan=${pairs.get(r.id)} existing=${matches.get(r.id)}/>`)}
    </div>
    ${more}
    ${!found.length&&!due.length&&html`<${Empty} icon="check-circle" title=${count?'沒有符合的交易':'沒有待確認的帳單'}
      text=${count?'可以切換篩選條件。':'匯入流水、語音或掃描後，在預覽時可選「存到待確認」。'}/>`}
  </div>`;
}
