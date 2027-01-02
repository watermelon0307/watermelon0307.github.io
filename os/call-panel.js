/* WARMTH 通話。通話與「聲音與通話」共用同一份設定，不在桌面啟動時載入。 */
(() => {
  "use strict";
  if (window.WarmthCallPanel) return;
  const R=()=>window.WarmthRhythm, V=()=>window.WarmthVoiceSense, L=()=>window.WarmthPolyglot;
  const get=()=>window.YWCall;
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const paths={
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    next:'<path d="m9 6 6 6-6 6"/>',back:'<path d="m15 6-6 6 6 6"/>',
    display:'<rect x="2" y="3" width="20" height="14" rx="3"/><path d="M8 21h8m-4-4v4m0-8V7m-3 3 3-3 3 3"/>',
    sound:'<path d="M11 4 5 9H2v6h3l6 5V4zM15 8a5.5 5.5 0 0 1 0 8M18 5a9.8 9.8 0 0 1 0 14"/>',
    mute:'<path d="M11 4 5 9H2v6h3l6 5V4zM16 9l6 6m0-6-6 6"/>',
    text:'<rect x="2" y="4" width="20" height="16" rx="4"/><path d="M10 10a2.5 2.5 0 1 0 0 4m7-4a2.5 2.5 0 1 0 0 4"/>',
    music:'<path d="M9 17V5l11-2v12M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.7"/><ellipse cx="17" cy="16" rx="3" ry="2.7"/>',
    sliders:'<path d="M3 6h4m5 0h9M3 12h10m5 0h3M3 18h3m5 0h10"/><circle cx="9" cy="6" r="2.2"/><circle cx="16" cy="12" r="2.2"/><circle cx="8" cy="18" r="2.2"/>',
    globe:'<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.5" ry="9.5"/><path d="M3 12h18"/>',
    wave:'<path d="M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-9v4"/>',
    pause:'<path d="M8 5v14M16 5v14"/>',
    play:'<path d="M6 3.8v16.4a1 1 0 0 0 1.6.9l13-8.2a1 1 0 0 0 0-1.8l-13-8.2A1 1 0 0 0 6 3.8z"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>',
    tick:'<path d="m5 12 4 4 10-10"/>',
    down:'<path d="m6 9 6 6 6-6"/>',
    book:'<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/>',
    reset:'<path d="M4.5 7.5A9 9 0 1 1 3 14M4 3v5h5"/>',
    star:'<path d="M11 4Q10 12 3 13q7 1 8 9 1-8 8-9-7-1-8-9zm8-2v5m-2.5-2.5h5"/>',
    mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v4"/>'
  };
  const icon=(k,size=22)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65">'+paths[k]+'</svg>';
  function label(node,text) { if(node && node.textContent!==text) node.textContent=text; }
  const states={
    preparing:"準備本機辨識", connecting:"正在連線", reconnecting:"正在重新連線", listening:"正在聆聽", hearing:"正在聆聽",
    waiting:"等你說完", caption:"正在顯示字幕", speaking:"正在說話", resuming:"接著說", interrupted:"已暫停",
    muted:"麥克風已關閉", feedback:"正在聆聽", leaving:"即將結束通話", thinking:"正在思考", retrieving:"正在查找"
  };
  const chip=(act,i,title)=>'<button type="button" data-wcp="'+act+'">'+icon(i,16)+'<span>'+title+'</span>'+icon("down",14)+'</button>';
  const dock=(act,i,title)=>'<button type="button" data-wcp="'+act+'" class="cbtn wp-'+act+'"><span class="c">'+icon(i)+'</span>'+title+'</button>';
  const crest='<svg class="wp-sign" viewBox="0 0 80 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M2 15 Q25 9 35 14 T76 12 M12 18Q27 19 37 14T68 8" opacity=".58"/><path d="M41 1Q40 10 34 11Q40 12 41 21Q42 12 48 11Q42 10 41 1" fill="currentColor" stroke="none"/><path d="M23 5v5m-2.5-2.5h5m31 6v5m-2.5-2.5h5"/></svg>';
  const orbit='<i class="wp-orbit" aria-hidden="true"><i></i><b></b><em></em></i>';
  let panel=null, focus=null, view=null;
  const field=s=>panel?.querySelector(s);
  const controls=new WeakMap();
  function add(parent,cls,html) {
    const node=document.createElement("div");
    node.className=cls;
    node.innerHTML=html;
    parent.append(node);return node;
  }
  function act(ev) {
    const b=ev.target.closest?.("[data-wcp]");
    if (!b || !ev.currentTarget.contains(b)) return;
    const api=get(), action=b.dataset.wcp;
    if (!api) return;
    if (action==="end-display")api.stopScreen();
    else if (action==="speaker") api.toggleSpeaker();
    else if (action==="captions") api.toggleCaptions();
    else if (action==="resume") api.continueListening();
    else if (action==="revise") api.reviseWaiting(b.dataset.action);
    else open(action,api.state.charId,true);
  }
  function language(p,d) {
    if (d?.reply_mode==="fixed") return L().name(d.reply_language);
    if (!p.follow || p.mode==="fixed") return L().name(p.target);
    if (p.mode!=="auto") return L().modes[p.mode]?.[0]||"自動跟隨";
    if(p.previewAudio&&d?.speech_active&&d.language_source==="acoustic-preview")
      return "初判 "+L().name(d.primary_language).replace(/^繁體中文.*/,"中文").replace(/（.*$/,"");
    return d?.primary_language&&d.language_source!=="setting" && d.language_score>0?
      "跟隨 "+L().name(d.reply_language).replace(/^繁體中文.*/,"中文"):"自動跟隨";
  }
  function paint(call,s) {
    if (!R()||!V()||!L()) return;
    const root=call.querySelector(":scope>.ctrls");
    const top=call.querySelector(":scope>.top");
    const active=!!call.querySelector(":scope>.subs");
    if (!top) return;
    let v=controls.get(call);
    if (!v) {
      call.addEventListener("click",act);
      v={};controls.set(call,v);
    }
    if (!v.header?.isConnected) {
      v.header=add(call,"wp-head",'<button type="button" aria-label="通話設定" data-wcp="call">'+icon("sliders")+'</button><div>'+crest+'<span>WARMTH</span></div>'+
        '<button type="button" data-wcp="end-display" hidden aria-label="停止分享螢幕">'+icon("display",16)+'停止分享</button>');
    }
    v.header.firstElementChild.hidden=!active;
    v.header.children[1].hidden=!!s.sharing;
    v.header.lastElementChild.hidden=!active||!s.sharing;
    if (!top.querySelector(".wp-orbit")) top.insertAdjacentHTML("beforeend",orbit);
    const h=top.querySelector("h2");
    if(h && !h.hasAttribute("data-wp-role")) h.dataset.wpRole="AI";
    if (!root || !active) {
      v.options?.remove();v.badge?.remove();
      v.dock?.forEach(el=>el.remove());v.root=null;
      if (view?.inCall&&(!s.id||view.charId!==s.charId)) close();
      return;
    }
    if (v.root!==root || !v.speaker?.isConnected) {
      v.root=root;
      v.dock?.forEach(el=>el.remove());
      root.insertAdjacentHTML("beforeend",dock("captions","text","字幕")+dock("music","music","唱歌")+dock("speaker","sound","揚聲器"));
      v.dock=Array.from(root.querySelectorAll(":scope>[data-wcp]"));
      [v.cc,v.music,v.speaker]=v.dock;
    }
    if (!v.options?.isConnected) {
      v.options=add(top,"wp-opts",chip("language","globe","自動跟隨")+chip("sense","wave","自然"));
      v.lang=v.options.querySelector("span"); v.mode=v.options.lastElementChild.querySelector("span");
    }
    if (!v.badge?.isConnected) {
      v.badge=add(top,"wp-status",'<i></i><span role="status"></span><button type="button" data-wcp="revise" hidden></button><button type="button" data-wcp="resume" hidden>'+icon("play",13)+'繼續</button>');
      v.state=v.badge.querySelector("span");v.resume=v.badge.lastElementChild;
      v.revise=v.resume.previousElementSibling;
    }
    if (v.speaker.getAttribute("aria-pressed")!==String(s.output)) {
      v.speaker.querySelector(".c").innerHTML=icon(s.output?"sound":"mute");
      v.speaker.setAttribute("aria-pressed",s.output);
    }
    v.cc.setAttribute("aria-pressed",s.captions);
    if(view?.tab==="music"&&view.inCall) syncSong();
    const take=get()?.music,paused=take?.paused&&!s.song;
    label(v.music.lastChild,paused?"已暫停":s.song?.st==="play"?"調音":"唱歌");
    const wait=s.paused||s.waiting&&s.phase==="idle"&&s.status!=="hearing";
    v.resume.hidden=!wait;
    v.resume.disabled=s.turnPending;
    v.revise.hidden=!wait||!s.revision;
    if (s.revision) {
      v.revise.disabled=s.turnPending;
      if(v.revise.dataset.action!==s.revision) v.revise.dataset.action=s.revision;
      label(v.revise,s.revision==="remove"?"移除末段":"還原末段");
    }
    const status=wait&&s.turnPending?"正在聆聽":s.paused?"等待指示":s.phase==="sing" ?
      (s.song?.needTap?"等待播放":s.song?.duck?"正在聆聽":s.song?.st==="play"?(s.song.mode==="hum"?"本機哼唱":"正在演唱"):"準備演唱") :
      s.fallback||states[s.status]||(s.micOn?"正在聆聽":"麥克風已關閉");
    label(v.state,status+(get().scribeMode==="active"?" · 付費辨識詞":""));
    const p=get().preferences || V().settings();
    label(v.lang,language(p,get().perception));
    label(v.mode,({fast:"快速",natural:"自然",patient:"耐心"})[p.sensitivity]);
  }
  function close() {
    if (!panel) return;
    const node=panel;
    stopSolo();
    clearInterval(view?.meter);
    for(const k of ["pack","turn","wide","sound"])view?.[k]?.ctrl?.abort();
    view?.languageBack?.(false);
    for(const k of ["study","picker","notes","take","diction"])view?.[k]?.();
    if (view?.watch) navigator.mediaDevices?.removeEventListener?.("devicechange",view.watch);
    panel=null;view=null;
    node.close?.();node.remove();
    if (focus?.isConnected) focus.focus({preventScroll:true});
    focus=null;
  }
  const tabs={call:"通話",sense:"聆聽",language:"語言",voice:"音色",music:"唱歌",preview:"預覽"};
  const titles={
    call:["通話設定","WARMTH VOICE"],sense:["智慧感知","VOICE SENSE"],
    language:["語言與聲音","LANGUAGE"],voice:["角色聲音","VOICE DNA"],
    music:["原創演唱","SINGING"],preview:["聆聽預覽","VOICE SENSE"]
  };
  const engineInfo={
    pack:"在裝置上自動辨識華語、粵語、日語、韓語和英語。文字與角色語音仍交由所選模型處理。未安裝時可用打字。",
    device:"只用瀏覽器已安裝的語言包辨識。一次聆聽一種語言，請在「語言與聲音」指定。沒有語言包時保留打字。對話文字與語音合成仍使用角色原本的服務。",
    scribe:"收音時連續傳送到 ElevenLabs Scribe v3 Live，依語意斷句，沿用角色的對話模型與音色。需個人金鑰，按用量計費。錄音保留依服務商設定。",
    hybrid:"沿用角色的辨識、對話與音色服務。實際收音與回覆速度視供應商而定。",
    webrtc:"開啟麥克風後，音訊和角色設定透過 WebRTC 送至 OpenAI。需自備官方 API 金鑰，按用量計費。使用 Realtime 內建音色。",
    socket:"開啟麥克風後，音訊和角色設定透過 WebSocket 送至 OpenAI，由服務端判斷停頓。需自備官方 API 金鑰，按用量計費。",
    smart:"角色與金鑰相容時使用 OpenAI Realtime，其他情況沿用角色服務。連線失敗時停留在文字，不自動轉送錄音。",
    moss:"需站台啟用 MOSS，另計費。語言與斷句取決於服務，字幕翻譯僅用裝置語言包。"
  };
  const block=h=>'<div class="wcp-block">'+h+'</div>';
  const title=(text,side="")=>'<h3 class="wcp-heading">'+esc(text)+(side?'<small>'+esc(side)+'</small>':"")+'</h3>';
  const note=text=>'<p class="wcp-note">'+esc(text)+'</p>';
  const stack=html=>'<div class="wcp-stack">'+html+'</div>';
  const lead=(text,hint)=>'<span><b>'+esc(text)+'</b>'+(hint?'<small>'+esc(hint)+'</small>':"")+'</span>';
  const button=(id,text,symbol,primary=false)=>'<button type="button" data-action="'+esc(id)+'" class="'+(primary?"wcp-do":"wcp-action")+'">'+(symbol?icon(symbol,18):"")+esc(text)+'</button>';
  function choose(k,name,list,value,note="",opts="") {
    const options=Object.entries(list).map(([id,t])=>'<option value="'+esc(id)+'"'+(value===id?' selected':'')+'>'+esc(Array.isArray(t)?t[0]:t)+'</option>').join("");
    return '<label class="wcp-row">'+lead(name,note)+'<select data-pref="'+k+'" aria-label="'+esc(name)+'" '+opts+'>'+options+'</select></label>';
  }
  function check(k,name,hint,on=view.p[k]) {
    return '<button class="wcp-row wcp-switch" role="switch" type="button" data-switch="'+k+'" aria-checked="'+on+'">'+lead(name,hint)+'<i aria-hidden="true"></i></button>';
  }
  function seg(k,name,choices,value,more="") {
    return stack('<span class="wcp-line">'+esc(name)+'</span><div class="wcp-group" role="group" aria-label="'+esc(name)+'">'+
      Object.entries(choices).map(([id,t])=>'<button type="button" data-pref="'+k+'" data-value="'+id+'" aria-pressed="'+(value===id)+'">'+esc(t)+'</button>').join("")+'</div>'+
      (more?'<small>'+esc(more)+'</small>':""));
  }
  const suffix=(k,v)=>k==="speed"?Number(v).toFixed(2)+"×":k==="bpm"?v+" BPM":k==="shift"?(v>0?"+":"")+v+" 半音":k.endsWith("Db")?(v>0?"+":"")+v+" dB":k==="threshold"?String(v)+" / 100":v+"%";
  function slider(k,name,v,lo=0,hi=100,step=1) {
    return '<label class="wcp-stack"><span class="wcp-line">'+esc(name)+'<output>'+suffix(k,v)+'</output></span>'+
      '<input type="range" data-pref="'+k+'" min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+v+'" aria-label="'+esc(name)+'"></label>';
  }
  function pairs(rows) {
    return '<div class="wcp-results">'+rows.map(([name,t])=>'<div><small>'+esc(name)+'</small><b>'+esc(t)+'</b></div>').join("")+'</div>';
  }
  const packErrors={
    "pack-fetch":"下載中斷。請檢查連線後再試。",
    "pack-support":"瀏覽器無法啟動模型，請確認可用記憶體與 WebAssembly 支援。",
    "pack-busy":"另一個分頁正在處理語音包。",
    "pack-storage":"裝置空間不足。請清出空間後再試。",
    "pack-hash":"檔案驗證未通過，已取消安裝。",
    "pack-timeout":"裝置或網路回應過久，請稍後再試。"
  };
  const packPercent=p=>p.done===100?"正在驗證":(p.resumed?"續傳 ":"")+p.done+"%";
  function packPage(v,source="pack") {
    const p=v[source],turn=source==="turn",wide=source==="wide",sound=source==="sound";
    const label=sound?"環境聲過濾包":wide?"語音初判包":turn?"聲音斷句包":"五語辨識包";
    const extra=turn||wide||sound;
    const action=(id,...args)=>button(source+"-"+id,...args);
    const progress=p?.act==="get",installed=p?.ready,failed=p?.error;
    const heading=!p?"正在檢查":p.act==="retest"?"正在測速":p.act==="remove"?"正在移除":progress?packPercent(p):
      installed?extra&&p.limited?"暫停使用":"已安裝":sound?"約 30.9 MB":wide?"約 41.5 MB":turn?"約 23.5 MB":"約 254 MB";
    const option=source+"Audio";
    let setting="";
    if(extra&&(installed&&!p.limited||v.p[option])){
      const help=!installed?"請先下載。":p.limited?"測速通過後才會使用。":
        sound?(v.p.nonverbal?"只在開麥時於本機判斷，轉錄仍依通話設定。":"請先開啟非語言聲音。"):
        wide?(!v.p.detect||!v.p.nonverbal||v.p.listen?"暫停使用。需開啟語言與非語言偵測，聆聽設為自動。":"同時啟用語音初判。已有逐字稿時，以文字為準。"):
        v.p.semantic?"僅參考及時的結果，收音時在本機分析。":"請先開啟語意斷句。";
      setting=check(option,sound?"過濾短促雜音":wide?"擴充語音初判":"輔助語意斷句",help);
    }
    return title(label,heading)+block(setting+stack(
      (sound?'<b>YAMNet</b><small>Google · <a class="wcp-origin" target="_blank" rel="noreferrer noopener" href="https://huggingface.co/bragigmbh/yamnet-onnx">模型來源</a></small>'+
        '<small>參考最近一秒的聲音，減少雜音引發的回覆。可能漏掉輕聲短答，無法分辨說話者。支援裝置多語、角色語音的 PCM 收音、WebRTC 和 Scribe。</small>':
        wide?'<b>VoxLingua107</b><small>SpeechBrain · <a class="wcp-origin" target="_blank" rel="noreferrer noopener" href="https://huggingface.co/krut42/voice-lid-ecapa-voxlingua107">模型來源</a></small>'+
        '<small>通話時在本機聽辨最多 2.7 秒的語音。僅顯示可能的語言，不會增加可轉錄或發聲的語言。擴充包可能把粵語顯示成中文。常講粵語可只開輕量初判。</small>':
        turn?'<b>Smart Turn 3.2</b><small>Pipecat · <a class="wcp-origin" target="_blank" rel="noreferrer noopener" href="https://huggingface.co/pipecat-ai/smart-turn-v3">模型來源</a></small>'+
        '<small>用最近八秒的語音判斷是否說完。支援裝置多語、角色語音的 PCM 收音、WebRTC 和 Scribe。錄音不留存，轉錄仍依通話設定。</small>':
        '<b>SenseVoiceSmall</b><small>阿里巴巴 · FunASR · <a class="wcp-origin" target="_blank" rel="noreferrer noopener" href="https://huggingface.co/FunAudioLLM/SenseVoiceSmall">模型來源</a></small>')+
      (failed?'<span role="alert">'+esc(failed)+'</span>':"")+
      (progress?'<progress class="wcp-download" aria-label="'+label+'下載" data-download="'+source+'" value="'+p.done+'" max="100"></progress>'+
        '<small>下載後會用靜音測試速度。離開設定會取消安裝。</small>'+action("cancel","取消下載","close"):
        p?.act==="retest"?action("cancel","取消測速","close"):
        !p||p.act?"":installed?
          (p.limited?'<small role="status">'+(wide||sound?"測速未通過，將沿用輕量判斷。可在結束通話後重新測速。":turn?"連續兩次測速超過 1.3 秒。通話沿用原本的斷句方式，可稍後離線重新測速。":"先用較短的片段辨識，通話中依速度調整。可在裝置空閒時離線重測。")+'</small>':"")+
          '<small>這台裝置的帳號共用。移除不影響聊天與角色資料。</small>'+
          (!v.inCall&&p.limited?action("retest","重新測速"):"")+
          (v.inCall?"":action("remove",sound?"移除過濾包":wide?"移除初判包":turn?"移除斷句包":"移除語音包")):
          '<small>從 Hugging Face 和 jsDelivr 下載，儲存在這個瀏覽器。初次開麥需要時間載入模型。</small>'+
          action("get",sound?"下載過濾包":wide?"下載初判包":turn?"下載斷句包":"下載語音包","down",true))
    ));
  }
  async function inspectPack(v,source="pack") {
    const checking="checking"+source;
    if(v[source]||v[checking])return;
    v[checking]=true;
    const sense=source==="turn"||source==="sound";
    try {
      const pack=await import("./call-pack.mjs");
      const api=source==="pack"?pack:pack[source+"Pack"];
      const ready=await api.installed();
      v[source]={api,ready,limited:ready&&await api.limited()};
    } catch {v[source]={error:packErrors["pack-support"]};}
    finally {v[checking]=false;}
    if(v===view&&current()&&(source==="wide"?v.tab==="language":sense?v.tab==="sense":v.tab==="call"&&v.engine==="pack"))draw();
  }
  async function packAction(action,source="pack") {
    const v=view,p=v[source];
    if(!p||source==="pack"&&v.engine!=="pack")return;
    if(action==="cancel"){p.ctrl?.abort();return;}
    if(p.act||(action==="remove"||action==="retest")&&v.inCall)return;
    if(!p.api){v[source]=null;return inspectPack(v,source);}
    p.error="";p.act=action;p.done=0;p.resumed=false;
    const ctrl=p.ctrl=new AbortController();
    draw();
    try {
      if(action==="remove")await p.api.remove();
      if(action==="retest")await p.api.retest(ctrl.signal);
      if(action==="get")await p.api.install(ctrl.signal,(n,total,resuming)=>{
        if(v!==view||!current()){ctrl.abort();return;}
        if(resuming)p.resumed=true;
        p.done=n===total?100:Math.min(99,Math.floor(n*100/total));
        const bar=field("[data-download="+source+"]");
        if(!bar)return;
        bar.value=p.done;
        label(bar.closest(".wcp-block")?.previousElementSibling?.querySelector("small"),packPercent(p));
      });
      p.ready=await p.api.installed();
      p.limited=p.ready&&await p.api.limited();
      if(source!=="pack"&&action==="remove"&&v===view&&current())change(source+"Audio",false);
    }catch(e){
      if(e.name!=="AbortError")p.error=packErrors[e.message]||"未能完成，請稍後再試。";
    }finally{
      p.act="";p.ctrl=null;
      if(v===view&&current())draw();
    }
  }
  function scribeTerms(){
    const t=view.terms=get()?.scribeTerms;
    if(!t?.words.length)return "";
    return block(stack('<b>專屬辨識詞 · '+(t.enabled?'已啟用':'未啟用')+'</b><span>'+
      esc(t.words.join("、"))+'</span><small>只將上列已儲存的詞交給 ElevenLabs。依官方定價，套用期間轉錄費加收 20%。'+
      '從下一段生效，關麥即解除。</small>'+
      '<button type="button" class="wcp-action" data-action="scribe-terms"'+(t.busy?' disabled':'')+'>'+
      (t.busy?'正在確認…':t.enabled?'停用辨識詞':'同意加費，本次開啟')+'</button>'));
  }
  function callPage() {
    const v=view;
    const P=R(),engines=P.engines,modes=Object.fromEntries(Object.entries(P.modes).map(([k,m])=>[k,m.name]));
    const desc={
      natural:"兼顧速度與角色語氣。",
      flash:"先說短句，適合快速問答。",
      studio:"多留一些停頓，適合說故事和朗讀。",
      auto:"依裝置、連線和話題調整。"
    };
    let h=block(seg("speedMode","語音模式",modes,v.speedMode,desc[v.speedMode]));
    const active=v.inCall?get()?.state:null;
    if (active) {
      const transport=["webrtc","socket","scribe","pack"].includes(active.engine)?active.engine:window.YWMossLive?.active?"moss":v.engine;
      h+=block(stack(pairs([["通話引擎",engines[transport]],["麥克風",active.status==="preparing"?"準備中":active.status==="reconnecting"?"暫停收音":active.micOn?"收音中":"已關閉"]]))+
        stack('<small>'+esc(engineInfo[transport])+'</small>'));
      h+=devices();
      v.scribeMode=get()?.scribeMode;
      if(transport==="scribe")h+=block(stack('<div class="wcp-line">服務端發言結束預測<output id="wcp-prediction">—</output></div>'+
        '<small>語言、降噪及雲端斷句設定於下次開麥生效。</small>'))+scribeTerms();
    } else {
      const info=["webrtc","socket","smart"].includes(v.engine)?
        (v.realtime?"可使用個人 OpenAI 金鑰":"尚未連接個人 OpenAI 金鑰"):v.engine==="scribe"?(v.scribe?"可使用個人 ElevenLabs 金鑰":"尚未連接個人 ElevenLabs 金鑰"):"";
      h+=block(choose("engine","語音引擎",engines,v.engine,"下一通電話使用")+
        stack((info?'<b>'+esc(info)+'</b>':"")+'<small>'+esc(engineInfo[v.engine])+'</small>'));
    }
    if(v.engine==="pack")h+=packPage(v);
    h+=block(check("silent","安靜聆聽","只在提問或叫到角色時回覆")+
      check("barge","開口打斷","語音播放中繼續收音，點頭像也能打斷"));
    const native=["webrtc","socket"],selected=active?.engine||v.engine;
    if(selected!=="moss")h+=title("接續話題")+block(
      (native.includes(selected)?"":check("compactVoice","精簡長通話","角色語音優先傳送近期對話與本通電話較早的相關片段。保留完整通話紀錄。"))+
      (native.includes(selected)||selected==="smart"?check("resumeTopics","重連時補充話題","同一通 OpenAI 即時語音重連時，除最近六句外，再帶入開啟後最多六句較早對話。"):""));
    if(v.inCall&&window.WarmthCallContext?.notes)h+=title("通話記憶")+button("notes","查看與整理筆記","book");
    h+=callExtras();
    const metrics=get()?.metrics||{};
    const data=[["spoken","首段聲音"],["native","即時語音"],["barge","插話降音"],["caption","轉錄顯示"],["reconnect","恢復連線"]].filter(([key])=>metrics[key]?.n);
    if (data.length) h+=title("這次使用的本機數據","毫秒")+block(data.map(([key,t])=>{
      const m=metrics[key];
      return '<div class="wcp-row">'+lead(t,m.n+" 筆")+`<small>P50 ${m.p50} · P95 ${m.p95}</small></div>`;
    }).join("")+latencyView(get()?.latency))+note("依瀏覽器事件計時，不含裝置播放硬體的延遲。");
    return h;
  }
  function latencyView(span) {
    const rows=!span?"":'<b>最近一次語音發言 · '+span.total+' ms</b>'+
      span.parts.map(({label,ms})=>'<div class="wcp-tick"><span>'+esc(label)+'</span>'+
        '<i aria-hidden="true"><i style="width:'+(ms/span.total*100).toFixed(2)+'%"></i></i>'+
        '<output>'+ms+' ms</output></div>').join("");
    return '<details class="wcp-latency"><summary>'+(span?"首段聲音明細":"計時資料")+'</summary>'+rows+
      '<small>只保留這次使用的計時資料，切換帳號時清除。</small>'+button("clear-metrics","清除計時資料")+'</details>';
  }
  function sensePage() {
    const p=view.p, controls=Object.entries(V().controls);
    const num=controls.filter(([key])=>p[key]).length;
    const row=([k,[name,hint]])=>check(k,name,hint);
    let h=block(seg("sensitivity","聆聽靈敏度",{fast:"快速",natural:"自然",patient:"耐心"},p.sensitivity,
      ({fast:"縮短已說完的句子後的等待。",natural:"平衡回應速度與完整聆聽。",patient:"多留時間思考和補充。"})[p.sensitivity]));
    h+=title("感知項目",num+" / "+controls.length+" 已啟用")+block(controls.slice(0,6).map(row).join(""))+
      block(controls.slice(6).map(row).join(""));
    if (p.learn) {
      const all=Object.entries(V().history());
      h+=title("本機節奏紀錄")+block(stack(all.length?pairs(all.slice(0,12).map(([id,val])=>[L().name(id)+" · "+val.turns+" 輪",Math.round(val.pause)+" ms"])):
        "<small>通話時逐步學習平均停頓、語速和補充頻率。關閉後清除。</small>")+
        (all.length?button("forget","清除節奏紀錄","reset"):""));
    }
    h+=block(stack('<label for="wcp-wake">指定喚醒詞</label><input type="text" id="wcp-wake" autocomplete="off" maxlength="20" data-pref="wake" value="'+esc(p.wake)+'" placeholder="選填"><small>設定後，叫到喚醒詞或角色名字才回覆。暫停與繼續指令始終有效。</small>'));
    return h+packPage(view,"turn")+packPage(view,"sound")+note("依轉錄、裝置和可取得的聲音線索判斷，無法保證分離所有背景人聲。沒有建立聲紋。")+button("reset","恢復感知預設","reset");
  }
  const autoListen=()=>view.engine==="device"?"沿用上一輪":"自動偵測";
  function chooseLocale(key,heading,hint=""){
    const id=view.p[key],value=id?L().name(id):autoListen();
    return '<button type="button" class="wcp-row wcp-locale" data-locale="'+key+'" data-title="'+heading+'">'+
      lead(heading,hint)+'<span>'+esc(value)+icon("next",17)+'</span></button>';
  }
  // Keep unsaved edits and focus when switching back from the language list.
  function languages(trigger){
    const v=view,root=panel,l=L(),key=trigger.dataset.locale;
    const value=v.p[key],listen=key==="listen",body=root.querySelector(".wcp-body");
    const scroll=body.scrollTop,menu=document.createElement("div");
    menu.className="wcp-languages";
    menu.innerHTML='<div class="wcp-title"><button type="button" aria-label="返回語言設定">'+icon("back")+
      '</button><div><h2 id="wcp-language">'+esc(trigger.dataset.title)+'</h2></div><output aria-live="polite"></output></div>'+
      '<label>'+icon("search",19)+'<input type="search" aria-label="搜尋語言或代碼" placeholder="搜尋語言、方言或代碼" autocomplete="off" spellcheck="false" maxlength="64"></label>'+
      '<div class="wcp-body"></div>';
    const list=menu.querySelector(".wcp-body"),query=menu.querySelector("input"),total=menu.querySelector("output");
    const common=[...new Set([value,"zh-TW","ja-JP","en-US","yue-HK","ko-KR","nan-TW","zh-CN"])].filter(Boolean);
    function row(id){
      const selected=value===id;
      return '<button type="button" class="wcp-row" data-language="'+esc(id)+'" aria-pressed="'+selected+'">'+
        '<b>'+esc(id?l.name(id):autoListen())+'</b><small>'+esc(id)+'</small>'+(selected?icon("tick",19):"")+'</button>';
    }
    function render(){
      const text=query.value.trim(),ids=l.findLanguages(text);
      const auto=listen&&(!text||autoListen().includes(text)||/^auto$/i.test(text));
      const n=ids.length+Number(auto);
      total.textContent=n+" 項";
      list.innerHTML=text?(n?block((auto?row(""):"")+ids.map(row).join("")):
        '<p class="wcp-empty">找不到符合的語言</p>'):
        (auto?block(row("")):"")+title("常用語言")+block(common.map(row).join(""))+
        title("其他語言與方言")+block(ids.filter(id=>!common.includes(id)).map(row).join(""));
      list.scrollTop=0;
    }
    const vp=window.visualViewport;
    function fit(){
      if(!vp)return;
      // Mobile keyboards can cover a fixed bottom sheet without changing dvh.
      const lift=Math.max(0,window.innerHeight-vp.height-vp.offsetTop);
      root.style.setProperty("--wcp-lift",lift>80&&vp.scale===1?lift+"px":"0px");
      root.style.setProperty("--wcp-room",vp.scale===1?Math.floor(vp.height)+"px":"100dvh");
    }
    function dismiss(redraw=true){
      vp?.removeEventListener("resize",fit);
      vp?.removeEventListener("scroll",fit);
      root.style.removeProperty("--wcp-lift");root.style.removeProperty("--wcp-room");
      menu.remove();v.languageBack=null;
      root.classList.remove("is-language");root.setAttribute("aria-labelledby","wcp-title");
      if(!redraw||v!==view)return;
      draw();
      body.scrollTop=scroll;
      body.querySelector("[data-locale="+key+"]")?.focus({preventScroll:true});
    }
    v.languageBack=dismiss;
    root.classList.add("is-language");root.setAttribute("aria-labelledby","wcp-language");
    root.append(menu);
    menu.querySelector("button").onclick=()=>dismiss();
    menu.onclick=e=>e.stopPropagation();
    list.onclick=e=>{
      if(v!==view||!current())return close();
      const button=e.target.closest("[data-language]");
      if(!button)return;
      const id=button.dataset.language;
      if((listen&&!id||Object.hasOwn(l.catalogue,id))&&id!==value)change(key,id);
      dismiss();
    };
    query.oninput=render;
    menu.onkeydown=e=>{
      if(e.isComposing)return;
      if(e.key==="Enter"&&e.target===query&&query.value.trim()){
        e.preventDefault();list.querySelector("button")?.click();return;
      }
      if(e.key==="ArrowDown"||e.key==="ArrowUp"){
        const choices=[query,...list.querySelectorAll("button")],i=choices.indexOf(e.target);
        if(i<0)return;
        e.preventDefault();
        choices[i+(e.key==="ArrowDown"?1:-1)]?.focus();
      }
    };
    vp?.addEventListener("resize",fit);
    vp?.addEventListener("scroll",fit);
    fit();render();
    (matchMedia("(pointer:coarse)").matches?menu.querySelector("button"):query).focus({preventScroll:true});
  }
  function languagePage() {
    const p=view.p,l=L();
    let h=block(chooseLocale("listen","聆聽語言",view.engine==="device"?"本機辨識每次啟動聆聽一種語言":null)+
      choose("mode","回覆模式",l.modes,p.mode,p.mode==="auto"?"自動跟隨":null)+
      chooseLocale("target",l.needsTarget(p.mode)||!p.follow?"回覆語言":"備援語言")+
      (["bilingual","tri"].includes(p.mode)?chooseLocale("second","第二語言"):"")+
      (p.mode==="tri"?chooseLocale("third","第三語言"):"")+
      stack('<small>'+esc(l.modes[p.mode][1])+'</small>'));
    h+=title("即時字幕")+block(seg("captions","顯示方式",{original:"原文",translated:"翻譯",both:"雙語"},p.captions)+
      (p.captions!=="original"?chooseLocale("subtitle","翻譯語言",p.localCaptions||view.engine==="moss"?"使用已安裝的語言包":"翻譯會使用模型額度")+
        check("localCaptions","只在裝置翻譯字幕","僅限角色通話字幕。缺少語言包時顯示原文。"):""));
    h+=button("study","通話複習卡","book");
    h+=title("語言切換")+block(
      check("follow","跟隨主要語言","口頭指定與固定模式優先")+
      check("dialect","方言線索","參考用詞與句尾，不推測身分")+
      check("previewAudio","語音初判 · 實驗",!p.detect||!p.nonverbal||p.listen?
        "暫停使用。需開啟語言與非語言偵測，聆聽設為自動。":
        "在裝置上先聽辨中、日、英、韓及粵語。初判只供顯示，回覆以轉錄為準。") +
      check("yueAudio","粵語聽辨 · 實驗",!p.detect||!p.dialect||!p.nonverbal||p.listen?
        "暫停使用。需開啟語言、方言與非語言偵測，聆聽設為自動。":
        "在本機比對華語與粵語長句。支援 WebRTC、WebSocket、Scribe 和可取得音訊的角色辨識。") +
      check("mixed","辨識句內混語","保留每段的原文與語言")+
      check("short","辨識外語短句")+
      check("loans","略過外來語與引用")+
      check("preserve","盡量保留角色音色","需所選音色支援該語言")+
      check("natural","自然口語","依語言調整用語和敬語")+
      check("coach","語言陪練","說完再練習，避免中途糾正")+
      slider("threshold","切換門檻",p.threshold,55,98));
    const id=p.listen||p.target;
    const cap=l.ability(id,voice(),window.speechSynthesis?.getVoices?.()||[]);
    return h+title("支援情況",l.name(id))+block(stack(pairs([["辨識",cap.listen],["語意",cap.understand],["音色",cap.speak],["即時通話",cap.live]])))+
      note("較高門檻會沿用上一輪的語言。清單是可指定的語言與變體，辨識和合成仍由所選服務決定。裝置辨識可能只支援單一語言。")+
      packPage(view,"wide")+button("reset","恢復語言預設","reset");
  }
  function role() { return view.roles.find(x=>x.id===view.charId)||{}; }
  function voice() { return view.inCall?get()?.voice:role().data?.voice; }
  function rolePicker() {
    if (view.inCall) return title(role().name||"本次通話","AI 角色");
    return block(choose("role","AI 角色",Object.fromEntries(view.roles.map(r=>[r.id,r.name])),view.charId));
  }
  function voicePage() {
    if (!view.charId) return block(stack("先為一位角色開啟通話。"));
    const d=view.dna,r=R();
    return rolePicker()+(view.tryPace?button("pace","用裝置試聽節奏","wave"):"")+
      block(choose("style","說話方式",r.styles,d.style)+choose("length","回覆長度",r.lengths,d.length))+
      block(slider("speed","自然語速",d.speed,.75,1.35,.05)+slider("pitch","語調起伏",d.pitch)+
        slider("pause","自然停頓",d.pause)+slider("emotion","語氣表現",d.emotion)+slider("filler","口語助詞",d.filler))+
      title("專屬發音")+block(stack('<textarea aria-label="專屬發音" maxlength="800" data-pref="words" rows="3" placeholder="餘溫 = 余溫">'+esc(d.words)+'</textarea><small>每行一詞，最多 12 項。用等號指定念法，保留原文字幕。</small>'))+
      (view.engine==="pack"||d.packTerms?block(check("packTerms","裝置辨識詞","候選讀音相近時優先採用上列完整詞語，只用於裝置多語。",d.packTerms)):"")+
      (view.engine==="scribe"?note("儲存後，在 Scribe 收音時可從「通話」另行啟用付費辨識詞。"):"")+
      note("只對選定角色生效。語調和風格是說話偏好，實際呈現視語音引擎而定。")+button("reset","恢復角色預設","reset");
  }
  const cases=[
    ["思考","嗯……我想一下"],["未說完","我今天想去……"],["直接提問","你覺得怎麼樣？"],["要求等待","等等，我還沒說完。"],
    ["短附和","嗯嗯，對啊"],["對他人說","媽，我等一下就去吃飯。"],["雜音","（咳嗽）"],
    ["混語","我今天 really 好累，もう無理。"],["外來語","我今天要去 convenience store。"],
    ["日語","今日は何を話そうか？"],["粵語","有冇啲搞笑嘅電影呀？"],["台語","你食飽未？"],
    ["英語","What do you recommend?"],["韓語","한국 영화는 어때?"],["指定語言","接下來用日語回答我。"],
    ["自動跟隨","恢復自動跟隨。"],["繼續","可以回答了"],["引用","「ありがとう」是什麼意思？"]
  ];
  function previewPage() {
    const v=view;
    return note("本機文字預覽，不會啟用麥克風。分數是規則估算，聲學與語調採用示意值。")+
      block(stack('<div class="wcp-turn"><label for="wcp-sample">'+(v.trial?"第 "+(v.trial.n+1)+" 句":"模擬發言")+'</label>'+
        (v.trial?'<button type="button" data-action="clear-trial">重來</button>':'')+
        '<button type="button" class="wcp-next" data-action="next-trial">下一句</button></div>'+
        (v.trial?'<small class="wcp-trial">'+esc(v.trial.status)+'</small>':'')+
        '<textarea rows="2" maxlength="600" autocomplete="off" id="wcp-sample" data-pref="sample">'+esc(v.sample)+'</textarea>'+
        '<div class="wcp-flow wcp-cases">'+cases.map(([t],i)=>'<button type="button" class="wcp-chip" aria-pressed="'+(v.sample===cases[i][1])+'" data-case="'+i+'">'+esc(t)+'</button>').join("")+'</div>'))+
      '<div id="wcp-results" aria-live="polite">'+previewResult()+'</div>'+
      block(choose("previous","上一輪語言",L().catalogue,v.previous)+
        seg("activity","目前狀態",{idle:"正在聆聽",talking:"AI 說話中",active:"仍在發言"},v.activity));
  }
  // Preview only. No live call, learning, storage or network.
  function previewTurn() {
    const {p,sample,previous,activity,speedMode,dna,trial}=view;
    const router=new (L().Router)(role(),p);
    router.primary=previous;
    router.lock=trial?.lock||"";
    router.manualAuto=!!trial?.auto;
    const d=router.preview(sample);
    const plan=V().decide(sample,{},{
      active:activity==="active",speaking:activity==="talking",mode:speedMode,
      role:role(),pause:dna.pause,quiet:0,paused:!!trial?.paused,fragment:!!trial?.fragment
    },p);
    return {d,router,plan};
  }
  function nextTrial(reset=false) {
    if(!view||view.tab!=="preview")return;
    const v=view,prev=v.trial;
    if(reset) {
      v.previous=prev?.initial||v.previous;v.trial=null;
    } else {
      if(!v.sample.trim())return field("#wcp-sample")?.focus();
      const {plan,router}=previewTurn();
      const reply=plan.action==="reply";
      const paused=plan.kind==="stop"||!!prev?.paused&&!reply&&plan.action!=="cancel";
      const fragment=plan.kind==="open"||!!prev?.fragment&&!reply&&plan.action!=="cancel";
      if(reply)router.commit(v.sample);
      const status=paused?"等待指示":plan.action==="ignore"?"略過上一句":
        plan.action==="cancel"?"已取消":reply?
        (router.lock?"指定回覆":"上句回覆")+" · "+L().name(router.reply):"繼續聆聽";
      v.trial={n:(prev?.n||0)+1,initial:prev?.initial||v.previous,paused,fragment,
        auto:router.manualAuto,lock:router.lock,status};
      v.previous=router.primary;
    }
    v.sample="";v.activity="idle";draw(true);
    field("#wcp-sample")?.focus({preventScroll:true});
  }
  function previewResult() {
    const {p,sample:text,previous,activity}=view;
    if (!text.trim()) return note("輸入一句話試試。");
    const {d,plan}=previewTurn();
    const kind=({stop:"暫停自動回覆",held:"保留發言權",open:"等待後續",feedback:"簡短附和",other:"可能在與他人說話",
      thinking:"思考中",question:"提問",repair:"更正內容",resume:"恢復對話",background:"背景聲",noise:"非語言聲音",
      unclear:"需要澄清",complete:"可能已說完",cancel:"取消"})[plan.kind]||"等待確認";
    const action=plan.action==="reply"?(plan.wait?plan.wait+" ms":"立即接話"):
      ({hold:plan.kind==="stop"?"等待指示":"繼續聆聽",ignore:"略過",clarify:"請對方確認",cancel:"停止"})[plan.action];
    const items=[["發言判斷",activity==="active"?"仍在發言":kind],["預計等待",action],["語言線索",L().name(d.candidate||previous)],["回覆語言",plan.action==="reply"?L().name(d.reply):"暫不回覆"]];
    const parts=d.mixed?d.segments.map(s=>'<span>'+esc(text.slice(s.start,s.end))+" · "+esc(L().name(s.locale))+'</span>').join(""):"";
    const names={acoustic:"語音活動",semantic:"語意完整",prosody:"語調尾音",context:"當前語境",rhythm:"說話節奏"};
    return block(stack(pairs(items))+
      (parts?stack('<div class="wcp-flow">'+parts+'</div>'):"")+
      stack('<div class="wcp-line">語言切換分數<output>'+(d.score==null?'—':Math.round(d.score*100)+' / 100')+'</output></div><small>'+
      (d.command?"指令優先":d.score==null?"沿用聆聽語言設定。":d.uncertain?"線索不足，保留上一輪語言。":"目前門檻為 "+p.threshold+" / 100。")+'</small>'))+
      title("發言結束傾向",plan.score+" / 100")+block(stack('<div class="wcp-bars">'+Object.entries(plan.layers).map(([k,v])=>
        '<div>'+names[k]+'<i><em style="width:'+Math.round(v*100)+'%"></em></i><b>'+Math.round(v*100)+'</b></div>').join("")+'</div>'));
  }
  function callExtras() {
    const api=get();
    if(!view.inCall||!navigator.mediaDevices?.getDisplayMedia)return "";
    if(api.state.sharing)return block(button("end-display","停止分享畫面","display"));
    const target=api.screenTarget?.();
    return title("分享畫面")+block(stack(target?
      button("display","預覽分頁或視窗","display")+'<small>畫面需先確認，裝置聲音不會分享。</small>':
      '<small>目前沒有可接收畫面的模型。可選擇支援圖片的角色模型，或接通 OpenAI 即時語音。</small>'));
  }
  async function share() {
    const v=view;
    if(!v.inCall||v.picking)return;
    v.picking=true;
    try {
      const {displayPicker}=await import("./call-screen.mjs");
      if(v!==view||!current())return;
      const api=get(),target=api.screenTarget?.();
      if(!target)return say("這通電話目前無法分享畫面。");
      v.picker?.();
      v.picker=displayPicker({api,target,night:panel.classList.contains("night"),done(ok){
        if(view!==v)return;
        if(ok)close();
        else say("尚未分享。請在通話空檔重新預覽。");
      }});
    } catch {if(view===v)say("無法開啟畫面預覽。");}
    finally {v.picking=false;}
  }
  function devices() {
    const v=view;
    if (!v.inCall) return "";
    const d=get().deviceInfo();
    const meter=get().state.micOn&&d.canIn?stack('<div class="wcp-line">麥克風音量<output id="wcp-level" role="presentation">—</output></div><meter aria-label="收音音量" id="wcp-meter" min="0" max="1" value="0"></meter>'):"";
    const list=kind=>Object.fromEntries([["","跟隨系統"],...(v.devices||[]).filter(item=>item.deviceId&&item.deviceId!=="default"&&item.kind===kind)
      .map((item,i)=>[item.deviceId,item.label||((kind==="audioinput"?"麥克風":"輸出")+" "+(i+1))])]);
    const inputs=list("audioinput"), outputs=list("audiooutput");
    return title("音訊裝置",d.headset?"偵測到耳機":"本次通話")+
      block((d.canIn&&Object.keys(inputs).length>1?choose("microphone","麥克風",inputs,v.microphone??d.inId):
        '<div class="wcp-row">'+lead("收音",d.label||(!get().state.micOn?"麥克風已關閉":"由系統控制"))+'</div>')+
        (d.canOut&&Object.keys(outputs).length>1?choose("output","聲音輸出",outputs,v.output??d.outId):
        '<div class="wcp-row">'+lead("聲音輸出","跟隨系統音訊設定")+'</div>')+meter+
        (d.link?stack(lead(d.link.weak?"連線較不穩定":"連線品質",
          (d.link.rtt==null?"":"往返 "+d.link.rtt+" ms · ")+"抖動 "+d.link.jitter+" ms · 遺失 "+d.link.loss+"%")):""));
  }
  function watchDevices() {
    const v=view, media=navigator.mediaDevices;
    if(!v.inCall||!media?.enumerateDevices||v.watch) return;
    const update=v.watch=async()=>{
      // Reading the visible device list never requests capture.
      try {
        const d=await media.enumerateDevices();
        if (view!==v||!current()) return;
        v.devices=d;
        if (v.tab==="call") draw();
      } catch { /* unsupported or restricted device list */ }
    };
    media.addEventListener?.("devicechange",update);
    update();
  }
  function meter() {
    const v=view;
    clearInterval(v.meter);
    if(v.tab==="music"&&v.inCall) {
      v.meter=setInterval(()=>playhead(v),66);
      return;
    }
    const el=field("#wcp-meter"), out=field("#wcp-level");
    if (!el&&!field("#wcp-prediction")) return;
    v.meter=setInterval(()=>{
      if (document.hidden||view!==v||!current()) return;
      const live=field("#wcp-prediction"),prediction=get()?.turnPrediction;
      if(live&&(v.scribeMode!==get()?.scribeMode||v.terms?.busy&&!get()?.scribeTerms?.busy)){draw();return;}
      if(live)live.textContent=Number.isFinite(prediction)?Math.round(prediction*100)+"%":"—";
      if(!el)return;
      const rms=get()?.inputLevel||0;
      el.value=Math.min(1,rms*5);
      label(out,!get().state.micOn?"已靜音":rms<.0001?"安靜":Math.round(20*Math.log10(rms))+" dBFS");
    },140);
  }
  const music=()=>window.WarmthSinging;
  function singer() { return window.YWSing||window.parent?.YWSing; }
  const cast=()=>({id:view.charId,data:{voice:voice()}});
  function songPreferences() {
    const v=view;
    return v.songs.get(v.charId)||v.currentPrefs||music().settings(v.charId);
  }
  function songCurve(p) {
    const points=[];
    const strength=p.feeling/100;
    for(let x=0;x<=320;x++) {
      const y=31-p.shift*.8-(Math.sin(x/22)*9+Math.sin(x/47)*5)*(.5+strength*.5);
      const vib=Math.sin(x*p.bpm/118)*p.vibrato*.055;
      points.push(x+","+(y+vib).toFixed(1));
    }
    return '<svg class="wcp-pitch" aria-label="音高曲線示意" viewBox="0 0 320 62" preserveAspectRatio="none" fill="none">'+
      '<path d="M0 15H320M0 31H320M0 47H320M80 0V62M160 0V62M240 0V62" stroke="currentColor" opacity=".12" stroke-dasharray="3 4"/>'+
      '<polyline points="'+points.join(" ")+'" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function piano(n) {return ["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"][n%12]+(Math.floor(n/12)-1);}
  const bands=[
    ["lowDb","低頻","250 Hz"],["midDb","中頻","1.25 kHz"],["highDb","高頻","4.2 kHz"],["compress","壓縮","動態"]
  ];
  const eqPresets={
    flat:["平直",0,0,0,0],warm:["溫暖",3,1,-2,20],bright:["清亮",-2,2,3,25],soft:["柔和",1,-1,-3,40]
  };
  function eqActive(id,p) {
    return bands.every(([k],i)=>p[k]===eqPresets[id][i+1]);
  }
  function mixBoard(p) {
    const presets=Object.entries(eqPresets).map(([id,[name]])=>
      '<button type="button" data-eq="'+id+'" aria-pressed="'+eqActive(id,p)+'">'+name+'</button>').join("");
    const sliders=bands.map(([k,name,unit])=>{
      const comp=k==="compress";
      return '<label><b>'+name+'</b><small>'+unit+'</small><input type="range" data-pref="'+k+
        '" min="'+(comp?0:-9)+'" max="'+(comp?100:9)+'" step="1" value="'+p[k]+'" aria-label="'+name+' '+unit+
        '" aria-valuetext="'+suffix(k,p[k])+'"><output>'+suffix(k,p[k])+'</output></label>';
    }).join("");
    return title("均衡與壓縮","總輸出")+block(stack(
      '<div class="wcp-group" role="group" aria-label="混音預設">'+presets+'</div>'+
      '<div class="wcp-faders">'+sliders+'</div>'+
      (view.inCall?'<div class="wcp-ab" hidden><button type="button" aria-pressed="false" data-audition="compare">試聽</button>'+
        '<div class="wcp-group" role="group" aria-label="同段比較">'+
        '<button type="button" aria-pressed="false" data-side="dry" disabled>乾聲</button>'+
        '<button type="button" aria-pressed="false" data-side="wet" disabled>混音</button></div></div>':"")
    ));
  }
  function chooseMix(side) {
    panel?.querySelectorAll("[data-side]").forEach(b=>{
      b.disabled=!side;
      b.setAttribute("aria-pressed",String(b.dataset.side===side));
    });
  }
  const auditionLabels={note:"單音",loop:"循環小節",solo:"獨奏",stem:"匯出此軌",compare:"試聽"};
  function auditionBar() {
    return '<div class="wcp-grid-buttons wcp-audition">'+Object.entries(auditionLabels).filter(([id])=>id!=="compare").map(([id,text])=>
      '<button type="button" aria-pressed="false" data-audition="'+id+'">'+text+'</button>').join("")+'</div>';
  }
  function stopSolo() { view?.solo?.stop(); }
  function canPlay(v,exporting=false) {
    if(view!==v||!current()||v.tab!=="music"||v.origin!==get()?.music?.score)return false;
    const s=get().state;
    return exporting||(!document.hidden&&s.output&&s.phase==="idle"&&s.status!=="hearing"&&!s.speaking&&!s.leaving);
  }
  function audition(mode) {
    const v=view,api=get(),same=v.solo?.mode===mode;
    stopSolo();
    if(same||!v.edit||v.origin!==api?.music?.score||!Object.hasOwn(auditionLabels,mode))return;
    const exporting=mode==="stem";
    if(!exporting) {
      if(!api.state.output)return say("請先開啟通話聲音。");
      if(api.music.active){api.songControl({kind:"pause"});syncSong();}
    }
    const allowed=()=>canPlay(v,exporting);
    if(!allowed())return say("請等通話安靜時再試聽。");
    const btn=field('[data-audition="'+mode+'"]');
    btn.setAttribute("aria-pressed","true");
    if(mode==="compare")chooseMix("wet");
    label(btn,exporting?"取消":"停止");
    const done=reason=>{
      if(view!==v)return;
      v.solo=null;
      if(mode==="compare")chooseMix("");
      btn.setAttribute("aria-pressed","false");label(btn,auditionLabels[mode]);
      if(reason)say(reason);
      playhead(v);
    };
    v.solo=music().audition({mode,score:v.edit,prefs:songPreferences(),index:v.note,lane:v.lane,
      title:v.topic||api.music.name,sink:api.deviceInfo().outId,allowed,done,cache:v.stems});
  }
  async function soloTake() {
    const v=view,api=get();
    if(!v?.inCall||v.take||v.loadingTake||!v.edit||v.origin!==api?.music?.score)return;
    if(api.state.micOn)return say("請先關閉通話麥克風，再開啟獨唱練習。");
    if(!api.state.output)return say("請先開啟通話聲音。");
    if(api.music.active)api.songControl({kind:"pause"});
    const lease=api.reserveSolo?.(v.id,v.origin);
    if(!lease)return say("請先停止畫面分享及即時收音，在通話安靜時再試。");
    v.loadingTake=true;
    try {
      const {openTake}=await import("./call-take.mjs");
      if(!lease.valid()||!canPlay(v)||v.take)return;
      // This consent is for a single four-bar take, even in a long piece.
      const part=Math.floor(v.edit.notes[v.note].tick/32);
      const excerpt=music().passage(v.edit,part);
      if(!excerpt)return;
      const before=v.edit,full=music().sections(before)===music().maxSections;
      v.take=openTake({lease,score:excerpt,prefs:songPreferences(),title:v.topic||api.music.name,part,full,
        write(notes){
          if(!canPlay(v)||!v.take||!lease.valid()||v.edit!==before)return false;
          const next=music().fromTake(before,part,notes);
          if(!next)return false;
          scoreChange("fromTake",next);
          return v.edit===next.score;
        },
        night:panel.classList.contains("night"),sink:api.deviceInfo().outId,input:api.deviceInfo().inId,done(){v.take=null;}});
    } catch { if(v===view)say("無法開啟獨唱練習，可改用分軌匯出。"); }
    finally {v.loadingTake=false;if(!v.take)lease.release();}
  }
  function playhead(v) {
    if(view!==v||!panel)return;
    if(v.solo&&!canPlay(v,v.solo.mode==="stem"))return stopSolo();
    const roll=field(".wcp-roll");
    if(!roll||!v.edit)return;
    const track=get()?.music;
    let tick=v.solo?.position();
    if(tick==null&&track?.active&&!v.editChanged&&track.score===v.origin)
      tick=(get().state.song?.time??0)*track.prefs.bpm/30;
    const i=tick==null?-1:v.edit.notes.findIndex(x=>tick>=x.tick&&tick<x.tick+x.duration);
    const before=roll.querySelector('[aria-current="step"]');
    const node=i<0?null:roll.children[i];
    if(before!==node) {
      before?.removeAttribute("aria-current");
      node?.setAttribute("aria-current","step");
      if(node&&v.solo) {
        const left=node.offsetLeft,right=left+node.offsetWidth;
        if(left<roll.scrollLeft||right>roll.scrollLeft+roll.clientWidth)
          roll.scrollLeft=Math.max(0,left-12);
      }
    }
    if(node) {
      const n=v.edit.notes[i];
      node.style.setProperty("--at",100*(tick-n.tick)/n.duration+"%");
    }
  }
  function sectionPicker(score,n) {
    const count=music().sections(score),at=Math.floor(n.tick/32);
    const label=(key,text,disabled=false)=>'<option value="'+key+'"'+(disabled?' disabled':'')+'>'+text+'</option>';
    const full=count>=music().maxSections;
    const list=Array.from({length:count},(_,i)=>'<option value="'+i+'"'+(i===at?' selected':'')+'>第 '+(i+1)+' 段 · '+(i*4+1)+'–'+(i*4+4)+' 小節</option>').join("");
    return '<div class="wcp-sequence"><select aria-label="編輯段落" data-part '+(count===1?'disabled':'')+'>'+list+'</select>'+
      '<select data-sequence aria-label="編排段落"><option value="" disabled selected>編排段落</option>'+
      label("repeat","接上相同樂句",full)+label("vary","接上變奏",full)+
      label("earlier","本段往前移",!at)+label("later","本段往後移",at===count-1)+
      label("remove","刪除本段",count===1)+'</select></div>';
  }
  function revealNote() {
    const roll=field(".wcp-roll");
    const el=roll?.children[view.note];
    if(el)roll.scrollLeft=Math.max(0,el.offsetLeft-12);
  }
  function songEditor(track,p) {
    if(!track?.score||p.singMode!=="hum")return "";
    const v=view,engine=music();
    if(v.origin!==track.score) {
      v.diction?.();
      v.origin=track.score;v.stems=new Map();v.edit=JSON.parse(JSON.stringify(track.score));
      v.note=0;v.lane=0;v.undo=[];v.redo=[];v.editChanged=false;
    }
    const items=v.edit.notes;
    const n=items[v.note];
    if(!n)return "";
    const [field,level,name]=engine.parts[v.lane];
    const off=engine.muted(n,v.lane),velocity=n.levels?.[v.lane]??n.strength;
    const lanes=engine.parts.map(([,key,text],i)=>
      '<button type="button" data-lane="'+i+'" aria-pressed="'+(i===v.lane)+'">'+text+(p[key]?"":" · 靜音")+'</button>').join("");
    const pitches=items.map(x=>x[field]);
    const low=Math.min(...pitches),high=Math.max(...pitches);
    const row=items.map((x,i)=>{
      const rest=engine.muted(x,v.lane);
      const cue=rest?"":engine.cue(x,v.lane,p.shift);
      const height=46-(x[field]-(low+high)/2)*74/Math.max(24,high-low);
      return '<button type="button" data-note="'+i+'" class="'+(x.tick%8?"":"measure ")+(rest?"rest":"")+'" aria-pressed="'+(i===v.note)+
        '" aria-label="第 '+(i+1)+' 音 '+(rest?"休止":piano(x[field]+p.shift)+cue)+'，'+(x.duration/2)+' 拍" '+
        'style="--y:'+height.toFixed(2)+'%;--power:'+(4+(x.levels?.[v.lane]??x.strength)/15).toFixed(2)+'px;--ticks:'+x.duration+'">'+
        (x.tick%8?"":'<span aria-hidden="true">'+(1+x.tick/8)+'</span>')+'<i></i>'+(cue?'<b aria-hidden="true">'+cue+'</b>':"")+'</button>';
    }).join("");
    const command=(id,label,disabled)=>'<button type="button" data-grid="'+id+'" '+(disabled?"disabled":"")+'>'+label+'</button>';
    const next=items[v.note+1],join=next&&Math.floor(next.tick/8)===Math.floor(n.tick/8);
    const custom=n.readings?.[v.lane];
    const articulation=v.lane===2?"":'<div class="wcp-phoneme"><label>音節<select data-syllable '+(off?"disabled":"")+'>'+
      (custom?'<option value="" selected disabled>'+esc(custom)+'</option>':"")+
      engine.syllables.map((s,i)=>'<option value="'+i+'" '+(!custom&&(n.syllables?.[v.lane]||0)===i?"selected":"")+'>'+s+'</option>').join("")+
      '</select></label>'+command("scale","整軌唱名",items.every(x=>x.syllables?.[v.lane]===17))+
      command("phrase","逐音配詞",off)+'</div>';
    const count=engine.sections(v.edit);
    const section=Math.floor(n.tick/32)+1;
    return title("旋律工作室","4 / 4 · "+4*count+" 小節")+block(stack(
      sectionPicker(v.edit,n)+
      '<div class="wcp-group" role="group" aria-label="編輯音軌">'+lanes+'</div>'+
      auditionBar()+'<div class="wcp-roll'+(items.some(x=>x.syllables?.[v.lane]||x.readings?.[v.lane])?" with-cues":"")+'">'+row+'</div>'+
      '<div class="wcp-notes"><button type="button" data-step="-1" aria-label="降低一個半音" '+(off||n[field]<=30?"disabled":"")+'>−</button><span>第 '+(Math.floor(n.tick/8)+1)+
      ' 小節 · '+(n.duration/2)+' 拍 · <b>'+(off?"休止":piano(n[field]+p.shift))+
      '</b></span><button type="button" data-step="1" aria-label="升高一個半音" '+(off||n[field]>=88?"disabled":"")+'>＋</button></div>'+
      articulation+'<label><span class="wcp-line">'+name+'力度<output>'+velocity+'</output></span>'+
      '<input type="range" aria-label="目前音符力度" data-velocity min="1" max="127" value="'+velocity+'" '+(off?"disabled":"")+'></label>'+
      '<div class="wcp-grid-buttons wcp-history">'+command("rest",off?"發聲":"休止")+command("split","切分",n.duration<2)+
      command("join","併後拍",!join)+command("undo","復原",!v.undo.length)+command("redo","重做",!v.redo.length)+'</div>'+
      (p[level]?"":'<small>這條音軌的音量為零，可在下方混音調整。</small>')+
      (count>1?'<small>試聽第 '+section+' 段。套用與匯出包含全部段落。</small>':
       '<small>切分與併拍會同步調整三軌節奏。併拍保留前一音。</small>')))+
      button("mix","套用音符與調音","sliders")+
      (v.inCall&&track.rights?.origin==="local-score"?button("solo-take",count>1?"獨唱練習 · 錄第 "+section+" 段":"獨唱練習 · 錄四小節","mic"):"");
  }
  async function assignWords() {
    const v=view;
    if(!v?.edit||v.diction||v.loadingWords||v.lane>1)return;
    const {origin,edit,note,lane}=v;
    const active=()=>v===view&&current()&&v.tab==="music"&&v.edit===edit&&get()?.music?.score===origin&&
      v.note===note&&v.lane===lane;
    v.loadingWords=true;
    try {
      const {openDiction}=await import("./call-diction.mjs");
      if(!active())return;
      v.diction=openDiction({owner:panel,score:edit,index:note,lane,current:active,
        closed:()=>{v.diction=null;},
        apply:phones=>{if(active())scoreChange("phrase",phones);}
      });
    } catch {if(active())say("逐音配詞暫時無法開啟。");}
    finally {v.loadingWords=false;}
  }
  function scoreChange(action,value) {
    const v=view;
    if(!v.edit||v.origin!==get()?.music?.score)return;
    const here={score:v.edit,index:v.note,lane:v.lane};
    if(action==="undo"||action==="redo") {
      const prev=v[action].pop();
      if(!prev)return;
      (action==="undo"?v.redo:v.undo).push(here);
      v.edit=prev.score;v.note=prev.index;v.lane=prev.lane;
    } else {
      let copy;
      if(action==="fromTake"){
        copy=value.score;v.note=value.index;v.lane=0;
      }else if(action==="sequence") {
        const next=music().sequence(v.edit,v.note,value);
        if(!next)return;
        copy=next.score;v.note=next.index;
      } else {
        copy=JSON.parse(JSON.stringify(v.edit));
        if(!music().edit(copy,v.note,v.lane,action,value))return;
      }
      v.undo.push(here);v.redo.length=0;
      if(v.undo.length>48)v.undo.shift();
      v.edit=copy;
    }
    v.editChanged=JSON.stringify(v.edit)!==JSON.stringify(v.origin);
    syncSong(true);
    if(["sequence","undo","redo","fromTake"].includes(action))revealNote();
  }
  function syncSong(force=false) {
    const target=field(".wcp-transport");
    if (!target||!current()) return;
    const track=get().music;
    if(view.diction&&view.origin!==track.score)view.diction();
    const key=[track.active,track.preparing,track.mode,track.name,track.paused,track.storedId,track.score?.seed].join("|");
    if(!force&&target.dataset.key===key) return;
    stopSolo();
    if(track.storedId&&track.storedId!==view.lastSaved) {
      view.lastSaved=track.storedId;view.library=null;loadLibrary();
    }
    target.dataset.key=key;
    // Only refresh transport buttons. Keep the focus and unsaved input below.
    const active=target.contains(document.activeElement)?document.activeElement.dataset:null;
    const scroll=target.querySelector(".wcp-roll")?.scrollLeft||0;
    target.innerHTML=songTransport(track,songPreferences());
    const ab=field(".wcp-ab");
    if(ab)ab.hidden=!track.score||track.preparing||view.origin!==track.score;
    const roll=target.querySelector(".wcp-roll");
    if(roll) roll.scrollLeft=scroll;
    if(active) {
      const k=["action","note","step","lane","grid","velocity","syllable","part","sequence"].find(k=>Object.hasOwn(active,k));
      if(k) Array.from(target.querySelectorAll("[data-"+k+"]")).find(b=>b.dataset[k]===active[k])?.focus({preventScroll:true});
    }
  }
  function songTransport(track,p) {
    if(!track||!track.name&&!track.preparing) return "";
    const playing=track.active, busy=track.preparing;
    const label=busy?"準備演唱":track.paused?"已暫停":playing?"正在演唱":"已完成";
    return title(label,track.stored?"已收進歌本":"私人作品")+block(stack(
      lead(track.name||"正在準備",track.mode==="hum"?"本機合成哼唱":track.mode==="voice"?"原創人聲 · 歌唱換聲":"原創歌曲 · AI 歌手")+
      '<div class="wcp-toolbar">'+
        (!busy?button(playing?"song-pause":track.paused?"song-resume":"song-replay",playing?"暫停":track.paused?"繼續唱":"重播",playing?"pause":"play"):"")+
        (playing||track.paused||busy?button("song-stop","結束","close"):"")+
        (track.name&&!track.stored?button("song-save","收藏","book"):"")+
      '</div>'))+(!busy?'<div class="wcp-toolbar">'+button("song-export","匯出音訊","down")+
        (track.score?button("song-midi","匯出 MIDI","down"):"")+'</div>':"")+
      songEditor(track,p);
  }
  function libraryList() {
    const v=view,items=v.library;
    if (!items) return note("正在讀取歌本…");
    if (!items.length) return note("還沒有收藏。");
    return '<div class="wcp-works">'+items.map(item=>{
      const key=esc(item.id),label=esc(item.title),confirm=v.removing===item.id;
      const type=item.editable?"本機哼唱":item.vocal==="singing-v2"?"授權清唱":item.mode==="song"?"原創歌曲":"舊版作品";
      const info=type+(item.lyrics==="author"?" · 自填詞":"")+" · "+new Date(item.createdAt).toLocaleDateString("zh-TW");
      return '<div><button type="button" data-recall="'+key+'" '+(!item.original?'disabled':'')+' aria-label="重播 '+label+'">'+
        icon("play",18)+lead(item.title,info)+'</button>'+
        '<button type="button" data-remove="'+key+'" aria-label="'+(confirm?'確定刪除':'刪除')+label+'">'+
        (confirm?"確定刪除":"刪除")+'</button>'+(confirm?'<button type="button" data-remove="">取消</button>':'')+'</div>';
    }).join("")+'</div>';
  }
  async function loadLibrary() {
    const v=view,target=field(".wcp-library");
    if(!v||!target||!target.open||!singer()?.library||!v.charId||!current())return;
    const id=v.charId;
    const token=v.load=Symbol();
    try {
      const library=await singer().library(id);
      if(view!==v||!target.isConnected||!current()||v.load!==token||id!==v.charId)return;
      v.library=library;
      target.lastElementChild.innerHTML=libraryList();
    } catch {
      if(view===v&&target.isConnected) target.lastElementChild.textContent="無法讀取這台裝置上的歌本。";
    }
  }
  async function libraryClick(key,drop) {
    const v=view,id=v.charId;
    if (!v.library?.some(s=>s.id===key)&&key!=="") return;
    if(drop&&(!key||key!==v.removing)) {
      v.removing=key;
      field(".wcp-library").lastElementChild.innerHTML=libraryList();
      return;
    }
    try {
      if(drop) {
        const ok=await singer().forget(id,key);
        if(!ok)throw Error();
        if(view!==v||v.charId!==id||!current())return;
        get().songControl({kind:"stop",storedId:key});
        v.removing="";say("已從本機歌本移除。");
        loadLibrary();
      } else {
        get().unlock();
        const ok=await get().songRecall(key);
        if(view!==v||!current())return;
        if(!ok)return say("這首作品目前無法重播。");
        const track=get().music;
        v.currentPrefs=track.prefs;
        v.songs.delete(id);v.editChanged=false;v.topic=track.name;v.origin=null;
        v.bookOpen=false;
        draw(true);
      }
    } catch {
      if(view===v) say(drop?"沒有刪除成功。":"無法播放這首作品。");
    }
  }
  function musicPage() {
    if(!view.charId) return block(stack("先選擇一位 AI 角色。"));
    const api=music();
    if(!api) return note("演唱工具尚未載入，仍可繼續通話。");
    const p=songPreferences(),track=view.inCall?get()?.music:null;
    const local=p.singMode==="hum",vc=p.singMode==="voice";
    const consent=view.licenses.get(view.charId)?.granted??!!singer()?.rights?.(cast());
    const canVoice=singer()?.canVoice?.(cast());
    const canSing=view.inCall&&track?.available&&(!vc||canVoice&&consent);
    const lib=view.inCall&&singer()?.library?'<details class="wcp-library" '+(view.bookOpen?'open':'')+'>'+
      '<summary>角色歌本 <small>這台裝置</small></summary><div>'+(view.bookOpen?libraryList():"")+'</div></details>':"";
    let h='<div class="wcp-transport"></div>'+lib+rolePicker()+block(seg("singMode","演唱方式",api.modes,p.singMode,
      local?"裝置合成無詞音色，不使用角色錄音。":vc?"Eleven Music 產生原創人聲，再用 Voice Changer v2 歌唱換聲。兩項服務分別計費。":"Eleven Music 作曲與演唱，使用 AI 歌手音色。依長度計費。"));
    if(vc) h+=canVoice?block(check("license","我擁有或已取得此音色的歌唱授權","只適用目前角色及音色，可隨時撤回。",consent)):
      note("這個角色尚未選用相容的 ElevenLabs 音色。");
    if (!local) {
      h+=block(choose("songLanguage","演唱語言",api.languages,p.songLanguage)+
        (vc?"":choose("genre","曲風",api.genres,p.genre))+
        check("handsFree","語音直接點歌","明確要求演唱時直接使用付費服務。關閉時先確認。",p.handsFree));
      if(["nan-TW","yue-HK"].includes(p.songLanguage)) h+=note("此語言的生成屬實驗功能，實際發音需試聽確認。");
    }
    const writing=!local&&view.inCall&&view.writer==="author";
    if(!local&&view.inCall) h+=block(seg("writer","歌詞",{generate:"AI 填詞",author:"自己寫"},view.writer));
    if(view.inCall) h+=block(stack('<label for="wcp-topic">'+(local||writing?"作品名稱":"原創主題")+'</label>'+
      '<input type="text" id="wcp-topic" data-pref="topic" maxlength="50" placeholder="'+(local?"星光小調":"雨後的海邊")+'" value="'+esc(view.topic)+'">'));
    if(writing) h+=block(stack('<label for="wcp-lyrics">原創歌詞</label>'+
      '<textarea id="wcp-lyrics" data-pref="lyrics" maxlength="390" autocomplete="off" rows="4" spellcheck="false" placeholder="每行 2 至 16 個字或單詞，共 2 至 4 行">'+esc(view.lyrics)+'</textarea>'+
      '<small>確認後僅交給 ElevenLabs 演唱，成品存入本機歌本。關閉面板會清除草稿。</small>')+
      check("lyricRights","這是我的原創歌詞，且有權用於演唱","只授權這一次。",view.lyricRights));
    if(canSing) h+=button("sing",local?"生成並播放":"確認使用額度並演唱","music",true);
    else if(view.inCall&&!track?.available) h+=note("這個引擎目前不支援通話內演唱，仍可調整偏好。");
    h+=title("演唱設定",local?"SINGING DNA":"風格偏好")+block(choose("singStyle","演唱風格",api.styles,p.singStyle)+
      stack('<span class="wcp-line">音高曲線 <small>示意</small></span>'+songCurve(p))+
      slider("bpm","演唱速度",p.bpm,55,175)+
      (local||vc?slider("shift","升降調",p.shift,-12,12):"")+
      slider("vibrato","顫音",p.vibrato)+slider("breath","氣聲",p.breath)+slider("feeling","情緒表現",p.feeling));
    if(local) h+=title("混音","本機")+block(
      choose("humColor","主旋律音色",api.colors,p.humColor)+slider("lead","主旋律",p.lead)+
      choose("harmonyColor","和聲音色",api.colors,p.harmonyColor)+slider("harmony","和聲",p.harmony)+
      slider("backing","伴奏",p.backing)+slider("room","空間殘響",p.room))+mixBoard(api.validate(p));
    else h+=note("節拍、氣聲、顫音及演唱風格會送作生成指示，實際效果取決於模型。成品存於這台裝置。");
    return h+button("reset","恢復演唱預設","reset");
  }
  function draw(reset=false) {
    if (!panel||!view||view.languageBack) return;
    stopSolo();
    const tab=view.tab;
    for(const b of panel.querySelectorAll("[data-tab]")) b.setAttribute("aria-pressed",b.dataset.tab===tab);
    label(field("h2"),titles[tab][0]);
    label(field(".wcp-title small"),titles[tab][1]);
    const body=field(".wcp-body");
    const scroll=reset?0:body.scrollTop;
    const x=reset?0:body.querySelector(".wcp-cases")?.scrollLeft;
    body.classList.toggle("wcp-updating",!reset);
    const active=panel.contains(document.activeElement)?document.activeElement:null;
    const key=active&&["switch","pref","case","action","eq"].find(name=>Object.hasOwn(active.dataset,name));
    const h=({call:callPage,sense:sensePage,language:languagePage,voice:voicePage,preview:previewPage,music:musicPage})[tab]();
    body.innerHTML="<section>"+h+"</section>";
    if (tab==="music"&&view.inCall) {
      syncSong(true);
      const book=field(".wcp-library");
      if(book) book.ontoggle=()=>{
        if(!view||!book.isConnected)return;
        view.bookOpen=book.open;
        if(book.open) loadLibrary();else view.removing="";
      };
    }
    if (key && !reset) {
      const next=Array.from(body.querySelectorAll("[data-"+key+"]")).find(b=>b.dataset[key]===active.dataset[key]&&b.dataset.value===active.dataset.value);
      next?.focus({preventScroll:true});
    }
    if (x && body.querySelector(".wcp-cases")) body.querySelector(".wcp-cases").scrollLeft=x;
    body.scrollTop=scroll;
    if(tab==="call"&&view.inCall) watchDevices();
    if(tab==="call"&&view.engine==="pack"&&!view.pack)inspectPack(view);
    if(tab==="sense"){inspectPack(view,"turn");inspectPack(view,"sound");}
    if(tab==="language"&&!view.wide)inspectPack(view,"wide");
    meter();
  }
  function say(msg) {
    const el=field(".wcp-feedback");
    if (!el) return;
    label(el,msg);el.hidden=!msg;
  }
  function current() { return window.YWIdn?.isCurrent?.()!==false && (!view?.inCall || get()?.state?.id===view.id); }
  async function storeChanges(action) {
    const v=view, r=R();
    if (!current()) { close();return; }
    if(v.pack?.act||v.turn?.act||v.wide?.act||v.sound?.act)return say("請等語音包處理完成，或先取消下載。");
    const prefs=V().sanitize(v.p);
    if(v.engine==="pack"&&v.pack?.api&&v.pack.api.language(prefs.listen)==null)
      return say("裝置多語支援華語、粵語、日語、韓語和英語，請在語言分頁調整聆聽語言。");
    const engine=music();
    if(v.editChanged&&action==="apply") {
      if(v.origin!==get()?.music?.score||songPreferences().singMode!=="hum") {
        return say("旋律已切換。若想保留音符編輯，請先回到本機哼唱並套用。");
      }
      action="mix";
    }
    const opt=engine&&["sing","mix"].includes(action)?engine.request({...songPreferences(),topic:v.topic},get()?.perception?.reply_language):null;
    if(opt?.error) return say(opt.error);
    if(opt&&opt.prefs.singMode!=="hum"&&v.writer==="author"){
      const result=singer()?.draft?.(v.lyrics,opt.prefs.singMode,opt.topic);
      if(!result?.song)return say(result?.error||"請確認原創演唱工具已載入。");
      if(!v.lyricRights)return say("請確認這次演唱的歌詞授權。");
      opt.written={text:v.lyrics,authorized:true};
    }
    if(action==="mix"&&(!v.edit||v.origin!==get()?.music?.score||opt?.prefs?.singMode!=="hum"))
      return say("請重新選擇要編輯的本機作品。");
    if(action==="mix"&&!engine.audible(v.edit,opt.prefs))return say("請至少保留一個有聲的音符。");
    if (opt && (!v.inCall||!get()?.music?.available)) return say("通話尚未準備好。");
    if (v.p.wake.trim()&&!prefs.wake) return say("喚醒詞請用文字、數字或空格。");
    if (v.inCall&&(v.microphone!=null||v.output!=null)) {
      if (v.busy) return;
      v.busy=true;
      for (const [key,kind] of [["output","output"],["microphone","input"]]) {
        if(v[key]==null) continue;
        const ok=await get().changeDevice(kind,v[key]);
        if(view!==v||!current()) return;
        if(!ok) {
          v.busy=false;
          return say("未能切換裝置。請確認裝置仍連線，並在說完一輪後再試。");
        }
        delete v[key];
      }
      v.busy=false;
    }
    for(const [id,p] of v.songs) if(!engine.save(id,p)) return say("無法儲存演唱設定。");
    for(const [id,value] of v.licenses) {
      if(id!==value.character.id||!singer()?.authorize?.(value.character,value.granted)) return say("無法記住此音色的授權。");
    }
    if (v.eraser&&!V().erase()) return say("目前無法清除節奏紀錄。");
    if (v.dirty.has("voice")) {
      for (const [id,dna] of v.voices) {
        if (r.validate(dna).words!==dna.words.split(/\r?\n/).map(t=>t.trim()).filter(Boolean).join("\n")) {
          v.charId=id; v.dna=dna; v.tab="voice";draw(true);
          return say("請檢查專屬發音的格式、重複詞和數量。");
        }
        if (!r.save(id,dna)) return say("無法儲存角色設定。");
      }
    }
    if (v.dirty.has("engine") && !r.setEngine(v.engine)) return say("無法儲存語音引擎。");
    if (v.dirty.has("speedMode") && !r.setMode(v.speedMode)) return say("無法儲存語音模式。");
    if (v.dirty.has("barge")) {
      try { localStorage.setItem("warmth.local.call.barge",v.p.barge?"on":"off"); }
      catch {return say("無法儲存打斷設定。");}
    }
    if (v.dirty.has("p")) {
      if (!V().save(prefs)) return say("無法儲存，請檢查本機儲存空間。");
    } else if(v.inCall&&v.dirty.size) get().configure();
    const callback=v.onSave;
    close();
    callback?.();
    if (opt&&v.id===get()?.state?.id) {
      get().unlock();
      if (action==="mix") {
        if (v.edit&&v.origin===get().music?.score) get().songStart({...opt,topic:v.topic||get().music.name},{at:0,score:v.edit});
      } else get().songStart(opt);
    }
  }
  function change(key,value) {
    const v=view;
    if (v.trial&&["role","previous","listen","mode","follow","target","detect"].includes(key))v.trial=null;
    if (key==="role") {
      v.charId=value;
      v.dna=v.voices.get(value)||R().dna(value);
    } else if (key==="engine"||key==="speedMode") {
      if(key==="engine"&&value!=="pack")v.pack?.ctrl?.abort();
      v[key]=value;v.dirty.add(key);
    } else if (["sample","previous","activity","topic","output","microphone"].includes(key)) {
      v[key]=value;
    } else if(key==="lyrics"||key==="writer"){
      v[key]=value;v.lyricRights=false;
      field('[data-switch="lyricRights"]')?.setAttribute("aria-checked","false");
    } else if(key==="lyricRights"){
      v.lyricRights=!!value;
    } else if (key==="license") {
      const c=cast();
      v.licenses.set(c.id,{character:{id:c.id,data:{voice:{...c.data.voice}}},granted:value});
    } else if (music()&&Object.hasOwn(music().defaults,key)) {
      if (key==="singMode") v.lyricRights=false;
      v.songs.set(v.charId,{...songPreferences(),[key]:value});
    } else if (Object.hasOwn(v.dna,key)) {
      v.dna[key]=value;v.voices.set(v.charId,v.dna);v.dirty.add("voice");
    } else if (Object.hasOwn(v.p,key)) {
      v.p[key]=value;v.dirty.add(key==="barge"?"barge":"p");
      if(key==="wideAudio"&&value)v.p.previewAudio=true;
      if(key==="previewAudio"&&!value)v.p.wideAudio=false;
      if (key==="mode") v.p.follow=value!=="fixed";
      if (key==="follow"&&value&&v.p.mode==="fixed") v.p.mode="auto";
    }
  }
  function reset() {
    if(view.tab==="music") {
      view.songs.set(view.charId,{...music().defaults});
      view.writer="generate";view.lyricRights=false;
    } else if (view.tab==="voice") {
      for (const [key,t] of Object.entries(R().defaults)) change(key,t);
    } else {
      const keys=view.tab==="sense"?[...Object.keys(V().controls),"sensitivity","silent","wake","turnAudio","soundAudio"]:
        ["detect","follow","dialect","yueAudio","previewAudio","wideAudio","mixed","short","loans","preserve","natural","coach","threshold","listen","mode","target","second","third","subtitle","captions","localCaptions"];
      for(const key of keys) change(key,V().defaults[key]);
    }
    draw();
  }
  async function notes() {
    const v=view;
    if(!v?.inCall||v.reading)return;
    v.reading=true;
    try {
      const {openNotes}=await import("./call-notes.mjs");
      if(view!==v||!current())return;
      v.notes?.();
      v.notes=openNotes(get(),panel.classList.contains("night"));
    } catch {if(v===view)say("無法開啟通話記憶。");}
    finally {v.reading=false;}
  }
  async function study() {
    const v=view;
    try {
      const {openStudy}=await import("./call-study.mjs");
      if(!v||view!==v||!current())return;
      v.study=openStudy({
        phrases:v.inCall?get().phrases:[],
        signal:v.inCall?get().studySignal:null,
        allowed:()=>v===view&&current()
      });
    } catch {say("無法開啟複習卡，請檢查此裝置的離線資料。");}
  }
  function clicked(ev) {
    const b=ev.target.closest?.("button");
    if (!panel || !b || !panel.contains(b)) return;
    if (!current()) return close();
    const d=b.dataset;
    say("");
    if(d.locale)return languages(b);
    if(d.audition)return audition(d.audition);
    if(d.action==="pace")return view.tryPace?.(b,role(),view,say);
    if(d.side) {
      if(view.solo?.switchMix(d.side))chooseMix(d.side);
      return;
    }
    stopSolo();
    if(d.eq&&Object.hasOwn(eqPresets,d.eq)) {
      bands.forEach(([k],i)=>change(k,eqPresets[d.eq][i+1]));
      draw();return;
    }
    if(d.action?.startsWith("pack-"))return packAction(d.action.slice(5));
    if(d.action?.startsWith("turn-"))return packAction(d.action.slice(5),"turn");
    if(d.action?.startsWith("sound-"))return packAction(d.action.slice(6),"sound");
    if(d.action?.startsWith("wide-"))return packAction(d.action.slice(5),"wide");
    if(d.action==="scribe-terms"){
      const v=view,t=v.terms;
      if(!v.inCall||!t||!ev.isTrusted||b.disabled)return;
      b.disabled=true;label(b,"正在確認…");
      Promise.resolve().then(()=>t.apply()).catch(()=>false).then(ok=>{
        if(view!==v||!current())return;
        draw();
        say(ok?(t.enabled?"已停用，當前語段仍依舊設定。":"已啟用辨識詞"):"未能更新，請確認連線與詞表。");
      });
      return;
    }
    if(d.action==="clear-metrics"){get()?.clearMetrics?.();draw();say("計時資料已清除");return;}
    if(d.action==="notes") return notes();
    if(d.action==="study") return study();
    if(d.action==="solo-take") return soloTake();
    if(d.action==="display")return share();
    if(d.action==="end-display"){get()?.stopScreen();draw();return;}
    if(d.recall!=null||d.remove!=null) return libraryClick(d.recall??d.remove,d.remove!=null);
    if (d.note!=null) {
      view.note=+d.note;syncSong(true);
    } else if(d.lane!=null) {
      view.lane=+d.lane;syncSong(true);
    } else if(d.grid==="phrase") assignWords();
    else if(d.grid) scoreChange(d.grid);
    else if(d.step) scoreChange("pitch",Number(d.step));
    else if (d.action?.startsWith("song-")) {
      const action=d.action.slice(5),exporting=action==="export"||action==="midi";
      const ok=get()?.songControl({kind:exporting?"export":action,type:action});
      if(!ok) return say("這首歌目前無法執行此操作。");
      if (!exporting) syncSong();
    } else if (d.tab) {
      view.tab=d.tab;draw(true);
    } else if (d.action==="close") close();
    else if (["apply","sing","mix"].includes(d.action)) storeChanges(d.action);
    else if (d.action==="reset") reset();
    else if (d.action==="next-trial"||d.action==="clear-trial") nextTrial(d.action==="clear-trial");
    else if (d.action==="forget") {view.eraser=true;say("按完成後清除本機節奏紀錄。");}
    else if (d.switch) {change(d.switch,b.getAttribute("aria-checked")!=="true");draw();}
    else if (d.case!=null) {
      change("sample",cases[+d.case][1]);
      change("activity",+d.case===4?"talking":"idle");
      draw();
    } else if (d.pref) {change(d.pref,d.value);draw();}
  }
  function open(tab="call",charId="",inCall=false,options={}) {
    if (!V()||!L()||!R()||!current()) return;
    close();
    const p=V().settings(),state=inCall?get()?.state:null;
    if (inCall&&!state?.id) return;
    try { p.barge=(localStorage.getItem("warmth.local.call.barge")??localStorage.getItem("yw_call_barge"))!=="off"; } catch {p.barge=true;}
    const roles=inCall?[{id:charId,name:get()?.viewNode?.querySelector(".top>h2")?.textContent||"通話角色"}]:options.roles||[];
    if (!charId) charId=roles[0]?.id||"";
    focus=document.activeElement;
    view={tab:Object.hasOwn(tabs,tab)?tab:"call",charId,inCall,id:state?.id,p,roles,onSave:options.onSave,tryPace:options.tryPace,
      speedMode:R().mode(),engine:R().engine(),previous:get()?.perception?.primary_language||"zh-TW",sample:cases[3][1],activity:"idle",
      voices:new Map(),dirty:new Set(),dna:R().dna(charId),topic:options.topic||"",realtime:!!options.realtime,scribe:!!options.scribe,
      songs:new Map(),licenses:new Map(),writer:"generate",lyricRights:false,lyrics:""};
    if(inCall&&get()?.music?.name&&get().music.prefs)view.currentPrefs=get().music.prefs;
    if(options.singing&&music()) view.songs.set(charId,music().validate(options.singing));
    const node=panel=document.createElement("dialog");
    node.className="wcp";
    node.setAttribute("aria-labelledby","wcp-title");
    node.innerHTML='<div class="wcp-grip" aria-hidden="true"></div><div class="wcp-title"><div><h2 id="wcp-title"></h2><small></small></div>'+
      '<button type="button" data-action="close" aria-label="取消變更">'+icon("close")+'</button>'+
      '<button type="button" data-action="apply">完成</button></div>'+
      '<nav class="wcp-tabs" aria-label="通話選項">'+Object.entries(tabs).map(([id,t])=>'<button type="button" data-tab="'+id+'">'+t+'</button>').join("")+
      '</nav><div class="wcp-body"></div><div class="wcp-feedback" role="status" hidden></div>';
    node.addEventListener("click",clicked);
    node.addEventListener("change",ev=>{
      const el=ev.target;
      if (el.matches("[data-sequence]")&&el.value)scoreChange("sequence",el.value);
      if (el.matches("[data-part]")&&view.edit) {
        const i=view.edit.notes.findIndex(n=>n.tick===Number(el.value)*32);
        if(i>=0){view.note=i;syncSong(true);revealNote();}
      }
      if (el.matches("[data-syllable]")) scoreChange("syllable",Number(el.value));
      if (el.matches("[data-velocity]")) scoreChange("level",Number(el.value));
      if (el.matches("select[data-pref]")) {change(el.dataset.pref,el.value);draw();}
    });
    node.addEventListener("input",ev=>{
      stopSolo();
      const el=ev.target;
      if(el.matches("[data-velocity]"))label(el.parentElement.querySelector("output"),el.value);
      if (!el.matches("input[data-pref],textarea[data-pref]")) return;
      const k=el.dataset.pref;
      const val=el.type==="range"?Number(el.value):el.value;
      change(k,val);
      if (el.type==="range") label(el.parentElement.querySelector("output"),suffix(k,val));
      if (view.tab==="music"&&el.type==="range") {
        if(el.closest(".wcp-faders")) {
          el.setAttribute("aria-valuetext",suffix(k,val));
          const p=music().validate(songPreferences());
          node.querySelectorAll("[data-eq]").forEach(b=>b.setAttribute("aria-pressed",String(eqActive(b.dataset.eq,p))));
        } else if(["shift","bpm","vibrato","feeling"].includes(k)) {
          const graph=node.querySelector(".wcp-pitch");
          if(graph) graph.outerHTML=songCurve(songPreferences());
        }
        if(["shift","lead","harmony","backing"].includes(k)) syncSong(true);
      }
      if (k==="sample") {
        node.querySelector("#wcp-results").innerHTML=previewResult();
        node.querySelectorAll("[data-case]").forEach(b=>b.setAttribute("aria-pressed",view.sample===cases[+b.dataset.case][1]));
      }
    });
    node.addEventListener("cancel",ev=>{
      ev.preventDefault();
      if(view?.languageBack)view.languageBack();else close();
    });
    node.addEventListener("pointerdown",ev=>{
      if (ev.target!==node) return;
      const r=node.getBoundingClientRect();
      if (ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom) {if(view?.languageBack)view.languageBack();else close();}
    });
    const grip=node.firstElementChild;
    let start;
    grip.onpointerdown=e=>{start=e.clientY;grip.setPointerCapture(e.pointerId);};
    grip.onpointermove=e=>{if (start!=null) node.style.translate="0 "+Math.max(0,e.clientY-start)+"px";};
    grip.onlostpointercapture=()=>{start=null;node.style.translate="";};
    grip.onpointerup=e=>{if (e.clientY-start>90) close();};
    document.body.append(node);
    draw(true);
    node.showModal();
    node.querySelector(".wcp-body").scrollTop=0;
  }
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stopSolo();});
  document.addEventListener("yw:owner-leaving",close);
  window.addEventListener("pagehide",close);

  window.WarmthCallPanel=Object.freeze({paint,open,close});
})();
