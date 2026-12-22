// Only plain title/caption text and local score IDs. Text may literally
// contain a URL or markup. Never interpret it or pass it to a remote player.
import {trackNames,lengthMs} from './music.mjs';
import {uuid} from '../shared/uuid.mjs';
const type='warmth.fm.program',suffix='.fm.json',base='/api/core/files';
const defaults=Object.freeze({title:48,parts:12,text:320});
const idPattern=/^[a-z0-9_-]{12,64}$/i;
const size=s=>Array.from(s).length;
const shape=(obj,names)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).length===names.length && names.every(k=>Object.hasOwn(obj,k));
const valid=(s,max)=>typeof s==='string' && size(s)<=max && !/[\u0000-\u0008\u000B-\u001F\u007F\uD800-\uDFFF]/u.test(s);
export function validPacket(file,limits=defaults){
  if(!shape(file,['type','version','title','parts'])||file.type!==type||file.version!==1||
      !valid(file.title,limits.title)||/[\n\t]/.test(file.title)||
      !Array.isArray(file.parts)||!file.parts.length||file.parts.length>limits.parts)return null;
  if(!file.parts.every(p=>shape(p,['text','score'])&&valid(p.text,limits.text)&&
      typeof p.score==='string'&&(!p.score||Object.hasOwn(trackNames,p.score))))return null;
  return {title:file.title,parts:file.parts.map(p=>({text:p.text,score:p.score}))};
}
export const packet=doc=>({type,version:1,title:doc.title,parts:doc.parts.map(({text,score})=>({text,score}))});
export const serialize=doc=>JSON.stringify(packet(doc),null,2);
export function filename(title){
  return Array.from(title.replace(/[\\/*?"<>:|\p{Cc}\u202a-\u202e\u2066-\u2069]/gu,' ').trim()||'未命名節目')
    .slice(0,44).join('')+suffix;
}
// Match the local AN player. Empty text is valid for instrumentals and
// unfinished drafts, but a playable programme cannot have empty segments.
export function programme(doc){
  if(!doc?.title.trim()||doc.parts.some(p=>!p.text.trim()&&!p.score))return null;
  let total=0;
  const chapters=doc.parts.map(({text,score},i)=>{
    const from=total;
    text=text.trim();
    total+=score?lengthMs:Math.max(3500,size(text)*230);
    return {i,from,to:total,text,score};
  });
  return {title:doc.title.trim(),chapters,total};
}
const srtTime=ms=>new Date(ms).toISOString().slice(11,23).replace('.',',');
// Subtitle viewers may interpret HTML, blank lines or ASS overrides. Keep
// captions in a single cue and neutralise commands in untrusted imports.
export function subtitles({chapters}){
  return chapters.filter(c=>c.text).map(({text,from,to},i)=>{
    const caption=text.split('\n').map(s=>s.trim()).filter(Boolean).join('\r\n')
      .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
      .replaceAll('{','｛').replaceAll('}','｝').replaceAll('\\','＼');
    return [String(i+1),srtTime(from)+' --> '+srtTime(to),caption].join('\r\n')+'\r\n\r\n';
  }).join('');
}
const usable=r=>r?.kind==='text'&&r.removed==null&&idPattern.test(r.id)&&
  typeof r.title==='string'&&r.title.toLowerCase().endsWith(suffix)&&r.size<=65536;

export async function listPrograms(W,cursor=0){
  const list=await W.api(base+'?q='+suffix+'&cursor='+cursor);
  return {items:list.items.filter(usable),next:list.next,cursor};
}
export async function readProgram(W,row){
  if(!usable(row))throw Error('invalid_program');
  const file=await W.api(base+'/'+row.id);
  if(!usable(file)||file.rev!==row.rev||file.title!==row.title||file.id!==row.id)throw Error('file_changed');
  let data;
  try{data=JSON.parse(file.body);}catch{}
  const doc=validPacket(data);
  if(!doc)throw Error('invalid_program');
  return doc;
}
// Reuse the same operation ID for retries of the same copy. A name conflict
// can never turn a create into an edit of somebody's existing file.
export function prepareCopy(doc){
  const body=packet(doc);
  if(!validPacket(body))throw Error('invalid_program');
  return {id:uuid(),op:'create',kind:'text',text:JSON.stringify(body,null,2)};
}
export async function saveCopy(W,copy,name){
  const title=name.trim().replace(/\.fm\.json$/i,'').trim();
  if(!title||title.length>100-suffix.length||/[\\/\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(title))throw Error('bad_filename');
  return W.api(base,{body:{...copy,title:title+suffix}});
}

// One private music-only file type for individual and group listening.
// No source file ID, captions, role settings, ballots or station metadata.
export function musicCopy(title,tracks){
  const fault=code=>Object.assign(new Error(code),{code});
  if(typeof title!=='string')throw fault('PLAYLIST_NAME');
  const name=title.trim().replace(/\.fm\.json$/i,'').trim();
  if(!name||name.length>48||/[\\/\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name))throw fault('PLAYLIST_NAME');
  if(!Array.isArray(tracks)||!tracks.length||tracks.length>9||
    !tracks.every(k=>typeof k==='string'&&Object.hasOwn(trackNames,k)))throw fault('CHANGED');
  return {name,copy:prepareCopy({title:name,parts:tracks.map(score=>({text:'',score}))})};
}
