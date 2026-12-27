// 密碼鎖、資產遮罩和 AI 權限都屬於裝置，不跟著同步檔移動。
import { batch } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { moneyRecord,CONF } from './scope.mjs';
import { checkedBackup } from './restore-model.mjs';
import { references } from './attachments.mjs';
import { bookShut,shut } from './lock.mjs';

export const canSync=()=>!shut()&&![...store.all('lbook'),...store.all('lbook',{trash:true})].some(bookShut);
export const walletFiles=references;

const initial=['ledger.currency','ledger.rates','ledger.planFX','ledger.first','ledger.cats','ledger.paths'];
export const walletPrefs=()=>Object.fromEntries(initial.map(k=>[k,settings.peek(k)]).filter(([,v])=>v!==undefined));

// 匯入使用和加密備份相同的欄位清單。同步另外保留版本和回收站的時間戳。
export function syncRows(rows,conf){
  const items=rows.map(({deletedAt,...o})=>{
    if(deletedAt&&!Number.isFinite(Date.parse(deletedAt)))throw Error('請核對錢包回收站紀錄。');
    return o;
  });
  const checked=checkedBackup({items,conf});
  return checked.items.map((o,i)=>{
    const {deletedAt,version}=rows[i];
    return {...o,version:Number.isSafeInteger(version)?version:0,...(deletedAt&&{deletedAt})};
  });
}

// 新裝置可沿用第一份帳本的幣別。兩邊都已記帳時各自顯示，避免換掉正在使用的匯率。
export function incomingWalletPrefs(raw,{swap=false}={}){
  const {conf}=checkedBackup({items:[],conf:raw});
  // 明確選擇整份換掉時，來源未設定的欄位也應回到預設，避免沿用上一個主幣的匯率。
  if(swap)return Object.fromEntries(CONF.map(k=>[k,conf[k]]));
  if(store.everything().some(moneyRecord)||store.everything({trash:true}).some(moneyRecord))return {};
  const unit=settings.peek('ledger.currency'),next={};
  for(const k of initial){
    if(unit&&unit!==(conf['ledger.currency']||'TWD')&&!['ledger.cats','ledger.paths'].includes(k))continue;
    if(conf[k]!==undefined&&settings.peek(k)===undefined)next[k]=conf[k];
  }
  return next;
}
export function startWallet(remote){
  if(store.everything().some(moneyRecord)||store.everything({trash:true}).some(moneyRecord))return;
  const first=remote.filter(d=>d.items.some(x=>!x.gone)).sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0];
  if(!first)return;
  const next=incomingWalletPrefs(first.conf);
  batch(()=>{
    for(const [key,value] of Object.entries(next))settings.set(key,value);
  });
}
