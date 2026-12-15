import {isQQEvent,qqBase,angelIntents} from './groups.mjs';
import {linkEnabled,linkKey,randomId} from './gateway.mjs';
import {connectQQ} from './foreground.mjs';

// The Edge clock checks in every minute. Hold one request for two ticks at most.
// A stale worker cannot commit over its successor. Only the encrypted vault knows
// the Tencent session and sequence used by RESUME after rotation or a disconnect.
export async function background(store,dispatch,env,ctx,topics){
  const {value:cfg}=await store.get('account');
  if(!linkEnabled(env,cfg)){
    console.info('qq-link inactive');
    return new Response(null,{status:204});
  }
  const key=await linkKey(cfg), owner=randomId(), start=Date.now();
  const until=Math.floor(start/60000)*60000+120000;
  const lease=await store.change(key,prev=>{
    if(prev?.until>start&&start-prev.seen<40000)return;
    return {...prev,owner,until,wake:start,seen:start,ready:false,error:null};
  });
  if(!lease)return new Response(null,{status:204});
  if(topics)ctx.waitUntil(topics(cfg).catch(()=>console.warn('qq-link topic-failed')));
  let intents=lease.retryIntentsAfter>start&&lease.intents?lease.intents:angelIntents;
  // RESUME retains the old intents. Re-identify on an upgrade, once.
  if(lease.intents!==intents){lease.sid=null;lease.seq=null}
  let canceled=false,disconnect,delay,release;
  function stop(){
    canceled=true;
    disconnect?.('stop');
    clearTimeout(delay);
    release?.();
  }
  async function current(){
    const {value:cur}=await store.get('account');
    return cur?.hook===cfg.hook&&linkEnabled(env,cur)?cur:null;
  }
  const save=async patch=>{
    const updated=await store.change(key,state=>{
      if(state?.owner!==owner)return;
      return {...state,...patch,seen:Date.now()};
    });
    if(!updated)stop();
    return updated;
  };
  async function listen(opened){
    const {token,ws}=opened;
    return new Promise(resolve=>{
      let heartbeat,ready=false,done=false,waiting=false;
      let resume=!!lease.sid&&Number.isSafeInteger(lease.seq),seq=resume?lease.seq:null;
      const hello=setTimeout(()=>end('timeout'),15000);
      const end=reason=>{
        if(done)return;
        done=true;
        clearInterval(heartbeat);clearTimeout(hello);
        try{ws.close(1000,'end')}catch{}
        if(!ready&&resume||reason==='invalid'){lease.sid=null;lease.seq=null}
        if(!ready&&!resume&&intents!==qqBase&&/^(invalid|closed-(4013|4014|4914|4915))$/.test(reason)){
          intents=intents===angelIntents?qqBase|(1<<26):qqBase;
          lease.retryIntentsAfter=Date.now()+6*3600000;
          lease.sid=null;lease.seq=null;
          console.warn('qq-link reduced-intents');
        }
        resolve(reason);
      };
      disconnect=end;
      ws.addEventListener('close',e=>end('closed-'+Number(e.code)));
      ws.addEventListener('error',()=>end('socket'));
      ws.addEventListener('message',async packet=>{
        if(done||canceled)return;
        try{
          const event=JSON.parse(typeof packet.data==='string'?packet.data:new TextDecoder().decode(packet.data));
          if(Number.isSafeInteger(event.s))seq=event.s;
          if(event.op===10&&!heartbeat){
            const credential='QQBot '+token;
            ws.send(JSON.stringify(resume?{op:6,d:{token:credential,session_id:lease.sid,seq}}:
              {op:2,d:{token:credential,intents,shard:[0,1]}}));
            heartbeat=setInterval(()=>{
              if(waiting)return end('heartbeat');
              waiting=true;
              try{ws.send(JSON.stringify({op:1,d:seq}))}catch{end('socket')}
            },Math.max(3000,Number(event.d.heartbeat_interval)||30000));
          }else if(event.op===11){
            waiting=false;
            lease.ack=Date.now();
            console.info('qq-link heartbeat');
          }else if(event.op===7||event.op===9){
            end(event.op===9?'invalid':'reconnect');
          }else if(event.op===0&&(event.t==='READY'||event.t==='RESUMED')){
            ready=true;clearTimeout(hello);
            if(event.t==='READY')lease.sid=event.d?.session_id||null;
            lease.seq=seq;lease.lastReady=Date.now();
            console.info('qq-link '+event.t);
            console.info(intents===angelIntents?'qq-link panels-members':intents===qqBase?'qq-link panels-basic':'qq-link panels-buttons');
            await save({intents,retryIntentsAfter:lease.retryIntentsAfter||0,ready:true,sid:lease.sid,seq,lastReady:lease.lastReady,error:null});
          }else if((ready||resume)&&event.op===0&&isQQEvent(event.t)){
            const fresh=await current();
            if(!fresh||done||canceled||Date.now()>=until)return end('stop');
            // Replayed events use the same message ID and the same atomic deduplication as Webhook.
            const job=dispatch({event,cfg:fresh,store,env,ctx,callbacks:!!(intents&(1<<26))});
            ctx.waitUntil(job.then(accepted=>{
              if(accepted!=null)console.info('qq-link '+(event.t.startsWith('GROUP_')?'group-':'')+(accepted?'replied':'delivery-failed'));
            }).catch(()=>console.warn('qq-link dispatch-failed')));
            lease.seq=seq;
            await save({seq});
          }
        }catch{end('protocol')}
      });
      try{ws.accept()}catch{end('socket')}
    });
  }
  async function run(controller){
    let reason=null,attempt=0,checking=false;
    const expires=setTimeout(stop,Math.max(0,until-Date.now()));
    const keepalive=setInterval(async()=>{
      if(checking||canceled)return;
      checking=true;
      try{
        controller.enqueue(new Uint8Array([10]));
        if(!await current())return stop();
        await save({ack:lease.ack||null});
      }catch{stop()}finally{checking=false}
    },15000);
    try{
      controller.enqueue(new Uint8Array([10]));
      while(!canceled&&Date.now()<until-3000&&attempt<4){
        if(!await current())break;
        const opened=await connectQQ(cfg);
        if(canceled){try{opened.ws?.close(1000,'end')}catch{}break}
        reason=opened.ws?await listen(opened):'gateway';
        if(reason==='stop'){reason=null;break}
        console.info('qq-link '+reason);
        await save({ready:false,error:reason,sid:lease.sid||null,seq:lease.seq??null});
        attempt++;
        if(!canceled&&attempt<4)await new Promise(done=>{release=done;delay=setTimeout(done,1500*2**(attempt-1))});
      }
    }catch{reason='service';console.warn('qq-link service')}
    finally{
      clearInterval(keepalive);clearTimeout(expires);stop();
      try{await save({until:0,ready:false,error:reason,ack:lease.ack||null})}catch{}
      try{controller.close()}catch{}
    }
  }
  return new Response(new ReadableStream({
    start(controller){ctx.waitUntil(run(controller))},
    cancel:stop
  }),{headers:{'content-type':'application/octet-stream','cache-control':'no-store, no-transform'}});
}
