// 共同帳本離線交換。檔案的成員身分是自述，更新前一定先顯示差異。
import {stamp,revision,received,describeVersion,compareUpdate,compareRemoval} from './book-version.mjs';
import {store} from '../../core/store.mjs';
import {validSplit} from './apportion.mjs';
import {scrubBankText} from './bank-model.mjs';
import {isOwner,goalsData,mergeGoals} from './shared-goals.mjs';
import {bookShut,shut} from './lock.mjs';
import * as L from './data.mjs';

const privateRow=e=>!!(e.secret||e.locked);
// 成員只能看到這本帳可共用的交易。私密原消費的退款也不帶出，避免透露其金額和識別碼。
function shareable(e){
  if(privateRow(e))return false;
  if(!e.refundOf||e.refundOf==='external')return true;
  const sale=store.peek(e.refundOf);
  return sale?.kind==='expense'&&sale.bookId===e.bookId&&!sale.deletedAt&&!privateRow(sale);
}
export const sharedRows=id=>store.where('expense',e=>e.bookId===id&&shareable(e));
const lean=e=>{
  const row=Object.fromEntries(['id','updatedAt','type','amount','currency','rate','rateTo','date','time','title','note','shop','category','categoryPath','tags','refundOf','payer'].filter(k=>e[k]!=null).map(k=>[k,e[k]]));
  if(e.settle)row.settle={from:e.settle.from,to:e.settle.to};
  if(e.split){
    const {mode,parts,payments,lines}=e.split;
    row.split={mode,parts,...(payments&&{payments}),...(lines&&{lines:lines.map(({name,amount,members})=>({name,amount,members}))})};
  }
  return row;
};
export const packBook = (id, role='view', recipient=null) => {
  const b=store.peek(id);
  if(!b||privateRow(b)||L.veiled()||b.deletedAt||b.solo||shut()||bookShut(b))throw Error('無法分享這本帳');
  if(recipient&&(recipient===b.me||!b.members.some(m=>m.id===recipient)))throw Error('請選擇帳本中的其他成員。');
  const owner=isOwner(b)?b.me:b.owner||null;
  const roleFor=recipient&&b.access?.[recipient];
  const book={id:b.id,title:b.title,currency:b.currency,updatedAt:b.updatedAt,
    members:b.members.map(({id,name})=>({id,name})),me:null,owner,
    budget:b.budget||null,cycle:b.cycle||'all',
    wishes:goalsData(b.wishes,new Set(b.members.map(m=>m.id)),b.currency)};
  return {app:'chizu-ledger',v:1,at:new Date().toISOString(),from:b.members.find(m=>m.id===b.me)?.name||'',role:b.role==='view'||roleFor==='view'?'view':role,sender:b.me,senderView:b.role==='view',recipient,book,
    list:sharedRows(id).map(e=>({...lean(e),...describeVersion(e,b.me)})),
    gone:store.where('expense',e=>e.bookId===id&&!privateRow(e),{trash:true}).map(e=>({id:e.id,at:e.deletedAt,base:e.sharedAt||null,
      basedOn:e.sharedRev||null,prior:b.me+'.'+(e.version-1)}))};
};
const S = (v, n = 60) => scrubBankText(String(v ?? '')).replace(/[\u0000-\u001f<>]/g, ' ').slice(0, n), DATE = /^\d{4}-\d\d-\d\d$/;
// 內部鍵需要精確比對。ULID 的隨機部分也可能包含 CVV 或一串數字，
// 不可當成自由輸入的文字遮蔽或截短，否則退款與刪除通知會找不到原記錄。
const entryId=id=>typeof id==='string'&&/^expense_[\w-]{4,60}$/.test(id);
const memberId=id=>typeof id==='string'&&/^[\w-]{1,24}$/.test(id)&&
  !['__proto__','constructor','prototype'].includes(id)&&
  (/^[abcdefghijkmnpqrstuvwxyz23456789]{6}$/.test(id)||scrubBankText(id)===id);

