import {kitchenBoard} from './kitchen-view.mjs';
import {recipes} from './kitchen.mjs';
import {h} from '../shared/markup.mjs';
import {quick,stamp,icon,crest,seeds,baking,canal} from './art.mjs';
import {t} from './strings.mjs';
import {modes,title,name,detail,phase,crop,ingredient,direction,action,place,needed,station,date} from './game.mjs';

export const button=(a,text,style='',id='',pic='')=>h`<button type="button" class="btn ${style}" data-act="${a}" data-id="${id}">${pic&&icon(pic)}<span>${text}</span></button>`;
export const tool=(a,label,pic,style='')=>h`<button type="button" class="tool ${style}" data-act="${a}" title="${label}" aria-label="${label}">${icon(pic)}</button>`;
const blocked=(on,a,text,style='',id='')=>on?h`<button type="button" class="btn ${style}" disabled>${text}</button>`:button(a,text,style,id);
export function header(page,connected){
  return h`<div class="headrow">${tool('back',t('返回'),'back')}
  <strong class="brand">${icon('game')}WARMTH <i>PLAY</i></strong>
  <div class="head-actions">${page==='home'?button('rooms',connected?t('我的房間'):t('好友聯機'),'tint','','group'):
    h`${tool('home',t('遊戲中心'),'menu')}${tool('refresh',t('重新整理'),'repeat')}`}</div></div>`;
}
const prompts={farm:'把當季作物裝進野餐籃。',bake:'為末班列車烤一盤點心。',canal:'讓乾涸的小花園再度盛開。',kitchen:'一人一道配菜，裝好港邊的便當。'};
const other=[['Casebook','霧港調查社','2–6 人協力推理'],['DrawParty','傳話遊戲','房間碼聯機'],['Link','圈圈叉叉與共畫','好友私聊'],['Table','跑團大廳','好友戰役'],
  ['Farm','農場','單機'],['Dice','擲骰子','單機']];
