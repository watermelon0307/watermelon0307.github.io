import {h} from '../os/shared/markup.mjs';
import {t} from './art-strings.mjs';
import {FIELDS,FORMATS,MAX_BOARDS,MAX_LAYERS,MAX_KEYS,PALETTE,PALETTES,SHAPES,pose,paletteCSS} from './boards.mjs';

const names={
  phone:'手機',tablet:'平板',desktop:'電腦',
  inlet:'暮色港灣',paper:'紙上花園',perigee:'近地點',
  x:'水平',y:'垂直',size:'大小',turn:'旋轉',alpha:'不透明度',
  halo:'光暈',sun:'圓日',ridge:'山巒',dune:'沙丘',boat:'帆船',spray:'星群',
  star:'星光',cloud:'流雲',arc:'軌道',leaf:'枝葉',rays:'波光',pearl:'行星',
  sky:'天空',horizon:'地平線',accent:'亮色',light:'高光',land:'遠景',shade:'陰影',
  boards:'畫板',layers:'圖層',colour:'色票',dark:'深色字',smooth:'柔和',linear:'等速'
};
export const nameOf=id=>t(names[id]||id);
const dimensions=format=>FORMATS[format].join(' × ');
const flag=condition=>condition?h`disabled`:'';
const choices=(ids,selected,namer=nameOf)=>ids.map(id=>h`<option value="${id}" ${id===selected?h`selected`:''}>${namer(id)}</option>`);
const sizes=selected=>choices(Object.keys(FORMATS),selected,id=>nameOf(id)+' · '+dimensions(id));
const title=(s,n='')=>h`<div class="art-caption"><strong>${t(s)}</strong><small>${n}</small></div>`;
const order=n=>String(n+1).padStart(2,'0');
export const tabs=['boards','layers','colour'];
export function toolbar(){
  return h`<header class="art-head">
    <div class="art-id"><span aria-hidden="true"></span><div><h1 id="art-name">${t('動態桌布工坊')}</h1>
    <small data-saved aria-live="polite"></small></div></div>
    <nav aria-label="${t('編輯工具')}">
      <button data-act="undo" aria-label="${t('復原')}" title="${t('復原')}">↶</button>
      <button data-act="redo" aria-label="${t('重做')}" title="${t('重做')}">↷</button>
      <button class="art-export" data-act="export">${t('匯出主題')}</button>
      <button data-act="activate" class="art-primary">${t('桌布設定')}</button>
      <button data-act="close" aria-label="${t('關閉')}">×</button>
    </nav>
  </header>
  <main class="art-body"></main><div class="art-feedback" role="status" aria-live="polite"></div>`;
}
export const boardCaption=(b,i)=>order(i)+' · '+nameOf(b.format)+' · '+b.duration+'s';
export const stamp=(k,seconds)=>'◆ '+k.at+'% · '+(seconds*k.at/100).toFixed(2)+'s';
export function library(boards,id){
  return h`${title('我的畫板',boards.length+' / '+MAX_BOARDS)}
  <div class="art-thumbs">${boards.map((b,i)=>h`<button data-act="board" data-id="${b.id}" aria-pressed="${id===b.id}">
    <span class="art-thumb" data-board="${b.id}"></span>
    <span><span data-title>${b.title}</span><small>${boardCaption(b,i)}</small></span>
  </button>`)}</div>
  <button class="art-add" data-act="new" ${flag(boards.length>=MAX_BOARDS)}>＋ ${t('新增畫板')}</button>`;
}
export function starters(format,hasBoard){
  return h`<div class="art-starters">
    <div class="art-intro"><div><small>WARMTH STUDIO &nbsp; / &nbsp; MOTION</small>
      <h2>${t('從一幅風景開始')}</h2>
      <p>${t('選一張插畫建立畫板。可調整構圖、配色和節奏，完成後再決定是否套用到桌面。')}</p></div>
      <label>${t('畫板尺寸')}<select data-field="start">${sizes(format)}</select></label></div>
    <div class="art-templates">${Object.keys(PALETTES).map((id,i)=>h`<button data-act="create" data-id="${id}">
      <span class="art-postcard" data-template="${id}"></span>
      <span class="art-card-name"><small>${order(i)}</small><strong>${nameOf(id)}</strong>
      <span aria-hidden="true">＋</span></span></button>`)}</div>
    ${hasBoard?h`<button data-act="back">← ${t('返回編輯')}</button>`:''}
  </div>`;
}
export function desk(){
  return h`<aside class="art-sidebar"></aside>
  <section class="art-work">
    <div class="art-meta"></div>
    <div class="art-guide"><div class="art-paper" tabindex="0" aria-label="${t('拖曳或使用方向鍵移動圖層')}">
      <i class="art-anchor" aria-hidden="true"></i></div></div>
    <div class="art-track"></div>
  </section>
  <section class="art-inspect"><div class="art-tabs" role="group" aria-label="${t('屬性')}">
    ${tabs.map(id=>h`<button data-act="tab" data-id="${id}">${nameOf(id)}</button>`)}</div>
    <div class="art-tools"></div>
  </section>`;
}
export function meta(b,l){
  return h`<div><b>${b.title}</b> <small>${dimensions(b.format)}</small></div>
   <span>${nameOf(l.shape)}</span>`;
}
export function timeline(b,l,at){
  return h`<div class="art-bar"><button data-act="play" aria-pressed="false">${t('播放')}</button>
    <div class="art-time"><input data-field="at" type="range" min="0" max="99" step="1" value="${at}" aria-label="${t('播放位置')}">
    <span>${l.keys.map(k=>h`<i style="left:${k.at*100/99}%"></i>`)}</span></div>
    <output data-position>${at}%</output></div>
    <div class="art-keys">
      <select data-field="jump" aria-label="${t('跳至影格')}"><option value="">${t('影格')} ${l.keys.length}/${MAX_KEYS}</option>
      ${l.keys.map(k=>h`<option value="${k.at}">${stamp(k,b.duration)}</option>`)}</select>
      <button data-act="add-key">＋ ${t('影格')}</button>
      <button data-act="drop-key">− ${t('影格')}</button>
      <small>${b.duration}s &nbsp; ⟲</small>
    </div>`;
}
function activeBoard(boards,b){
  return h`<div class="art-mobile-list">${library(boards,b.id)}</div>
    ${title('畫板設定')}
    <label>${t('名稱')}<input data-field="title" maxlength="36" value="${b.title}" autocomplete="off"></label>
    <label>${t('畫板尺寸')}<select data-field="format">${sizes(b.format)}</select></label>
    <div class="art-pair"><label>${t('秒數')}<input type="number" min="6" max="120" step="1" data-field="duration" value="${b.duration}"></label>
    <label>${t('動畫速度')}<select data-field="motion">${choices(['smooth','linear'],b.smooth?'smooth':'linear')}</select></label></div>
    <label>${t('桌面文字')}<select data-field="ink">${choices(['light','dark'],b.ink,id=>id==='light'?t('淺色字'):nameOf(id))}</select></label>
    <div class="art-pair"><button data-act="copy" ${flag(boards.length>=MAX_BOARDS)}>${t('複製畫板')}</button>
    <button data-act="remove" class="art-danger">${t('刪除畫板')}</button></div>
    <button class="art-mobile-export" data-act="export">${t('匯出主題')}</button>`;
}
function layerPanel(b,l,at){
  const place=b.layers.indexOf(l),v=pose(l,at,b.smooth);
  return h`${title('目前圖層',b.layers.length+' / '+MAX_LAYERS)}
    <div class="art-line"><select data-field="select-layer" aria-label="${t('選擇圖層')}">${choices(
      b.layers.map(x=>x.id).reverse(),l.id,id=>{
        const i=b.layers.findIndex(x=>x.id===id);
        return order(i)+' · '+nameOf(b.layers[i].shape);
      })}</select>
      <button data-act="new-layer" ${flag(b.layers.length>=MAX_LAYERS)} aria-label="${t('新增圖層')}">＋</button>
      <button data-act="remove-layer" ${flag(b.layers.length===1)} aria-label="${t('移除圖層')}">−</button></div>
    <div class="art-pair">
      <button data-act="raise" ${flag(place===b.layers.length-1)}>↑ ${t('向上移')}</button>
      <button data-act="lower" ${flag(place===0)}>↓ ${t('向下移')}</button>
    </div>
    <div class="art-pair"><label>${t('圖案')}<select data-field="shape">${choices(SHAPES,l.shape)}</select></label>
    <label>${t('填色')}<select data-field="fill">${choices(PALETTE,l.fill)}</select></label></div>
    <p>${t('拖動圖層或調整滑桿，會在播放位置記下影格。起點會保留，結尾自動接回起點。')}</p>
    <div class="art-ranges">${Object.entries(FIELDS).map(([key,[lo,hi]])=>h`<label>${nameOf(key)}
      <input type="range" data-attr="${key}" min="${lo}" max="${hi}" step="1" value="${Math.round(v[key])}">
      <output data-out="${key}">${Math.round(v[key])}</output></label>`)}</div>`;
}
function colourPanel(b){
  return h`${title('快速換色')}
    <div class="art-inks">${Object.entries(PALETTES).map(([id,colours])=>h`<button data-act="swatch" data-id="${id}">
      <span>${colours.map(c=>h`<i style="background:${c}"></i>`)}</span>${nameOf(id)}</button>`)}</div>
    <div class="art-colours">${PALETTE.map(key=>h`<label><input type="color" data-ink="${key}" value="${b.palette[key]}">
      <span>${nameOf(key)}<small data-hex="${key}">${b.palette[key]}</small></span></label>`)}</div>
    <label>${t('自訂 CSS 色票')}<textarea spellcheck="false" data-field="css" rows="6" maxlength="512">${paletteCSS(b.palette)}</textarea></label>
    <p>${t('限上列六種變數與六位色碼。無法載入外部資源。')}</p>
    <button class="art-add" data-act="css">${t('套用色票')}</button>`;
}
export function controls(boards,b,l,at,tab){
  return tab==='layers'?layerPanel(b,l,at):tab==='colour'?colourPanel(b):activeBoard(boards,b);
}
