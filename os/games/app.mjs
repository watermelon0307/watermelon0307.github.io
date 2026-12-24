// 遊戲（os/Games.html）：大廳、跑團、解謎、多人、創作五個分頁
import {h,set} from '../shared/markup.mjs';
import {GAMES,KINDS,game} from './catalog.mjs';
import * as saves from './saves.mjs';
const W=window.WOS,root=document.getElementById('games'),main=document.getElementById('gm-main');
const TABS=['hall','quest','riddle','party','make'],KEY='warmth.games.tab';
let tab='hall',kind='',turn=0;
const cover=p=>'games/covers/'+p+'.webp';
const img=(p,lazy=true)=>h`<img src="${cover(p)}" alt="" width="560" height="420" decoding="async" loading="${lazy?'lazy':'eager'}">`;
const ago=t=>{const m=Math.max(0,(Date.now()-t)/6e4);return !t?'':m<1?'剛剛':m<60?Math.floor(m)+' 分鐘前':m<1440?Math.floor(m/60)+' 小時前':m<43200?Math.floor(m/1440)+' 天前':new Date(t).toLocaleDateString('zh-TW');};
const line=x=>[x.sub,ago(x.at)].filter(Boolean).join(' · ');

const tile=x=>h`<button class="gm-tile" data-go="${x.page}.html">${img(x.page)}<b>${x.name}</b><em>${x.line}</em>${x.seats?h`<small>${x.seats}</small>`:''}</button>`;
const last=x=>h`<button class="gm-last" data-go="${x.href}">${img(x.page,false)}<span><em>${line(x)}</em><b>${x.title}</b><i>接著玩</i></span></button>`;
const row=x=>h`<li><button class="gm-row" data-go="${x.href}">${img(x.page)}<span><b>${x.title}</b><em>${line(x)}</em></span></button></li>`;
const rows=l=>h`<ul class="gm-rows">${l.map(row)}</ul>`;
/** 接著玩：最近的一局放大，其他的排在旁邊 */
const now=(l,n)=>l.length?h`<div class="gm-now">${last(l[0])}${l.length>1?rows(l.slice(1,n)):''}</div>`:'';
/** 大圖入口：跑團、解謎、多人、創作的主要去處 */
const door=(page,name,text,href,act='')=>h`<button class="gm-door" data-go="${href||page+'.html'}">${img(page)}<span><b>${name}</b><em>${text}</em></span>${act?h`<i>${act}</i>`:''}</button>`;
const head=t=>h`<h2 class="gm-h">${t}</h2>`;

const VIEW={
  hall() {
    return h`<div id="gm-now">${now(saves.now(),4)}</div>
      <div class="gm-chips" role="group" aria-label="篩選">${KINDS.map(([k,t])=>h`<button data-kind="${k}" class="${kind===k?'on':''}" aria-pressed="${kind===k}">${t}</button>`)}</div>
      <div class="gm-grid">${GAMES.filter(x=>!kind||x.kinds.includes(kind)).map(tile)}</div>`;
  },
  quest() {
    const l=saves.quests().sort((a,b)=>b.at-a.at);
    return h`${now(l,5)}<div class="gm-doors">
      ${door('TrpgClub','冒險者公會','一個人也能開團，AI 主持')}
      ${door('Table','好友戰役','邀請好友，最多 8 人')}
      ${door('Modules','模組商城','找故事、放進書庫')}</div>`;
  },
  riddle() {
    const l=saves.cases();
    return h`${now(l,5)}<div class="gm-doors">
      ${door('Mystery','迷霧劇場','搜證、對質、投票、多重結局')}
      ${door('Scripts','劇本庫','自由行動的互動故事')}</div>
      ${head('同桌推理')}<div class="gm-grid">${['Werewolf','EternalNight','Undercover'].map(p=>tile(game(p)))}</div>`;
  },
  party() {
    return h`${head('和朋友連線')}<div class="gm-doors">
      ${door('DrawParty','傳話遊戲','用房間碼一起畫','DrawParty.html#online','開房間')}
      ${door('Table','好友戰役','邀請好友跑團')}</div>
      ${head('同一台裝置')}<div class="gm-grid">${['ChessClub','XiangqiClub'].map(p=>tile(game(p)))}</div>
      ${head('和角色一桌')}<div class="gm-grid">${['Werewolf','CatPanic','LiarManor','HeartPanic','CardClub','Undercover','EternalNight','Tycoon'].map(p=>tile(game(p)))}</div>`;
  },
  make() {
    return h`<div class="gm-doors">
      ${door('GameCreator','遊戲工坊','描述想法，做出能玩的小遊戲')}
      ${door('BoardWorkshop','桌遊工坊','設計棋盤、卡牌與規則')}
      ${door('Mystery','劇本殺工作室','寫角色、線索與結局','Mystery.html#studio')}
      ${door('Modules','跑團模組','編寫場景、人物與分支','Table.html#workshop')}
      ${door('Scripts','互動劇本','寫一個能自由行動的故事','Scripts.html#new')}</div>
      <section id="gm-mine"></section>`;
  },
};
async function late(t,mine) {   // 要開資料庫才知道的：先畫好畫面，讀到再補上
  if (t==='hall') {
    const l=await saves.rooms();if (mine!==turn||!l.length) return;
    set(document.getElementById('gm-now'),now([...saves.now(),...l].sort((a,b)=>b.at-a.at),4));
  }
  if (t==='make') {
    const l=await saves.works();if (mine!==turn||!l.length) return;
    set(document.getElementById('gm-mine'),h`${head('我做的')}${rows(l.slice(0,12))}`);
  }
}
function show(t,keep=false) {
  const y=main.scrollTop;tab=TABS.includes(t)?t:'hall';
  for (const b of root.querySelectorAll('[role=tab]')) {const on=b.dataset.tab===tab;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;}
  main.setAttribute('aria-labelledby','gt-'+tab);
  set(main,VIEW[tab]());main.scrollTop=keep?y:0;
  try {sessionStorage.setItem(KEY,tab);} catch {/* 只是記住分頁 */}
  late(tab,++turn);
}
root.addEventListener('click',e=>{
  const b=e.target.closest('button');if (!b) return;
  if (b.dataset.tab) return show(b.dataset.tab);
  if (b.dataset.kind!==undefined) {kind=b.dataset.kind;return show('hall',true);}
  if (b.dataset.a==='back') return W.back();
  if (b.dataset.go) W.go(b.dataset.go);
});
root.querySelector('[role=tablist]').addEventListener('keydown',e=>{
  const n={ArrowRight:1,ArrowLeft:-1}[e.key];if (!n) return;
  show(TABS[(TABS.indexOf(tab)+n+TABS.length)%TABS.length]);document.getElementById('gt-'+tab).focus();e.preventDefault();
});
const fromHash=()=>{const t=location.hash.slice(1);if (!TABS.includes(t)) return false;history.replaceState(history.state,'',location.pathname+location.search);show(t);return true;};
addEventListener('hashchange',fromHash);
if (!fromHash()) {let t='';try {t=sessionStorage.getItem(KEY);} catch {/* 從大廳開始 */}show(t);}
W.onVisibility?.(on=>{if (on) show(tab,true);});   // 玩完回來：進度換成最新的