export function home(friend,connected){
  return h`<section class="hero">
    <div class="hero-text"><small class="micro"><b></b> CO-OP EXPRESS</small>
      <h1>${t('雙人小旅行')}</h1>
      <p>${friend?h`${t('已選擇好友')} · <bdi>${friend}</bdi>`:t('和好友分工，一起完成四種挑戰。')}</p>
      ${friend?button('clear',t('更換好友'),'light','','group'):button('rooms',connected?t('我的房間'):t('連接好友大廳'),'light','','group')}
    </div></section>
    <nav class="quick" aria-label="${t('快速開玩')}">${quick.map(([id,label,pic])=>h`<button type="button" data-act="app" data-id="${id}">
      ${stamp(pic)}<span>${t(label)}</span></button>`)}</nav>
    <div class="section"><h2>${t('一起玩')}</h2><small>2P · 4 × 3</small></div>
    <div class="trio">${modes.map((mode,i)=>h`<button type="button" data-act="choose" data-id="${mode}" class="box cover ${mode}">
      <span class="art"><span class="ticket">0${i+1}</span>${crest(mode)}${icon('spark')}</span>
      <span class="copy"><small>${mode==='bake'||mode==='kitchen'?t('同時分工'):t('輪流操作')}</small><strong>${title(mode)}</strong><span>${t(prompts[mode])}</span></span>
      <span class="jump">${icon('arrow')}</span></button>`)}</div>
    <div class="section"><h2>${t('更多遊戲')}</h2></div>
    <div class="others">${other.map(([id,note,info])=>h`<button class="box row" data-act="app" data-id="${id}"><span>${t(note)}<small>${t(info)}</small></span>${icon('arrow')}</button>`)}</div>
    <p class="guide">${t('雙人房使用餘溫雲端帳號和真人好友。離開畫面仍保留進度，重新開啟可接著玩。')}</p>`;
}
export function authorize(){
  return h`<p>${t('會讀取聯機名片與你的房間。首次使用好友聯機會以目前的暱稱與頭像建立名片。')}</p>
    <p>${t('邀請要另外確認。遊戲只會傳送操作，不會取得麥克風、檔案或位置。')}</p>
    <div class="actions">${button('dismiss',t('取消'))}${button('connect',t('連接'),'main')}</div>`;
}
const modeInfo=mode=>h`<div class="sheet-art ${mode}">${crest(mode)}<p>${detail(mode)}</p></div>`;
export function variations(mode){
  return h`${modeInfo(mode)}<h3>${t('選擇關卡')}</h3>
    <div class="stack">${[0,1,2].map(i=>h`<button type="button" data-act="layout" data-id="${i}" class="box row level">
    <b>0${i+1}</b><span>${name(mode,i)}${mode==='kitchen'&&h`<small>${t('便當')} × ${recipes[i]}</small>`}</span>${icon('arrow')}</button>`)}</div>`;
}
export const label=p=>(p.remark&&p.remark!==p.name?p.remark+' · '+p.name:p.name);
export function people(list,selected){
  const duplicates=new Set(list.filter((row,i)=>list.some((p,j)=>i!==j&&label(p)===label(row))).map(label));
  return h`<p>${t('只列出你已開啟私聊和邀請的好友。')}</p>
    <div class="stack">${list.map(p=>h`<button class="box row person" type="button" data-act="friend" data-id="${p.id}">
    ${icon('group')}<span><bdi>${label(p)}</bdi>${duplicates.has(label(p))&&h`<small>${t('同名好友，請先設定備註。')}</small>`}
    ${selected===p.id&&h`<small>${t('來自私聊')}</small>`}</span>${icon('arrow')}</button>`)}</div>
    ${!list.length&&h`<p>${t('還沒有符合條件的好友。')}</p>`}
    <div class="actions">${button('app',t('好友聯機'),'','Link')}</div>`;
}
export function confirmation({friend,mode,layout}){
  return h`${modeInfo(mode)}<dl>
    <div><dt>${t('收件好友')}</dt><dd><bdi>${label(friend)}</bdi></dd></div>
    <div><dt>${t('關卡')}</dt><dd>${name(mode,layout)}</dd></div>
    </dl><p>${t('確認後會在你們的私聊送出一則遊戲邀請，24 小時內有效。')}</p>
    <div class="actions">${button('dismiss',t('取消'))}${button('send',t('傳送邀請'),'main','','arrow')}</div>`;
}
const scopes={open:'進行中',won:'已通關',closed:'已結束'};
const roomTitle=g=>h`<span class="room-title">${title(g.mode)}<small>${name(g.mode,g.layout)} · <bdi>${g.peer}</bdi></small></span>`;
export function rooms(s){
  return h`<div class="section"><h1>${t('我的房間')}</h1>${button('home',t('選遊戲'),'main','','game')}</div>
    <nav class="pills">${Object.entries(scopes).map(([id,text])=>h`<button data-act="scope" data-id="${id}" aria-pressed="${String(s.scope===id)}">${t(text)}</button>`)}</nav>
    ${!s.list.length?h`<div class="box empty">${stamp('bird')}<p>${t('這裡還沒有房間。')}</p>${button('refresh',t('重新整理'),'','','repeat')}</div>`:
    h`<div class="stack lobby">${s.list.map(g=>h`<button data-act="open" data-id="${g.game}" class="box row ${g.mode}">
      <span class="mini">${crest(g.mode)}</span>${roomTitle(g)}
      <span class="flag">${phase(g)}<small>${date(g.updated)}</small></span>${icon('arrow')}</button>`)}</div>`}
    <div class="pager">${s.cursors.length>1&&button('previous',t('上一頁'))}${s.next&&button('next',t('下一頁'))}</div>
    <p class="guide">${t('邀請保留 24 小時。開局後連續 30 天沒有操作就到期。權限變更、封鎖或清除邀請會影響房間存取。')}</p>`;
}
export function pending(retry){
  return h`<span>${t('還沒收到操作結果，先核對伺服器。')}</span>
    ${button('refresh',t('查收據'))}${retry&&button('retry',t('重送同一步'))}${button('forget',t('停止重試'))}`;
}
export const errorPane=text=>h`<div class="box empty" role="alert">${stamp('bird')}<p>${text}</p>${button('refresh',t('重試'),'main','','repeat')}</div>`;

