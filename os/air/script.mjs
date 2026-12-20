// Only opt in on the hosting account, from a file the host actually opens.
// Keep private file metadata separate from the transport and its retries.
import {listPrograms,readProgram,programme,prepareCopy,saveCopy} from './program-file.mjs';
import {fault,mayWrite} from './session.mjs';
import {deckAt,trackNames} from './music.mjs';

export function presenting(live,source=live){
  return !!(live?.host&&live.mix?.script===1&&source?.host&&source.mix?.script===1&&
    mayWrite(live,source)&&live.owner===live.me);
}
export async function choices(W,cursor=0){
  try{return await listPrograms(W,cursor);}
  catch{throw fault('SCRIPT_FILES');}
}
export async function selectFile(W,row){
  let entry;
  try{entry=await readProgram(W,row);}
  catch(e){throw fault(e.message==='invalid_program'?'SCRIPT_FORMAT':'CHANGED');}
  const show=programme(entry);
  if(!show)throw fault('SCRIPT_FORMAT');
  return show;
}
export function partForAir(chapter){
  if(!chapter)throw fault('CHANGED');
  // The live chat normalises control characters to spaces. The exact
  // transmitted caption must be visible in the confirmation dialog.
  const text=chapter.text.replace(/[\u0000-\u001f\u007f]+/g,' ').trim();
  if(/[\u202a-\u202e\u2066-\u2069]/.test(text)||!text&&!chapter.score)throw fault('SCRIPT_FORMAT');
  return {text,track:chapter.score};
}
export async function validatePart(W,proof,text,track){
  if(!proof)throw fault('CHANGED');
  const file=await selectFile(W,proof.row);
  const check=partForAir(file.chapters[proof.index]);
  if(check.text!==text||check.track!==track)throw fault('CHANGED');
}
export async function submitPart(W,s,d,current,prepared){
  if(!current()||!presenting(s.show,d.show))throw fault('LINK_AIR_HOST');
  const {row,index,text,track}=d;
  await validatePart(W,{row,index},text,track);
  if(!current()||!presenting(s.show,d.show))throw fault('CHANGED');
  // Install the proof only at the handoff. A heartbeat while reading the
  // file is not an acknowledgement and must not clear a pending review.
  prepared();
  return s.broadcast(text,track,d.show,d.mixIndex);
}

// A checked chapter contributes just its original score. Position, not ID,
// distinguishes repeats. Never forward captions or a file reference.
export function playlist(file,indices){
  if(!Array.isArray(indices)||!indices.length||indices.length>8)throw fault('PLAYLIST_SIZE');
  return indices.map((index,n)=>{
    if(!Number.isSafeInteger(index)||index<0||n&&index<=indices[n-1])throw fault('CHANGED');
    const track=file?.chapters[index]?.score;
    if(typeof track!=='string'||!Object.hasOwn(trackNames,track))throw fault('CHANGED');
    return track;
  });
}
const identical=(a,b)=>Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);
export async function validatePlaylist(W,proof,tracks){
  if(!proof)throw fault('CHANGED');
  const file=await selectFile(W,proof.row);
  if(!identical(playlist(file,proof.indices),tracks))throw fault('CHANGED');
}
export async function submitPlaylist(W,s,d,current,prepared){
  const valid=()=>current()&&presenting(s.show,d.show)&&s.show.mix.playlist===1&&d.show.mix.playlist===1;
  if(!valid())throw fault('LINK_AIR_HOST');
  const proof={row:d.row,indices:[...d.indices]},tracks=[...d.tracks];
  await validatePlaylist(W,proof,tracks);
  if(!valid())throw fault('CHANGED');
  prepared(proof);
  return s.addPlaylist(tracks,d.show,d.mixIndex);
}

// A private snapshot is portable between FM players. Keep only the checked
// music, not the room, presenter's identity, comments, request text or votes.
export const lineup=deck=>[...(deck.cue?[deck.cue.track]:[]),...deck.queue];
export function musicCopy(title,tracks){
  const name=title.trim().replace(/\.fm\.json$/i,'').trim();
  if(!name||name.length>48||/[\\/\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name))throw fault('PLAYLIST_NAME');
  if(!Array.isArray(tracks)||!tracks.length||tracks.length>9||
    !tracks.every(k=>typeof k==='string'&&Object.hasOwn(trackNames,k)))throw fault('CHANGED');
  return {name,copy:prepareCopy({title:name,parts:tracks.map(score=>({text:'',score}))})};
}
export async function keepMusic(W,s,d,title,current){
  const live=()=>current()&&s.show?.phase==='live'&&s.show.scope===d.show.scope&&
    s.show.me===d.show.me&&s.show.id===d.show.id;
  if(!live())throw fault('CHANGED');
  const review=musicCopy(title,d.tracks);
  // Retries of an identical payload use the same file ID.
  if(!d.saved||d.saved.copy.text!==review.copy.text)d.saved=review;
  const show=await s.call('state',{p_show:d.show.id});
  if(!live()||show.me!==d.show.me||show.id!==d.show.id||show.scope!==d.show.scope||
     show.phase!=='live'||!identical(lineup(deckAt(show,s.time())),d.tracks))throw fault('LINK_AIR_STALE');
  try{return await saveCopy(W,d.saved.copy,d.saved.name);}
  catch{throw fault('PLAYLIST_FILE');}
}
