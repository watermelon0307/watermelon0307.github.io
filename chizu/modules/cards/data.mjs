import { store } from '../../core/store.mjs';
import { me } from '../../core/account.mjs';
import { isOn,canLeave } from '../../core/registry.mjs';
import { nowISO } from '../../core/time.mjs';
import { visible } from '../living/util.mjs';
import { maxBatch,deckFields,cardFields,fingerprint,plan,dueQueue,gradePatch,undoPatch } from './model.mjs';

export const url=(deck,card)=>'#/cards'+(deck?'/'+encodeURIComponent(deck.id):'')+(card?'/'+encodeURIComponent(card.id):'');
export const stamp=()=>me.peek().id;
export function check(owner){
  if(owner!==stamp()||!isOn('cards'))throw Error('使用中的帳號或應用已變更，請重新開啟知識卡。');
}
const allowed=(o,ctx)=>visible(o,ctx)&&(!ctx?.flow||canLeave(o));
export function getDeck(id,ctx){
  const d=store.get(id);
  return isOn('cards')&&d?.kind==='deck'&&allowed(d,ctx)?d:null;
}
export function getCard(id,ctx){
  const c=store.get(id);
  return c?.kind==='card'&&allowed(c,ctx)&&getDeck(c.deckId,ctx)?c:null;
}
export function getNote(id){
  const n=store.get(id);
  return isOn('notes')&&n?.kind==='note'&&visible(n)?n:null;
}
export function shelf(now=nowISO(),ctx,deckId){
  if(!isOn('cards'))return [];
  const stacks=new Map(store.all('deck',{archived:false}).filter(d=>(!deckId||d.id===deckId)&&allowed(d,ctx))
    .sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.createdAt.localeCompare(a.createdAt))
    .map(deck=>[deck.id,{deck,cards:[]}]));
  for(const c of store.all('card',{archived:false})){
    const group=stacks.get(c.deckId);
    if(group&&allowed(c,ctx))group.cards.push(c);
  }
  return [...stacks.values()].map(x=>plan(x.deck,x.cards,now));
}
export const flowDue=deckId=>dueQueue(shelf(nowISO(),{flow:true},deckId));
function current(o,ctx){
  const found=o?.kind==='deck'?getDeck(o.id,ctx):getCard(o?.id,ctx);
  if(!found||found.version!==o.version||found.updatedAt!==o.updatedAt)throw Error('卡組或卡片有變動，請重新開啟後再試。');
  return found;
}
export function saveDeck(v,old,ctx){
  const fields=deckFields(v);
  return old?store.update(current(old,ctx).id,fields,{label:'編輯卡組'}):store.create('deck',fields,{label:'建立卡組'});
}
export function validateBatch(deck,items,ctx,skip){
  current(deck,ctx);
  if(!items?.length||items.length>maxBatch)throw Error('一次可以加入 1 到 500 張卡片。');
  const seen=new Set(store.all('card').filter(c=>c.deckId===deck.id&&c.id!==skip&&allowed(c,ctx)).map(fingerprint));
  return items.map(row=>{
    const c=cardFields(row),key=fingerprint(c);
    if(seen.has(key))throw Error('有正面與背面完全相同的卡片，請檢查後再加入。');
    seen.add(key);
    return c;
  });
}
export function addCards(deck,items,{note,ctx}={}){
  if(note&&getNote(note.id)?.version!==note.version)throw Error('來源筆記有變動，請重新選取。');
  const ready=validateBatch(deck,items,ctx);
  return store.tx('加入知識卡',()=>ready.map(row=>store.create('card',{
    ...row,deckId:deck.id,noteId:note?.id||null,spaceId:deck.spaceId,visibility:'private'
  })));
}
export function editCard(card,v,ctx){
  const c=current(card,ctx), d=getDeck(c.deckId,ctx);
  const [fields]=validateBatch(d,[v],ctx,c.id);
  return store.update(c.id,fields,{label:'編輯卡片'});
}
export function switchCard(card,key,ctx){
  const c=current(card,ctx);
  if(!['pinned','suspended'].includes(key))throw Error('請選擇標星或暫停。');
  return store.update(c.id,{[key]:!c[key]},{label:key==='pinned'?'標星':'暫停與恢復'});
}
export function trash(o,ctx){
  current(o,ctx);
  const related=o.kind==='deck'?store.all('card').filter(c=>c.deckId===o.id):[];
  if(related.some(c=>!allowed(c,ctx)))throw Error('請先檢查卡組內已上鎖或封存的卡片。');
  store.remove([o.id,...related.map(c=>c.id)],{label:o.kind==='deck'?'刪除卡組':'刪除卡片'});
}
// 下一張只在寫入成功後才出現。返回修正評分也只更動這一張，避免撤銷其他分頁的動作。
export function mark(card,grade,now=nowISO(),ctx){
  const c=current(card,ctx);
  if(!shelf(now,ctx,c.deckId)[0]?.due.some(t=>t.id===c.id))throw Error('這張卡目前不在複習清單中。');
  return store.update(c.id,gradePatch(c,grade,now),{label:'複習知識卡'});
}
export function undoMark(before,after){
  if(before?.id!==after?.id)throw Error('無法復原這次評分。');
  return store.update(current(after).id,undoPatch(before),{label:'復原評分'});
}
