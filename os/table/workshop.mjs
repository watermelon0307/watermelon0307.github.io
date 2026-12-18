import {fault,uuid} from './session.mjs';
import {h,set,t,label,select,area,input as box,btn,download,title,attrs,attr} from './ui.mjs';

const MODS='warmth.trpg.mods', CARDS='warmth.trpg.cards';
function read(key,strict=false) {
  try {
    const raw=localStorage.getItem(key);
    const data=raw==null?[]:JSON.parse(raw);
    if (Array.isArray(data)) return data;
  } catch { /* do not overwrite an unreadable shelf */ }
  if (strict) throw fault('LOST');
  return [];
}
export function cards() {
  return read(CARDS).filter(c=>c?.name).map(c=>window.TRPGRules.cleanCard(c));
}
export function library() {
  const MO=window.TRPGModules;
  return [...MO.LIST,...read(MODS)].flatMap(m=>{
    if (!m) return [];
    const r=MO.clean(m,m.source);
    return r.ok && ['全年齡','普遍級','G','General','All ages'].includes(r.mod.rating)?[r.mod]:[];
  });
}

import {inspect,parseStory,blank,maxFile} from './story.mjs';
const clone=o=>JSON.parse(JSON.stringify(o));
const uid=()=>uuid().replaceAll('-','').slice(0,20);
const scene=()=>({id:'s'+uid(),name:'',read:'',gm:'',npcs:[],spots:[],exits:[],finale:[]});
const buttons={npcs:()=>t('人物'),clues:()=>t('線索'),endings:()=>t('結局'),scenes:()=>t('場景')};
const limits={npcs:16,clues:40,endings:8,scenes:20,spots:8,exits:6,finale:6};

export const create=host=>({...host,doc:null,dirty:false,cursor:0,tab:'info',fields:[],source:library()});
function edit(w,doc,dirty) {
  w.doc=doc;
  w.source=null;
  w.dirty=dirty;
  w.tab='info';
  w.cursor=0;
  w.closeModal();
  render(w);
  w.scroll();
}
function stop(w) {
  w.doc=null;
  w.fields=[];
  w.source=library();
  w.dirty=false;
  w.closeModal();
  render(w);
  w.scroll();
}
export function back(w) {
  if (!w.doc) return false;
  if (w.dirty) w.confirmAction(t('尚未存到書庫'),t('離開編輯器將捨棄這份草稿，書庫中的版本不受影響。'),()=>stop(w),t('捨棄草稿'));
  else stop(w);
  return true;
}
const count=m=>h`<small>${t('場景')} ${m.scenes.length} · ${t('人物')} ${m.npcs.length} · ${t('結局')} ${m.endings.length}</small>`;
function shelf(data) {
  return h`<section class="panel">
    ${title(t('編寫自己的故事'),'WARMTH TABLE')}
    <p>${t('編輯只在本機進行。每次存入書庫都會新增一份獨立版本。')}</p>
    <div class="row">${btn('write',t('新建模組'),'primary')}${btn('modules',t('模組商城'),'soft')}
      <label class="file">${t('從檔案匯入')}<input type="file" id="file" accept=".json,.twee,.tw,.txt"></label>
      ${btn('pasteDoc',t('貼上文字匯入'))}
    </div>
    <details><summary>${t('支援格式與上限')}</summary>
      <p>${t('餘溫模組 JSON、Twine JSON 和靜態 Twee 段落，最多 192 KiB。')}</p>
      <p>${t('使用 [[選項->段落]] 連接場景，沒有出口的段落會成為結局。不執行腳本、巨集或樣式。')}</p>
      <p>${t('每份模組最多 20 幕、16 名人物、40 條線索和 8 個結局。請先確認分享權利，勿放入個資。')}</p>
    </details>
  </section>
  ${title(t('模組書庫'),data.length)}
  <div class="cards">${data.map((m,i)=>h`<article class="panel">
    <h3>${m.title}</h3>${count(m)}
    <p>${m.blurb||m.hook}</p><small>${m.author} ${m.license}</small>
    <div class="row">${btn('copy',t('編輯副本'),'soft',i)}${btn('download',t('匯出'),'',i)}</div>
  </article>`)}</div>`;
}
function bind(w,obj,key,mode='str',value) {
  return 'ed-'+(w.fields.push({obj,key,mode,value})-1);
}
function field(w,obj,k,text,n,rows=0) {
  const key=bind(w,obj,k);
  return label(text,rows?area(key,n,obj[k]||'',rows,false):box(key,n,obj[k]||'',false));
}
function slider(w,obj,k,text,min,max) {
  return label(text,h`<input type="number" name="${bind(w,obj,k,'int')}" min="${min}" max="${max}" value="${obj[k]??0}">`);
}
function pick(w,obj,k,text,items,none=true,mode='pick') {
  return label(text,select(bind(w,obj,k,mode),[...none?[['',t('無')]]:[],...items],obj[k]||'',false));
}
function checkboxes(w,obj,k,text,items) {
  if (!items.length) return '';
  return h`<fieldset><legend>${text}</legend>${items.map(e=>h`<label class="tick">
    <input type="checkbox" name="${bind(w,obj,k,'ref',e.id)}" ${obj[k]?.includes(e.id)?'checked':''}>${e.name||t('尚未命名')}</label>`)}</fieldset>`;
}
const opts=rows=>rows.map((p,i)=>[p.id,(i+1)+' · '+(p.name||t('尚未命名'))]);
const add=(list,k,text)=>btn('add',text,'soft',k,list.length>=limits[k]);
const remove=(key,i)=>btn('remove',t('移除'),'warn',key+'-'+i);

