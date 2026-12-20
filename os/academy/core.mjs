import './questions.js';
import '../academy-index.js';
import {open as service} from './attempts.mjs';

const courses=globalThis.AcademyIndex,lib=globalThis.YWQuestions.library();
async function load(id,entry,signal) {
  // The path comes only from the release's own catalog. The client cannot
  // send its own bank, filters, score, explanations or requested file URL.
  const ctl=new AbortController();
  const cancel=()=>ctl.abort();
  const timer=setTimeout(cancel,15000);
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    if(signal?.aborted)throw Error('cancelled');
    const url=new URL('./'+id+'.json',import.meta.url);
    const response=await fetch(url,{cache:'no-cache',signal:ctl.signal,redirect:'error',credentials:'omit'});
    const data=await globalThis.YWQuestions.read(response,id,entry);
    const bank=lib.build(id,data);
    if(signal?.aborted||bank.q.length!==entry.q)throw Error('bank_changed');
    return {id:bank.id,digest:entry.digest,chs:bank.chs};
  }catch{
    throw Object.assign(new Error(signal?.aborted?'cancelled':'bank_changed'),{status:409});
  }finally{
    clearTimeout(timer);signal?.removeEventListener('abort',cancel);
  }
}
export const open=host=>service({...host,courses,load});
