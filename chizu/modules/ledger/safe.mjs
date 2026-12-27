// 收支的隱私：上鎖、遮金額、AI 能不能讀、加密備份。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { blobs,blobIdsIn } from '../../core/blobs.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import {walletSyncLabel} from '../sync/wallet-access.mjs';
import { today } from '../../core/time.mjs';
import { areaOf, readState, writeState, setRead, setWrite } from '../../core/privacy.mjs';
import { Btn, Icon, Input, Seg, Select, Field, List, Toggle, sheet, confirm, toast, download, pickFiles } from '../../core/ui.mjs';
import { checkpoint } from '../../core/checkpoint.mjs';
import { keyFrom, packJSON, openJSON, isLocked } from '../sync/pack.mjs';
import { backupFiles, restoreFiles, checkWallet } from './attachments.mjs';
import {selectable,acceptsBook,acceptsPersonal,shareWithTools} from './ai-access.mjs';
import {KINDS,CONF,checkedBackup} from './restore-model.mjs';
import {me} from '../../core/account.mjs';
import * as K from './lock.mjs';

/** 鎖著的時候整頁換成這個 */
export function Gate({ say = '收支上鎖了', onOpen, bookId }) {
  const state=K.lock.value, bio=state.bio&&!K.separate(bookId), [pin, set] = useState(''), [err, setE] = useState(''), [busy, setB] = useState(false), r = useRef(), ok = () => { set(''); onOpen?.(); };
  const face = async () => { setE(''); try { if (await (bookId?K.openBookBio(bookId):K.tryBio())) ok(); } catch (e) { if (e?.name !== 'NotAllowedError') setE('這次沒有認出來，用密碼也可以'); } };
  useEffect(() => { if(state.busy||state.failed)return;if (bio) face(); else {const timer=setTimeout(() => r.current?.focus({ preventScroll: true }), 60);return ()=>clearTimeout(timer);} }, [state.busy,bio,bookId]);
  const go = async (e) => { e.preventDefault(); if (busy || !pin) return; setB(true); setE(''); try { if (await (bookId?K.tryBookPin(bookId,pin):K.tryPin(pin))) ok(); else { setE('密碼不對'); set(''); r.current?.focus(); } } catch (x) { setE(x.message); } setB(false); };
  if(state.busy)return html`<p role="status">正在讀取本機鎖定設定…</p>`;
  if(state.failed)return html`<div class="le-gate">無法讀取本機設定，請重新載入。<${Btn} onClick=${K.refresh}>再試一次</${Btn}></div>`;
  return html`<div class="le-gate"><span class="le-gate-i"><${Icon} n="lock" /></span><h2>${say}</h2>${K.separate(bookId)&&html`<p class="cz-dim">請輸入這本帳的獨立密碼。</p>`}<form onSubmit=${go}><${Input} inputRef=${r} type="password" inputmode="numeric" autocomplete="off" value=${pin} maxlength="8" placeholder="密碼" aria-label="密碼" onInput=${(v) => set(v.replace(/\D/g, ''))} /><${Btn} type="submit" kind="primary" busy=${busy} disabled=${pin.length < 4}>打開</${Btn}></form>${err && html`<p class="le-warn" role="alert"><${Icon} n="info" />${err}</p>`}${bio && html`<${Btn} kind="plain" icon="scan-face" onClick=${face}>用 Face ID 或指紋</${Btn}>`}</div>`;
}
/** 要先過鎖才做的事 */
export const pass = (say) => (K.lock.peek().on ? sheet(({ close }) => html`<${Gate} say=${say} onOpen=${() => close(true)} />`, { size: 's', center: true, title: '確認是你' }).done : Promise.resolve(true));

