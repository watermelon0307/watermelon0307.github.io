import {html,useState,useRef,useLayoutEffect} from '../../core/lib.mjs';
import {me as viewer} from '../../core/account.mjs';
import {makeBookFile,loadBookFile} from './book-package.mjs';
import {store} from '../../core/store.mjs';
import {today} from '../../core/time.mjs';
import {Btn,Input,Field,Select,Seg,sheet,toast,pickFiles,download} from '../../core/ui.mjs';
import {shut,bookShut} from './lock.mjs';
import {bookPrice} from './short-price.mjs';
import {veiled} from './data.mjs';
import {BookChanges,BookConflicts} from './book-changes.mjs';
import {Face} from './share.mjs';
import {isOwner,localRole} from './shared-goals.mjs';
import {cleanBook,packBook,mergeBook,exchangePlan,sharedRows} from './book-exchange.mjs';

const member=(b,k)=>b.members.find(m=>m.id===k)?.name||'未指定';
const roleLabel=role=>role==='view'?'只能看':'一起記';
const valid=b=>b&&b.kind==='lbook'&&!b.deletedAt&&!b.solo&&!b.secret&&!b.locked&&!shut()&&!bookShut(b);
const roles=['edit','view'].map(v=>({v,label:roleLabel(v)}));

export function editRoles(b){
  if(!valid(b)||!isOwner(b))return;
  sheet(({close})=>{
    const [access,set]=useState(b.access||{});
    const change=()=>{
      if(!valid(b)||store.peek(b.id)!==b)return toast('帳本已變動，請重新開啟。');
      store.update(b.id,{access},{label:'調整共同帳本成員權限'});
      close();toast('已更新這台裝置的權限，請重新提供指定成員的檔案。',{undo:true});
    };
    return html`<div class="le-form">
      <p>${member(b,b.me)} · 擁有者</p>
      ${b.members.filter(m=>m.id!==b.me).map(m=>html`<${Field} row key=${m.id} label=${m.name}>
        <${Seg} label=${m.name+'的權限'} size="s" value=${access[m.id]||'edit'} options=${roles} onChange=${v=>set({...access,[m.id]:v})}/>
      </${Field}>`)}
      <p class="cz-dim">唯讀成員只能查看，編輯者可以記帳與更新共同願望。擁有者管理帳本和成員。</p>
      <p class="cz-dim">透過指定成員的交換檔更新。檔案不驗證身分，也無法遠端撤回已傳出的內容。</p>
      <footer><span class="sp"/><${Btn} kind="primary" onClick=${change}>儲存權限</${Btn}></footer>
    </div>`;
  },{title:'成員權限',privateArea:'money',icon:'users',size:'s'});
}

