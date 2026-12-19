import {fault} from '../table/session.mjs';
import {validSource,prepare,manuscripts,reserve,installCopy} from './library.mjs';

export function catalog(link,current) {
  const user=link.session()?.id || '';
  let connected=false,closed=false;
  const guard=()=>{
    if(closed||!current()||(link.session()?.id||'')!==user) throw fault('AUTH');
  };
  const wait=async request=>{
    guard();
    let timer;
    try{
      return await Promise.race([request(),new Promise((_,no)=>{timer=setTimeout(()=>no(fault('NET')),22000);})]);
    }finally{clearTimeout(timer);guard();}
  };
  const call=(name,args)=>{
    if(!connected||!user)throw fault('LOGIN');
    return wait(()=>link.rpc('table_'+name,args));
  };
  const match=(a,b)=>!!a&&!!b&&a.id===b.id&&a.sha===b.sha&&a.series===b.series&&a.revision===b.revision;
  const list=async ({q='',mine=false,cursor=null,series=null}={})=>{
    const page=await call('editions',{p_query:q,p_mine:mine,p_before:cursor,p_series:series});
    if(!Array.isArray(page?.items)||!page.items.every(validSource))throw fault('NET');
    return page;
  };
  return {
    guard,list,match,
    get connected(){return connected;},
    close(){closed=true;connected=false;},
    async connect(){
      guard();
      if(!user)throw fault('LOGIN');
      const ready=await wait(()=>link.ready(true));
      if(ready?.state!=='ok'||!ready.me?.id)throw fault(({signedOut:'LOGIN',notDeployed:'MISSING'})[ready?.state]||'NET');
      connected=true;
    },
    async perform(item,action,kind='',detail=''){
      if(!validSource(item)) throw fault('EDITION_CHANGED');
      const res=await call('edition_action',{p_id:item.id,p_sha:item.sha,p_action:action,p_kind:kind,p_detail:detail});
      if(!res||!(res.ok===true||res.withdrawn===true||typeof res.liked==='boolean'))throw fault('NET');
      return res;
    },
    async install(item,allowed){
      if(!validSource(item)||!allowed) throw fault('EDITION_CHANGED');
      const res=await call('install',{p_id:item.id,p_sha:item.sha,p_spoilers:true});
      return installCopy(item,res,()=>{guard();if(!allowed())throw fault('RETIRED');});
    },
    async submit(snapshot,allowed){
      guard();
      const {doc,rights,summary,previous,source}=snapshot;
      const body={p_story:doc,p_summary:summary,p_rights:rights,p_previous:previous?.id||null,p_agree:true};
      const nonce=await reserve(user,body,guard);
      guard();
      if(!allowed())throw fault('RETIRED');
      const latest=manuscripts().filter(m=>m.id===source.id);
      if(latest.length!==1||JSON.stringify(doc)!==JSON.stringify(prepare(latest[0])))throw fault('LOCAL_CHANGED');
      const reply=await call('publish',{...body,p_nonce:nonce});
      if(!/^[1-9]\d{0,18}$/.test(reply?.id)||!Number.isInteger(reply?.revision))throw fault('NET');
      return reply;
    }
  };
}
