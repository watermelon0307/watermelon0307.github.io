// 錢包備份和同步要認得同一批資料，包含只剩編號的刪除記號。
export const KINDS = ['expense','moneytemplate','moneyrule','moneydraft','moneyorder','moneycoupon', 'account', 'budget', 'envelope', 'assetshot', 'sub', 'fund', 'lbook', 'possession', 'moneyday', 'outfit'];
const kinds=new Set(KINDS);
export function moneyId(id){
  return typeof id==='string'&&kinds.has(id.split('_',1)[0]);
}
export const moneyRecord=o=>kinds.has(o?.kind)||moneyId(o?.id);
export const CONF = ['ledger.cats','ledger.paths', 'ledger.rates', 'ledger.planFX', 'ledger.currency', 'ledger.first', 'ledger.views', 'ledger.appearance','ledger.compact','ledger.customPaper','ledger.customShape','ledger.stack','ledger.pins','ledger.widgetModes','ledger.toolkit'];

// 即使選擇同步帳目，另一台裝置的芝芝仍須在當地取得工具權限。
export function localPermission(key,value,local){
  const secret=key==='ai.kinds'?k=>kinds.has(k):['ai.read','ai.write'].includes(key)?k=>k==='money':null;
  if(!secret)return value;
  const take=(o,keep)=>Object.entries(o||{}).filter(([k])=>secret(k)===keep);
  const rows=[...take(value,false),...take(local,true)];
  return rows.length?Object.fromEntries(rows):undefined;
}