function overview(w,m) {
  return h`<section class="panel">
    ${field(w,m,'title',t('模組名稱'),60)}
    <div class="pair">${field(w,m,'author',t('作者'),60)}${field(w,m,'license',t('授權條款'),200)}</div>
    ${field(w,m,'blurb',t('書庫簡介'),600,2)}
    ${field(w,m,'hook',t('公開開場'),1500,3)}
    ${field(w,m,'truth',t('故事真相')+' · '+t('僅限主持人'),3000,4)}
  </section>
  <section class="panel">
    ${title(t('劇情節點'))}${count(m)}
    ${m.scenes.map((sc,i)=>h`<article class="event stack">
      ${btn('jump',String(i+1)+' · '+(sc.name||t('尚未命名')),'soft',i)}
      ${[...sc.exits,...sc.finale||[]].map(r=>h`<span>↳ ${r.label} → ${(r.to?m.scenes:m.endings).find(x=>x.id===(r.to||r.ending))?.name||'?'}</span>`)}
    </article>`)}
  </section>`;
}
function collection(w,m,key) {
  const list=m[key];
  return h`<div class="line">${title(buttons[key](),list.length+'/'+limits[key])}${add(list,key,t('新增'))}</div>
    <div class="cards">${list.map((row,i)=>h`<section class="panel">
      <div class="line"><h3>${buttons[key]()} ${i+1}</h3>${remove(key,i)}</div>
      ${field(w,row,'name',t('名稱'),30)}
      ${key==='npcs'?h`${field(w,row,'role',t('身分'),60)}
        ${field(w,row,'look',t('外觀'),300,2)}
        ${field(w,row,'voice',t('語氣'),120)}
        ${field(w,row,'secret',t('秘密')+' · '+t('僅限主持人'),500,3)}`:
        field(w,row,'text',t('公開後的內容'),key==='clues'?500:1500,4)}
    </section>`)}</div>`;
}
function spot(w,m,row,i) {
  const clues=opts(m.clues);
  return h`<article class="panel">
    <div class="line"><h3>${t('調查點')} ${i+1}</h3>${remove('spots',i)}</div>
    ${field(w,row,'label',t('調查選項'),40)}
    ${row.at?h`<div class="pair">${slider(w,row.at,0,'X · 0–1000',0,1000)}${slider(w,row.at,1,'Y · 0–600',0,600)}</div>`:btn('position',t('設定地圖座標'),'soft',i)}
    ${pick(w,row.check||{},'attr',t('檢定屬性'),attrs.map(k=>[k,attr(k)]),true,'check-'+i)}
    ${row.check?h`${field(w,row.check,'why',t('檢定理由'),120)}
      ${[['full',t('成功')],['cost',t('有代價')],['miss',t('未通過')]].map(([k,name])=>{
        const branch=row.check[k];
        return h`<details><summary>${name}</summary>
          ${field(w,branch,'text',t('結果'),800,3)}
          ${pick(w,branch,'clue',t('取得線索'),clues)}
          <div class="pair">${slider(w,branch,'hp',t('體力變化'),-5,5)}${slider(w,branch,'mind',t('心志變化'),-5,5)}</div>
        </details>`;
      })}`:
      h`${field(w,row,'text',t('結果'),800,3)}${pick(w,row,'clue',t('取得線索'),clues)}`}
  </article>`;
}
function branches(w,m,sc,key) {
  const end=key==='finale',list=sc[key]||[];
  return h`<section class="panel">
    <div class="line"><h3>${end?t('結局'):t('場景出口')}</h3>${add(list,key,t('新增'))}</div>
    ${list.map((x,i)=>h`<article class="stack event">
      ${field(w,x,'label',t('選項'),end?80:60)}
      ${pick(w,x,end?'ending':'to',t('目的地'),opts(end?m.endings:m.scenes))}
      ${checkboxes(w,x,'need',t('需要的線索'),m.clues)}
      ${remove(key,i)}
    </article>`)}
  </section>`;
}
function scenes(w,m) {
  const sc=m.scenes[w.cursor];
  return h`<div class="line">${title(t('場景'),m.scenes.length+'/20')}${add(m.scenes,'scenes',t('新增場景'))}</div>
    <div class="row">${m.scenes.map((s,i)=>btn('jump',String(i+1)+' · '+(s.name||t('尚未命名')),i===w.cursor?'primary':'',i))}</div>
    ${sc&&h`<section class="panel">
      <div class="line"><h3>${w.cursor===0?t('起點'):t('場景')+' '+(w.cursor+1)}</h3>${remove('scenes',w.cursor)}</div>
      ${field(w,sc,'name',t('場景名稱'),40)}
      ${field(w,sc,'read',t('公開場景描述'),1500,3)}
      ${field(w,sc,'gm',t('主持筆記'),1500,3)}
      ${checkboxes(w,sc,'npcs',t('在場人物'),m.npcs)}
      ${add(sc.spots,'spots',t('新增調查點'))}
    </section>
    <div class="cards">${sc.spots.map((item,i)=>spot(w,m,item,i))}</div>
    <div class="split">${branches(w,m,sc,'exits')}${branches(w,m,sc,'finale')}</div>`}`;
}
export function render(w) {
  w.fields=[];
  const m=w.doc;
  if (!m) return set(w.view,shelf(w.source));
  const tabs=[['info',t('概覽')],...Object.entries(buttons).map(([k,f])=>[k,f()])];
  set(w.view,h`<div class="row editorNav">${tabs.map(([k,name])=>btn('section',name,w.tab===k?'primary':'',k))}</div>
    ${w.tab==='info'?overview(w,m):w.tab==='scenes'?scenes(w,m):collection(w,m,w.tab)}
    <div class="row"><small>${t('全年齡')} · ${t('存入書庫後會隨已開啟的雲端存檔備份')}</small>
      ${btn('saveModule',t('存入書庫'),'primary')}${btn('exportDoc',t('匯出模組'))}</div>`);
}

