// 本機記錄使用帶時差的時間（到秒），交換檔使用 UTC。成員與版次可區別同一秒的兩次改動。
// 版次只用於核對，不代表已驗證成員身分。舊檔案仍可單靠時間比較。
export const stamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?new Date(x).toISOString():'';

export function revision(s,ids){
  const m=typeof s==='string'&&/^([\w-]{1,24})\.([1-9]\d{0,9})$/.exec(s);
  return m&&ids.has(m[1])?s:null;
}
const edited=e=>e.sharedHere!=null&&e.version!==e.sharedHere;
const versionOf=(e,me)=>!edited(e)&&e.sharedRev||me+'.'+e.version;
const matches=(rev,another)=>!rev||!another||rev===another;
const relates=(stampA,revA,stampB,revB)=>!!stampA&&stampA===stampB&&matches(revA,revB);

export function describeVersion(e,me){
  const rev=versionOf(e,me);
  if(edited(e)&&e.sharedAt)return {rev,basedAt:stamp(e.sharedAt),basedOn:e.sharedRev||null};
  return {rev};
}

// 避免把匯入檔的欄位蓋到收件端自己的版本與關聯。收件後第一次改動才算新的本機版本。
export function received(row,previous){
  const {rev,basedAt,basedOn,updatedAt,...fields}=row;
  return {...fields,...(updatedAt&&{updatedAt}),sharedAt:updatedAt,sharedRev:rev||null,
    sharedHere:previous?(previous.version||1)+1:1};
}

export function compareUpdate(local,row,me){
  const at=stamp(local.updatedAt),rev=versionOf(local,me);
  if(local.deletedAt)return 'keep';
  if(relates(at,rev,row.updatedAt,row.rev))return 'same';
  if(relates(local.sharedAt,local.sharedRev,row.updatedAt,row.rev))return 'keep';
  if(relates(row.basedAt,row.basedOn,at,rev))return 'change';
  // 從同一個成員連續收件，不會因為對方尚未收到自己的回傳檔就誤報衝突。
  if(row.rev&&rev){
    const [from,n]=row.rev.split('.'),[who,v]=rev.split('.');
    if(from===who&&n!==v)return +n>+v?'change':'keep';
  }
  if(row.basedAt||edited(local)||at&&at===row.updatedAt&&row.rev)return 'compare';
  return row.updatedAt>at?'change':'keep';
}

export function compareRemoval(local,gone,me){
  const at=stamp(local.updatedAt),rev=versionOf(local,me);
  if(gone.base){
    if(relates(gone.base,gone.basedOn,at,rev))return 'remove';
    return 'compare';
  }
  if(edited(local))return 'compare';
  if(gone.at>at||gone.at===at&&gone.prior===rev)return 'remove';
  return 'keep';
}
