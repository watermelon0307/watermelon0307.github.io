import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {places,land,entry,goods,rooms,cities,date} from './stops.mjs';
import {vista,stamp} from './art.mjs';

const icons={
  back:'M15 5l-7 7 7 7',more:'M9 5l7 7-7 7',plus:'M4 12h16M12 4v16',close:'M5 5l14 14M5 19 19 5',
  map:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Zm6-3v15m6-12v15',
  album:'M4 19V5a2 2 0 0 1 2-2h13v14H6a2 2 0 0 0 0 4h13M9 7h6m-6 4h4',
  house:'M3 11 12 3l9 8M5 9v12h14V9M9 21v-7h6v7',
  line:'M5 20V5m0 12c6 0 12-4 12-12M3 5h4M15 5h4M3 20h4',
  tick:'m4 13 5 5L20 6',arrow:'M4 12h16m-6-6 6 6-6 6',
  edit:'m5 14 11-11 5 5-11 11-6 1Zm9-9 5 5',lock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3'
};
export const icon=k=>h`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
export const button=(action,name,id='',style='',ico='')=>h`<button class="btn ${style}" type="button" data-act="${action}" data-id="${id}">${ico&&icon(ico)}${name}</button>`;
const tabs={map:'路線',album:'集章冊',house:'小屋'};
export function top(trip,tab){
  return h`<button type="button" data-act="back" aria-label="${t('返回')}">${icon('back')}</button>
    <div><small>WARMTH WORLD</small><b>${trip?trip.title:t('旅途手帳')}</b></div>
    ${trip?h`<button type="button" data-act="switch" title="${t('切換世界線')}">${icon('line')}<span>${t('換線')}</span></button>`:
    h`<button type="button" data-act="about" aria-label="${t('關於旅行')}">?</button>`}`;
}
export function nav(tab){
  return Object.keys(tabs).map(key=>h`<button data-act="tab" data-id="${key}" ${key===tab?h`aria-current="page"`:''}>${icon(key)}${t(tabs[key])}</button>`);
}
export const intro=()=>h`<section class="hero">${vista('tide')}
  <div class="ticket"><span class="eyebrow">WORLD RAILWAYS &nbsp; / &nbsp; 01</span><h1>${t('旅途手帳')}</h1>
  <p>${t('和同一位旅伴，走進不同的故事。')}</p></div></section>`;
export function error(msg,retry,home=false){
  return h`${intro()}<section class="box stack"><p role="alert">${msg}</p><div class="actions">
    ${retry?button('refresh',t('重新載入'),'','solid'):''}
    ${home?button('app',t('夢境'),'Dream'):''}
    ${button('back',t('返回'))}</div></section>`;
}
export function incoming(offer,trip){
  if(!offer)return '';
  const a=entry(offer.code),taken=trip?.state.album.some(x=>x.code===offer.code);
  return h`<section class="paper arrival"><div class="row">${stamp(a.k)}<div class="grow"><b>${a.area} · ${a.name}</b>
    <p>${t(!trip?'選一條世界線，再決定是否收藏。':taken?'這條線已有此印章。':'尚未收藏，請確認收進這條世界線。')}</p></div></div>
    <div class="actions">${trip&&!taken?button('take',t('確認收藏'),offer.token,'solid') :''}
      ${trip?button('switch',t('切換世界線')):''}${button('discard',t('先略過'),offer.token)}</div></section>`;
}
export function shelf(book,who){
  const lines=book.lines.filter(x=>!who||x.cid===who);
  return h`${intro()}${incoming(book.offer)}
    <div class="hd"><h2>${t('選一條世界線')}</h2>${book.actors.length&&!book.full?button('new',t('新旅程'),'','solid','plus'):''}</div>
    ${book.full?h`<p>${t('使用中的夢已有 40 條，請先到夢境封存。')}</p>`:''}
    ${book.actors.length>1?h`<label class="line"><span>${t('旅伴')}</span><select id="filter">
      <option value="">${t('全部角色')}</option>${book.actors.map((a,i)=>h`<option value="${a.cid}" ${a.cid===who?h`selected`:''}>${a.name} · ${i+1}</option>`)}</select></label>`:''}
    ${lines.length?h`<div class="grid">${lines.map((l,i)=>h`<button type="button" class="paper waypoint" data-act="open" data-id="${l.line}">
      <span class="number">${String(book.lines.indexOf(l)+1).padStart(2,'0')}</span><span class="grow">
      <b>${l.title||t('平行世界')}</b><small>${l.name} · ${date(l.created)} · ${l.line.slice(-5)}</small>
      <span class="meta">${l.revision?t('繼續旅行'):t('首次出發')}${l.revision?' · '+date(l.updated):''}</span></span>${icon('more')}</button>`)}</div>`:
      h`<section class="box stack"><h3>${t(book.actors.length?'還沒開始旅行':'還沒有可用的旅伴')}</h3>
      <p>${t(book.actors.length?'新增一條空白線，或回到夢境選擇要恢復的旅程。':'請先在聊天中建立角色，或檢查是否暫停、隱藏或封鎖了角色。')}</p>
      ${book.actors.length?h`<div>${button('app',t('夢境'),'Dream')}</div>`:''}</section>`}
    <div class="actions">${button('meet',t('新霓市・群組同行'),'','solid')}${button('app',t('渡星群島'),'Isles')}</div>
    ${book.retired?h`<div>${button('retired',t('管理已刪除世界線留下的手帳'))}</div>`:''}
    <p class="foot">${t('每條線各自保存印章、小屋和短記。未經選取，這些內容不會進入聊天。')}</p>`;
}
export function fresh(book,who){
  return h`<label>${t('旅伴')}<select id="companion">${book.actors.map((a,i)=>h`<option value="${a.cid}" ${a.cid===who?h`selected`:''}>${a.name} · ${i+1} · ${date(a.born)}</option>`)}</select></label>
    <label>${t('世界線名稱')}<input id="title" autocomplete="off" maxlength="24" placeholder="${t('例如，追風的夏天')}"></label>
    <p>${t('也會在「我的夢」新增一條空白世界線。沿用角色設定，不複製聊天或記憶，不會呼叫模型。')}</p>`;
}
export function tag(o){
  return h`<div class="hd profile"><div class="row"><span class="initial">${Array.from(o.name)[0]}</span>
    <div><strong>${o.name}</strong><small>${date(o.created)} · ${o.line.slice(-5)}</small></div></div>
    ${button('dream',t('進入夢境'),'','small')}</div>`;
}
export function map(o,c){
  const doc=o.state,ready=c.trails.slice(0,3).filter(k=>c.cleared(doc,k)).length;
  return h`${tag(o)}${incoming(o.offer,o)}
    <button type="button" class="coast-pass" data-act="coast">
      <svg viewBox="0 0 116 78" aria-hidden="true">
        <circle cx="69" cy="36" r="30" fill="#ffc788"/>
        <path fill="#a7dcd8" d="M0 59V36h11v-7h9v23h5V18h12v24h4V31h10v19h8V38h12v12h7V9h5V4h2v5h5v34h7v-9h9v25z"/>
        <path fill="#397190" d="M0 65V47h9V36h9v21h9V43h13v6h6V24h8V11h1v13h2v28h9V39h7v17h8v-8h6v-6h12v8h7v15z"/>
        <path fill="#243e5e" d="M0 60h116v6H0zM15 65h6v13h-6zM91 65h6v13h-6z"/>
        ${[0,1,2].map(i=>h`<g transform="translate(${12+i*29},45)"><rect width="28" height="15" rx="3" fill="#ffead2"/>
          <path fill="#f96446" d="M0 10h28v3H0z"/><path fill="#325e76" d="M3 3h6v5H3zM11 3h6v5h-6zM19 3h6v5h-6z"/></g>`)}
      </svg>
      <span class="grow"><span class="eyebrow">NEON CITY · 01</span><b>${t('新霓市海岸線')}</b>
        <small>${t('搭環線電車，走訪六區，接下城市委託。')}</small></span>${icon('arrow')}</button>
    <div class="actions">${button('meet',t('新霓市・群組同行'))}</div>
    <div class="hd"><h2>${t('行旅路線')}</h2><span class="meta">${t('抵達終點')} ${c.trails.filter(k=>c.cleared(doc,k)).length}/4</span></div>
    <section class="grid trails">${c.trails.map(k=>{
      const p=places[k],n=doc.paths[k]||0,locked=k==='lights'&&ready<3;
      const saved=doc.album.filter(x=>x.code.startsWith(k)).length;
      return h`<button class="paper trail ${k}" data-act="path" data-id="${k}" ${locked?h`disabled`:''}>
        ${vista(k,n)}<span class="leg"><span class="eyebrow">${p.en} · ${saved}/10</span>
        <span class="row"><b class="grow">${land(k)}</b>${icon(locked?'lock':c.cleared(doc,k)?'tick':'arrow')}</span>
        <small>${locked?t('走完前三條路線後開放')+' · '+ready+'/3':n?t('下一站')+' · '+t(p.stops[n][0]):t(p.line)}</small></span></button>`;
    })}</section>
    <h2>${t('從其他世界帶回印章')}</h2>
    <div class="grid">${[['city','NeonEntry',cities,'在「今日生活」選擇帶回地區章。'],['room','Space',rooms,'在房間的更多選單帶回主題章。需要 WebGL。']].map(([k,id,list,note])=>
      h`<button class="paper waypoint" data-act="app" data-id="${id}">${stamp(k)}<span class="grow">
        <b>${land(k)} · ${doc.album.filter(a=>a.code.startsWith(k+'-')).length}/${Object.keys(list).length}</b>
        <small>${t(note)}</small></span>${icon('more')}</button>`)}</div>
    <p class="foot">${t('旅行不會改寫其他遊戲的角色、位置和資產。')}</p>`;
}
export function path(o,k){
  const doc=o.state,n=doc.paths[k]||0,p=places[k],row=p.stops[n];
  return h`<article class="paper scene ${k}">
    ${vista(k,n)}<div class="inner stack"><div class="hd"><span class="eyebrow">${p.en} / ${land(k)}</span><span class="dots" aria-hidden="true">${[0,1,2,3].map((a)=>h`<i class="${[0,1,1,2,3][n]>=a?'on':''}"></i>`)}</span></div>
      <h1>${t(row[0])}</h1><p class="lead">${t(row[1])}</p>
      <div class="eyebrow">${o.name} · ${t('接下來怎麼走？')}</div>
      ${[0,1].map(i=>h`<button class="choice" data-act="choose" data-id="${i}"><span>${i?'B':'A'}</span>
        <b class="grow">${t(row[2+i*2])}</b>${icon(doc.album.some(e=>e.code===k+n+i)?'tick':'more')}</button>`)}
      <p>${t('勾號代表已走過。可以改走另一條路，原來的印章都會保留。')}</p></div></article>
      <div>${button('tab',t('回到路線'),'map','','back')}</div>`;
}
export function album(o,c,filter){
  const all=o.state.album,items=all.filter(e=>!filter||entry(e.code).k===filter);
  return h`${tag(o)}${incoming(o.offer,o)}
    <div class="hd"><h2>${t('集章冊')} · ${all.length}/51</h2>
    <select id="region" aria-label="${t('依地區篩選')}"><option value="">${t('全部地區')}</option>
    ${[...c.trails,'city','room'].map(k=>h`<option value="${k}" ${k===filter?h`selected`:''}>${land(k)}</option>`)}</select></div>
    ${items.length?h`<div class="grid">${items.map(x=>{
      const a=entry(x.code);
      return h`<button class="paper waypoint" data-act="card" data-id="${x.code}">${stamp(a.k)}
        <span class="grow"><small>${a.area} · ${date(x.at)}</small><b>${a.name}</b><small>${a.action}</small>
        ${x.note?h`<span class="piece">${x.note}</span>`:''}</span>${icon('more')}</button>`;
    })}</div>`:h`<section class="box stack"><p>${t('這裡還沒有印章。走一段路，你就能帶回第一枚。')}</p><div>${button('tab',t('回到路線'),'map')}</div></section>`}`;
}
export function postcard(card,mode,already=false){
  const a=entry(card.code);
  const prize=Object.keys(goods).find(g=>({tide:'buoy',peak:'chime',grove:'fiddle',lights:'mobile',city:'tower',room:'gem'})[a.k]===g);
  const end=card.code.at(-2)==='4'||card.code.includes('-');
  return h`<div class="row">${stamp(a.k)}<div class="grow"><b>${a.area} · ${a.name}</b>
    <small>${a.action} · ${date(card.at)}</small></div></div>
    <p class="lead">${a.result}</p>
    ${mode==='won'&&end?h`<p class="highlight">${t('可在小屋擺放')} · ${t(goods[prize])}</p>`:''}
    ${mode==='edit'?h`<label>${t('旅行短記')}<textarea maxlength="280" id="note" rows="5">${card.note}</textarea></label>
      <p>${t('只存到這條世界線的手帳。清空再儲存可移除短記。')}</p>`:
      card.note?h`<blockquote>${card.note}</blockquote>`:''}
    ${mode==='won'&&already?h`<p>${t('這枚已收藏，留下的是第一次到訪的日期和短記。')}</p>`:''}`;
}