/** 別人給的檔案每一欄重新檢查。看不懂的那筆略過 */
function memberParts(parts,ids){
  return Object.fromEntries(Object.entries(parts||{}).filter(([k,v])=>ids.has(k)&&+v>0&&+v<=1e12).map(([k,v])=>[k,+v]));
}
function cleanSplit(e,ids,currency) {
  const parts=memberParts(e.split?.parts,ids);
  if(!Object.keys(parts).length)return null;
  const mode=['even','ratio','amount','items'].includes(e.split.mode)?e.split.mode:'even';
  const split={mode,parts};
  if(e.split.payments)split.payments=memberParts(e.split.payments,ids);
  if(mode==='items') {
    if(!Array.isArray(e.split.lines)||e.split.lines.length>100)return null;
    split.lines=e.split.lines.map(l=>({
      name:S(l?.name),amount:Number(l?.amount),
      members:[...new Set((Array.isArray(l?.members)?l.members:[]).filter(k=>ids.has(k)))]
    }));
  }
  if(!e.refundOf&&!validSplit({split,currency},+e.amount))return null;
  if(split.payments&&!Object.keys(split.payments).length)return null;
  return split;
}

export function cleanBook(j) {
  if (j?.app!=='chizu-ledger'||typeof j.book?.id!=='string'||!/^lbook_[\w-]{1,50}$/.test(j.book.id)||!Array.isArray(j.book.members)||!Array.isArray(j.list))throw Error('這不是共同帳本的檔案');
  if(j.list.length>20000||j.book.members.length>40)throw Error('這份帳本太大，請先分成較小的帳本。');
  const mem=j.book.members.map(m=>({id:m?.id,name:S(m?.name,12)})).filter(m=>m.name&&memberId(m.id));
  const ids=new Set(mem.map(m=>m.id)), cur=c=>L.CURRENCIES.some(x=>x.id===c)?c:null;
  if(ids.size<2||ids.size!==j.book.members.length)throw Error('請檢查帳本成員是否缺漏或重複。');
  const currency=cur(j.book.currency)||L.base();
  const known=new Set();
  const list=j.list.map(e=>{
    const amount=+e?.amount, code=e?.currency?cur(e.currency):currency;
    if(!code||!entryId(e?.id)||!(amount>0)||amount>1e12||!DATE.test(e.date)||!Number.isFinite(Date.parse(e.date))||new Date(e.date).toISOString().slice(0,10)!==e.date||!['out','in','move'].includes(e.type))return null;
    if(e.refundOf&&(e.type!=='in'||e.refundOf!=='external'&&!entryId(e.refundOf)))return null;
    const settle=e.settle&&ids.has(e.settle.from)&&ids.has(e.settle.to)&&e.settle.from!==e.settle.to?{from:e.settle.from,to:e.settle.to}:null;
    const split=e.type!=='move'?cleanSplit(e,ids,code):null;
    if(e.type==='move'?!settle:!split)return null;
    if(known.has(e.id)||L.round(amount,code)!==amount)return null;
    known.add(e.id);
    return {
      id:e.id,updatedAt:stamp(e.updatedAt),type:e.type,amount,currency:code,
      rev:revision(e.rev,ids),basedAt:stamp(e.basedAt),basedOn:revision(e.basedOn,ids),
      rate:+e.rate>0&&Number.isFinite(+e.rate)?+e.rate:null,rateTo:cur(e.rateTo),
      date:e.date,time:/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)?e.time:null,
      title:S(e.title),note:S(e.note,300),shop:S(e.shop,40),category:e.category?S(e.category,60):null,
      categoryPath:(Array.isArray(e.categoryPath)?e.categoryPath:[]).slice(0,2).map(x=>S(x,40)),
      tags:(Array.isArray(e.tags)?e.tags:[]).slice(0,20).map(t=>S(t,20)),
      refundOf:e.refundOf||null,
      ...(e.type==='move'?{settle}:{split,payer:ids.has(e.payer)?e.payer:mem[0].id})
    };
  }).filter(Boolean);
  const gone=(Array.isArray(j.gone)?j.gone:[]).slice(0,20000).filter(x=>entryId(x?.id)).map(x=>({id:x.id,at:stamp(x.at),base:stamp(x.base),
    basedOn:revision(x.basedOn,ids),prior:revision(x.prior,ids)})).filter(x=>x.at);
  const owner=ids.has(j.book.owner)?j.book.owner:null,sender=ids.has(j.sender)?j.sender:null;
  const recipient=ids.has(j.recipient)?j.recipient:null;
  if(j.recipient&&!recipient||j.sender&&!sender||j.book.owner&&!owner)throw Error('檔案的成員資料有誤。');
  const cycle=['week','month'].includes(j.book.cycle)?j.book.cycle:'all';
  const budget=Number.isFinite(j.book.budget)&&j.book.budget>0&&j.book.budget<=1e12?L.round(j.book.budget,currency):null;
  const wishes=goalsData(j.book.wishes,ids,currency);
  return {owner,sender,recipient,issuedAt:stamp(j.at),cycle,budget,wishes,senderView:!!j.senderView,id:j.book.id,title:S(j.book.title,20)||'共同帳本',currency,updatedAt:stamp(j.book.updatedAt),members:mem,
    role:j.role==='view'?'view':'edit',from:S(j.from,12),list,gone,bad:j.list.length-list.length};
}

