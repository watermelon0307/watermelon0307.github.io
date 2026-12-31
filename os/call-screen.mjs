// One display source per visible AI call. No recording, system sound,
// hidden sampling, automatic retries, localStorage or media upload route.
const stopTracks=stream=>stream?.getTracks().forEach(t=>{t.onended=t.onmute=null;t.stop();});
function draw(video,canvas,edge=1024) {
  const w=video.videoWidth,h=video.videoHeight;
  if(video.readyState<2||!w||!h)throw Error("frame");
  const scale=Math.min(1,edge/Math.max(w,h));
  canvas.width=Math.max(1,Math.round(w*scale));
  canvas.height=Math.max(1,Math.round(h*scale));
  canvas.getContext("2d",{alpha:false}).drawImage(video,0,0,canvas.width,canvas.height);
}
function picture(canvas,limit=450000) {
  let current=canvas;
  for(let pass=0;pass<6;pass++) {
    const url=current.toDataURL("image/jpeg",.79-pass*.06);
    if(!url.startsWith("data:image/jpeg;base64,"))return;
    const data=url.slice(url.indexOf(",")+1);
    if(data.length<=limit)return {data};
    if(Math.max(current.width,current.height)<=320)return;
    const scaled=document.createElement("canvas");
    scaled.width=Math.max(1,Math.round(current.width*.74));scaled.height=Math.max(1,Math.round(current.height*.74));
    scaled.getContext("2d").drawImage(current,0,0,scaled.width,scaled.height);
    current=scaled;
  }
}

