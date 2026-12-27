// 知識卡只帶排程欄位給 FSRS。正面、答案、來源不留在排程或評分歷程裡。
import { dueCards, preview, review, forecast } from '../../text/srs.mjs';
import { localDate } from '../../text/when.mjs';

export const tabs=['全部','待複習','新卡','已標星','暫停中'];
export const tones=['cheese','taro','matcha','peach','sky'];
export const maxBatch=500;
export function field(value,limit,label,optional=false){
  const s=String(value??'').replace(/\r\n?/g,'\n').trim();
  if(!optional&&!s)throw Error('請填寫'+label+'。');
  if(s.length>limit)throw Error(label+'最多 '+limit+' 字。');
  return s;
}
export function deckFields(v){
  const perDay=Number(v.perDay??20);
  if(String(v.perDay??20).trim()===''||!Number.isInteger(perDay)||perDay<0||perDay>500)throw Error('每日新卡請填 0 到 500 的整數。');
  return {title:field(v.title,80,'卡組名稱'),desc:field(v.desc,320,'卡組說明',true),perDay,
    language:['en-US','ja-JP','ko-KR','zh-TW','zh-CN','yue-Hant-HK'].includes(v.language)?v.language:'',
    color:tones.includes(v.color)?v.color:'cheese'};
}
export function cardFields(v){
  const front=field(v.front,1000,'正面'),back=field(v.back,4000,'背面'),hint=field(v.hint,400,'提示',true);
  return {front,back,hint,title:front.replace(/\s+/g,' ').slice(0,80)};
}
export const fold=s=>String(s||'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
export const fingerprint=c=>JSON.stringify([fold(c.front),fold(c.back)]);
export const isNew=c=>!c.srs?.lastReview;
export const schedule=c=>({...c.srs,id:c.id,due:c.srs?.due||c.due||null,suspended:!!c.suspended});
export const outcomes=(card,now)=>preview(schedule(card),now);
export function gradePatch(card,grade,now){
  const {id,suspended,...srs}=review(schedule(card),grade,now);
  return {due:srs.due,firstReview:card.firstReview||card.srs?.lastReview||now,srs,lastGrade:grade};
}
export const undoPatch=c=>({srs:c.srs||null,due:c.due||null,firstReview:c.firstReview||null,lastGrade:c.lastGrade||null});
// 今日已學的新卡也許已暫停，仍應扣掉名額。複習過的卡片不受每日新卡上限影響。
export function plan(deck,cards,now){
  const scheduled=cards.map(schedule), map=new Map(cards.map(c=>[c.id,c]));
  const isToday=at=>!!at&&localDate(at,now)===localDate(now);
  const introduced=cards.filter(c=>isToday(c.firstReview)).length;
  const reviewed=cards.filter(c=>isToday(c.srs?.lastReview)).length;
  const fresh=Math.max(0,(deck.perDay??20)-introduced);
  const due=dueCards(scheduled,now,{fresh}).map(s=>map.get(s.id));
  const days=forecast(scheduled,now,7);
  const later=scheduled.filter(c=>!c.suspended&&c.due&&Date.parse(c.due)>Date.parse(now)&&['learning','relearning'].includes(c.state))
    .map(c=>c.due).sort((a,b)=>Date.parse(a)-Date.parse(b))[0];
  return {deck,cards,reviewed,days,due,introduced,later,fresh:days[0].fresh,newDue:due.filter(isNew).length};
}
export function dueQueue(plans){
  const queued=plans.flatMap(p=>p.due);
  return [...queued.filter(c=>!isNew(c)),...queued.filter(isNew)];
}
export function filterCards(p,query,tab){
  const q=fold(query), allowed=tab===1?p.due:p.cards;
  return allowed.filter(c=>(!q||fold([c.front,c.back,c.hint].join(' ')).includes(q))&&
    (tab===2?isNew(c)&&!c.suspended:tab===3?c.pinned:tab===4?c.suspended:true));
}
