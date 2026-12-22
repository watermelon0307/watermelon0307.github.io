import {foodName} from './kitchen.mjs';
import {t,lang} from './strings.mjs';
import {uuid} from '../shared/uuid.mjs';

export const modes=['farm','bake','canal','kitchen'];
export const title=mode=>t(({farm:'晴田小舖',bake:'月台烘焙屋',canal:'引水花園',kitchen:'潮汐食堂'})[mode]);
const choices={
  farm:['野餐籃','早市訂單','豐收祭'],
  bake:['午後茶','小旅行','星空夜車'],
  canal:['暮春','溪谷','曲水'],
  kitchen:['海邊野餐','港口早市','燈塔晚班']
};
export const name=(mode,layout)=>t(choices[mode][layout]);
export const detail=mode=>t(({
  farm:'輪流播種、澆水、收成。種在同一列的兩株作物，一次就能澆好！',
  bake:'一人照食譜依序備料，另一人負責烤箱。三盤可以同時做，出爐不怕烤焦。',
  kitchen:'每鍋煮兩份。兩人各放一道不同的配菜，裝滿便當就能送出。暫停會停止倒數。',
  canal:'輪流轉動水道，將左上角的泉水引到三朵花，再從右下角流出。'
})[mode]);
export function phase(g){
  if(g.phase==='offer')return g.me===2?t('收到邀請'):t('等待接受');
  if(g.phase==='active')return turn(g);
  return t(({won:'已通關',paused:'已暫停',closed:'已結束',expired:'已到期'})[g.phase]);
}
export const turn=g=>!g.turn?t('分工合作'):g.me===g.turn?t('輪到你了'):t('隊友回合');
export const crop=v=>t(['','草莓','胡蘿蔔','小麥'][(v-1)%3+1]);
export const ingredient=v=>t(['','草莓','胡蘿蔔','香草','可可'][v]);
export const place=(mode,i)=>mode==='bake'?'#'+(i+1):'ABCD'[Math.floor(i/(mode==='farm'?3:4))]+(1+i%(mode==='farm'?3:4));
export const direction=n=>n===1?t('順時針'):t('逆時針');
export function action(mode,a){
  if(mode==='kitchen'){
    if(a.op==='cook')return t('開鍋')+' · '+foodName(a.choice);
    if(a.op==='pack')return '#'+(a.slot+1)+' · '+t('裝入')+' '+foodName(a.choice);
  }
  const pos=a.slot==null?'':place(mode,a.slot)+' · ';
  const text={offer:'邀請',accept:'開局',pause:'暫停',resume:'繼續',close:'結束',sow:'播種',water:'澆水',
    pick:'收成',add:'加入',bake:'送入烤箱',serve:'出爐',turn:'旋轉'}[a.op];
  const extra=a.op==='sow'?crop(a.choice):a.op==='add'?ingredient(a.choice):a.op==='turn'?direction(a.choice):'';
  return pos+t(text)+(extra?' '+extra:'');
}
export function needed(b){
  return b.goal.map((n,i)=>n-b.basket[i]-b.cells.filter(c=>c===i+1||c===i+4).length);
}
export function station(ticket){
  return ticket.stage<2?ticket.prep:ticket.stage<4?3-ticket.prep:0;
}
export const date=stamp=>new Date(stamp).toLocaleString(lang(),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
export function logbook(g,items){
  if(!g||g.phase!=='won'||items.length!==g.rev-1||items.some((i,n)=>i.rev!==n+2))throw new Error('history');
  const now=new Date(g.updated);
  const caption=title(g.mode)+' · '+name(g.mode,g.layout);
  const lines=[caption,now.toLocaleString(lang()),t('合作通關')+' · '+t('步數')+' '+g.moves,'',
    ...items.map(i=>date(i.at)+'  '+(i.who===g.me?t('你'):t('隊友'))+'  '+action(g.mode,i))];
  if(g.mode==='kitchen')lines.splice(3,0,t('備料鍋數')+' '+g.board.batches);
  const id=uuid();
  return {op:'create',id,kind:'text',title:caption+' '+now.toISOString().slice(0,10)+' · '+id.slice(0,6),text:lines.join('\n')};
}