// 先得到合併後的全貌再檢查退款，避免引用其他帳本、刪掉原消費卻留下退款，或兩邊分別退超過上限。
function checkCombined(rows,members){
  const credit=new Map(),ids=new Set(members.map(m=>m.id));
  for(const e of rows.values()){
    if(e.settle?(!ids.has(e.settle.from)||!ids.has(e.settle.to)):!e.split||!ids.has(e.payer)||
        Object.keys(e.split.parts).some(member=>!ids.has(member)))throw Error('部分交易成員不在帳本裡，請核對成員。');
    if(!e.refundOf||e.refundOf==='external')continue;
    const parent=rows.get(e.refundOf);
    if(!parent||parent.type!=='out'||e.type!=='in'||parent.currency!==e.currency||parent.date>e.date)
      throw Error('有退款找不到同帳本、同幣別且日期相符的原始消費。');
    const paid=L.round((credit.get(parent.id)||0)+e.amount,e.currency);
    if(paid>parent.amount)throw Error('合併後的退款超過原交易金額，請先核對。');
    credit.set(parent.id,paid);
  }
}

const addMembers=(local,fresh,me)=>{
  const members=new Map(local.map(m=>[m.id,m]));
  for(const m of fresh)if(!members.has(m.id)||m.id!==me)members.set(m.id,m);
  if(members.size>40)throw Error('合併後的成員人數超過 40 人。');
  return [...members.values()];
};

