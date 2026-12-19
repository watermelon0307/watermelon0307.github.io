// The activated visual scene travels with home preferences. No original
// wallpaper, account info, project name, editor state or application data is
// copied into the scene. Changing a wallpaper takes precedence over a scene.
import {validateBoards,pick,FORMATS,uid} from './boards.mjs';
export const SETTING='warmth.home.scenes.v1';
const WALL='warmth.wallpaper';
const LIMIT=72000;
const fail=code=>{throw Object.assign(new Error(code),{code});};
function guard(test,code='CORRUPT') {if(!test)fail(code);}
function alive(){
  return globalThis.YWIdn?.isCurrent?.()!==false;
}
export async function fingerprint(raw) {
  guard(globalThis.crypto?.subtle,'SECURE');
  const bytes=new TextEncoder().encode(raw==null?'empty-wall':('user-wall:'+raw));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
export function read(raw) {
  if(!raw)return null;
  guard(typeof raw==='string'&&raw.length<=LIMIT);
  const data=JSON.parse(raw);
  guard(data?.version===1&&Object.keys(data).length===4&&
    typeof data.base==='string'&&/^[0-9a-f]{64}$/.test(data.base)&&
    typeof data.revision==='string'&&/^b[a-f0-9]{20}$/.test(data.revision));
  const boards=validateBoards(data.boards);
  guard(boards.length>0&&boards.length===new Set(boards.map(b=>b.format)).size);
  return data;
}
export function homeSelection(boards,preferred,auto) {
  validateBoards(boards);
  const chosen=boards.find(b=>b.id===preferred);
  guard(chosen,'ID');
  const list=[chosen];
  if(auto)for(const f of Object.keys(FORMATS)) {
    const b=pick(boards,f);
    if (f!==chosen.format&&b?.format===f)list.push(b);
  }
  return list;
}
export function snapshot(storage=localStorage) {
  guard(alive(),'RETIRED');
  try{return {scene:storage.getItem(SETTING),wall:storage.getItem(WALL)};}
  catch{fail('STORAGE');}
}
export async function publish(expected,boards,storage=localStorage) {
  guard(alive(),'RETIRED');
  let next=null;
  if(boards!==null){
    const selected=structuredClone(validateBoards(boards));
    // Layer IDs are scoped to the board. No private title is needed on Home.
    for(const b of selected)b.title=b.format;
    next=JSON.stringify({version:1,revision:uid(),base:await fingerprint(expected.wall),boards:selected});
    read(next);
    // Check the actual playback module while still in the editor. If an
    // interrupted download leaves playback missing, keep the old scene.
    await import('./desktop.mjs');
  }
  const write=()=>{
    const prior=snapshot(storage);
    guard(prior.wall===expected.wall&&prior.scene===expected.scene,'CONFLICT');
    try{
      if(next===null)storage.removeItem(SETTING);
      else storage.setItem(SETTING,next);
    }catch{fail('STORAGE');}
    guard(snapshot(storage).scene===next,'CONFLICT');
    globalThis.dispatchEvent?.(new Event('warmth:home-scene'));
    return next;
  };
  return globalThis.navigator?.locks?
    navigator.locks.request('warmth-home-scene',write):write();
}