const formats=[{v:'sealed',label:'加密帳本'},{v:'json',label:'JSON'}];
function useLive(user){
  const active=useRef(true);
  useLayoutEffect(()=>()=>{active.current=false;},[]);
  return ()=>active.current&&viewer.peek()===user&&!shut()&&!veiled();
}
function Secret({label='檔案密碼',value,write,busy,first=false}){
  return html`<${Field} label=${label}><${Input} type="password" autocomplete="off" value=${value}
    aria-label=${label} disabled=${busy} placeholder=${first?'至少 8 個字':''} onInput=${write}/></${Field}>`;
}
function canSend(file){
  try{return !!navigator.share&&navigator.canShare?.({files:[file]});}catch{return false;}
}
function Send({b,user,close}){
  const owner=isOwner(b),others=b.members.filter(m=>m.id!==b.me);
  const [recipient,choose]=useState(owner?others[0]?.id||'':b.owner||''),[role,set]=useState(b.role==='view'?'view':'edit');
  const [format,tab]=useState('sealed'),[pass,write]=useState(''),[repeat,again]=useState('');
  const [ready,stage]=useState(null),[busy,wait]=useState(false),[error,warn]=useState('');
  const alive=useLive(user);
  if(viewer.value!==user||!valid(b)||veiled()||store.get(b.id)!==b)return html`<p>帳本已變動或上鎖，請重新開啟。</p>`;
  const fixed=recipient&&owner&&b.access?.[recipient]==='view'||b.role==='view';
  const n=sharedRows(b.id).length;
  const change=v=>{
    if(busy)return;
    tab(v);write('');again('');warn('');stage(null);
  };
  const pack=()=>packBook(b.id,fixed?'view':role,recipient||null);
  // 製作和交付都要檢查。不同分頁仍可能在輸入密碼或等候分享選單時修改交易。
  const current=data=>{
    if(!alive()||!valid(b)||store.peek(b.id)!==b)return false;
    return JSON.stringify({...pack(),at:data.at})===JSON.stringify(data);
  };
  const build=async e=>{
    e.preventDefault();
    if(busy||ready||!alive())return;
    wait(true);warn('');
    try{
      const data=pack();
      const f=await makeBookFile(data,today(),{format,pass,repeat});
      if(!alive())return;
      if(!current(data))throw Error('帳本已變動，請重新製作檔案。');
      write('');again('');stage({f,data});
    }catch(err){if(alive())warn(err.message);}
    finally{if(alive())wait(false);}
  };
  const deliver=async share=>{
    if(!ready||busy||!alive())return;
    wait(true);warn('');
    try{
      if(!current(ready.data)){
        stage(null);warn('帳本已變動，請重新製作檔案。');return;
      }
      if(share)await navigator.share({files:[ready.f]});
      else download(ready.f,ready.f.name);
      if(alive())close();
    }catch(err){
      if(alive()&&err.name!=='AbortError')warn('無法交付檔案，請重新下載。');
    }finally{if(alive())wait(false);}
  };
  const sealed=format==='sealed';
  const notice=sealed?'請分開提供檔案和密碼。芝芝不會儲存密碼。':'這份 JSON 未加密，取得檔案的人都能讀取內容。';
  const feedback=error&&html`<p role="alert" class="le-warn">${error}</p>`;
  if(ready)return html`<div class="le-form">
    <p role="status">${ready.f.name}</p>
    <p>${member(b,recipient)} · ${roleLabel(ready.data.role)} · ${ready.data.list.length} 筆交易</p>
    <p class=${sealed?'cz-dim':'le-warn'}>${notice}</p>${feedback}
    <footer><${Btn} disabled=${busy} onClick=${()=>change(format)}>返回修改</${Btn}><span class="sp"/>
      ${canSend(ready.f)&&html`<${Btn} icon="share" disabled=${busy} onClick=${()=>deliver(true)}>分享</${Btn}>`}
      <${Btn} icon="download" kind="primary" disabled=${busy} onClick=${()=>deliver(false)}>下載檔案</${Btn}></footer>
  </div>`;
  return html`<form class="le-form" onSubmit=${build}>
    <p>${b.title} · ${localRole(b)} · ${n} 筆可分享</p>
    ${others.length>0&&html`<${Field} row label="收件成員">
      <${Select} label="收件成員" value=${recipient} options=${others.map(m=>({v:m.id,label:m.name}))} onChange=${v=>!busy&&choose(v)}/>
    </${Field}>`}
    ${recipient!==b.owner&&html`<${Field} row label="對方可以">${fixed?'只能看':html`<${Seg} size="s" label="權限" value=${role} options=${roles} onChange=${v=>!busy&&set(v)}/>`}</${Field}>`}
    <p class="cz-dim">含成員、交易備註、共同預算及願望紀錄。不含私人帳戶、餘額、專案明細或收據照片。</p>
    <${Seg} block label="檔案格式" value=${format} options=${formats} onChange=${change}/>
    ${sealed&&html`<${Secret} first value=${pass} write=${write} busy=${busy}/>
      <${Secret} label="再輸入一次" value=${repeat} write=${again} busy=${busy}/>`}
    <p class=${sealed?'cz-dim':'le-warn'}>${notice}</p>
    ${feedback}<footer><span class="sp"/><${Btn} type="submit" kind="primary" busy=${busy} disabled=${sealed&&(!pass||!repeat)}>做成檔案</${Btn}></footer>
  </form>`;
}
export function openShare(id){
  const b=store.peek(id),user=viewer.peek();
  if(!valid(b)||veiled())return toast('請先解鎖帳本並顯示金額。');
  sheet(({close})=>html`<${Send} b=${b} user=${user} close=${close}/>`,
    {title:'傳給對方',privateArea:'money',icon:'share',size:'s',center:true});
}