export function exchangePlan(x,me,choices=new Set()){
  const had=store.peek(x.id);
  if(shut()||L.veiled()||had&&(had.kind!=='lbook'||privateRow(had)||had.solo||bookShut(had)))throw Error('請先解鎖對應的共同帳本並顯示金額。');
  if(had&&had.currency!==x.currency)throw Error('共同帳本的幣別不同，請先核對。');
  if(had&&had.me!==me||!had&&!x.members.some(m=>m.id===me)||x.recipient&&x.recipient!==me)
    throw Error('這份檔案指定的成員和目前身分不同。');
  if(had&&(x.senderView||had.access?.[x.sender]==='view'))throw Error('唯讀成員的檔案不能用來更新這本帳。');
  const owner=had?(isOwner(had)?had.me:had.owner||x.owner):x.owner;
  if(had&&x.owner&&owner!==x.owner)throw Error('帳本的擁有者不同，請重新確認來源。');
  const fromOwner=!!owner&&x.sender===owner;
  if(had&&owner&&x.sender&&!had.members.some(m=>m.id===x.sender)&&!fromOwner)
    throw Error('找不到寄件成員，請先匯入擁有者的最新檔案。');
  // store 寫本機時差與秒，交換檔讀回後是 UTC 與毫秒。比較前先統一表示法。
  const ownerAt=stamp(had?.ownerAt);
  const applySettings=!had||!isOwner(had)&&fromOwner&&x.updatedAt>ownerAt;
  const members=!had?x.members:applySettings||!x.sender?addMembers(had.members,x.members,me):had.members;
  const {result:wishes,added:goals}=mergeGoals(had?.wishes||[],x.wishes||[],{members,currency:x.currency,owner:!had||fromOwner});
  const add=[],change=[],remove=[],skip=[],conflicts=[];
  const known=store.where('expense',e=>e.bookId===x.id);
  const rows=new Map(known.map(e=>[e.id,e]));
  for(const row of x.list){
    const local=store.peek(row.id);
    if(local&&(local.kind!=='expense'||local.bookId!==x.id))throw Error('交易與其他資料重複，不能合併。');
    if(local&&!shareable(local)){skip.push(row);continue;}
    if(row.refundOf){
      const original=store.peek(row.refundOf);
      if(original?.bookId===x.id&&privateRow(original)){skip.push(row);continue;}
    }
    if(!local)add.push(row);
    else {
      const step=compareUpdate(local,row,me);
      // 舊版收件時會遺失「未配對退款」標示。再次收到同一版時讓使用者逐筆選擇，
      // 不主動回寫本機，也不以舊檔覆蓋收件後的編輯。
      const reviewRefund=step==='same'&&local.sharedHere!=null&&local.sharedHere===local.version&&
        local.type==='in'&&!local.refundOf&&row.refundOf==='external';
      if(step==='compare'||reviewRefund){
        conflicts.push({id:local.id,local,incoming:row});
        if(!choices.has(local.id))continue;
      }else if(step!=='change'){
        if(step==='keep')skip.push(row);
        continue;
      }
      // 一筆結清與一般收支不能混用，避免殘留本機的分帳方式或錢包關聯。
      if(!!local.settle!==!!row.settle)throw Error('交易種類不同，請核對帳本。');
      change.push(row);
    }
    rows.set(row.id,row);
  }
  const present=new Set(x.list.map(e=>e.id));
  for(const g of x.gone){
    const w=rows.get(g.id);
    if(!w||present.has(g.id))continue;
    present.add(g.id);
    if(!shareable(w)){skip.push(w);continue;}
    const step=compareRemoval(w,g,me);
    if(step==='compare'){
      conflicts.push({id:w.id,local:w,incoming:null});
      if(!choices.has(w.id))continue;
    }else if(step==='keep'){skip.push(w);continue;}
    remove.push(w);rows.delete(g.id);
  }
  let invalid='';
  try{checkCombined(rows,members);}
  catch(e){
    if(!conflicts.length)throw e;
    invalid=e.message;
  }
  const settings=applySettings?{title:x.title,budget:x.budget||null,cycle:x.cycle||'all',ownerAt:x.updatedAt}:null;
  // 收件人可能再次打開舊檔案。過期檔可補上缺少的交易，不能恢復已收回的編輯權限。
  // 同一版帳本可分別送出唯讀或可編輯副本，以擁有者的製作時間決定先後。同時以唯讀為準。
  const sent=x.issuedAt||x.updatedAt,prior=stamp(had?.grantAt)||ownerAt;
  const grant=!had||(!isOwner(had)&&fromOwner&&x.recipient===me&&x.updatedAt>=ownerAt&&
    (sent>prior||sent===prior&&x.role==='view'));
  const role=grant?x.role:had.role;
  const patch={members,owner,wishes,role,...(grant&&fromOwner?{grantAt:sent}:{}),...settings,...(had?.deletedAt&&{deletedAt:null})};
  const signature=JSON.stringify([had?.me,had?.version,had?.updatedAt,known.map(r=>[r.id,r.version,r.updatedAt]),add.map(e=>e.id),conflicts.map(c=>c.id)]);
  return {had,add,change,remove,skip,conflicts,invalid,goals,patch,signature};
}

export function mergeBook(x,me,signature,choices){
  const next=exchangePlan(x,me,choices);
  if(next.invalid)throw Error(next.invalid);
  if(signature&&signature!==next.signature)throw Error('帳本在預覽後有變動，請重新匯入。');
  const {had,add,change,remove,goals,patch}=next;
  store.tx('匯入「'+x.title+'」',()=>{
    if(!had)store.create('lbook',{...patch,id:x.id,currency:x.currency,me,from:x.from});
    else{
      const changed=Object.entries(patch).filter(([k,v])=>JSON.stringify(had[k])!==JSON.stringify(v));
      if(changed.length)store.update(x.id,Object.fromEntries(changed));
    }
    for(const e of add){
      store.create('expense',{...received(e),bookId:x.id,account:null,to:null});
    }
    for(const e of change){
      const {id,...fields}=received(e,store.peek(e.id));
      const prev=store.peek(id);
      const changed=prev.posting&&(['type','amount','currency','rate','rateTo'].some(k=>fields[k]!==prev[k])||
        JSON.stringify(fields.split)!==JSON.stringify(prev.split));
      store.update(id,{...fields,checked:null,...(changed&&{posting:null})},{keepTime:true});
    }
    if(remove.length)store.remove(remove.map(e=>e.id));
  },{source:'ledger:exchange'+(x.sender?':'+x.sender:'')});
  return {add:add.length,upd:change.length,del:remove.length,goals};
}
