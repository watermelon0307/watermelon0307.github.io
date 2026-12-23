"use strict";
/* 一對一通話。畫面開著、本人按了才開始；先收齊連線資料，再送一次 SDP。
   收到邀請、翻舊訊息、重新連線，都不會要求麥克風或相機。不錄音、不轉文字。
   可以縮小回去聊天；離開這個聊天室、切到別的畫面、換帳號或關掉網頁就掛斷。 */
window.WarmthFriendCall = function ({L,S,root,title,fail,toast,setPanel,onIncoming,touch}) {
  const load=()=>import('./social/kit.mjs');
  const signal=(id,p_action='get',p_sdp)=>L.rpc('call',{p_id:id,p_action,p_sdp});
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const kind=video=>video?'視訊通話':'語音通話';
  const long=ms=>{const s=Math.floor(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
  const over=new Map();   // 這次打開頁面之後結束的：編號 → 講了多久（沒接通是 0）
  let live=null, asked=null;
  const find=id=>S.chat?.msgs.find(m=>m.meta?.activity===id);
  const redo=id=>{const m=find(id);if (m) touch(m);};
  function done(id,ms=0) {
    if (over.has(id)) return;
    over.set(id,ms);window.WarmthLinkExt?.emit('call-end',id);redo(id);
  }
  /** 收齊連線資料。最後那聲「收完了」在有些網路要等好幾秒；拿到夠用的、又安靜了一下，就先走 */
  const gather=(pc,outside)=>new Promise(ok=>{
    let quiet;const end=setTimeout(go,7000);
    function go() {clearTimeout(quiet);clearTimeout(end);pc.onicecandidate=null;ok();}
    pc.onicecandidate=e=>{
      if (!e.candidate) return go();
      clearTimeout(quiet);quiet=setTimeout(go,!outside?600:/ typ (srflx|relay)/.test(e.candidate.candidate)?1000:3500);
    };
  });

  /** 撥出與來電共用的一張。foot(l,stage) 回傳按鈕；l.only() 是要不要隱藏位址，l.open 是還開著 */
  async function ask(video,say,foot,onClose) {
    const {h,avatar,name,switchRow}=await load(), stage=window.WarmthLinkExt.sheets();
    let only=false;
    const l=stage.sheet({title:kind(video),onClose:()=>{l.open=false;if (asked===l) asked=null;onClose?.();},body:()=>[
      h('div.lc-who',{key:'who'},avatar(S.chat?.info?.peer,84),h('b',name(title())),h('p',{role:'status'},say())),
      h('div.so-list.flat',{key:'way'},switchRow({key:'relay',title:'隱藏網路位址',sub:'僅經由中繼連線',on:only,onchange:on=>{only=on;l.redraw();}})),
      h('p.so-note',{key:'note'},'直接連線時，對方可能得知你的網路位址。通話不會錄下來。')
    ]});
    l.el.querySelector('[role=switch]')?.setAttribute('data-voice-relay','');
    l.open=true;l.only=()=>only;asked=l;l.foot(foot(l,stage));
    return l;
  }

  async function create(video,say) {
    if (L.protectedMode()) return toast('保護模式下無法直接影音通話');
    if (live) return live.size(false);
    const C=S.chat, args={p_room:C.id,p_type:video?'videocall':'voicecall',p_client_id:L.clientId()};
    setPanel('');
    const {btn}=await load();
    if (C!==S.chat || asked) return;
    await ask(video,()=>say||'',(l,stage)=>[btn('取消',()=>l.close()),btn('撥出',stage.run(async()=>{
      const only=l.only();
      if (only && !(await L.voiceRoute(null))?.ready) return toast('中繼無法使用，這次沒有撥出');
      if (S.chat!==C || !l.open || L.protectedMode() || L.hidden()) return;
      const m=await L.rpc('create_activity',args);
      if (S.chat!==C || !l.open) return signal(m.meta.activity,'end').catch(()=>{});
      l.close();onIncoming([m],false);
      connect(C,m.meta.activity,video,null,only).catch(fail);
    }),{kind:'main',icon:video?'video':'phone'})]);
  }

  /** 點通話卡，或正在這個聊天室時有人打來（auto：只跳出這一張，不碰麥克風） */
  async function view(id,auto) {
    if (L.protectedMode()) return auto?undefined:toast('保護模式下無法直接影音通話');
    if (live) return live.id===id?live.size(false):auto?undefined:toast('正在通話中');
    const C=S.chat;
    let d=await signal(id);
    if (C!==S.chat || asked) return;
    if (d.state==='ended') { done(id);return auto?undefined:create(find(id)?.meta.type==='videocall','這通已經結束，可以再撥一次'); }
    if (d.state==='playing') return auto?undefined:toast('這通電話已在其他裝置接通');
    if (d.host) {
      if (await window.WarmthLinkExt.sheets().confirm({title:'等待對方接聽',text:'這通電話是從另一個畫面撥出的。',ok:'掛斷',cancel:'返回',danger:true})) { await signal(id,'end');done(id); }
      return;
    }
    const {btn}=await load();
    let say='邀請你'+kind(d.video), busy=false;
    const look=async()=>{
      try {d=await signal(id);} catch {return;}
      if (!l.open) return;
      if (d.state==='ended') { l.close();done(id);toast('對方已取消'); }
      else if (d.state==='playing' && !busy) { l.close();toast('已在其他裝置接聽'); }
    };
    const l=await ask(d.video,()=>say,(l)=>[btn('拒絕',()=>{l.close();signal(id,'end').then(()=>done(id),fail);},{kind:'bad'}),btn('接聽',take,{kind:'main',icon:d.video?'video':'phone'})],()=>{clearInterval(timer);off?.();});
    const timer=setInterval(look,3000), off=L.listen(topic=>{if (topic==='activity'||topic==='sync') look();});
    /** 對方按下撥出之後，要一兩秒才收齊連線資料；先按了接聽就在這裡等，不用再按一次 */
    async function take() {
      if (busy) return;
      busy=true;say='連線中…';l.redraw();l.foot(btn('取消',()=>l.close(),{block:true}));
      for (let i=0;i<60 && l.open && !d.sdp;i++) { await wait(350);await look(); }
      if (!l.open) return;
      const only=l.only();l.close();
      if (!d.sdp) return toast('對方的連線還沒準備好，請再試一次');
      connect(C,id,d.video,d.sdp,only).catch(fail);
    }
  }

  async function connect(C,id,video,offer,only) {
    const {h,icon,avatar,name}=await load();
    if (live || C!==S.chat) return;
    const gate=new AbortController(), user=L.session()?.id, main=document.getElementById('lkmain'), peer=C.info?.peer;
    let pc,stream,timer,clock,off,limit,grace,lock,closed=false,busy=false,since=0,lost=false,front=true,admitted=!offer;
    const valid=()=>!closed && C===S.chat && user && user===L.session()?.id && !L.hidden() && !L.protectedMode();
    const say=h('p',{role:'status'}), small=h('b.so-num'), path=h('small',only?'僅使用中繼':'');
    const tell=text=>{say.textContent=small.textContent=text;};
    const far=document.createElement(video?'video':'audio'), near=video?document.createElement('video'):null;
    for (const v of [far,near]) if (v) { v.autoplay=true;v.setAttribute('playsinline','');v.className=v===far?'far':'near mirror'; }
    if (near) near.muted=true;
    const knob=(glyph,text,run,cls)=>h('button',{class:cls,onclick:run},icon(glyph),h('b',text));
    const flip=(b,glyph,off)=>{b.classList.toggle('off',off);b.setAttribute('aria-pressed',String(off));b.firstChild.replaceWith(icon(glyph));};
    const mic=knob('mic','麥克風',()=>{const t=stream?.getAudioTracks()[0];if (!t) return;t.enabled=!t.enabled;flip(mic,t.enabled?'mic':'mic-off',!t.enabled);});
    const cam=video && knob('video','鏡頭',()=>{const t=stream?.getVideoTracks()[0];if (!t) return;t.enabled=!t.enabled;near.classList.toggle('blank',!t.enabled);flip(cam,t.enabled?'video':'video-off',!t.enabled);});
    const turn=video && knob('switch-camera','翻轉',swap);
    if (turn) turn.hidden=true;
    const box=h('section.lc.so',{class:video&&'video',role:'dialog','aria-modal':'true','aria-label':kind(video)},far,near,
      h('button.lc-min',{'aria-label':'縮小通話',onclick:()=>size(true)},icon('chevron-down')),
      h('div.lc-top',avatar(peer,112),h('h2',{tabindex:'-1'},name(title())),say,path),
      h('div.lc-bar',mic,cam,turn,knob('phone-off','掛斷',()=>leave(),'bye')),
      h('button.lc-back',{'aria-label':'回到通話',onclick:()=>size(false)},!video && avatar(peer,40),small));
    function size(min) {
      box.classList.toggle('min',min);box.setAttribute('aria-modal',String(!min));
      if (main) main.inert=!min || !!window.WarmthLinkExt.over?.stage;
      if (!min) box.querySelector('h2').focus({preventScroll:true});
    }
    function stop(notify=true) {
      if (closed) return;
      closed=true;live=null;gate.abort();
      off?.();clearInterval(timer);clearInterval(clock);clearTimeout(limit);clearTimeout(grace);
      stream?.getTracks().forEach(t=>t.stop());
      pc?.close();
      far.srcObject=null;if (near) near.srcObject=null;
      lock?.then?.(x=>x?.release?.()).catch(()=>{});
      for (const e of events) document.removeEventListener(e,check);
      window.removeEventListener('pagehide',leave);window.removeEventListener('storage',check);
      if (main) main.inert=!!window.WarmthLinkExt.over?.stage;
      box.remove();done(id,since?Date.now()-since:0);
      if (notify && admitted && user===L.session()?.id) signal(id,'end').catch(()=>{});
    }
    function leave(text) {
      if (closed) return;
      const was=since?'・'+long(Date.now()-since):'';
      stop();toast(typeof text==='string'?text:'通話結束'+was);
    }
    function check() {if (!closed && !valid()) leave();}
    const events=['wos:covered','wos:hidden','visibilitychange'];
    for (const e of events) document.addEventListener(e,check);
    window.addEventListener('storage',check);window.addEventListener('pagehide',leave);
    live={id,size,leave,get small(){return box.classList.contains('min');}};
    root.append(box);size(false);tell('準備中…');
    limit=setTimeout(()=>leave(offer?'無法接通，請換個網路再試':'對方沒有接聽'),120000);
    const tick=()=>{if (!lost) tell(long(Date.now()-since));};
    async function sync() {
      if (closed || busy) return;
      if (!valid()) return leave();
      busy=true;
      try {
        const r=await signal(id);
        if (closed) return;
        if (r.state==='ended') {const was=since;stop(false);return toast(was?'通話結束・'+long(Date.now()-was):offer?'對方已掛斷':'對方沒有接聽');}
        if (!offer && r.sdp && !pc.remoteDescription) await pc.setRemoteDescription({type:'answer',sdp:r.sdp});
      } catch(e) {
        // 接通之後聲音是兩台裝置直接傳的，查不到狀態不影響；還沒接通才結束
        if (!closed && !since) {stop();fail(e);}
      } finally {busy=false;}
    }
    /** 前後鏡頭對調：手機多半不能同時開兩個，先放掉舊的 */
    async function swap() {
      const old=stream?.getVideoTracks()[0], sender=pc?.getSenders().find(s=>s.track?.kind==='video');
      if (!old || !sender || turn.disabled) return;
      turn.disabled=true;const on=old.enabled;old.onended=null;old.stop();
      const open=side=>navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:side?'user':'environment'}}});
      try {
        const next=(await open(!front).then(s=>{front=!front;return s;},()=>open(front))).getVideoTracks()[0];
        if (closed) return next.stop();
        next.enabled=on;next.onended=old.onended=()=>leave();
        stream.removeTrack(old);stream.addTrack(next);await sender.replaceTrack(next);
        near.srcObject=stream;near.classList.toggle('mirror',front);
      } catch {leave('鏡頭無法使用，通話結束');} finally {turn.disabled=false;}
    }
    try {
      const [privacy,net]=await Promise.all([L.rpc('privacy',{}),import('./shared/voice-route.mjs')]);
      if (closed) return;
      if (!valid() || privacy?.protected!==false) return leave('通話授權已失效');
      let route=await net.reserve(L,'direct',id,null,only,gate.signal);
      if (!valid()) return check();
      tell(video?'請允許使用相機與麥克風':'請允許使用麥克風');
      stream=await navigator.mediaDevices.getUserMedia({audio:true,video});
      if (closed) {stream.getTracks().forEach(t=>t.stop());return;}
      if (!valid()) return leave();
      if (video) {
        near.srcObject=stream;
        navigator.mediaDevices.enumerateDevices().then(all=>{turn.hidden=all.filter(x=>x.kind==='videoinput').length<2;},()=>{});
      }
      tell('連線中…');
      pc=net.peer(route,only);
      const outside=route.settings.iceServers?.length>0;
      route=null;
      pc.ontrack=e=>{far.srcObject=e.streams[0];};
      pc.onconnectionstatechange=()=>{
        if (closed) return;
        const state=pc.connectionState;
        if (state==='connected') {
          clearTimeout(limit);clearTimeout(grace);lost=false;
          if (!since) {
            since=live.since=Date.now();redo(id);box.classList.add('on');say.removeAttribute('role');clock=setInterval(tick,1000);
            lock=navigator.wakeLock?.request('screen').catch(()=>null);
          }
          tick();
          net.selectedPath(pc).then(value=>{if (valid() && value==='relay') path.textContent='經中繼連線';});
        }
        // 換基地台、訊號弱常常會自己接回來，等一下再放棄
        if (state==='disconnected' && since) {lost=true;tell('重新連線中…');clearTimeout(grace);grace=setTimeout(()=>leave('連線中斷，通話結束'),9000);}
        if (state==='failed') leave(since?'連線中斷，通話結束':'無法接通，請換個網路再試');
      };
      for (const track of stream.getTracks()) {
        track.onended=()=>{if (!closed) leave();};
        pc.addTrack(track,stream);
      }
      if (offer) await pc.setRemoteDescription({type:'offer',sdp:offer});
      const ready=gather(pc,outside);
      await pc.setLocalDescription(offer ? await pc.createAnswer() : await pc.createOffer());
      await ready;
      if (closed) return;
      if (!valid()) return leave();
      const {sdp}=net.localDescription(pc,only);
      await signal(id,offer?'answer':'offer',sdp);
      admitted=true;
      if (closed) {
        if (user===L.session()?.id) signal(id,'end').catch(()=>{});
        return;
      }
      if (!since) tell(offer?'連線中…':'等待對方接聽…');
      off=L.listen(topic=>{if (['activity','sync','room','list'].includes(topic)) sync();});
      timer=setInterval(sync,5000);
      sync();
    } catch(e) {
      if (closed) return;
      stop(!['LINK_FORBIDDEN','LINK_ROUTE_DENIED'].includes(e.code));
      const what=video?'相機或麥克風':'麥克風';
      toast(e.code==='NO_PATH'||e.code?.startsWith?.('LINK_')?e.message:e.name==='NotAllowedError'?'沒有'+what+'權限，請到瀏覽器設定開啟':e.name==='NotFoundError'?'找不到'+what:'無法接通，請換個網路再試');
    }
  }
  return {create,view,
    /** 卡片上那一行字，和它還接不接得起來。真的狀態一律點了再問伺服器 */
    note(m,mine) {
      const id=m.meta?.activity, ms=over.get(id);
      if (live?.id===id && live.since) return ['通話中',true];
      if (ms===undefined && Date.now()-new Date(m.at).getTime()<120000) return [mine?'等待接聽':'點一下接聽',true];
      return [ms?'通話 '+long(ms):'已結束',false];
    },
    /** 按返回：通話鋪滿畫面時先縮小，不會不小心掛斷 */
    back() {if (!live || live.small) return false;live.size(true);return true;},
    get full() {return !!live && !live.small;}, leave() {live?.leave();}};
};
