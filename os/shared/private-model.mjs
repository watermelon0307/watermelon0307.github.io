// A ticket is scoped to one client profile and feature. Only the data
// adapter may construct prompts. A ticket stores identifiers and fingerprints,
// not the excerpts, response, destination secret or game observations.
const error=code=>Object.assign(new Error(code),{code,status:409});
const allow=(yes,code)=>{if(!yes)throw error(code);};
const valid=r=>r&&['own','official'].includes(r.mode)&&typeof r.key==='string'&&/^[0-9a-f]{64}$/.test(r.key);
const withData=(value,run)=>value?.then?value.then(run):run(value);
const exact=b=>b&&b.op==='ask'&&b.confirm===true&&typeof b.ticket==='string'&&typeof b.proof==='string'&&
  Object.keys(b).length===4&&['ticket','proof','op','confirm'].every(k=>Object.prototype.hasOwnProperty.call(b,k));

export function privateModel(host,{scope,pick,preview,answer}){
  const permissions=new Map(),uses=[];
  let active=null;
  function check(signal,key){
    allow(host.current()===true,'profile_changed');
    allow(!signal?.aborted,'stopped');
    const route=host.route();
    allow(valid(route)&&(!key||key===route.key),key?'model_changed':'model_off');
    return route;
  }
  function reviewed(source,signal){
    return withData(pick(source,signal),item=>{
      const policy=host.policy?.();
      if(!policy)return item;
      return {...item,input:{...item.input,system:item.input.system+'\n'+policy}};
    });
  }
  const fingerprint=(ticket,key,input)=>host.hash(JSON.stringify([scope,ticket,key,input]));
  function review(args,signal){
    const {key}=check(signal);
    const source=structuredClone(args);
    return withData(reviewed(source,signal),item=>{
      const route=check(signal,key);
      const at=host.clock();
      for(const [id,t] of permissions)if(t.until<=at||t.at>at)permissions.delete(id);
      while(permissions.size>=8)permissions.delete(permissions.keys().next().value);
      const ticket=host.uuid(),until=at+120000,proof=fingerprint(ticket,key,item.input);
      permissions.set(ticket,{source,until,proof,key,at});
      return {...preview(item),ticket,proof,until,provider:route.provider,model:route.model,mode:route.mode};
    });
  }
  async function ask(command,signal){
    allow(exact(command),'approval_required');
    const {ticket,proof}=command,t=permissions.get(ticket);
    permissions.delete(ticket);
    const live=()=>t&&t.at<=host.clock()&&host.clock()<t.until;
    allow(live()&&t.proof===proof,'approval_ended');
    allow(!active,'model_busy');
    check(signal,t.key);
    const job=active=new AbortController();
    let timedOut=false;
    const stop=()=>job.abort();
    const timer=setTimeout(()=>{timedOut=true;stop();},90000);
    signal?.addEventListener('abort',stop,{once:true});
    let onAbort;
    const stopped=new Promise((_,reject)=>{
      onAbort=()=>reject(error('stopped'));
      job.signal.addEventListener('abort',onAbort,{once:true});
    });
    const verify=item=>{
      const route=check(job.signal,t.key);
      allow(fingerprint(ticket,t.key,item.input)===proof,'approval_ended');
      return route;
    };
    const run=async()=>{
      const first=reviewed(t.source,job.signal);
      const item=first?.then?await first:first;
      const route=verify(item);
      // The deadline covers re-authorizing with the server, not just the
      // click. An answer may arrive later, after an authorized request.
      allow(live(),'approval_ended');
      const at=host.clock();
      while(uses.length&&uses[0]+600000<=at)uses.shift();
      allow(uses.length<12,'model_limit');uses.push(at);
      let result;
      try{result=await host.generate(item.input,route,job.signal);}
      catch{throw error('model_failed');}
      check(job.signal,t.key);
      const again=await reviewed(t.source,job.signal);
      verify(again);
      const text=typeof result==='string'?result.trim():'';
      allow(text&&text.length<=8000,'model_empty');
      return answer(again,text);
    };
    try{return await Promise.race([stopped,run()]);}
    catch(e){
      if(timedOut)throw error('model_timeout');
      if(job.signal.aborted)throw error('stopped');
      throw e;
    }finally{
      clearTimeout(timer);
      signal?.removeEventListener('abort',stop);
      job.signal.removeEventListener('abort',onAbort);
      if(active===job)active=null;
    }
  }
  const discard=ticket=>{permissions.delete(ticket);return {ok:true};};
  return Object.freeze({review,ask,discard});
}
