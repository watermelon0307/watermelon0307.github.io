import { snapshot } from '../../core/versions.mjs';
import { nowISO } from '../../core/time.mjs';
import { cardFields,deckFields,dueQueue,filterCards } from './model.mjs';
import { getDeck,getCard,saveDeck,validateBatch,addCards,editCard,switchCard,trash,shelf,stamp,check,url } from './data.mjs';

const access=ctx=>ctx?.source&&ctx.source!=='user'&&ctx.source!=='ai'?{...ctx,flow:true}:ctx;
function target(a,ctx){
  const c=getCard(a.id,ctx);
  if(!c||c.version!==a.version)throw Error('請先查找卡片，確認目前版本。');
  return c;
}
const front=c=>({id:c.id,deckId:c.deckId,version:c.version,front:c.front});
function report(name,a,ctx){
  const plans=shelf(nowISO(),ctx,a.deckId),open=url(a.deckId&&plans[0]?.deck);
  if(name==='list_decks'){
    const data=plans.map(({deck,reviewed,cards,due})=>({id:deck.id,title:deck.title,total:cards.length,due:due.length,reviewed,perDay:deck.perDay}));
    return {message:data.slice(0,15).map(d=>d.title+' · 待複習 '+d.due+' 張').join('\n')||'沒有可用的卡組。',data:data.slice(0,100),open};
  }
  const review=name==='study_queue';
  const list=review?dueQueue(plans):plans.flatMap(p=>filterCards(p,a.query,0));
  const data=list.slice(0,50).map(c=>review?front(c):{...front(c),back:c.back,hint:c.hint,paused:!!c.suspended});
  return {message:(review?'待複習 ':'找到 ')+list.length+' 張'+(data.length?'\n'+data.slice(0,8).map(c=>c.front.slice(0,80)).join('\n'):''),
    data,count:list.length,open:open+(review&&list.length?'?mode=review':'')};
}
export function preview(name,a,context){
  const ctx=access(context);
  if(name==='create_deck')return '建立卡組「'+deckFields(a).title+'」';
  if(name==='add_flashcards'){
    const deck=getDeck(a.deckId,ctx);
    const rows=validateBatch(deck,a.cards,ctx);
    return '「'+deck.title+'」 · '+rows.length+' 張\n'+rows.map(c=>c.front+' → '+c.back).join('\n');
  }
  const c=target(a,ctx);
  if(name==='edit_flashcard'){
    const next=cardFields({...c,...a});
    return ['front','back','hint'].map((k,i)=>({title:['正面','背面','提示'][i],before:c[k]||'',after:next[k]}));
  }
  return (name==='delete_flashcard'?'移到垃圾桶':a.paused?'暫停複習':'恢復複習')+' · '+c.front;
}
export async function run(name,a,context){
  const ctx=access(context);
  if(['list_decks','study_queue','find_flashcards'].includes(name))return report(name,a,ctx);
  if(name==='create_deck'){
    const d=saveDeck(a);
    return {message:'已建立卡組',ids:[d.id],data:{id:d.id},open:url(d)};
  }
  if(name==='add_flashcards'){
    const d=getDeck(a.deckId,ctx),cards=addCards(d,a.cards,{ctx});
    return {message:'已加入 '+cards.length+' 張卡片',ids:cards.map(c=>c.id),open:url(d)};
  }
  const before=target(a,ctx),owner=stamp();
  if(name==='edit_flashcard'||name==='delete_flashcard')await snapshot(before.id,'芝芝修改前');
  check(owner);
  const c=target(a,ctx),deck=getDeck(c.deckId,ctx);
  if(name==='delete_flashcard'){
    trash(c,ctx);
    return {message:'已移到垃圾桶',ids:[c.id],open:url(deck)};
  }
  if(name==='edit_flashcard')editCard(c,{...c,...a},ctx);
  else if(name==='pause_flashcard'&&!!c.suspended!==a.paused)switchCard(c,'suspended',ctx);
  return {message:'卡片已更新',ids:[c.id],open:url(deck,c)};
}
