// Only opt in on the hosting account, from a file the host actually opens.
// Keep private file metadata separate from the transport and its retries.
import {listPrograms,readProgram,programme} from './program-file.mjs';
import {fault,mayWrite} from './session.mjs';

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
