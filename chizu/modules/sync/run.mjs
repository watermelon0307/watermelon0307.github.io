// 同步怎麼跑：每台裝置只寫自己的檔案（devices/編號），讀別台的來合併，所以不會互相蓋掉。
//   chizu.json 格式與密碼的鹽　devices/<裝置>.gz 那台的全部內容　files/<blob> 圖片錄音，一個一份
import { signal, untracked } from '../../core/lib.mjs';
import { store, saveState } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';
import { secrets } from '../../core/secrets.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO } from '../../core/time.mjs';
import { me as account } from '../../core/account.mjs';
import { walletKey } from './wallet-access.mjs';
import { localPermission } from '../ledger/scope.mjs';
import { transfer,mixedDevice } from './transfer.mjs';
import { folderRemote, davRemote, s3Remote, SyncError } from './remotes.mjs';
import { keyFrom, lock, unlock, b64, unb64 } from './pack.mjs';

import {S_DAV,S_S3,S_PASS,checkBinding,saveConnection,forgetConnection} from './connection.mjs';
export {S_DAV,S_S3,S_PASS,setWallet} from './connection.mjs';
export const state = signal({ busy: false, step: '', error: null }), here = signal(null);
const PREF = /^(ai\.(about|tone|memory|rules|persona|limits|kinds)|cal\.(buffer|hours|lunar|protect|remind|snooze|step)|week\.first|focus\.(prefs|minutes)|keys\.custom|journal\.(paper|stk|tape|pen)|notes\.daily|tasks\.(home|roll|sort|views)|projects\.views|theme\.mine|remind\.quiet|today\.layouts)$/;
const prefs = () => ({ id: '@prefs', kind: '@prefs', v: Object.fromEntries(Object.entries(settings.dump()).filter(([k])=>PREF.test(k)).map(([k,v])=>[k,localPermission(k,v)]).filter(([,v])=>v!==undefined)) });
export const target = () => settings.get('sync.to', null);
export const canFolder = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window;
const guess = () => { const u = navigator.userAgent; return /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(u) ? 'iPhone' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android 手機' : 'Android 平板') : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows 電腦' : '電腦'; };
const label=id=>({id,name:settings.peek('sync.name')||guess()});
export async function device() { let id = await db.kvGet('sync:dev'); if (!id) { id = shortId(10); await db.kvSet('sync:dev', id); } return (here.value = label(id)); }

