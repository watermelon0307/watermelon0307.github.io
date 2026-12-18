import {fields,record,invalid,need,docID,hashOK,real,unpack,validate} from './document.mjs';
import {sources} from './sources.mjs';
import {query,rank,formatQuestion,references} from './search.mjs';

const checkRev=(v,empty=false)=>real(v,empty?0:1,2147483646);
const routeOK=r=>r&&['own','official'].includes(r.mode)&&hashOK(r.key);
const expired=()=>invalid('approval_ended',409);
const short=s=>s.slice(0,96);
const metadata=({id,rev,title,updated,size})=>({id,rev,title,updated,size});
const nextTurn=()=>new Promise(resolve=>setTimeout(resolve,0));

export function open(host){
  const permits=new Map(),uses=[];
  let active=null;
  function guard(signal){
    need(host.current()===true,'profile_changed',409);
    need(!signal?.aborted,'stopped',409);
  }
  function load(id,rev){
    guard();
    need(docID(id)&&(rev===undefined||checkRev(rev)));
    const row=host.files.read(id);
    need(row.kind==='knowledge','missing_project',404);
    need(rev===undefined||row.rev===rev,'file_changed',409);
    return {...metadata(row),doc:unpack(row.body)};
  }
  function view(id){
    const book=load(id),refs=sources(host);
    const heads=book.doc.cards.map(c=>{
      const entry=refs.read(c);
      return entry.state==='ok'?{id:c.id,state:'ok',title:entry.title,preview:short(entry.body)}:{id:c.id,state:entry.state};
    });
    guard();
    return {...book,heads};
  }
  function save({id,rev,title,doc}){
    guard();
    need(docID(id)&&checkRev(rev,true));
    need(host.writable(),'not_writable',409);
    const parsed=validate(doc);
    const previous=rev?load(id):null;
    const earlier=new Map(previous?.doc.cards.map(c=>[c.id,c])||[]);
    // Existing broken references must not prevent removing a different
    // card. New or updated references must match this exact source again.
    const refs=sources(host);
    for(const c of parsed.cards){
      if(c.kind==='card')continue;
      const old=earlier.get(c.id);
      if(old?.kind===c.kind&&old.ref===c.ref&&old.digest===c.digest)continue;
      need(refs.read(c).state==='ok','source_changed',409);
    }
    guard();
    host.files.commitKnowledge({id,rev,title,text:JSON.stringify(parsed)});
    return view(id);
  }
  function read({id,rev,card}){
    const book=load(id,rev);
    const target=book.doc.cards.find(c=>c.id===card);
    need(target,'missing_source',404);
    return sources(host).read(target);
  }
  function match(book,card,q,refs){
    const entry=refs.read(card);
    if(entry.state!=='ok')return null;
    const hit=rank({...entry,tags:card.tags},q);
    if(!hit)return null;
    const {snippet,start,points}=hit,id=card.id,title=entry.title;
    const key=host.hash(JSON.stringify([book.id,book.rev,q.raw,id,start,title,snippet]));
    return {id,title,points,start,snippet,key,kind:card.kind};
  }
  async function search({id,rev,text},signal){
    guard(signal);
    need(checkRev(rev));
    const q=query(text),book=load(id,rev),matches=[];
    const refs=sources(host);
    let unavailable=0,stamp=performance.now();
    for(const card of book.doc.cards){
      const entry=refs.read(card);
      if(entry.state!=='ok'){unavailable++;continue;}
      const m=match(book,card,q,{read:()=>entry});
      if(m)matches.push(m);
      if(performance.now()-stamp>10){
        await (host.pause||nextTurn)();
        guard(signal);
        stamp=performance.now();
      }
    }
    guard(signal);
    load(id,rev);
    const latest=sources(host);
    for(const m of matches)need(latest.read(book.doc.cards.find(c=>c.id===m.id)).state==='ok','source_changed',409);
    matches.sort((a,b)=>b.points-a.points||a.id.localeCompare(b.id));
    return {id,rev,text:q.raw,items:matches,unavailable};
  }
  function picks(args){
    const {id,rev,text,items,lang}=args;
    need(checkRev(rev)&&Array.isArray(items)&&items.length>=1&&items.length<=4);
    const q=query(text),book=load(id,rev),seen=new Set(),refs=sources(host);
    const hits=items.map(item=>{
      need(fields(item,['id','key'])&&docID(item.id)&&hashOK(item.key)&&!seen.has(item.id));
      seen.add(item.id);
      const card=book.doc.cards.find(c=>c.id===item.id);
      const hit=card&&match(book,card,q,refs);
      need(hit&&hit.key===item.key&&hit.snippet.trim(),'source_changed',409);
      return hit;
    });
    const input=formatQuestion(q.raw,hits,lang);
    return {hits,input,question:q.raw};
  }
  function review({id,rev,text,items,lang}){
    guard();
    const args={id,rev,text,items,lang},route=host.route();
    need(routeOK(route),'model_off',409);
    const {hits,question,input}=picks(args);
    const now=host.clock();
    for(const [key,t] of permits)if(t.until<=now)permits.delete(key);
    while(permits.size>=8)permits.delete(permits.keys().next().value);
    const ticket=host.uuid(),until=now+120000;
    const proof=host.hash(JSON.stringify([ticket,route.key,input]));
    // No excerpts, prompts or answers are written to storage. The approval
    // exists for two minutes in the current profile and does not queue work.
    permits.set(ticket,{args:structuredClone(args),until,proof,key:route.key,at:now});
    return {ticket,proof,until,question,hits,provider:route.provider,model:route.model,mode:route.mode};
  }
  async function ask(command,signal){
    guard(signal);
    need(fields(command,['op','ticket','proof','confirm'])&&command.op==='ask'&&command.confirm===true,'approval_required',409);
    const {ticket,proof}=command,t=permits.get(ticket);
    permits.delete(ticket);
    const at=host.clock();
    if(!t||t.at>at||at>=t.until||t.proof!==proof)throw expired();
    need(!active,'model_busy',409);
    const check=()=>{
      guard(signal);
      const route=host.route();
      need(routeOK(route)&&route.key===t.key,'model_changed',409);
      const {input,hits}=picks(t.args);
      if(host.hash(JSON.stringify([ticket,route.key,input]))!==proof)throw expired();
      return {input,hits,route};
    };
    const {input,route}=check();
    while(uses.length&&uses[0]+600000<=at)uses.shift();
    need(uses.length<12,'model_limit',409);
    uses.push(at);
    const job=active=new AbortController();
    let timeout=false;
    const stop=()=>job.abort();
    const timer=setTimeout(()=>{timeout=true;stop();},90000);
    signal?.addEventListener('abort',stop,{once:true});
    try{
      // Stream through the shared model gateway. Hold output until the
      // project, sources, requester and selected model are revalidated.
      const result=await host.generate(input,route,job.signal);
      need(!job.signal.aborted,timeout?'model_timeout':'stopped',409);
      const {hits}=check(),text=typeof result==='string'?result.trim():'';
      need(text&&text.length<=8000,'model_empty',409);
      return {answer:text,used:references(text,hits.length)};
    }catch(error){
      if(timeout)throw invalid('model_timeout',409);
      if(job.signal.aborted)throw invalid('stopped',409);
      if(['source_changed','model_changed','file_changed','profile_changed','model_empty','missing_file','missing_project'].includes(error.code||error.message))throw error;
      throw invalid('model_failed',409);
    }finally{
      clearTimeout(timer);
      signal?.removeEventListener('abort',stop);
      if(active===job)active=null;
    }
  }
  function request(b,signal){
    guard(signal);
    need(record(b));
    switch(b.op){
      case 'list':return host.files.catalog('knowledge',b.q,b.cursor);
      case 'view':return view(b.id);
      case 'save':return save(b);
      case 'sources':return sources(host).list(b);
      case 'inspect':return sources(host).preview(b);
      case 'read':return read(b);
      case 'search':return search(b,signal);
      case 'review':return review(b);
      case 'ask':return ask(b,signal);
      case 'discard':permits.delete(b.ticket);return {ok:true};
      default:throw invalid();
    }
  }
  return Object.freeze({request});
}