function field(g,on,seed){
  const b=g.board,left=needed(b);
  return h`<div class="crops">${b.goal.map((goal,i)=>h`<button type="button" class="crop" data-act="seed" data-id="${i+1}"
    ${!on||!left[i]?'disabled':''} aria-pressed="${String(seed===i+1)}">${stamp(seeds[i+1])}<span>${crop(i+1)}
    <small>${b.basket[i]}/${goal}</small></span></button>`)}</div>
    <div class="beds">${b.cells.map((val,i)=>{
      const key=val>3?'pick':val?'water':'sow';
      const sprite=val>3?seeds[val-3]:'leaf';
      const op=val>3?t('收成'):val?t('澆水'):t('播種');
      const label=val?crop(val):seed?crop(seed):'';
      return h`<button class="bed ${val>3?'ripe':val?'growing':'bare'}" type="button" data-act="step" data-op="${key}" data-id="${i}" data-choice="${!val?seed:''}"
        aria-label="${place(g.mode,i)} · ${label} ${op}" ${!on||!val&&!seed?'disabled':''}>
        <small>${place(g.mode,i)}</small>${val?stamp(sprite):h`<span class="plus" aria-hidden="true">＋</span>`}
        <span>${label}</span><b>${op}</b></button>`;
    })}</div>
    <p class="hint">${t('上方顯示已收成的數量。先選種子，再點空地播種。')}</p>`;
}
function ovens(g,on,now){
  return h`<div class="ovens">${g.board.tickets.map((item,i)=>{
    const stage=item.stage,owner=station(item),mine=owner===g.me,locked=!on||!mine;
    const remaining=Math.max(0,Math.ceil((item.due-now)/1000));
    return h`<section class="order ${mine?'mine':''}">
      <div class="line"><b>#${i+1} · ${stage===4?t('已完成'):stage<2?t('備料'):stage===2?t('烘烤'):t('出爐')}</b>
      <span>${stage===4?stamp('bun'):mine?t('你的工作站'):t('隊友的工作站')}</span></div>
      <div class="recipe">${item.recipe.map((val,pos)=>h`<span class="${stage>pos?'ok':''}">${stamp(baking[val])}${ingredient(val)}${stage>pos?' ✓':''}</span>`)}</div>
      ${stage<2&&mine?h`<div class="ingredients">${[1,2,3,4].map(n=>h`<button type="button" data-act="step" data-op="add" data-id="${i}" data-choice="${n}" ${locked?'disabled':''}>${ingredient(n)}</button>`)}</div>`:
        stage===2&&mine?h`<button class="btn main" data-act="step" data-op="bake" data-id="${i}" ${locked?'disabled':''}>${t('送入烤箱')}</button>`:
        stage===3?h`<button class="btn main" ${locked||remaining?'disabled':''} data-act="step" data-op="serve" data-id="${i}" data-due="${item.due}" data-serve="${mine&&on?'yes':'no'}">${remaining?remaining+' s':t('出爐')}</button>`:null}
    </section>`;
  })}</div><p class="hint">${t('照食譜從左到右備料，另一位送入烤箱。暫停時烤箱仍會計時。')}</p>`;
}
function garden(g,on,dir){
  const {pipes,flowers,wet}=g.board;
  const watered=flowers.filter(f=>wet.includes(f)).length;
  return h`<div class="row flow"><b>${stamp('bloom')} ${watered}/${flowers.length}</b>
    <nav class="pills">${[1,-1].map(n=>h`<button type="button" data-act="dir" data-id="${n}" aria-pressed="${String(n===dir)}" ${!on?'disabled':''}>${n===1?'↻':'↺'} ${direction(n)}</button>`)}</nav></div>
    <div class="garden"><div class="pipes">${pipes.map((val,i)=>{
      const live=wet.includes(i),bloom=flowers.includes(i);
      const sides=[t('上'),t('右'),t('下'),t('左')].filter((_,bit)=>val&(1<<bit)).join(' · ');
      return h`<button data-act="step" data-op="turn" data-id="${i}" data-choice="${dir}"
        class="pipe ${live?'watered':''}" aria-label="${place(g.mode,i)} · ${live?t('已通水'):t('未通水')} ${bloom?t('花朵'):''} ${sides} · ${direction(dir)}"
        ${!on?'disabled':''}>${canal(val)}<small>${place(g.mode,i)}</small>${bloom&&stamp('bloom')}</button>`;
    })}</div></div>
    <p class="hint">${t('起點 A1 左側進水，終點 D4 右側出水。兩端開口要對齊。')}</p>`;
}
function board(g,options,on){
  const {seed,dir,now}=options;
  const free=on&&(g.turn===0||g.turn===g.me);
  if(g.mode==='kitchen')return kitchenBoard(g,free,now);
  if(g.mode==='bake')return ovens(g,free,now);
  if(g.mode==='canal')return garden(g,free,dir);
  return field(g,free,seed);
}
export const howTo=g=>h`${modeInfo(g.mode)}<p>${t('每場上限 480 次操作，包含邀請、接受與暫停。離開畫面不會結束對局。')}</p>
  ${g.expires&&h`<p>${t('到期')} · ${date(g.expires)}</p>`}
  ${button('dismiss',t('關閉'))}`;