export function displayPicker({api,target,night,done}) {
  const {id,charId}=api.state;
  const node=document.createElement("dialog");
  node.className="wcp wcp-screen"+(night?" night":"");
  node.setAttribute("aria-labelledby","wcp-share-heading");
  node.innerHTML='<div class="wcp-grip"></div><div class="wcp-title"><div><h2 id="wcp-share-heading">分享畫面</h2>'+
    '<small>SCREEN SHARE</small></div><button type="button" data-share="cancel" aria-label="取消分享">×</button></div>'+
    '<div class="wcp-body"><div class="wcp-block"><div class="wcp-stack"><b id="wcp-share-target"></b>'+
    '<small>只分享畫面，不含裝置音訊。請先遮住個人資料、通知和驗證碼。影像保留依模型服務設定。</small></div></div>'+
    '<div class="wcp-surface"><canvas hidden aria-label="即將分享的畫面"></canvas><p>預覽後再決定是否送出</p></div>'+
    '<button type="button" data-share="pick" class="wcp-action">選擇分頁或視窗</button>'+
    '<div class="wcp-consent" hidden><div class="wcp-block"><label class="wcp-stack">想問什麼？'+
    '<input type="text" data-share="question" autocomplete="off" maxlength="400" placeholder="這個畫面裡有什麼？"></label>'+
    '<label class="wcp-row"><span>每次提問時更新</span><input type="checkbox" data-share="repeat"></label></div>'+
    '<p class="wcp-note" id="wcp-share-note"></p>'+
    '<button type="button" class="wcp-do" data-share="send">分享這張並提問</button></div>'+
    '<p class="wcp-note" role="status"></p></div>';
  const get=q=>node.querySelector(q);
  const pick=get('[data-share="pick"]'),send=get('[data-share="send"]'),repeat=get('[data-share="repeat"]');
  const status=get('[role="status"]'),canvas=get("canvas"),consent=get(".wcp-consent");
  const video=document.createElement("video");
  video.playsInline=true;video.autoplay=true;video.muted=true;
  get("#wcp-share-target").textContent="傳送至 "+target.label;
  repeat.closest("label").hidden=target.single;
  const signal=new AbortController();
  let stream,track,timer,closed=false,approved=false,first=true,once=false;
  const valid=()=>!closed&&!document.hidden&&api.state.id===id&&api.state.charId===charId&&
    !api.viewHidden&&api.viewNode?.isConnected&&window.YWIdn?.isCurrent?.()!==false&&target.valid();
  function release() {
    stopTracks(stream);track=stream=null;
    video.pause();video.srcObject=null;
  }
  function hide() {
    if(node.open)node.close();
    node.remove();
  }
  function stop() {
    if(closed)return;
    closed=true;clearTimeout(timer);signal.abort();
    release();hide();canvas.width=canvas.height=0;
    handle.onstop?.();handle.onstop=null;
  }
  const handle={id,valid,stop,repeat:false,take(limit) {
    if(!approved||!valid())return;
    if(!once&&(!track||!track.enabled||track.muted||track.readyState!=="live"))return;
    if(!first) {
      if(once)return;
      draw(video,canvas);
    }
    first=false;
    const image=picture(canvas,limit);
    canvas.width=canvas.height=0;
    if(once)stop();
    return image;
  }};
  function mode() {
    send.textContent=repeat.checked?"開啟分享並提問":"分享這張並提問";
    get("#wcp-share-note").textContent=repeat.checked
      ?"先送出預覽圖。之後每次說話或打字提問時，才會取一張新畫面。縮小或離開通話就停止分享。"
      :"只送出預覽中的這一張，確認後即停止擷取。";
  }
  function refresh() {
    draw(video,canvas);
    canvas.hidden=false;consent.hidden=false;
    get(".wcp-surface p").hidden=true;
    pick.textContent="更新預覽";mode();
  }
  async function select() {
    if(!valid())return stop();
    status.textContent="";
    if(track) {
      try{refresh();}catch{stop();}
      return;
    }
    pick.disabled=true;
    try {
      const settings={video:{width:{ideal:1280},frameRate:{ideal:2,max:5}},audio:false,
        selfBrowserSurface:"exclude",surfaceSwitching:"exclude",systemAudio:"exclude",monitorTypeSurfaces:"exclude"};
      const controller=window.CaptureController?new CaptureController():null;
      if(controller?.setFocusBehavior) {
        try{controller.setFocusBehavior("no-focus-change");settings.controller=controller;}catch{}
      }
      const chosen=await navigator.mediaDevices.getDisplayMedia(settings);
      if(!valid()){stopTracks(chosen);stop();return;}
      stream=chosen;
      for(const extra of stream.getAudioTracks())extra.stop();
      track=stream.getVideoTracks()[0];
      if(!track||track.readyState!=="live"||track.getSettings?.().displaySurface==="monitor") {
        release();status.textContent="請選擇單一視窗或分頁。";return;
      }
      track.onended=track.onmute=stop;
      timer=setTimeout(stop,45000);
      video.srcObject=stream;
      await video.play();
      if(!valid())return stop();
      refresh();
    } catch(e) {
      clearTimeout(timer);release();
      status.textContent=e.name==="NotAllowedError"?"沒有分享畫面。":"此裝置目前無法預覽，請重新選擇。";
    } finally {pick.disabled=false;}
  }
  function confirm() {
    if(!valid()||!track||track.muted||track.readyState!=="live"||canvas.hidden||approved)return stop();
    approved=true;
    handle.repeat=repeat.checked&&!target.single;
    once=!handle.repeat;
    if(once)release();
    const question=get('[data-share="question"]').value.trim()||"這個畫面裡有什麼？";
    if(!api.shareScreen(handle,question)) {
      stop();done(false);return;
    }
    hide();clearTimeout(timer);
    if(once) {
      // A slow context lookup can't keep a preview in memory indefinitely.
      if(!closed)timer=setTimeout(stop,15000);
    }
    done(true);
  }
  for(const name of ["yw:call-end","yw:owner-leaving","yw:call-visibility","visibilitychange"])
    document.addEventListener(name,()=>{if(name==="yw:call-end"||name==="yw:owner-leaving"||!valid())stop();},{signal:signal.signal});
  window.addEventListener("pagehide",stop,{signal:signal.signal});
  get('[data-share="cancel"]').onclick=stop;
  pick.onclick=select;repeat.onchange=mode;send.onclick=confirm;
  node.addEventListener("cancel",e=>{e.preventDefault();stop();});
  node.addEventListener("close",()=>{if(!approved)stop();});
  document.body.append(node);node.showModal();
  return ()=>{if(!approved)stop();};
}
