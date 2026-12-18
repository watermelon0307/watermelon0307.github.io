// Files are inert. Never run macros, scripts, external resources, CSS, or
// effects supplied by a story. Preserve a copy of the original on disk.
// Only values allowed by the existing WARMTH book format leave the editor.
import {t} from './strings.mjs';
import {uuid} from './session.mjs';
export const maxFile=192*1024;
export const ratings=['全年齡','普遍級','G','General','All ages'];
const mistake=(message,path='')=>{throw Object.assign(new Error([path,message].filter(Boolean).join(' · ')),{code:'STORY_INVALID'});};
const object=value=>!!value && typeof value==='object' && !Array.isArray(value);
function list(value,max,path) {
  if (value===undefined) return [];
  if (!Array.isArray(value)||value.length>max) mistake(t('項目格式有誤或數量超出上限'),path);
  return value;
}
function text(value,max,path,needed=false) {
  if (value===undefined&&!needed) return;
  if (typeof value!=='string' || value.length>max || needed&&!value.trim() || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))
    mistake(t('請檢查文字與長度')+' ≤ '+max,path);
}
function ids(rows,path) {
  const seen=new Set();
  for (const item of rows) {
    if (!object(item)||typeof item.id!=='string'||!/^[\w.-]{1,30}$/.test(item.id)||seen.has(item.id))
      mistake(t('識別碼缺少、重複或格式錯誤'),path);
    seen.add(item.id);
  }
  return seen;
}
function ref(id,pool,path) {
  if (!pool.has(id)) mistake(t('找不到連結的項目'),path);
}
function number(value,min,max,path) {
  if (!Number.isInteger(value) || value<min || value>max) mistake(t('數字超出範圍'),path);
}
export function inspect(m,MO=window.TRPGModules) {
  if (!object(m) || !ratings.includes(m.rating??'全年齡')) mistake(t('請選擇全年齡模組。'));
  text(m.title,60,'title',true);
  for(const [k,n] of Object.entries({author:60,license:200,hook:1500,blurb:600,truth:3000,pcHint:300,translator:60})) text(m[k],n,k);
  const scenes=list(m.scenes,20,'scenes'), ends=list(m.endings,8,'endings');
  const clues=list(m.clues,40,'clues'), npcs=list(m.npcs,16,'npcs');
  const sceneIds=ids(scenes,'scenes'),endIds=ids(ends,'endings'),clueIds=ids(clues,'clues'),npcIds=ids(npcs,'npcs');
  if (!scenes.length||!ends.length) mistake(t('至少需要一幕與一個結局。'));
  for(const n of npcs){
    text(n.name,30,n.id,true);
    for (const [k,max] of Object.entries({role:60,look:300,voice:120,secret:500})) text(n[k],max,n.id+'.'+k);
  }
  for(const c of [...clues,...ends]){
    text(c.name,30,c.id,true); text(c.text,clues.includes(c)?500:1500,c.id,true);
  }
  const targets=new Map();
  for(const s of scenes){
    text(s.name,40,s.id,true);text(s.read,1500,s.id+'.read');text(s.gm,1500,s.id+'.gm');
    for(const id of list(s.npcs,8,s.name)) ref(id,npcIds,s.name);
    for(const id of list(s.lose,8,s.name)) {
      ref(id,sceneIds,s.name);
      if (id===s.id||id===scenes[0].id||scenes.find(p=>p.id===id)?.finale?.length)
        mistake(t('無法封閉起點、當前場景或結局場景。'),s.name);
    }
    const spots=list(s.spots,8,s.name);
    ids(spots,s.name);
    for(const p of spots) {
      text(p.label,40,s.name,true);text(p.text,800,p.label,!p.check);
      if (p.clue!=null) ref(p.clue,clueIds,p.label);
      if (p.at!=null) {
        if (!Array.isArray(p.at)||p.at.length!==2) mistake(t('座標有誤'),p.label);
        number(p.at[0],0,1000,p.label);number(p.at[1],0,600,p.label);
      }
      if (p.check!=null) {
        if (!['body','wit','heart','grace'].includes(p.check.attr)) mistake(t('請選擇檢定屬性'),p.label);
        text(p.check.why,120,p.label);
        for(const key of ['full','cost','miss']) {
          const row=p.check[key];
          if (!object(row)) mistake(t('請填寫三種檢定結果'),p.label);
          text(row.text,800,p.label);
          if (row.clue!=null) ref(row.clue,clueIds,p.label);
          for (const k of ['hp','mind']) if (row[k]!=null) number(row[k],-5,5,p.label);
        }
      }
    }
    const exits=list(s.exits,6,s.name), finale=list(s.finale,6,s.name);
    if (!exits.length&&!finale.length) mistake(t('場景缺少出口或結局'),s.name);
    for (const [routes,field,pool] of [[exits,'to',sceneIds],[finale,'ending',endIds]]) {
      for(const x of routes) {
        if (!object(x)) mistake(t('連線格式錯誤'),s.name);
        text(x.label,field==='to'?60:80,s.name,true);ref(x[field],pool,s.name);
        for(const id of list(x.need,6,s.name)) ref(id,clueIds,s.name);
      }
    }
    targets.set(s.id,exits.map(e=>e.to));
  }
  const reached=new Set([scenes[0].id]);
  for(const id of reached) for(const to of targets.get(id)) reached.add(to);
  const canEnd=new Set(scenes.filter(s=>s.finale?.length).map(s=>s.id));
  for (let n=0;n<scenes.length;n++) for (const [id,to] of targets) if (to.some(x=>canEnd.has(x))) canEnd.add(id);
  if (!canEnd.has(scenes[0].id)) mistake(t('從起點無法抵達結局。'));
  for (const s of scenes) {
    if (!reached.has(s.id)) mistake(t('從起點無法抵達這一幕。'),s.name);
    if (!canEnd.has(s.id)) mistake(t('這一幕沒有路線通往結局。'),s.name);
  }
  const r=MO.clean(m,'custom');
  if (!r.ok||r.issues.length) mistake(r.issues.join(' · '));
  if (new TextEncoder().encode(JSON.stringify(r.mod)).length>maxFile) mistake(t('故事檔案超過 192 KiB。'));
  return r.mod;
}