export const passBook=(bookId,say='確認這本帳的密碼')=>sheet(({close})=>html`<${Gate} bookId=${bookId} say=${say} onOpen=${()=>close(true)} />`,{size:'s',center:true,title:'私密帳本'}).done;
export async function bookPassword(bookId,remove=false){
  try{
    const existing=K.separate(bookId);
    if(existing&&!await passBook(bookId))return;
    if(remove){
      if(!existing||!await confirm({title:'移除這本帳的獨立密碼？',text:'本機不再額外要求這本帳的密碼。',ok:'移除密碼',danger:true}))return;
      await K.dropBookPin(bookId);
      toast('已移除獨立密碼');
      return;
    }
    if(await pinSheet(existing?'更換獨立密碼':'設定獨立密碼',bookId))toast('這本帳已上鎖',{icon:'lock'});
  }catch(e){toast(e.message,{tone:'bad'});}
}
const pinSheet = (title,bookId) => sheet(({ close }) => { const [a, setA] = useState(''), [b, setB] = useState(''), [err, setE] = useState(''), num = (f) => (v) => { setE(''); f(v.replace(/\D/g, '')); }, go = async (e) => { e.preventDefault(); const w = K.weak(a) || (a !== b ? '兩次不一樣' : ''); if (w) return setE(w); try { await (bookId?K.setBookPin(bookId,a):K.setPin(a)); close(true); } catch (x) { setE(x.message); } }; return html`<form class="le-form" onSubmit=${go}><${Field} label="密碼" hint="4 到 8 個數字"><${Input} auto type="password" inputmode="numeric" autocomplete="off" value=${a} maxlength="8" onInput=${num(setA)} /></${Field}><${Field} label="再打一次"><${Input} type="password" inputmode="numeric" autocomplete="off" value=${b} maxlength="8" onInput=${num(setB)} /></${Field}>${err && html`<p class="le-warn" role="alert"><${Icon} n="info" />${err}</p>`}<p class="cz-dim">${bookId?'這本帳離開畫面切到背景就會上鎖。獨立密碼只在本機生效，不會跟著分享或備份。':''}鎖住的是畫面，資料本身沒有另外加密。忘記密碼沒辦法找回，只能清掉這台裝置的資料再從備份還原。</p><footer><span class="sp" /><${Btn} type="submit" kind="primary">設定</${Btn}></footer></form>`; }, { title, icon: 'lock', size: 's', center: true }).done;

export const openSafe = () => sheet(() => html`<${Safe} />`, { title: '隱私與備份', icon: 'lock', size: 'm' }).done;
function Safe() {
  const s = K.lock.value, [bio, setBio] = useState(false), A = areaOf('money'), read = readState(A), write = writeState(A); useEffect(() => { K.canBio().then(setBio); }, []);
  const turn = async (on) => { if (on) { if (await pinSheet('收支密碼')) toast('鎖好了，離開之後會自動上鎖', { icon: 'lock' }); } else if (await pass('先確認是你')) { await K.drop(); toast('不鎖了'); } }, face = async (on) => { try { if (on) { await K.addBio(); toast('可以用 Face ID 或指紋打開了', { icon: 'check-circle' }); } else await K.dropBio(); } catch (e) { if (e?.name !== 'NotAllowedError') toast('這台裝置沒有設定成功', { tone: 'warn' }); } };
  return html`<div class="le-pr"><${List}><${Field} row label="上鎖" hint="打開收支要輸入密碼"><${Toggle} on=${s.on} label="上鎖" onChange=${turn} /></${Field}>${s.on && (bio || s.bio) && html`<${Field} row label="Face ID 或指紋"><${Toggle} on=${s.bio} label="Face ID 或指紋" onChange=${face} /></${Field}>`}${s.on && html`<${Field} row label="離開多久後上鎖"><${Select} size="s" label="離開多久後上鎖" value=${s.after} options=${[{ v: 0, label: '馬上' }, { v: 1, label: '1 分鐘' }, { v: 5, label: '5 分鐘' }, { v: 30, label: '30 分鐘' }]} onChange=${K.setAfter} /></${Field}><${Field} row label="密碼"><${Btn} size="s" onClick=${async () => { if (await pass('先確認是你')) if (await pinSheet('換一個密碼')) toast('換好了', { icon: 'check-circle' }); }}>更換</${Btn}></${Field}>`}<${Field} row label="遮住金額" hint="數字換成圓點，首頁也一樣"><${Toggle} on=${settings.get('ledger.veil', false)} label="遮住金額" onChange=${(on) => settings.set('ledger.veil', on || undefined)} /></${Field}></${List}>
    <h4>AI</h4><${List}><${Field} row label="讀取收支" hint=${read === 'off' ? 'AI 看不到任何一筆' : '每段對話第一次會問你'}><${Seg} size="s" label="AI 讀取收支" value=${read} options=${[{ v: 'off', label: '不開放' }, { v: 'ask', label: '先問我' }]} onChange=${(v) => setRead(A, v)} /></${Field}><${Field} row label="修改收支" hint=${write === 'off' ? '' : '每次先給你看差別'}><${Seg} size="s" label="AI 修改收支" value=${write} options=${[{ v: 'off', label: '不開放' }, { v: 'ask', label: '先問我' }]} onChange=${(v) => { if (v !== 'off' && read === 'off') { toast('先打開讀取，才能修改', { tone: 'warn' }); return; } setWrite(A, v); }} /></${Field}></${List}>
    <h4>AI 可讀取的帳本</h4>
    <p class="cz-dim">只在上方允許讀取並同意本次對話後生效。新帳本預設不開放。共同、私密與獨立上鎖的帳本不提供給 AI。</p>
    <${List}>
      <${Field} row label="個人收支與資產" hint="包含帳戶、物品、儲蓄與固定費用"><${Toggle} label="允許 AI 讀取個人收支與資產"
        on=${acceptsPersonal()} onChange=${on=>shareWithTools(null,on)}/></${Field}>
      ${store.all('lbook',{archived:false}).filter(selectable).map(b=>html`<${Field} row label=${b.title} key=${b.id}>
        <${Toggle} label=${'允許 AI 讀取'+b.title} on=${acceptsBook(b)} onChange=${on=>shareWithTools(b,on)}/></${Field}>`)}
    </${List}>
    <h4>加密備份</h4><p class="cz-dim">用你設的密碼加密錢包資料。可以一併保存卡面、收據、物品與手帳照片。</p><div class="le-acts"><${Btn} icon="download" onClick=${openBackup}>做一份備份</${Btn}><${Btn} kind="plain" icon="upload" onClick=${restore}>從備份還原</${Btn}></div><p class="cz-dim">${walletSyncLabel()}</p></div>`;
}

