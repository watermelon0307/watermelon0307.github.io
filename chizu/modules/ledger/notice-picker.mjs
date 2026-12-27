import {html,useEffect,useState,useRef} from '../../core/lib.mjs';
import {Btn,Select} from '../../core/ui.mjs';
import {shell} from '../../core/account.mjs';
import {ymd} from '../../core/time.mjs';
import {base,fmt,guessCat,veiled} from './data.mjs';
import {ttl,candidates} from './notice-model.mjs';
import {openBatch} from './capture.mjs';

const device=()=>{
  const d=shell()?.YWDevice;
  return d?.platform==='android-native'&&d.notifications?.recent&&d.notifications.status&&d.privacy?.enabled?d:null;
};
const setup='先在餘溫「這台手機」開啟通知存取，僅允許需要的付款來源。也可以直接貼上付款文字。';
const error='無法存取通知，請核對系統權限或改貼文字。';
const localDay=at=>ymd(new Date(at));
const active=d=>!!d&&d===device()&&!document.hidden&&!veiled()&&d.privacy.enabled('notifications.read');
async function sources(d){
  if(!active(d))throw Error(setup);
  const r=await d.notifications.status({});
  if(!active(d)||!r?.ok||r.by!=='android'||r.access!=='granted'||!r.enabled||!Array.isArray(r.apps))throw Error(setup);
  return [...new Set(r.apps.filter(x=>typeof x==='string'&&/^[a-zA-Z0-9._-]{1,180}$/.test(x)))].slice(0,30);
}
export function NoticePicker({close}){
  const d=device(),[list,show]=useState([]),[app,select]=useState(''),[rows,set]=useState([]);
  const [message,hint]=useState(''),[busy,wait]=useState(false),guard=useRef(null);
  const reset=()=>{
    guard.current?.abort();show([]);select('');set([]);hint('');wait(false);
  };
  useEffect(()=>{
    if(!d)return;
    const drop=()=>{if(!active(d))reset();};
    const off=d.on?.('privacy',drop);
    document.addEventListener('visibilitychange',drop);
    return ()=>{guard.current?.abort();if(typeof off==='function')off();document.removeEventListener('visibilitychange',drop);};
  },[d]);
  if(!d)return null;
  if(veiled())return html`<p>請先解鎖錢包並顯示金額。</p>`;
  const options=list.map(v=>({v,label:d.apps?.find(v)?.name||v}));
  const selected=rows.filter(x=>x.selected);
  async function read(action){
    if(busy)return;
    guard.current?.abort();
    const ctl=new AbortController();
    guard.current=ctl;
    const ok=()=>!ctl.signal.aborted&&active(d);
    wait(true);hint('');
    try{
      const available=await sources(d);
      if(!ok())return;
      if(!available.length)throw Error(setup);
      if(action==='list'){
        show(available);select('');set([]);return;
      }
      if(!app||!available.includes(app))throw Error(setup);
      if(action==='review'){
        const drafts=selected.map(({selected,...x})=>({...x,category:guessCat(x.title,'out')}));
        if(!drafts.length)return;
        const n=await openBatch(drafts,{origin:'notice',title:'核對付款通知',preview:true,signal:ctl.signal,
          say:'未標示交易日期時採通知日期。請核對商家、日期、金額與付款帳戶。'});
        if(n)close(n);
        return;
      }
      set([]);
      const res=await d.notifications.recent({app,limit:20,since:Date.now()-ttl,by:'chizu.ledger',byName:'起司錢包'});
      if(!ok())return;
      if(!res?.ok||res.by!=='android'||!(await sources(d)).includes(app))throw Error(error);
      if(!ok())return;
      const got=candidates(res.items,{app,base:base(),now:Date.now(),localDay});
      set(got);
      hint(got.length?'只列可識別的付款。未標示幣別時以 '+base()+' 計，請勾選後核對。':'近 24 小時沒有符合的付款通知，或通知未標明已付金額。');
    }catch(e){
      if(!ctl.signal.aborted){show([]);select('');set([]);hint(e.message===setup?setup:error);}
    }finally{if(!ctl.signal.aborted)wait(false);}
  }
  return html`<section class="le-notices">
    <strong>從 Android 選取</strong>
    <small>只在點選讀取時檢查指定 App 近 24 小時的最多 20 則通知。原文在本機辨識，不寫進交易或操作紀錄。</small>
    ${!list.length?html`<${Btn} disabled=${busy} onClick=${()=>read('list')}>查看已授權來源</${Btn}>`:html`
      <div class="le-acts"><${Select} options=${[{v:'',label:'選擇付款來源'},...options]} label="付款來源" value=${app}
        disabled=${busy} onChange=${v=>{select(v);set([]);hint('');}}/>
        <${Btn} disabled=${busy||!app} onClick=${()=>read('read')}>讀取通知</${Btn}>
      </div>`}
    ${message&&html`<small role="status">${message}</small>`}
    ${rows.map((r,i)=>html`<label key=${i}><input type="checkbox" checked=${!!r.selected} disabled=${busy}
      onChange=${e=>{const on=e.currentTarget.checked;set(old=>old.map((v,n)=>n===i?{...v,selected:on}:v));}}/>
      <span>${r.title}<small>${r.date} · ${r.currency}</small></span><strong>${fmt(r.amount,r.currency)}</strong></label>`)}
    ${!!list.length&&html`<div class="le-acts">
      <${Btn} kind="plain" onClick=${reset}>清除選取</${Btn}>
      ${!!rows.length&&html`<${Btn} kind="primary" disabled=${busy||!selected.length} onClick=${()=>read('review')}>核對 ${selected.length} 筆</${Btn}>`}
    </div>`}
  </section>`;
}
