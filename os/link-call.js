"use strict";
// Foreground, opt-in, direct calls only. Collect ICE before sending a single SDP.
// Never ask for device access on receipt, while browsing history or on reconnect.
window.WarmthFriendCall = function ({L,S,el,add,action,openSheet,closeSheet,fail,toast,setPanel,onIncoming}) {
  const warn='接通後將直接與好友傳送影音，雙方可能得知對方的網路位址。只和認識且信任的人通話。關閉面板或離開畫面會掛斷。';
  const signal=(id,p_action='get',p_sdp)=>L.rpc('call',{p_id:id,p_action,p_sdp});
  function create(video) {
    const C=S.chat;
    setPanel('');
    const args={p_room:C.id,p_type:video?'videocall':'voicecall',p_client_id:L.clientId()};
    openSheet(video?'視訊通話':'語音通話',[
      el('p.lk-p',{text:warn}),
      action('發送通話邀請',async b=>{
        if (b.disabled) return;
        b.disabled=true;
        try {
          const m=await L.rpc('create_activity',args);
          if (S.chat!==C || !b.isConnected) return;
          closeSheet();onIncoming([m],false);
          connect(C,m.meta.activity,video,null);
        } finally {b.disabled=false;}
      })
    ]);
  }
  async function view(id) {
    if (L.protectedMode()) return toast('保護模式下無法直接影音通話');
    const C=S.chat, data=await signal(id);
    if (C!==S.chat) return;
    if (data.state==='ended') return toast('通話已結束');
    if (data.state==='playing') return toast('通話已接通，不能重複加入');
    if (data.host || !data.sdp) return toast('等待連線，請稍後再試');
    openSheet(data.video?'視訊通話邀請':'語音通話邀請',[
      el('p.lk-p',{text:warn}),
      action('接聽',()=>{closeSheet();connect(C,id,data.video,data.sdp);}),
      action('拒絕',async()=>{await signal(id,'end');closeSheet();})
    ]);
  }
  async function connect(C,id,video,offer) {
    let pc,stream,timer,off,closed=false,busy=false,expires;
    const state=el('p.lk-p',{text:'等待裝置授權…'});
    const remote=el(video?'video':'audio',{autoplay:true,playsinline:true,controls:true});
    const local=el('video',{autoplay:true,muted:true,playsinline:true});
    local.muted=true;
    function stop(notify=true) {
      if (closed) return;
      closed=true;
      off?.();clearInterval(timer);clearTimeout(expires);
      stream?.getTracks().forEach(t=>t.stop());
      pc?.close();
      remote.srcObject=null;local.srcObject=null;
      for (const e of events) document.removeEventListener(e,leave);
      window.removeEventListener('pagehide',leave);
      if (notify) signal(id,'end').catch(()=>{});
    }
    const leave=()=>{stop();closeSheet();};
    const events=['wos:covered','wos:hidden','visibilitychange'];
    for (const e of events) document.addEventListener(e,leave);
    window.addEventListener('pagehide',leave);
    const mute=action('麥克風開關',()=>{
      const track=stream?.getAudioTracks()[0];
      if (!track) return;
      track.enabled=!track.enabled;
      mute.querySelector('b').textContent=track.enabled?'關閉麥克風':'開啟麥克風';
    });
    openSheet(video?'視訊通話':'語音通話',[
      state,el('div.lk-media',null,[remote,video?local:null]),mute,action('掛斷',leave)
    ],{onClose:()=>stop()});
    expires=setTimeout(()=>{if (!closed && pc?.connectionState!=='connected') {leave();toast('無法接通，請稍後再試');}},120000);
    async function sync() {
      if (closed || busy) return;
      if (C!==S.chat || L.hidden() || L.protectedMode()) return leave();
      busy=true;
      try {
        const r=await signal(id);
        if (closed) return;
        if (r.state==='ended') {stop(false);closeSheet();toast('通話已結束');return;}
        if (!offer && r.sdp && !pc.remoteDescription) await pc.setRemoteDescription({type:'answer',sdp:r.sdp});
      } catch(e) {
        if (!closed) {leave();fail(e);}
      } finally {busy=false;}
    }
    try {
      stream=await navigator.mediaDevices.getUserMedia({audio:true,video});
      if (closed) {stream.getTracks().forEach(t=>t.stop());return;}
      if (video) local.srcObject=stream;
      pc=new RTCPeerConnection({iceServers:window.top.YOWEN_AUTH_CONFIG?.friendIceServers||[]});
      pc.ontrack=e=>{remote.srcObject=e.streams[0];};
      pc.onconnectionstatechange=()=>{
        if (closed) return;
        if (pc.connectionState==='connected') state.textContent='已接通';
        if (['disconnected','failed'].includes(pc.connectionState)) {leave();toast('通話連線中斷');}
      };
      for (const track of stream.getTracks()) pc.addTrack(track,stream);
      if (offer) await pc.setRemoteDescription({type:'offer',sdp:offer});
      await pc.setLocalDescription(offer ? await pc.createAnswer() : await pc.createOffer());
      if (pc.iceGatheringState!=='complete') await new Promise(resolve=>{
        const timeout=setTimeout(resolve,7000);
        pc.onicegatheringstatechange=()=>{if (pc.iceGatheringState==='complete') {clearTimeout(timeout);resolve();}};
      });
      if (closed) return;
      if (!pc.localDescription.sdp.includes('a=candidate:')) {
        leave();toast('找不到可用的通話路徑，請確認網路或 TURN 中繼設定');return;
      }
      if (pc.connectionState!=='connected') state.textContent=offer?'連線中…':'等待對方接聽…';
      await signal(id,offer?'answer':'offer',pc.localDescription.sdp);
      if (closed) return;
      off=L.listen(topic=>{if (topic==='activity'||topic==='sync'||topic==='room'||topic==='list') sync();});
      timer=setInterval(sync,5000);
      sync();
    } catch(e) {
      if (!closed) {stop(e.code!=='LINK_FORBIDDEN');closeSheet();toast(e.code?.startsWith?.('LINK_')?e.message:'無法通話，請確認裝置權限與網路');}
    }
  }
  return {create,view};
};