// ── 加密備份 ──
const SALT = 16;
export function backupRows(){
  checkWallet();
  return KINDS.flatMap(k=>store.all(k));
}
export const backupSettings=()=>Object.fromEntries(CONF.map(k=>[k,settings.peek(k)]).filter(([,v])=>v!==undefined));
export async function sealAll(pass,{photos=false}={}) {
  checkWallet();
  const owner=me.peek(),check=()=>{checkWallet();if(me.peek()!==owner)throw Error('帳號已變更，請重新備份。');};
  const salt=crypto.getRandomValues(new Uint8Array(SALT));
  const data=checkedBackup({app:'chizu-ledger-backup',v:2,at:new Date().toISOString(),items:backupRows(),conf:backupSettings()});
  if(photos)data.files=await backupFiles(data.items);
  check();
  const body=await packJSON(data,await keyFrom(pass,salt)),out=new Uint8Array(SALT+body.length);
  out.set(salt);out.set(body,SALT);
  check();
  return out;
}
export async function openAll(bytes,pass){
  if(bytes.length<40||!isLocked(bytes.slice(SALT)))throw Error('這不是收支的備份檔');
  const j=await openJSON(bytes.slice(SALT),await keyFrom(pass,bytes.slice(0,SALT)));
  if(j?.app!=='chizu-ledger-backup'||![1,2].includes(j.v))throw Error('這不是收支的備份檔');
  return checkedBackup(j);
}
function restoreRows(j){
  checkWallet();
  return checkedBackup(j);
}
/** 沒有的加回來，兩邊都有的留比較新的；現在有而備份沒有的不會動 */
function changeOf(row,prev){
  if(!prev)return 'add';
  if(row.kind!==prev.kind)throw Error('資料類別衝突，請改用其他備份。');
  if(prev.deletedAt)return 'revive';
  return row.updatedAt>prev.updatedAt?'update':'keep';
}
export function previewRestore(j){
  const {items,files,conf}=restoreRows(j);
  const owner=me.peek(),counts={add:0,update:0,revive:0,keep:0};
  const previous=items.map(row=>{
    const old=store.peek(row.id);
    counts[changeOf(row,old)]++;
    return old;
  });
  return {at:j.at,counts,photos:files?.length||0,
    async apply(guard=()=>{}){
      const check=()=>{
        guard();checkWallet();
        if(me.peek()!==owner)throw Error('帳號已變更，請重新預覽。');
        if(items.some((o,i)=>store.peek(o.id)!==previous[i]))throw Error('本機資料已變更，請重新預覽。');
      };
      check();
      await checkpoint('還原收支備份之前');
      check();
      return restoreAll({items,files,conf},check);
    }};
}
function mergeWallet({items,conf}){
  checkWallet();
  let add=0,upd=0;
  // 既有資料包括回收站。還原另一種主幣的檔案時，帳戶、計畫與匯率必須保留各自的計價方式。
  const active=KINDS.some(k=>store.all(k).length||store.all(k,{trash:true}).length);
  const localUnit=settings.peek('ledger.currency',active?'TWD':null);
  const foreign=localUnit&&localUnit!==(conf?.['ledger.currency']||'TWD');
  store.tx('還原收支備份',()=>{
    for(const o of items){
      const action=changeOf(o,store.peek(o.id));
      const {version,rev,...d}=o;
      if(action==='add'){store.create(o.kind,d);add++;}
      else if(action!=='keep'){
        store.update(o.id,{...d,deletedAt:null});upd++;
      }
    }
  });
  for(const k of CONF){
    if(foreign&&['ledger.rates','ledger.planFX','ledger.currency'].includes(k))continue;
    if(conf?.[k]!==undefined&&settings.peek(k)===undefined)settings.set(k,conf[k]);
  }
  return {add,upd};
}
export const putAll=j=>mergeWallet(restoreRows(j));
export async function restoreAll(j,check=checkWallet){
  const data=restoreRows(j),owner=me.peek();
  const guard=()=>{
    if(me.peek()!==owner)throw Error('帳號已變更，請重新預覽。');
    checkWallet();check();
  };
  const added=await restoreFiles(data,guard);
  try{
    guard();
    return {...mergeWallet(data),photos:added.length};
  }catch(err){
    // 檔案交易已送出後才上鎖或修改資料，移除這次新加、沒有紀錄引用的附件。
    if(added.length&&me.peek()===owner){
      const refs=blobIdsIn(store.everything());
      blobIdsIn(store.everything({trash:true}),refs);
      const unused=added.filter(k=>!refs.has(k));
      if(unused.length)await blobs.remove(unused);
    }
    throw err;
  }
}
export const openBackup = () => sheet(({ close }) => { const [photos,setPhotos]=useState(true),[a, setA] = useState(''), [b, setB] = useState(''), [err, setE] = useState(''), [busy, setY] = useState(false), go = async (e) => { e.preventDefault(); if (a.length < 8) return setE('至少 8 個字'); if (a !== b) return setE('兩次不一樣'); setY(true); try { download(new Blob([await sealAll(a,{photos})]), `收支備份-${today()}.chizu`); settings.set('ledger.backupAt',new Date().toISOString()); toast('備份好了，密碼記得另外收好', { icon: 'check-circle' }); close(); } catch (x) { setE(x.message); setY(false); } }; return html`<form class="le-form" onSubmit=${go}><${Field} label="備份密碼" hint="至少 8 個字"><${Input} auto type="password" autocomplete="new-password" value=${a} onInput=${(v) => { setE(''); setA(v); }} /></${Field}><${Field} label="再打一次"><${Input} type="password" autocomplete="new-password" value=${b} onInput=${(v) => { setE(''); setB(v); }} /></${Field}>${err && html`<p class="le-warn" role="alert"><${Icon} n="info" />${err}</p>`}<${Field} row label="包含錢包照片" hint="卡面、收據、物品與手帳照片，合計最多 32 MB"><${Toggle} on=${photos} label="包含錢包照片" onChange=${setPhotos}/></${Field}><p class="cz-dim">忘記這個密碼，備份就打不開了。</p><footer><span class="sp" /><${Btn} type="submit" kind="primary" busy=${busy}>加密並存檔</${Btn}></footer></form>`; }, { title: '加密備份', icon: 'download', size: 's', center: true });
export async function restore(){
  const [f]=await pickFiles({accept:'.chizu,application/octet-stream'});
  if(f)return (await import('./cloud-backup.mjs')).openCloud(f);
}