function Preview({x,close,then,user}){
  const had=store.get(x.id),reviewed=useRef(null);
  const key=had?.me||x.recipient;
  const [choices,select]=useState(()=>new Set());
  const choose=(id,incoming)=>{
    const copy=new Set(choices);
    if(incoming)copy.add(id);else copy.delete(id);
    select(copy);setError('');
  };
  const [error,setError]=useState('');
  if(viewer.value!==user||shut()||bookShut(had)||veiled())return html`<p>請先解鎖帳本並顯示金額。</p>`;
  const members=x.members.filter(m=>m.id!==x.owner&&m.id!==x.sender);
  const show=key||members[0]?.id;
  let plan;
  try{plan=exchangePlan(x,show,choices);}
  catch(e){return html`<p class="le-warn" role="alert">${e.message}</p>`;}
  if(reviewed.current===null)reviewed.current=plan.signature;
  if(reviewed.current!==plan.signature)return html`<p class="le-warn" role="alert">帳本在預覽後有變動，請重新匯入。</p>`;
  const finish=me=>{
    if(viewer.peek()!==user||shut()||veiled()||bookShut(store.peek(x.id)))return;
    try{
      const r=mergeBook(x,me,plan.signature,choices);
      const s=[r.add&&`加了 ${r.add} 筆`,r.upd&&`更新 ${r.upd} 筆`,r.del&&`移除 ${r.del} 筆`,r.goals&&'更新共同願望'].filter(Boolean).join('，');
      close(x.id);toast(s||'已核對帳本',{undo:!!s||!had,icon:'check-circle'});then?.(x.id);
    }catch(e){setError(e.message);}
  };
  return html`<div class="le-form le-exchange">
    <div class="le-exchange-title">
      <b translate="no">${x.title}</b><small translate="no">${x.currency}</small>
      <small>${x.from||'對方'}提供的檔案</small><small>${isOwner(had)?'擁有者':roleLabel(plan.patch.role)}</small>
    </div>
    <p class="le-exchange-count" role="status">新增 ${plan.add.length} 筆、修改 ${plan.change.length} 筆、移到回收站 ${plan.remove.length} 筆。</p>
    <${BookConflicts} plan=${plan} main=${x.currency} choices=${choices} choose=${choose}/>
    <${BookChanges} plan=${plan} main=${x.currency}/>
    ${(x.bad+plan.skip.length)>0&&html`<p class="cz-dim">${x.bad+plan.skip.length} 筆因格式、隱私或版本差異略過，保留本機狀態。</p>`}
    ${plan.patch.budget!==undefined&&(plan.patch.budget>0||had?.budget>0)&&html`<p>共同預算 · ${had?.budget&&had.budget!==plan.patch.budget?bookPrice(had.budget,x.currency,x.currency)+' → ':''}${plan.patch.budget?bookPrice(plan.patch.budget,x.currency,x.currency):'未設定'}</p>`}
    ${plan.goals>0&&html`<p>共同願望及存取紀錄有 ${plan.goals} 項變更。</p>`}
    <p class="cz-dim">先核對寄件人和內容。成員名稱來自檔案，沒有線上身分驗證。</p>
    ${error&&html`<p class="le-warn" role="alert">${error}</p>`}
    ${key?html`<footer><span>${member(plan.patch,key)}</span><span class="sp"/>
      <${Btn} onClick=${()=>close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!!plan.invalid} onClick=${()=>finish(key)}>確認匯入</${Btn}>
    </footer>`:html`<${Field} label="選擇你的身分並匯入"><div class="le-iam">${members.map(m=>html`<button type="button"
      key=${m.id} onClick=${()=>finish(m.id)}><${Face} name=${m.name} size=${36}/>${m.name}</button>`)}</div></${Field}>`}
  </div>`;
}
function Receive({pkg,user,close,then}){
  const [pass,write]=useState(''),[busy,wait]=useState(false),[error,warn]=useState('');
  const [x,show]=useState(pkg.value);
  const alive=useLive(user);
  if(viewer.value!==user||shut()||veiled())return html`<p>請先解鎖帳本並顯示金額。</p>`;
  if(x)return html`<${Preview} x=${x} close=${close} then=${then} user=${user}/>`;
  const open=async e=>{
    e.preventDefault();
    if(!alive()||!pass||busy)return;
    wait(true);warn('');
    try{
      const data=await pkg.open(pass);
      if(!alive())return;
      write('');show(cleanBook(data));
    }catch(err){if(alive())warn(err.message);}
    finally{if(alive())wait(false);}
  };
  return html`<form class="le-form" onSubmit=${open}>
    <${Secret} value=${pass} write=${write} busy=${busy}/>
    <p class="cz-dim">解鎖後會先顯示差異，確認後才匯入。</p>
    ${error&&html`<p class="le-warn" role="alert">${error}</p>`}
    <footer><span class="sp"/><${Btn} type="submit" kind="primary" busy=${busy} disabled=${!pass}>解鎖並核對</${Btn}></footer>
  </form>`;
}
export async function readBook(then,file=null,guard=null){
  if(shut()||veiled())return toast('請先解鎖帳本並顯示金額。');
  const user=viewer.peek();
  const f=file||(await pickFiles({accept:'.cbook,.json,application/json,application/octet-stream'}))[0];if(!f)return;
  try{
    const pkg=await loadBookFile(f);
    guard?.();
    if(shut()||veiled()||viewer.peek()!==user)return;
    if(pkg.value)pkg.value=cleanBook(pkg.value);
    return sheet(({close})=>html`<${Receive} pkg=${pkg} close=${close} then=${then} user=${user}/>`,
      {title:'匯入共同帳本',privateArea:'money',icon:'download',size:'s'}).done;
  }catch(err){toast(err.message,{tone:'bad'});}
}