export const finishLabel=g=>g.phase==='offer'?(g.me===1?t('取消邀請'):t('婉拒邀請')):t('結束對局');
export const abandon=g=>h`<p>${roomTitle(g)}</p><p>${t('這會永久結束雙方的這場遊戲。如果只是想稍後再玩，請返回大廳。')}</p>
  <div class="actions">${button('dismiss',t('返回'))}${button('confirm-end',finishLabel(g),'danger')}</div>`;
export function room(g,opt){
  const won=g.phase==='won',open=g.phase==='offer',paused=g.phase==='paused',active=g.phase==='active';
  const locked=opt.stale||opt.pending,playable=active&&g.rev<480&&!locked;
  const last=g.log?.at(-1);
  return h`<section class="match ${g.mode}" data-phase="${g.phase}" data-rev="${g.rev}">
    <div class="row roomhead"><span class="mini">${crest(g.mode)}</span>${roomTitle(g)}${tool('rules',t('玩法'),'help')}</div>
    <div class="row state ${won?'won':''}" role="status"><b>${icon(won?'trophy':paused?'pause':open?'clock':'game')}${phase(g)}</b>
    <small>${open?date(g.expires):[t('步數'),g.moves].join(' ')}</small></div>
    <div class="box gamebody">
      ${open?h`${modeInfo(g.mode)}
        <p>${g.me===1?t('邀請已送出。好友接受後就能開局。'):t('接受後，你們都能查看對局與通關步驟。')}</p>
        ${g.me===2&&blocked(locked,'accept',t('接受邀請'),'main')}`:
        g.board?h`${paused&&h`<p>${t('這局已暫停。你或隊友都可以繼續。')}</p>${blocked(locked,'resume',t('繼續遊戲'),'main')}`}
          ${won&&h`<div class="actions result">${button('replay',t('回放步驟'),'main','','play')}${button('export',t('收藏紀錄'),'','','paper')}</div>`}
          ${g.rev>=480&&!won&&h`<p>${t('已達操作上限，請結束後再開一場。')}</p>`}
          ${board(g,opt,playable)}`:
        h`<div class="empty">${stamp('bird')}<p>${t('這場遊戲已關閉。')}</p></div>`}
    </div>
    ${last&&h`<details class="log" ${opt.log?'open':''}><summary>${last.who===g.me?t('你'):t('隊友')} · ${action(g.mode,last)}</summary>
      <ol>${g.log.map(a=>h`<li>${a.rev} · ${a.who===g.me?t('你'):t('隊友')} · ${action(g.mode,a)}</li>`)}</ol></details>`}
    <div class="actions controls">${button('rooms',t('返回大廳'),'','','back')}
      ${active&&blocked(locked,'pause',t('暫停'))}
      ${(active||paused||open)&&blocked(locked,'end',finishLabel(g),'quiet')}</div>
    </section>`;
}
export function replay(g,steps,index){
  const row=steps[index];
  return h`<div class="row replay-status"><span>${row.who===g.me?t('你'):t('隊友')} · ${action(g.mode,row)}</span><b>${index+1} / ${steps.length}</b></div>
    <div class="scrub">${blocked(!index,'rewind',t('上一步'))}
      <input id="seek" type="range" min="0" max="${steps.length-1}" value="${index}" aria-label="${t('回放步驟')}">
      ${blocked(index===steps.length-1,'advance',t('下一步'))}</div>
    <div class="replay ${g.mode}">${board({...g,board:row.board,turn:row.turn},{dir:1,now:Date.parse(row.at)},false)}</div>`;
}
export const archive=doc=>h`<p>${t('只把以下文字另存到本機虛擬檔案。即使房間關閉，這份個人副本也會保留。')}</p>
  <pre>${doc.text}</pre><div class="actions">${button('dismiss',t('取消'))}${button('save',t('另存新檔'),'main','','paper')}</div>`;