function refresh(w,top=false) {
  render(w);
  if (top) w.scroll();
}
function addItem(w,key) {
  const m=w.doc;
  const sc=m.scenes[w.cursor];
  const parent=Object.hasOwn(buttons,key)?m:sc;
  const items=parent[key]||=[];
  if (!Object.hasOwn(limits,key)||items.length>=limits[key]) return;
  const fresh={
    scenes:()=>scene(),
    npcs:()=>({id:'n'+uid(),name:'',role:'',secret:''}),
    clues:()=>({id:'c'+uid(),name:'',text:''}),
    endings:()=>({id:'e'+uid(),name:'',kind:'normal',text:''}),
    spots:()=>({id:'p'+uid(),at:[500,300],label:'',text:''}),
    exits:()=>({to:'',label:'',need:[]}),
    finale:()=>({ending:'',label:'',need:[]})
  };
  items.push(fresh[key]());
  if (key==='scenes') w.cursor=items.length-1;
  w.dirty=true;
  refresh(w,key==='scenes');
  const fields=[...w.view.querySelectorAll('input[name],textarea[name]')];
  fields.find(el=>w.fields[Number(el.name.slice(3))]?.obj===items.at(-1))?.focus();
}
function deleteItem(w,value) {
  const [key,id]=value.split('-');
  const m=w.doc,sc=m.scenes[w.cursor];
  const list=(Object.hasOwn(buttons,key)?m:sc)[key];
  const index=Number(id),item=list[index];
  if (!item) return;
  w.confirmAction(t('移除'),t('只會修改編輯中的副本，並一併清除這個項目的連線。'),()=>{
    list.splice(index,1);
    w.dirty=true;
    if (key==='scenes') {
      w.cursor=Math.max(0,w.cursor-1);
      if (m.map) m.map=m.map.filter(x=>x!==item.id);
    }
    for(const s of m.scenes){
      if (key==='npcs') s.npcs=s.npcs.filter(x=>x!==item.id);
      if (key==='scenes') {
        s.exits=s.exits.filter(x=>x.to!==item.id);
        if (s.lose) s.lose=s.lose.filter(x=>x!==item.id);
      }
      if (key==='endings'&&s.finale) s.finale=s.finale.filter(x=>x.ending!==item.id);
      if (key==='clues') {
        for(const r of [...s.exits,...s.finale||[]]) r.need=(r.need||[]).filter(x=>x!==item.id);
        for(const p of s.spots) {
          for (const outcome of [p,p.check?.full,p.check?.cost,p.check?.miss])
            if (outcome?.clue===item.id) delete outcome.clue;
        }
      }
    }
    w.closeModal();
    refresh(w);
  },t('移除'));
}

