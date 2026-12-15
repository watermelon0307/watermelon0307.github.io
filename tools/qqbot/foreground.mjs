import {isQQEvent,angelIntents} from './groups.mjs';
import {access,json,linkEnabled} from './gateway.mjs';

export async function connectQQ(cfg){
  let token,ws;
  try{
    token=await access(cfg);
    const res=await fetch('https://api.sgroup.qq.com/gateway',{
      headers:{authorization:'QQBot '+token,'User-Agent':'WarmthQQBot/1.0'},redirect:'manual',signal:AbortSignal.timeout(8000)});
    if(!res.ok)return json({error:'QQ 暫未開放閘道連線，請確認機器人權限。HTTP '+res.status},502);
    const url=new URL((await res.json()).url);
    if(url.protocol!=='wss:'||url.username||url.password||url.port||!/(^|\.)qq\.com$/i.test(url.hostname))return json({error:'QQ 未提供可用的安全閘道。'},502);
    url.protocol='https:';
    // In Workers, aborting the upgrade request also closes an accepted socket.
    // The deadline belongs to the HTTP handshake only.
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),9000);
    let upgraded;
    try{upgraded=await fetch(url.href,{headers:{Upgrade:'websocket'},redirect:'manual',signal:ctrl.signal})}
    finally{clearTimeout(timer)}
    ws=upgraded.webSocket;
    if(!ws)return json({error:'無法建立 WebSocket 連線。HTTP '+upgraded.status},502);
    return {token,ws};
  }catch{return json({error:'暫時連不到 QQ 閘道。已儲存的憑證不受影響。'},502)}
}

// A user-started, short-lived gateway session. No QQ access token is sent to the browser.
export async function foreground(store,dispatch,env,ctx){
  const {value:cfg}=await store.get('account');
  if(!cfg)return json({error:'請先測試連線並綁定。'},409);
  if(linkEnabled(env,cfg))return json({error:'請先暫停雲端連線。'},409);
  const opened=await connectQQ(cfg);
  if(!opened.ws)return opened;
  const {token,ws}=opened;
  const encoder=new TextEncoder();
  let end;
  const stream=new ReadableStream({
    start(controller){
      let done=false,ready=false,heartbeat,seq=null;
      function status(text){
        if(!done)controller.enqueue(encoder.encode('data: '+JSON.stringify({text})+'\n\n'));
      }
      const hello=setTimeout(()=>end('QQ 登入逾時，請稍後再試。'),16000);
      const lifetime=setTimeout(()=>end('本次測試已滿 15 分鐘。可重新開啟連線。'),900000);
      const ticker=setInterval(()=>status(ready?'QQ 已登入，可用 /狀態 測試。':'等待 QQ 回應…'),12000);
      end=message=>{
        if(done)return;
        clearInterval(heartbeat);clearInterval(ticker);clearTimeout(hello);clearTimeout(lifetime);
        if(message)try{status(message)}catch{}
        done=true;
        try{ws.close(1000,'end')}catch{}
        try{controller.close()}catch{}
      };
      ws.addEventListener('close',e=>end('QQ 連線已結束。代碼 '+e.code));
      ws.addEventListener('error',()=>end('閘道連線中斷。'));
      ws.addEventListener('message',async packet=>{
        if(done)return;
        try{
          const event=JSON.parse(typeof packet.data==='string'?packet.data:new TextDecoder().decode(packet.data));
          if(typeof event.s==='number')seq=event.s;
          if(event.op===10&&!heartbeat){
            ws.send(JSON.stringify({op:2,d:{token:'QQBot '+token,intents:angelIntents,shard:[0,1]}}));
            heartbeat=setInterval(async()=>{
              try{
                const next=(await store.get('account')).value;
                if(next?.hook!==cfg.hook||linkEnabled(env,next))return end('綁定已變更。');
                if(!done)ws.send(JSON.stringify({op:1,d:seq}));
              }catch{end('閘道心跳中斷。')}
            },Math.max(3000,Number(event.d.heartbeat_interval)||30000));
          }else if(event.op===7||event.op===9)end('QQ 要求重新連線，請稍後再開啟。');
          else if(event.op===0&&event.t==='READY'){
            ready=true;clearTimeout(hello);
            status('QQ 已登入。保持此頁開啟，可用 /狀態 測試。');
          }else if(ready&&event.op===0&&isQQEvent(event.t)){
            const current=(await store.get('account')).value;
            if(!current||current.hook!==cfg.hook||linkEnabled(env,current))return end('綁定已變更。');
            if(done)return;
            if(event.t==='C2C_MESSAGE_CREATE')status('收到一則私聊，正在處理…');
            const accepted=await dispatch({event,cfg:current,store,env,ctx,callbacks:true});
            if(accepted!=null)status(accepted?'QQ 已接受回覆。':'QQ 尚未確認送達，請檢查機器人權限。');
          }
        }catch{end('本次閘道處理失敗，請稍後再試。')}
      });
      ws.accept();status('已連到 QQ 閘道，等待確認身分…');
    },
    cancel(){end?.()}
  });
  return new Response(stream,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no','X-Content-Type-Options':'nosniff'}});
}
