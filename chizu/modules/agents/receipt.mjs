import { html,useEffect,useState } from '../../core/lib.mjs';
import { api,me,coins } from '../../core/account.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn,Section,Field,Input,Select,confirm,Icon,Toggle } from '../../core/ui.mjs';
import { localOnly,providers,isLocal } from '../../ai/providers.mjs';
import { estimate,jobs,receipts,snapshot,statusText,pending,forget,amount } from '../../ai/charges.mjs';
import { usedIn } from '../../ai/limits.mjs';
import { ready,shut } from '../ledger/lock.mjs';

const fmt=n=>Number(n).toLocaleString('en-US');
const label=t=>new Date(t).toLocaleString('zh-TW',{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const signed=n=>(n>0?'+':'')+fmt(n);
const state=r=>statusText[r.status]||'未確認';
const charge=r=>r.paid!=null?fmt(r.paid)+' 虹幣':r.hold!=null?'預扣 '+fmt(r.hold)+' 虹幣':r.official?(r.status==='complete'?'任務額度':''):r.local?'本機':'自訂服務';
const rates=Object.entries(jobs).map(([v,label])=>({v,label}));
function Forecast({list,rows,quota}){
  const [which,change]=useState(settings.get('ai.default','warmth')),[use,pick]=useState('chat'),[calls,edit]=useState('1');
  const p=list.find(p=>p.id===which)||list[0];
  if(!p)return null;
  const g=estimate(rows,p.id,use,calls),official=p.type==='warmth';
  const cap=settings.get('ai.limits',{}).day||{},used=usedIn('day',{skip:id=>list.some(p=>p.id===id&&isLocal(p))});
  const remaining=amount(quota?.limits?.other)!=null?Math.max(0,+quota.limits.other-(amount(quota?.used?.other)||0)):null;
  const warnings=[];
  if(!isLocal(p)){
    if(cap.calls&&g.n+used.calls>cap.calls)warnings.push('呼叫次數');
    if(cap.tokens&&g.tokens!=null&&g.tokens+used.tokens>cap.tokens)warnings.push('Token');
    if(cap.coins&&g.max!=null&&g.max+used.coins>cap.coins)warnings.push('虹幣');
  }
  return html`<${Section} title="任務用量試算" note="本機試算，不會呼叫模型">
    <div class="ag-bill">
      <${Field} row label="模型連線"><${Select} label="模型連線" value=${p.id} options=${list.map(p=>({v:p.id,label:p.name}))} onChange=${change}/></${Field}>
      <div class="ag-bill-input">
        <${Select} label="使用方式" value=${use} options=${rates} onChange=${pick}/>
        <${Input} type="number" min="1" max="60" aria-label="預計呼叫次數" inputmode="numeric" value=${calls} onInput=${edit}/>
        <small>次呼叫</small>
      </div>
      ${Number(calls)===g.n?html`
        <div class="ag-bill-metrics">
          ${official&&html`<span>約 <b>${g.n}</b> 次任務額度</span>`}
          ${g.tokens!=null&&html`<span>約 <b>${fmt(g.tokens)}</b> Token</span>`}
          ${official&&g.coins!=null&&html`<span>約 <b>${fmt(g.coins)}</b> 虹幣</span>`}
        </div>
        <small>${official?g.coins==null?'目前官方芝芝 AI 依任務額度計算，尚無同類虹幣結算樣本。':'以最近 '+g.charges+' 次同類實際結算估算。以官方明細為準。':
          isLocal(p)?'本機模型不扣芝芝虹幣。':'使用自訂服務。費率請以服務提供者為準。'}
          ${g.measures>0?' Token 以最近 '+g.measures+' 次同用途紀錄平均估算。':''}
          多步任務或續寫可能需要多次呼叫。</small>
        ${official&&remaining!=null&&html`<small>目前剩餘 ${fmt(remaining)} 次其他任務額度。</small>`}
        ${warnings.length>0&&html`<p role="status" class="ag-bill-warn">可能超過今日${warnings.join('、')}上限。</p>`}
      `:html`<small>請輸入 1 到 60 之間的整數。</small>`}
    </div>
  </${Section}>`;
}
function Official({owner}){
  const [load,busy]=useState(false),[wallet,set]=useState(null),[note,warn]=useState('');
  const [only,filter]=useState(true),[count,more]=useState(8);
  const local=localOnly();
  useEffect(()=>{if(local){set(null);warn('');}},[local]);
  async function read(){
    if(load||!owner||local||shut())return;
    busy(true);warn('');set(null);
    try{
      const res=await api('/wallet?limit=100',{cache:'no-store'});
      if(!res.ok)throw Error();
      const data=snapshot(await res.json());
      if(owner!==me.peek().id||shut()||localOnly())return;
      set(data);more(8);coins.value=data.balance;
    }catch{warn('暫時無法核對虹幣明細，請稍後再試。');}
    finally{busy(false);}
  }
  const rows=wallet?.rows.filter(r=>!only||r.amount<0)||[];
  return html`<${Section} title="虹幣餘額與明細" note="餘溫帳號">
    <div class="ag-bill">
      ${!owner?html`<small>登入餘溫後可核對餘額和交易。未登入也能開啟已儲存的本機資料。</small>`:
        local?html`<small>目前為純本機模式，未連線查詢餘額。</small>`:html`
        <div class="ag-bill-head">
          <div>${wallet?html`<b>${fmt(wallet.balance)} 虹幣</b><small>${label(wallet.at)} 更新</small>`:
            html`<small>${coins.value!=null?'上次回報餘額 '+fmt(coins.value)+' 虹幣':'由你選擇何時查詢。'}</small>`}</div>
          <${Btn} size="s" icon="wallet" busy=${load} onClick=${read}>${wallet?'重新核對':'查詢餘額與明細'}</${Btn}>
        </div>
        ${note&&html`<small class="ag-bill-warn">${note}</small>`}
        ${wallet&&html`
          <${Field} row label="只看支出"><${Toggle} label="只看支出" on=${only} onChange=${filter}/></${Field}>
          ${rows.slice(0,count).map((r,i)=>html`<div class="ag-bill-line" key=${i}>
            <div><b>${r.note||r.kind||'虹幣異動'}</b><small>${label(r.at)}</small></div><strong>${signed(r.amount)}</strong>
          </div>`)}
          ${!rows.length&&html`<small>這批明細裡沒有符合的紀錄。</small>`}
          ${rows.length>count&&html`<${Btn} size="s" kind="plain" onClick=${()=>more(count+20)}>更多明細</${Btn}>`}
          <small>取最近 100 筆帳號交易，只在這個畫面顯示。虹幣不併入法幣資產。</small>
        `}
      `}
    </div>
  </${Section}>`;
}
function Statements({list,owner,quota}){
  const [count,more]=useState(8),[only,filter]=useState(false);
  const all=receipts(owner),unconfirmed=pending(all),rows=only?unconfirmed:all;
  async function clear(){
    if(await confirm({title:'清除本機呼叫明細？',text:'每日累計、預算限制和官方交易仍會保留。',ok:'清除',danger:true}))forget(owner);
  }
  return html`<${Official} owner=${owner}/>
    <${Forecast} list=${list} rows=${all} quota=${quota}/>
    <${Section} title="本機呼叫明細" note="最近 250 筆">
      <div class="ag-bill">
        <small>只記用途、時間與用量。中斷時如未收到結算，請先核對官方明細再決定是否重試。</small>
        ${unconfirmed.length>0&&html`<p class="ag-bill-warn">${unconfirmed.length} 筆待核對。預扣金額不列為已結算。</p>`}
        ${all.length>0&&html`<${Field} row label="只看待核對"><${Toggle} label="只看待核對" on=${only} onChange=${filter}/></${Field}>`}
        ${rows.slice(0,count).map(r=>html`<div class="ag-bill-line" key=${r.id}>
          <div><b>${jobs[r.use]} · ${list.find(p=>p.id===r.provider)?.name||'已移除的服務'}</b>
            <small>${label(r.at)}${r.in!=null&&r.out!=null?' · '+fmt(r.in+r.out)+' Token':''}</small>
          </div><div><b>${state(r)}</b><small>${charge(r)}</small></div>
        </div>`)}
        ${rows.length>count&&html`<${Btn} size="s" kind="plain" onClick=${()=>more(count+20)}>更多紀錄</${Btn}>`}
        ${!rows.length&&html`<small>尚無符合的明細。</small>`}
        ${!!all.length&&html`<div><${Btn} size="s" kind="plain" icon="trash" onClick=${clear}>清除本機明細</${Btn}></div>`}
      </div>
    </${Section}>`;
}
export function Receipts({quota}){
  const [ok,show]=useState(false),owner=me.value.id;
  useEffect(()=>{let live=true;ready.then(()=>live&&show(true));return()=>{live=false;};},[]);
  if(!ok)return null;
  if(shut()||settings.get('ledger.veil',false))return html`<${Section} title="虹幣與任務明細">
    <div class="ag-bill"><${Icon} n="lock"/><small>請到起司錢包解鎖並顯示金額，才能查看明細。</small></div>
  </${Section}>`;
  return html`<${Statements} key=${owner} owner=${owner} list=${providers()} quota=${quota}/>`;
}
