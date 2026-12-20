import {h} from '../shared/markup.mjs';
import {t,lang} from './strings.mjs';
import {backdrop} from './backdrop.mjs';
import {structure,connector} from './routes.mjs';

const D=globalThis.YWStage;
const n=i=>String(i+1).padStart(2,'0');
const name=(s,i)=>n(i)+' · '+(s.title.trim()||t('未命名'));
const button=(op,text,cls='',key='')=>h`<button type="button" class="${cls}" data-op="${op}" data-k="${key}">${t(text)}</button>`;
const option=(v,x,label)=>v===x?h`<option value="${v}" selected>${label}</option>`:h`<option value="${v}">${label}</option>`;
const names={
  frame:['人物位置','中央','靠左','靠右','近景','遠景'],
  light:['色調','原色','暖陽','青瓷','薄暮','黑白'],
  air:['景物','晴朗','細雨','飄雪','落葉','流螢'],
  tone:['對話框','霧面','信紙','夜墨'],
  sound:['環境聲','無聲','海潮','雨聲','風鈴','林風']
};
export const config=(row,i)=>row.visual?.find(a=>a.id===row.script.scenes[i].id)||D.visual(row.script.scenes[i].id);
export function change(row,i,patch) {
  const v={...config(row,i),...patch};
  row.visual=D.directions(row.script,[...(row.visual||[]).filter(x=>x.id!==v.id),v]);
}
const labels={station:'站務員',bell:'小銅鈴',cat:'月台貓',post:'郵差鳥'};
function actorControls(state,v){
  const {roles}=state.row.script;
  if(!roles.length)return '';
  const chosen=new Set(state.row.cast.map(p=>p.role));
  const models=new Map(v.figures.map(a=>[a.role,a.figure]));
  return h`<div class="stack puppets">
    <b>${t('本幕插畫演員')}</b>
    <small>${t('未指定餘溫角色時，使用所選插畫。插畫設定可隨小說匯出。')}</small>
    <div class="controls">
      ${roles.map((r,i)=>h`<label><small>${r.name||t('角色')+' '+(i+1)}${chosen.has(r.id)?' · '+t('已選角'):''}</small>
        <select data-key="figure" data-i="${i}">
          ${option('',models.get(r.id)||'',t('名字首字'))}
          ${D.figures.map(x=>option(x,models.get(r.id),t(labels[x])))}
        </select>
      </label>`)}
    </div>
    ${state.row.script.scenes.length>1&&button('matchFigures','將這組插畫套用到每一幕','quiet')}
  </div>`;
}
const picture=()=>h`<div class="story-photo" aria-hidden="true"></div>`;
const skin=v=>`shot-${v.frame} light-${v.light} air-${v.air} skin-${v.tone}`;
function weather(v){
  if(v.air==='clear')return '';
  const count=v.air==='rain'?27:v.air==='glow'?12:18;
  return h`<div class="weather" aria-hidden="true">${Array.from({length:count},(_,i)=>
    h`<i style="left:${(i*37)%105-2}%;top:${(i*53)%100}%;--n:${i%5};animation-delay:-${i*.37+.1}s"></i>`)}</div>`;
}
function sceneView(s,v,key,actor){
  return h`<div class="image ${skin(v)}">
    <div class="landscape">${backdrop(s.set,key)}${picture()}</div>
    ${actor}${weather(v)}
    <div class="scene"><small>SCENE ${n(Number(key.split('-')[1]))}</small>${s.title||t('未命名')}</div>
    ${v.art&&h`<span class="art-state" role="status">${t('核對背景中…')}</span>`}
  </div>`;
}
export function audio(v,playing) {
  return v.sound==='mute'?'':h`<button type="button" data-op="sound" aria-pressed="${String(playing)}" class="soft">
    ${playing?t('關閉環境聲'):t('播放環境聲')} · ${t(names.sound[D.visualKeys.sound.indexOf(v.sound)+1])}
  </button>`;
}
export function graph({row,scene}) {
  const {scenes}=row.script;
  const {width,height,nodes,ends}=structure(scenes);
  const path=new Set(row.position.path),seen=new Set(row.position.endings);
  const problem=D.ready(row.script);
  return h`<article class="sheet plot">
    <div class="spread"><h2>${t('分支圖')}</h2><b>${seen.size} / ${ends} ${t('結局')}</b></div>
    <p>${t('選一幕編排畫面。在分鏡裡調整台詞和選項。')}</p>
    <div class="route-map" tabindex="0" role="region" aria-label="${t('分支圖')}">
      <div style="width:${width}px;height:${height}px">
        <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">
          ${nodes.map(a=>a.edges.map(id=>nodes[id]&&h`<path d="${connector(a,nodes[id])}" class="${scene===a.index||scene===id?'lit':''}"/>`))}
        </svg>
        ${nodes.map(({index:i,x,y,end,reachable,sort})=>h`<button data-op="inspect" data-k="${i}" type="button"
          aria-pressed="${String(i===scene)}" style="left:${x}px;top:${y}px" class="${!reachable||!sort?'broken':path.has(i)?'visited':''}">
          <small>${n(i)}　${end?(seen.has(i)?'★ ':'◇ ')+t('結局'):!reachable||!sort?'!':scenes[i].exit==='choose'?'⑂　'+scenes[i].choices.length:'→'}</small>
          <span>${scenes[i].title.trim()||t('未命名')}</span></button>`)}
      </div>
    </div>
    ${problem&&h`<p class="bad">${t('劇本尚未完成，請到演出頁查看原因。')}</p>`}
  </article>`;
}
export function focusMap(el){
  if(!el)return;
  const node=el.querySelector('button[aria-pressed=true]');
  if(node){
    el.scrollLeft=node.offsetLeft+node.offsetWidth/2-el.clientWidth/2;
    el.scrollTop=node.offsetTop+node.offsetHeight/2-el.clientHeight/2;
  }
}
function adjust(k,v){
  const [label,...list]=names[k];
  return h`<label><small>${t(label)}</small><select data-key="visual" data-i="${k}">
    ${D.visualKeys[k].map((value,i)=>option(value,v[k],t(list[i])))}
  </select></label>`;
}
export function workshop(state){
  const {row,scene}=state,{scenes,roles}=row.script,sc=scenes[scene],v=config(row,scene);
  const selected=sc.lines[state.testLine]?state.testLine:0;
  const cue=sc.lines[selected],actor=roles.find(r=>r.id===cue.role);
  const label=actor?.name||t('旁白');
  return h`<section class="stack director">
    <div class="spread">
      <div><small>STORY UNIVERSE</small><h2>${t('視覺小說')}</h2></div>
      ${button('edition','匯出小說','soft')}
    </div>
    <div class="frame-select">
      <select aria-label="${t('場景')}" data-key="scene">${scenes.map((item,i)=>option(item.id,sc.id,name(item,i)))}</select>
      ${button('jump','編輯分鏡','',scene)}
    </div>
    <div class="story-proof screen ${skin(v)}">
      ${sceneView(sc,v,'proof-'+scene,h`<div id="person"></div>`)}
      <div class="proof-text speech"><b>${label}</b><div class="words">${cue.text.trim()||t('加入台詞後，會在這裡預覽。')}</div></div>
    </div>
    <div class="proof-options">
      <div class="proof-line"><select data-key="proof" aria-label="${t('預覽台詞')}">${sc.lines.map((l,i)=>option(i,selected,n(i)+' · '+(Array.from(l.text.trim()).slice(0,11).join('')||t('未命名'))))}</select></div>
      <div id="ambience">${audio(v,false)}</div>
    </div>
    <article class="sheet">
      <div class="controls">${Object.keys(names).map(k=>adjust(k,v))}</div>
      <div class="row">
        ${button('art','從相簿挑背景','soft')}
        ${v.art&&button('unpin','解除背景')}
        ${button('clearStyle','還原這幕','quiet')}
      </div>
      <p>${t('可用內建場景或自己有權使用的圖片。相簿圖片不會跟著劇本匯出。')}</p>
    </article>
    ${row.script.roles.length>0&&h`<article class="sheet">${actorControls(state,v)}</article>`}
    ${graph(state)}
  </section>`;
}

