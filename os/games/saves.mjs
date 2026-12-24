// 「接著玩」：只讀各款遊戲自己的存檔，挑出公開的進度（第幾天、第幾幕、幾個人），不讀手牌與身份，也不寫任何東西
import {game} from './catalog.mjs';
const get=k=>{try {return JSON.parse(localStorage.getItem(k)||'null');} catch {return null;}};
const list=v=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object'):[];
const num=v=>Number.isFinite(+v)?+v:0;
const people=o=>{const n=list(o?.seats).length;return n?n+' 人桌':'';};
const PHASE={night:'夜晚',dawn:'天亮',discussion:'白天討論',vote:'投票',sheriff:'競選警長',exile:'放逐'};
const HOUR=36e5;
// 頁面、存檔、這一局還能接多久（和遊戲自己的規則一樣；0＝不會過期）
const TABLES=[['CardClub','warmth.cardclub.live',0],['CatPanic','warmth.catpanic.live',0],['EternalNight','warmth.eternal.live',0],['Undercover','warmth.undercover.live',6*HOUR],['HeartPanic','warmth.heart.live',12*HOUR],['LiarManor','warmth.liar.live',24*HOUR]];
export function quests() {
  return list(get('warmth.trpg.saves')).filter(s=>s.id&&!s.ended).map(s=>({page:'TrpgClub',title:String(s.title||'冒險'),sub:'線索 '+list(s.clues?.map?.(c=>({c}))).length+' · '+(s.gm==='ai'?'AI 主持':'書本模式'),at:num(s.updated),href:'TrpgClub.html#run='+encodeURIComponent(s.id)}));
}
export function cases() {
  const a=list(get('warmth.mystery.games')).filter(x=>x.id&&!x.ended).map(x=>({page:'Mystery',title:String(x.title||'迷霧劇場'),sub:num(x.act)?'第 '+num(x.act)+' 幕':'剛開場',at:num(x.updated),href:'Mystery.html#resume='+encodeURIComponent(x.id)}));
  const p=get('warmth.scripts.play.v1');
  const b=Object.entries(p&&typeof p==='object'&&!Array.isArray(p)?p:{}).filter(([,r])=>r?.auto&&!r.auto.ended).map(([,r])=>({page:'Scripts',title:String(r.title||'劇本'),sub:'第 '+num(r.auto.turn)+' 回合',at:num(r.at),href:'Scripts.html'}));
  return a.concat(b).sort((x,y)=>y.at-x.at);
}
export function tables(now=Date.now()) {
  const out=[];
  const w=get('warmth.werewolf.live');
  if (w?.cfg) out.push({page:'Werewolf',sub:[num(w.day)?'第 '+num(w.day)+' 天':'',PHASE[w.phase]||''].filter(Boolean).join(' · ')||'還沒結束',at:num(w.at||w.ui?.startedAt),href:'Werewolf.html#lobby'});
  for (const [page,key,life] of TABLES) {
    const o=get(key);
    if (!o?.s||!list(o.seats).length||o.s.phase==='over'||num(o.s.winner??-1)>=0&&o.s.winner!=null||life&&now-num(o.at)>life) continue;
    out.push({page,sub:people(o),at:num(o.at),href:page+'.html'});
  }
  const t=get('tycoon-v3');
  if (t?.S&&!t.S.over) out.push({page:'Tycoon',sub:'第 '+Math.max(1,num(t.S.round))+' 輪',at:num(t.t),href:'Tycoon.html'});
  for (const [page,key] of [['ChessClub','warmth.chess.live'],['XiangqiClub','warmth.xiangqi.live']]) {
    const o=get(key);if (o&&typeof o==='object'&&!o.over&&(o.t||o.t0)) out.push({page,sub:'還沒下完',at:num(o.t||o.t0),href:page+'.html'});
  }
  return out.map(x=>({title:game(x.page).name,...x}));
}
/** 桌遊俱樂部的房間在 IndexedDB，用它自己的儲存層讀 */
let store;
const board=()=>store||=(window.BGStore?Promise.resolve(window.BGStore):new Promise((ok,no)=>{const s=document.createElement('script');s.src='bg-store.js';s.onload=()=>window.BGStore?ok(window.BGStore):no(Error());s.onerror=()=>{store=null;no(Error());};document.head.append(s);}));
export async function rooms() {
  try {
    const l=await (await board()).matches.list();
    return list(l).filter(m=>m.status==='RUNNING'||m.status==='PAUSED').map(m=>({page:'BoardClub',title:String(m.name||m.title||'桌遊俱樂部'),sub:m.status==='PAUSED'?'暫停中':'進行中',at:num(m.updatedAt),href:'BoardClub.html#rooms'}));
  } catch {return [];}
}
export async function works() {
  const out=list(get('wgc_index')).filter(x=>x.id).map(x=>({page:'GameCreator',title:String(x.name||'未命名'),sub:'小遊戲',at:num(x.updated),href:'GameCreator.html'}));
  for (const s of list(get('warmth.scripts.mine.v1'))) if (s.card) out.push({page:'Scripts',title:String(s.card.title||s.card.name||'未命名'),sub:'劇本',at:num(s.at||s.updated),href:'Scripts.html#mine'});
  for (const s of list(get('warmth.mystery.mine'))) out.push({page:'Mystery',title:String(s.title||s.name||'未命名'),sub:'劇本殺',at:num(s.updated||s.at),href:'Mystery.html#studio'});
  try {for (const p of list(await (await board()).projects.list())) out.push({page:'BoardWorkshop',title:String(p.name||p.title||'未命名'),sub:'桌遊',at:num(p.updatedAt),href:'BoardWorkshop.html'});} catch {/* 讀不到就只列其他的 */}
  return out.sort((a,b)=>b.at-a.at);
}
export const now=()=>[...tables(),...quests(),...cases()].sort((a,b)=>b.at-a.at);
