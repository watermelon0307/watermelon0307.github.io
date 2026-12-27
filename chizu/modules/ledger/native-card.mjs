import {html,useEffect,useState,effect} from '../../core/lib.mjs';
import {shell,me} from '../../core/account.mjs';
import {store} from '../../core/store.mjs';
import {today} from '../../core/time.mjs';
import {Btn,Note,confirm,toast,Field,Select} from '../../core/ui.mjs';
import {lock,ready,bookShut,anySeparate} from './lock.mjs';
import {allowed,allowedExpense} from './report-kit.mjs';
import * as L from './data.mjs';

const device=()=>{const d=shell()?.YWDevice;return ['ios-native','android-native'].includes(d?.platform)&&d.call?d:null;};
const restricted=()=>lock.value.on||anySeparate()||L.veiled();
function publicRecord(o){
  if(!allowed(o))return false;
  if(o.bookId){
    const b=store.get(o.bookId);
    if(!b||b.guard||b.cipher||b.private||bookShut(b))return false;
  }
  return ![o.account,o.to].some(id=>id&&store.get(id)?.hide);
}
const goals=()=>L.funds().filter(g=>!g.done&&publicRecord(g));
const summaryNames={spending:'今日支出',available:'剩餘預算',progress:'目標進度',renewal:'下次訂閱金額'};
export function dayCard(goalId){
  if(restricted())throw Error('已上鎖或隱藏金額，無法提供當日摘要。');
  const now=today(),currency=L.base(),all=L.pick({from:now,to:now});
  const visible=all.filter(e=>allowedExpense(e)&&publicRecord(e));
  if(visible.length!==all.length)throw Error('今天含有私密交易，無法提供完整摘要。');
  const total=L.total(visible);
  if(total.miss)throw Error('請先補上今天缺少的匯率。');
  const output={currency,spending:L.round(total.out)};
  const [from,to]=L.monthSpan(L.monthKey()),b=L.budgetOf('all');
  if(b&&!b.miss&&L.pick({from,to}).every(publicRecord))output.available=L.round(b.left);
  const active=goals().find(x=>x.id===goalId);
  if(active)output.progress=L.fundOf(active).p;
  const next=L.subs().filter(s=>L.asOf(s)==='sub'&&L.live(s)&&publicRecord(s)&&s.next>=now).sort((a,b)=>a.next.localeCompare(b.next))[0];
  const cost=next?L.toBase(next,next.amount):null;
  if(cost!=null)output.renewal=L.round(cost);
  return output;
}
const describe=row=>Object.entries(summaryNames).filter(([k])=>row[k]!=null)
  .map(([k,name])=>name+' '+(k==='progress'?(row[k]*100).toLocaleString('zh-TW',{maximumFractionDigits:1})+'%':L.fmt(row[k]))).join('\n');
const send=(action,payload={})=>device()?.call('widget.wallet',{action,...payload});
let guardOff;
export async function watchCard(){
  if(!device()||guardOff)return;
  await ready;
  if(guardOff)return;
  let account=me.peek().id;
  guardOff=effect(()=>{
    const id=me.value.id,changed=id!==account;
    account=id;
    if(changed||restricted())void send('clear')?.catch(()=>{});
  });
}
export function NativeCard(){
  const [active,set]=useState(null),[busy,wait]=useState(false),[choice,pick]=useState(''),[error,explain]=useState('');
  const phone=device(),hide=restricted();
  useEffect(()=>{
    if(!phone)return;
    watchCard();
    let alive=true;
    send(hide?'clear':'status').then(r=>{if(alive)set(r?.ok?!!r.active:null);}).catch(()=>{});
    return ()=>{alive=false;};
  },[phone,hide]);
  if(!phone)return null;
  const android=phone.platform==='android-native',name=android?'Android':'iPhone';
  async function pin(){
    if(busy)return;
    wait(true);explain('');
    try{
      const r=await send('pin',{approved:true});
      if(!r?.ok)throw Error(r?.text||'請從桌面的小工具選單加入。');
    }catch(e){explain(e.message);}
    finally{wait(false);}
  }
  async function save(){
    if(busy)return;
    explain('');wait(true);
    try{
      await ready;
      const fresh=dayCard(choice),account=me.peek().id,date=today();
      const accepted=await confirm({title:'將這份摘要放在 '+name+' 主畫面？',text:describe(fresh)+'\n\n主畫面可能被他人看到。只分享以上數字與幣別，不會自動更新。跨日後由系統更新時移除，桌面可能短暫保留上次的數字。',ok:'分享本次摘要'});
      if(!accepted)return;
      if(account!==me.peek().id||date!==today()||JSON.stringify(fresh)!==JSON.stringify(dayCard(choice)))
        throw Error('內容有變更，請重新確認。');
      const r=await send('save',{approved:true,...fresh});
      if(!r?.ok)throw Error(r?.text||'目前無法使用 '+name+' 小工具。');
      if(restricted()||me.peek().id!==account){await send('clear');return;}
      set(true);toast('已送出摘要，顯示時間由系統安排。');
    }catch(e){explain(e.message);}
    finally{wait(false);}
  }
  async function clear(){
    wait(true);explain('');
    try{
      const r=await send('clear');
      if(!r?.ok)throw Error(r?.text||'未能清除，請再試一次。');
      set(false);toast('已撤回摘要，系統小工具稍後會更新。');
    }catch(e){explain(e.message);}finally{wait(false);}
  }
  const options=hide?[]:goals().map(f=>({v:f.id,label:f.title}));
  return html`<section class="le-card mc-edit">
    <header><h2>${name} 小工具</h2>
      ${android&&html`<${Btn} size="s" disabled=${busy} onClick=${pin}>加入桌面</${Btn}>`}</header>
    <small>長按 ${name} 主畫面加入「餘溫」的起司錢包。${android?'預設只顯示捷徑，摘要會在跨日後由系統更新時移除。':'鎖定畫面只顯示快速記帳。'}${hide?'設定密碼鎖或隱藏金額時不提供摘要。':active?'今天已有一份手動摘要。':'可選擇分享一次當日數字。'}</small>
    ${options.length>0&&html`<${Field} row label="存錢罐"><${Select} label="摘要目標" value=${choice} options=${[{v:'',label:'不帶入進度'},...options]} onChange=${pick}/></${Field}>`}
    ${error&&html`<${Note} tone="bad">${error}</${Note}>`}
    <div class="mc-actions">
      <${Btn} disabled=${hide||busy} size="s" onClick=${save}>${active?'更新今日摘要':'預覽分享內容'}</${Btn}>
      <${Btn} size="s" disabled=${busy} onClick=${clear}>撤回摘要</${Btn}>
    </div>
  </section>`;
}
