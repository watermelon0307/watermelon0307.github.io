import {sample,arrange,packet,question,identify,direct,seconds} from './rill.mjs';
import {set} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import * as v from './rill-views.mjs';
import {fault} from './session.mjs';

export function mailbox({W,s,$,get,dialog,verify,commit,warn,message}){
  let live,preview,again=0,serial=0;
  const fresh=m=>s.active()&&get()===m;
  const studio=m=>m?.type==='rill-desk';
  const panel=()=>$('#main .tide-tv');
  const liveFlag=()=>s.active()&&!s.error&&!get();
  function fail(e){if(s.active())warn(message(e));}
  function stop(){
    serial++;again++;
    get()?.controller?.abort();
    live?.close();preview?.close();
  }
  function covered(m){
    m?.controller?.abort();
    preview?.close();
    live?.suspend();
  }
  function reveal(){
    if(liveFlag()&&live?.element===panel())live?.wake();
  }
  function follow(show,frame,force=false){
    const node=panel();
    if(!force&&node&&node===live?.element)return;
    const seq=++serial;
    live?.unmount();
    if(!node||!frame?.signals?.length)return;
    const plan=frame.signals.at(-1),isLive=show.phase==='live';
    // Allow an ended frame to remain a still until the viewer plays it.
    const clock=isLive?()=> (s.time()-Date.parse(plan.at))/1000:()=>seconds;
    import('./rill-player.mjs').then(({player})=>{
      if(seq!==serial||!s.active()||node!==panel())return;
      live??=player({active:liveFlag,warning:warn});
      live.play(node,plan,isLive?'現場':'回看',clock);
    }).catch(e=>{if(seq===serial)fail(e);});
  }
  function dialogFor(type,body,data){
    const {show,plan,counts,route,controller}=data;
    dialog(type,'潮汐信箱',body,{show,plan,counts,route,controller});
  }
  async function rehearsal(d,keep=false){
    const n=++again;
    preview?.unmount();
    if(!keep){
      dialogFor('rill-desk',v.desk(d.plan,d.show,d.counts),d);
    }
    const m=get(),node=$('#sheet .tide-tv');
    const {player}=await import('./rill-player.mjs');
    if(n!==again||!fresh(m)||!node)return;
    preview??=player({active:()=>s.active()&&studio(get()),warning:warn});
    preview.play(node,m.plan,'彩排');
  }
  async function options(d,key){
    const [k,v0]=key.split('.'),i=Number(v0);
    if(!['move','sky','score','line'].includes(k)||!Number.isInteger(i))throw fault('STALE');
    const focus=$('#sheet [data-act="rill-change"][data-id="'+k+'.'+i+'"]'),top=$('#sheet').scrollTop;
    if(k==='line'){
      d.plan=arrange(d.plan,i);
      const body=v.desk(d.plan,d.show,d.counts);
      const div=document.createElement('div');
      set(div,body);$('#sheet .tide-desk').replaceWith(div.firstElementChild);
      $('#sheet select').focus({preventScroll:true});
      $('#sheet').scrollTop=top;
    }else{
      d.plan={...d.plan,[k]:i,ai:false};
      focus?.closest('fieldset')?.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===focus)));
    }
    await rehearsal(get(),true);
  }
  function check(d){
    if(!d.show||!fresh(d)||d.show.id!==s.info?.id||d.show.rev!==s.info?.rev||
       !s.info?.work.mine||!s.info.enrolled||s.info.phase!=='live')throw fault('STALE');
    const n=question(d.plan.line);
    if(n>=0&&!s.info.totals.requests[n])throw fault('LINK_FESTIVAL_REQUEST');
  }
  // A model request is never part of an RPC retry. Cancellation, lost
  // visibility, a route change or a new frame makes late output unusable.
  async function assist(d){
    const signal=d.controller.signal,prior=d.plan;
    try{
      await verify(d);
      check(d);
      if(JSON.stringify(d.counts)!==JSON.stringify(s.info.totals.requests))throw fault('LINK_FESTIVAL_REQUEST');
      const plan=await direct(W,s.info,d.route,signal,()=>fresh(d));
      await verify(d);
      if(!fresh(d))return;
      if(JSON.stringify(d.counts)!==JSON.stringify(s.info.totals.requests))throw fault('LINK_FESTIVAL_REQUEST');
      d.plan=plan;
      check(d);
      await rehearsal({...d,counts:s.info.totals.requests,controller:null});
    }catch(e){
      if(signal.aborted||!fresh(d))return;
      try{await rehearsal({...d,plan:prior,counts:s.info?.totals?.requests||[],controller:null});}catch{}
      fail(e);
    }
  }
  async function action(cmd,id,frame){
    const d=get(),show=s.info;
    if(cmd==='rill-audio'||cmd==='rill-motion')return (d?preview:live)?.control(cmd);
    if(cmd==='rill-sample')return rehearsal({plan:sample(),show:null,counts:[]});
    if(cmd==='rill-play'&&frame?.signals?.[id]&&panel()){
      const node=panel(),seq=++serial;
      const {player}=await import('./rill-player.mjs');
      if(seq!==serial||!liveFlag()||panel()!==node)return;
      live??=player({active:liveFlag,warning:warn});
      live.play(node,frame.signals[id],'回看');return;
    }
    if(cmd==='rill-sync'&&frame?.signals&&show.phase==='live')return follow(show,frame,true);
    if(cmd==='rill-request'&&frame?.signals&&!show.work.mine&&show.enrolled&&show.phase==='live'){
      const i=Number(id);
      return commit('air',packet(show,s.tab,s.me,frame.requested===i?-1:i));
    }
    if(cmd==='rill-open'&&show?.work.mine&&show.enrolled&&show.phase==='live'&&show.totals.requests)
      return rehearsal({show,plan:sample(),counts:show.totals.requests});
    if(cmd==='rill-return'&&d?.type?.startsWith('rill-')){
      return rehearsal({...d,counts:s.info?.totals?.requests||d.counts,controller:null});
    }
    if(studio(d)){
      if(cmd==='rill-change')return options(d,id);
      if(cmd==='rill-test')return rehearsal(d,true);
      check(d);
      if(cmd==='rill-check')return dialogFor('rill-ready',v.proof(d.plan),d);
      if(cmd==='rill-ai'){
        const controller=new AbortController();
        d.controller=controller;
        const route=await identify(W,controller.signal);
        check(d);
        const counts=s.info.totals.requests;
        return dialogFor('rill-model',v.model(route,counts),{...d,route,counts,controller:null});
      }
    }
    if(cmd==='rill-direct'&&d?.type==='rill-model'){
      check(d);
      dialogFor('rill-busy',v.wait(),{...d,controller:new AbortController()});
      assist(get()).catch(fail);return;
    }
    if(cmd==='rill-cast'&&d?.type==='rill-ready'){
      await verify(d);check(d);
      return commit('air',packet(d.show,s.tab,s.me,d.plan));
    }
    throw fault('STALE');
  }
  return {stop,covered,reveal,follow,action};
}
