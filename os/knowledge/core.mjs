import {privateModel} from '../shared/private-model.mjs';
import {fields,record,invalid,need,docID,hashOK,real,unpack,validate} from './document.mjs';
import {sources} from './sources.mjs';
import {query,rank,formatQuestion,references} from './search.mjs';

const checkRev=(v,empty=false)=>real(v,empty?0:1,2147483646);
const short=s=>s.slice(0,96);
const metadata=({id,rev,title,updated,size})=>({id,rev,title,updated,size});
const nextTurn=()=>new Promise(resolve=>setTimeout(resolve,0));

export function open(host){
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
  const model=privateModel(host,{
    scope:'knowledge',pick:picks,
    preview:({question,hits})=>({question,hits}),
    answer:({hits},text)=>({answer:text,used:references(text,hits.length)})
  });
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
      case 'review':return model.review({id:b.id,rev:b.rev,text:b.text,items:b.items,lang:b.lang},signal);
      case 'ask':return model.ask(b,signal);
      case 'discard':return model.discard(b.ticket);
      default:throw invalid();
    }
  }
  return Object.freeze({request});
}