export function input(w,el) {
  if (!/^ed-\d+$/.test(el.name)) return;
  const f=w.fields[Number(el.name.slice(3))];
  if (!f) return;
  const {obj,key,mode,value}=f;
  w.dirty=true;
  if (mode==='str') obj[key]=el.value;
  if (mode==='int') obj[key]=el.value===''?NaN:Number(el.value);
  if (mode==='pick') {
    if (el.value) obj[key]=el.value;
    else delete obj[key];
  }
  if (mode==='ref') {
    const refs=new Set(obj[key]||[]);
    if (el.checked) refs.add(value); else refs.delete(value);
    obj[key]=Array.from(refs);
  }
}
function reviewText(w,text) {
  w.guard();
  const doc=parseStory(text);
  w.confirmAction(doc.title,t('已檢查內容與連線。將在編輯器開啟副本，尚未儲存。請先確認作者、授權與年齡分級。'),()=>edit(w,doc,true),t('開啟副本'));
}
function pasteDialog(w,readError=false) {
  w.guard();
  w.dialog('paste',t('貼上文字匯入'),h`
    ${readError&&h`<p class="error" role="alert">${t('裝置讀不到這個檔案，可改用文字匯入。')}</p>`}
    <p>${t('餘溫模組 JSON、Twine JSON 和靜態 Twee 段落，最多 192 KiB。')}</p>
    ${label(t('模組文字'),h`<textarea name="pasted" rows="8" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>`)}
    <div class="row">${btn('close',t('取消'))}${btn('checkText',t('檢查內容'),'primary')}</div>`);
}
export async function change(w,el) {
  if (el.id==='file') {
    const file=el.files[0];
    if (!file) return;
    let text;
    try {
      if (file.size>maxFile) throw fault('FILE');
      // Some mobile webviews allow choosing a local file while offline,
      // then reject every Blob read. Keep validation local in both routes.
      try { text=await file.text(); } catch { return pasteDialog(w,true); }
    } finally { el.value=''; }
    return reviewText(w,text);
  }
  if (!/^ed-\d+$/.test(el.name)) return;
  const f=w.fields[Number(el.name.slice(3))];
  if (!f) return;
  if (f.mode.startsWith('check-')) {
    const p=w.doc.scenes[w.cursor].spots[Number(f.mode.split('-')[1])];
    if (!el.value) {
      if (p.check) w.confirmAction(t('移除檢定'),t('移除後將清除這個調查點的三種檢定結果。'),()=>{
        delete p.check;w.dirty=true;w.closeModal();refresh(w);
      },t('移除'));
      if (p.check) el.value=p.check.attr;
    } else {
      if (!p.check) p.check={full:{text:''},cost:{text:''},miss:{text:''}};
      p.check.attr=el.value;
      w.dirty=true;
      refresh(w);
    }
  } else input(w,el);
}
function exportPacket(doc) {
  const envelope={format:'warmth.table.module/1',module:doc};
  if(new TextEncoder().encode(JSON.stringify(envelope)).length>maxFile) throw fault('FILE');
  return envelope;
}
function exportModule(doc) {
  download(doc.title,exportPacket(doc),true);
}
async function save(w) {
  const record=inspect(w.doc);
  record.id='tbl-'+uid();
  const append=()=>{
    w.guard();
    const rows=read(MODS,true);
    if (rows.some(m=>m?.id===record.id)) throw fault('LOST');
    const data=JSON.stringify([record,...rows]);
    try {
      localStorage.setItem(MODS,data);
      if (localStorage.getItem(MODS)!==data) throw fault('LOST');
    } catch { throw fault('LOST'); }
  };
  if (navigator.locks?.request) await navigator.locks.request(MODS,append); else append();
  w.guard();
  stop(w);
  w.show(t('已存入書庫'));
}
export function action(w,key,id,el) {
  const i=Number(id);
  if (key==='pasteDoc'&&!w.doc) return pasteDialog(w);
  if (key==='checkText'&&!w.doc) return reviewText(w,el.closest('dialog').querySelector('textarea[name=pasted]').value);
  if (key==='selectText') {
    const field=el.closest('dialog').querySelector('textarea[readonly]');
    field.focus();field.select();
    return;
  }
  if (key==='write') {
    const doc=blank();
    doc.scenes.push(scene());
    return edit(w,doc,true);
  }
  if (key==='copy'||key==='download') {
    const original=w.source[i];
    const warning=t('這份模組包含故事真相、未公開線索與結局。請避免劇透並遵守授權條款。');
    if (key==='copy') return w.confirmAction(original.title,warning,()=>edit(w,clone(original),false));
    return w.dialog('confirm',original.title,h`<p class="reading">${warning}</p>
      <div class="row">${btn('close',t('取消'))}${btn('showText',t('顯示文字'),'soft',i)}${btn('yes',t('匯出'),'primary')}</div>`,
      {proceed:()=>{exportModule(original);w.closeModal();}});
  }
  if (key==='showText'&&!w.doc) {
    const text=JSON.stringify(exportPacket(w.source[i]));
    return w.dialog('showText',t('模組文字'),h`<p>${t('請全選後手動複製，劇本包含未公開內容。')}</p>
      ${label(t('模組文字'),h`<textarea readonly autocomplete="off" rows="8" spellcheck="false">${text}</textarea>`)}
      <div class="row">${btn('close',t('關閉'))}${btn('selectText',t('全選文字'),'primary')}</div>`);
  }
  if (key==='saveModule') return save(w);
  if (key==='exportDoc') return exportModule(inspect(w.doc));
  if (key==='add') return addItem(w,id);
  if (key==='remove') return deleteItem(w,id);
  if (key==='position') { w.doc.scenes[w.cursor].spots[i].at=[500,300];w.dirty=true;return refresh(w); }
  if (key==='jump') { w.cursor=i;w.tab='scenes';return refresh(w,true); }
  if (key==='section') { w.tab=id;return refresh(w,true); }
}