export async function remoteOf(to, { ask = false, dir, secret } = {}) {
  if (to.type !== 'folder' && settings.peek('ai.localOnly', false)) throw new SyncError('純本機模式開著，內容不會送出去。要同步的話，先到隱私關掉它，或改用資料夾。', { local: true });
  if (to.type === 'folder') { const h = dir||await db.kvGet('sync:dir'); if (!h) throw new SyncError('資料夾不見了，重新選一次。', { again: true }); if (h.queryPermission && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted' && (!ask || (await h.requestPermission({ mode: 'readwrite' })) !== 'granted')) throw new SyncError('要再按一次，允許芝芝讀寫這個資料夾。', { again: true }); return folderRemote(h); }
  return to.type === 'dav' ? davRemote({ ...to, secret: secret?()=>secret:S_DAV }) : s3Remote({ ...to, secret: secret?()=>secret:S_S3 });
}
async function openRoom(r,provided) {
  const raw = await r.get('chizu.json'), pass = provided!==undefined?provided:(await secrets.has(S_PASS)) ? await secrets.use(S_PASS) : ''; let info = null; if (raw) try { info = JSON.parse(new TextDecoder().decode(raw)); } catch { throw new SyncError('那裡的 chizu.json 讀不懂，換一個空的資料夾。'); }
  if (info && info.format > 1) throw new SyncError('那裡的資料是比較新的芝芝寫的，先更新這台。'); if (info?.salt && !pass) throw new SyncError('那裡的內容有上密碼，填同一個密碼才能一起用。', { pass: true }); if (info && !info.salt && pass) throw new SyncError('那裡原本沒有上密碼。把密碼清空，或換一個新的資料夾。', { pass: true });
  if (info) { if (!info.salt) return {key:null,room:null}; const k = await keyFrom(pass, unb64(info.salt)); await unlock(unb64(info.check), k); return {key:k,room:info.salt}; }
  const salt = pass && crypto.getRandomValues(new Uint8Array(16)), k = pass ? await keyFrom(pass, salt) : null; await r.put('chizu.json', new TextEncoder().encode(JSON.stringify({ app: 'chizu', format: 1, ...(k && { salt: b64(salt), check: b64(await lock(new TextEncoder().encode('chizu'), k)) }) }))); return {key:k,room:k?b64(salt):null};
}
const say = (step) => { state.value = { ...state.peek(), busy: true, step, error: null }; };
export {walletEnabled} from './wallet-access.mjs';
const applyPrefs=pf=>untracked(()=>{
  for(const k of new Set([...Object.keys(prefs().v),...Object.keys(pf.v||{})]))if(PREF.test(k))settings.set(k,localPermission(k,pf.v[k],settings.peek(k)));
});

let going = null;
function exclusive(job){
  going=(navigator.locks?navigator.locks.request('chizu-sync',job):job()).finally(()=>{going=null;});
  return going;
}
/** 同步一次。大量移除要有該次清單的確認。 */
export function sync(opt={}){return going||exclusive(()=>once(opt));}
// 使用者核對後，保留快照和同步共用一把鎖。其他分頁同步完成或連線變更時，不沿用過期的確認。
export async function syncReviewed(issue, to, choice) {
  const prior = state.peek(), who = account.peek(), grant = settings.peek('sync.wallet');
  const fresh = () => to && settings.peek('sync.to') === to && who === account.peek() &&
    (!issue.money || grant && settings.peek('sync.wallet') === grant) && !store.isTemporary();
  const changed = () => new SyncError('同步狀態已變更，請重新核對。', { review:true });
  if (going || !issue || prior.busy || prior.error !== issue || !fresh() ||
      !(issue.notice ? choice : issue.many && issue.proof)) throw changed();
  return exclusive(async () => {
    if (state.peek() !== prior || !fresh()) throw changed();
    say('正在儲存同步前的快照');
    const pending = state.peek();
    try {
      const { checkpoint } = await import('../../core/checkpoint.mjs');
      if (!fresh() || state.peek() !== pending) throw changed();
      await checkpoint('同步之前');
      if (!fresh() || state.peek() !== pending) throw changed();
      if (saveState.peek() !== 'saved') throw new Error();
    } catch (e) {
      if (state.peek() === pending) state.value = prior;
      if (e.review) throw e;
      throw new SyncError('快照未能完整儲存，已暫停同步。請檢查裝置空間後再試。', { review:true });
    }
    const approved = issue.notice ? { walletChoice:choice } : issue.money
      ? { walletSure:issue.proof, walletChoice:issue.answer } : { sure:issue.proof };
    return once({ ask:true, ...approved });
  });
}

async function once({ask=false,sure,walletSure,walletChoice}={},candidate){
  let current=settings.peek('sync.to');
  const to=candidate?.to||current,owner=account.peek();
  if(!to||store.isTemporary())return null;
  const prior=state.peek();
  say('連線中');
  const guard=()=>{
    if(owner!==account.peek()||current!==settings.peek('sync.to')||store.isTemporary()||
      (to.type!=='folder'&&settings.peek('ai.localOnly',false)))throw new SyncError('同步位置或權限已變更，請重試。');
  };
  try{
    if(!candidate)await checkBinding(to);
    guard();
    const r=await remoteOf(to,{ask,dir:candidate?.dir,secret:candidate?.secret});
    guard();
    const {key,room}=await openRoom(r,candidate?.pass);
    guard();
    const mark=to.at||'',kept=await db.kvGet('sync:state')||{},fresh=!!candidate||kept.mark!==mark;
    // 舊版把兩類資料寫在一起。改用新裝置檔案，保留舊版備份，不覆蓋或送出刪除記號。
    // 重新連接時也讀取自己的歷史版本，否則舊檔案會在下一輪把已確認的移除當成異地修改。
    const mixed=mixedDevice(kept),renew=fresh||mixed,before=mixed?await db.kvGet('sync:dev'):'';
    const me=renew?label(shortId(10)):await device(),st=fresh?{}:kept;
    const main=await transfer({r,key,me,before,st,guard,say,sure,scope:to,prefs,applyPrefs});
    guard();
    const merged={mark,...main.state};
    if(candidate){
      await saveConnection(candidate,me,merged,guard);
      current=to;
    }else await db.kvBatch([['sync:state',merged],['sync:dev',me.id]]);
    here.value=me;
    guard();
    const permission=walletKey(to,room);
    let money=null,status='off';
    if(permission&&key&&settings.peek('sync.wallet')===permission){
      if((await checkBinding(to))?.grant!==permission){
        settings.set('sync.wallet',undefined);
        throw new SyncError('錢包已鎖定或同步授權已變更。');
      }
      const wallet=await import('../ledger/sync-data.mjs');
      if(wallet.canSync()){
        const check=()=>{
          guard();
          if(permission!==settings.peek('sync.wallet')||!wallet.canSync())throw new SyncError('錢包已鎖定或同步授權已變更。');
        };
        const prev=await db.kvGet('sync:wallet');
        money=await transfer({r,key,me,wallet,guard:check,say,sure:walletSure,answer:walletChoice,scope:permission,st:prev?.permission===permission?prev:{}});
        check();await db.kvSet('sync:wallet',{permission,...money.state});
        status='synced';
      }else status='locked';
    }
    guard();
    const clash=[...main.clash,...(money?.clash||[])];
    if(clash.length)settings.set('sync.clash',(l=[])=>[...clash,...l.filter(x=>!clash.some(c=>c.id===x.id))].slice(0,30));
    const res={at:nowISO(),mark,room,wallet:status,got:main.got+(money?.got||0),sent:main.sent||!!money?.sent,
      files:main.files+(money?.files||0),clash:clash.length,devices:main.devices};
    settings.set('sync.last',res);state.value={busy:false,step:'',error:null};return res;
  } catch (e) { const err = e instanceof SyncError ? e : new SyncError(e.message || '同步沒有成功'); state.value = candidate?prior:{ busy: false, step: '', error: { text: err.message, ...err } }; if (!(e instanceof SyncError)) console.warn('同步', e); throw err; }
}
export async function dropDevice(id) { const r = await remoteOf(settings.peek('sync.to')); await r.del(`devices/${id}.gz`); settings.set('sync.last', (l) => l && { ...l, devices: l.devices.filter((d) => d.id !== id) }); }
/** 連線成功以前，只用這次表單提供的資料。 */
export async function connect(target,{pass,secret,dir}={}){
  if(going)throw new SyncError('本次同步結束後再開啟。');
  const to={...target,at:nowISO(),connection:shortId(20)};
  if(!secret&&to.type!=='folder'){
    const old=settings.peek('sync.to');
    if(old?.type!==to.type||old?.user!==to.user||old?.id!==to.id||
      new URL(old.url||old.endpoint).origin!==new URL(to.url||to.endpoint).origin)
      throw new SyncError('連接不同帳號或網站，請重新填寫密碼。',{auth:true});
  }
  if(to.type==='folder'&&!dir)throw new SyncError('資料夾不見了，重新選一次。',{again:true});
  return exclusive(()=>once({ask:true},{to,pass,secret,dir}));
}
export async function disconnect(){
  if(going)throw new SyncError('本次同步結束後再關閉。');
  await exclusive(forgetConnection);
  state.value={busy:false,step:'',error:null};
}

// 自動：打開時、回到芝芝時、停手一分鐘後、每十分鐘看一次
let timer = 0, lastTry = 0, bad = 0; const auto = () => settings.peek('sync.to') && settings.peek('sync.auto', true) && navigator.onLine && document.visibilityState === 'visible';
const tick = (gap) => { if (!auto() || Date.now() - lastTry < Math.max(gap, bad * 120000)) return; lastTry = Date.now(); sync().then(() => { bad = 0; }, () => { bad = Math.min(bad + 1, 10); }); };
export function start() { tick(0); store.on((e) => { if (e.type === 'import' || e.type === 'destroy') return; clearTimeout(timer); timer = setTimeout(() => tick(20000), 60000); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(60000); }); addEventListener('online', () => tick(5000)); setInterval(() => tick(300000), 600000); }