export function player(scene,index,v) {
  return h`<section class="screen story-read ${skin(v)}">
    ${sceneView(scene,v,'read-'+index,h`<div id="person"></div>`)}
    <div id="dialogue" aria-live="polite"></div>
    <div class="row read-tools">
      ${button('marks','書籤','soft')}
      <div id="ambience">${audio(v,false)}</div>
    </div>
    <div id="voice"></div>
    <details><summary>${t('本次演出紀錄')}</summary><div id="log"></div></details>
  </section>`;
}
export function slots(row,writing){
  const cols=Array.from({length:D.slotCount},(_,i)=>row.slots?.find(x=>x.slot===i));
  return h`<p>${t('書籤保留當下的路線和台詞。讀取會取代目前位置，解鎖的結局會保留。')}</p>
    <div class="slot-list">${cols.map((slot,i)=>{
      const sc=slot?.path.at(-1);
      const heading=slot?.name||t(slot?'未命名':'空白');
      return h`<article class="sheet">
        <b>${n(i)}　${heading}</b>
        ${slot&&h`<p>${name(row.script.scenes[sc],sc)}　·　${slot.line+1} / ${row.script.scenes[sc].lines.length}</p>
          <small>${new Date(slot.at).toLocaleString(lang())}</small>`}
        <div class="row">
          ${writing&&button('mark',slot?'更新書籤':'在此存檔','soft',i)}
          ${slot&&button('recall','讀取','primary',i)}
          ${slot&&button('erase','刪除書籤','quiet',i)}
        </div>
      </article>`;
    })}</div>`;
}
export function pictures(items,page,next) {
  return h`<p>${t('只列出目前身分的一般靜態照片。選定並確認後才會把參照連到這一幕。')}</p>
    ${!items.length?h`<p class="empty">${t('沒有可用的照片。可先在相簿匯入圖片。')}</p>`:
      h`<div class="proof-grid">${items.map((x,i)=>h`<button type="button" data-op="pick" data-k="${i}">
        <img alt="" src="${x.url}"><small>${x.w} × ${x.h}</small></button>`)}</div>`}
    <div class="row">${page>0&&button('beforeArt','上一頁')}${next&&button('moreArt','下一頁')}</div>
    <p>${t('單張上限 12 MiB、2,400 萬像素。照片變更或移為私密時，請重新挑選。')}</p>`;
}
export function confirmArt(url) {
  return h`<img class="confirm-art" alt="" src="${url}">
    <p>${t('使用這張圖片作為本幕背景？劇本會記住照片參照，完整個人備份也會保留參照。')}</p>
    <p>${t('演出時可以看到這張圖。請先確認畫面不含私人資料。')}</p>
    ${button('useArt','使用這張背景','primary')}`;
}