// Twine JSON passages, or plain-text Twee sections. Support static links
// only. A terminal passage becomes a hidden ending, revealed by its link.
function fromPassages(data) {
  const all=list(data.passages,28,'passages');
  const names=new Map();
  if (!all.length) mistake(t('沒有可以匯入的段落。'));
  const nodes=all.map((p,i)=>{
    if (!object(p)||typeof p.text!=='string'||typeof p.name!=='string'||!p.name.trim()||names.has(p.name.trim())) mistake(t('找不到段落名稱或名稱重複。'));
    const name=p.name.trim();
    if (/(?:<<|>>|\([a-z-]+\s*:|<\s*(?:script|iframe|style)\b)/i.test(p.text)||
      /^(?:StoryScript|StoryStylesheet)$/i.test(name)||/script|stylesheet/i.test(String(p.tags??'')))
      mistake(t('僅支援靜態段落，請先移除腳本或巨集。'),name);
    const links=[];
    const text=p.text.replace(/\[\[([^\[\]\n]+)\]\]/g,(_,body)=>{
      const parts=body.split(/(->|<-|\|)/);
      if (parts.length>3) mistake(t('連線格式錯誤'),name);
      let [label,op,to=label]=parts;
      if (op==='<-') [label,to]=[to,label];
      links.push({label:label.trim(),to:to.trim()});
      return '';
    }).trim();
    if (text.includes('[[')||text.includes(']]')) mistake(t('連線格式錯誤'),name);
    if (!links.length && Array.isArray(p.links)) for(const row of p.links) links.push({label:row?.name||row?.link,to:row?.link});
    const node={id:'p'+i,name,text,links,pid:String(p.pid??i+1)};
    names.set(name,node);return node;
  });
  const first=data.startnode!=null?nodes.find(p=>p.pid===String(data.startnode)):
    data.start?names.get(data.start):nodes[0];
  if (!first?.links.length) mistake(t('請指定一個有出口的起點。'));
  const m=blank();
  m.title=data.name||first.name;m.author=data.author||'';m.license=data.license||'';
  for(const p of [first,...nodes.filter(p=>p!==first)]) {
    if (!p.links.length) {
      m.endings.push({id:p.id,name:p.name,text:p.text});continue;
    }
    const sc={id:p.id,name:p.name,read:p.text,npcs:[],spots:[],exits:[],finale:[]};
    for(const link of p.links) {
      const dest=names.get(link.to);
      if (!dest) mistake(t('找不到連結的項目'),p.name);
      if (dest.links.length) sc.exits.push({label:link.label,to:dest.id});
      else sc.finale.push({label:link.label,ending:dest.id});
    }
    m.scenes.push(sc);
  }
  return m;
}
export function blank() {
  return {id:'table-'+uuid().slice(0,24),title:'',rating:'全年齡',author:'',license:'',scenes:[],clues:[],npcs:[],endings:[]};
}
export function parseStory(raw,MO=window.TRPGModules) {
  if (typeof raw!=='string' || new TextEncoder().encode(raw).length>maxFile) mistake(t('故事檔案超過 192 KiB。'));
  raw=raw.replace(/^\uFEFF/,'').trim();
  let m;
  if (raw.startsWith('::')) {
    const passages=[];
    const doc={passages};
    for(const part of raw.split(/^::[ \t]*/m).slice(1)) {
      const [line,...rest]=part.split(/\r?\n/);
      const name=line.trim(),text=rest.join('\n').trim();
      if (name==='StoryTitle') doc.name=text;
      else if (name==='StoryData') {
        let data;
        try { data=JSON.parse(text); } catch { mistake(t('無法解析 JSON。')); }
        if (data?.start) doc.start=data.start;
      } else passages.push({name,text});
    }
    m=fromPassages(doc);
  } else {
    let source;
    try { source=JSON.parse(raw); } catch { mistake(t('無法解析 JSON。')); }
    m=source?.passages?fromPassages(source):source?.format==='warmth.table.module/1'?source.module:source;
  }
  return inspect(m,MO);
}
