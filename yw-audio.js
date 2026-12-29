/* 餘溫：一起聽（播放、歌單、AI 作曲）、通話聲波、音訊解鎖。
   角色的聲音、金鑰、通話與唱歌的設定都在「我的 → 通知與聲音 → 聲音與通話」（os/Voice.html）；這裡不放任何聲音設定，
   通話畫面也只加聲波，不加任何設定入口。 */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const Account = window.YWMusicAccount;
  if (!Account) return;
  const LS = "yw_audio_v1";
  let ownerId = Account.id;
  const defaultSettings = () => ({ currentId:null, volume:.85, repeat:"list", mini:false, lastChatId:"" });
  let settings = Object.assign(defaultSettings(), Account.read(LS, {}));
  function persist() { Account.write(LS, settings, ownerId); }
  let toastTimer;
  function toast(text, err=false) { $(".ywa-toast")?.remove(); const el=document.createElement("div"); el.className="ywa-toast"+(err?" err":""); el.textContent=text; document.body.appendChild(el); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.remove(),2800); }
  const fmt = sec => `${Math.floor((sec||0)/60)}:${String(Math.floor((sec||0)%60)).padStart(2,"0")}`;

  /* ---------- IndexedDB：音檔與歌詞保存在這台裝置，按帳號隔離 ---------- */
  const library = Account.library;
  const idbPut = library.put, idbDel = library.remove;

  /* ---------- 狀態 ---------- */
  const S = { open:false, tab:"now", tracks:[], current:null, playing:false, lyrics:[], lyricIndex:-1,
    importSource:"netease", composeChar:null, wantChar:"", composeChoices:null, hasKey:false,
    composing:false, composeStatus:null, composeResultId:"",
    compose:{ title:"", prompt:"", duration:30000, instrumental:false },
    chatOpen:false, chatMessages:[], mini:settings.mini };
  const audio = new Audio(); audio.preload="metadata"; audio.volume=settings.volume; audio.crossOrigin="anonymous";
  let objectUrl=null, cloudResolving=false;

  function chatId() { const m=location.hash.match(/#\/chat\/([^/?&#]+)/); try {return m?decodeURIComponent(m[1]):settings.lastChatId||"";} catch { return ""; } }
  function currentTrack() { return S.tracks.find(t=>t.id===settings.currentId)||null; }
  function sourceName(t) { return ({local:"本機音檔",netease:"網易雲分享",qq:"QQ 音樂分享",itunes:"iTunes 試聽",recommend:"TA 推薦",elevenmusic:"Eleven Music 創作",sing:"TA 唱的歌"})[t?.source]||"音樂"; }
  function parseLrc(text) {
    const out=[]; String(text||"").split(/\r?\n/).forEach(line=>{const ms=[...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];if(!ms.length)return;const txt=line.replace(/\[[^\]]+\]/g,"").trim();ms.forEach(m=>out.push({time:+m[1]*60 + +m[2],text:txt||"♪"}));});
    return out.sort((a,b)=>a.time-b.time);
  }

  /* ---------- 音訊分析：只輸出真實播放頻率；通話待機不製造波形 ---------- */
  let actx=null, analyser=null, freqData=null;
  const mediaGraphs=new WeakMap();
  function graphFor(media) {
    if (mediaGraphs.has(media)) return mediaGraphs.get(media);
    try {
      // iOS：AudioContext 只能在使用者點擊時啟動。還沒啟動就把 <audio> 接進來，聲音會整個消失，
      // 所以只有在 context 已經是 running 時才接（之前沒接到的元素照常直接播放，只是沒有音波）。
      if(!actx||actx.state!=="running")return null;
      const src=actx.createMediaElementSource(media); src.connect(analyser); mediaGraphs.set(media,src); return src;
    } catch { return null; }
  }
  function ensureCtx(){
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC)return null;
    if(!actx){actx=new AC();analyser=actx.createAnalyser();analyser.fftSize=128;analyser.smoothingTimeConstant=.78;analyser.connect(actx.destination);freqData=new Uint8Array(analyser.frequencyBinCount);}
    return actx;
  }
  // 在使用者點擊當下解鎖音訊（iOS Safari 需要）：啟動 AudioContext、播一段靜音、預熱瀏覽器朗讀
  let spokeWarm=false;
  function unlock(ev){
    try{
      const c=ensureCtx(); if(c&&c.state!=="running"){c.resume().catch(()=>{});const b=c.createBuffer(1,1,22050),n=c.createBufferSource();n.buffer=b;n.connect(c.destination);n.start(0);}
      // iPhone／iPad 不把「按下去」（pointerdown）算成使用者手勢：朗讀的預熱留到放開手指／點擊時再做，不然預熱失敗又被記成做過了
      if(!spokeWarm&&window.speechSynthesis&&IOS_DEV&&!(ev&&ev.type==="pointerdown")){spokeWarm=true;const u=new SpeechSynthesisUtterance(" ");u.volume=0;window.speechSynthesis.speak(u);}
    }catch{}
  }
  const IOS_DEV=/iP(hone|ad|od)/.test(navigator.platform)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  window.YWAudioUnlock=unlock;
  ["pointerdown","pointerup","touchend","click","keydown"].forEach(t=>document.addEventListener(t,ev=>{
    if(!ev.isTrusted)return;
    unlock(ev);
    if(ev.type!=="pointerdown")primeCall();
  },{capture:true,passive:true}));
  function hookMedia(media){ media.addEventListener("play",()=>{graphFor(media);actx?.resume().catch(()=>{});});
    if(media!==audio){media.addEventListener("play",()=>duck(true));media.addEventListener("ended",()=>duck(false));media.addEventListener("pause",()=>duck(false));}
  }
  /* ---------- Audio Ducking：TA 說話或唱歌時，背景音樂自動轉小 ---------- */
  let duckCount=0;
  function duck(on){duckCount=Math.max(0,duckCount+(on?1:-1));const ducked=duckCount>0;const target=ducked?Math.min(.25,settings.volume*.3):settings.volume;if(Math.abs(audio.volume-target)>.01)audio.volume=target;}
  if(window.speechSynthesis&&!window.__ywSpeakHooked){window.__ywSpeakHooked=true;const orig=window.speechSynthesis.speak.bind(window.speechSynthesis);window.speechSynthesis.speak=u=>{duck(true);const done=()=>duck(false);u.addEventListener?.("end",done);u.addEventListener?.("error",done);orig(u);};}
  hookMedia(audio);
  const NativeAudio=window.Audio;
  if(NativeAudio && !window.__ywAudioHooked){
    window.__ywAudioHooked=true;
    window.Audio=function(...args){const el=new NativeAudio(...args);hookMedia(el);return el;};
    window.Audio.prototype=NativeAudio.prototype;
  }

  /* ---------- 全螢場面板 ---------- */
  const inOS=()=>!!window.WarmthOS;
  /** 聲音設定搬到「我的 → 通知與聲音 → 聲音與通話」：舊的「音色」分頁沒有了，要去的人帶到新的地方 */
  function goVoiceSettings(hash){
    if(S.open){S.open=false;S.chatOpen=false;if(S.current||audio.src){settings.mini=true;S.mini=true;}persist();render();}
    // 那一頁已經開著（例如從「唱歌」進來這個面板）時，外殼不會重新載入它：直接請它換到要去的畫面
    try{if(hash)for(const f of document.querySelectorAll("iframe")){const w=f.contentWindow;if(w&&/\/Voice\.html$/.test(w.location.pathname)&&w.location.hash!==hash)w.location.replace(w.location.pathname+w.location.search+hash);/* replace：不多一筆瀏覽紀錄，外殼退回時才不會把它退掉 */}}catch{}
    try{if(window.WarmthOS&&window.WarmthOS.nav){window.WarmthOS.nav("Voice.html"+(hash||""));return;}}catch{}
    toast("聲音的設定在「我的 → 通知與聲音 → 聲音與通話」");
  }
  function open(tab="now",opts) {
    if(tab==="voice")return goVoiceSettings("");
    if(opts&&opts.characterId!==undefined){S.wantChar=String(opts.characterId||"");S.composeChar=null;}
    settings.mini=false; S.mini=false; S.open=true; S.tab=tab;
    if(!$("#ywAudioRoot")){const root=document.createElement("div");root.id="ywAudioRoot";document.body.appendChild(root);}
    render(); refreshTracks(); if(tab==="compose")loadCompose();
  }
  function close(mini=true) { S.open=false; S.chatOpen=false; if(mini && (S.current||audio.src)){settings.mini=true;S.mini=true;} persist(); render(); }
  function rootHtml() {
    if(S.open) return `<div class="ywm" role="dialog" aria-label="一起聽">
      <div class="ywm-head"><button data-close title="縮成漂浮窗">⌄</button><span class="ywm-head-title">一起聽</span><button class="ywm-back" data-back title="${inOS()?"關閉，回到剛才的畫面":"關閉並返回聊天"}">${inOS()?"✕ 返回":"✕ 返回聊天"}</button>
      <div class="ywm-head-tabs">${[["now","播放"],["list","歌單"],["compose","創作"]].map(([k,n])=>`<button data-tab="${k}" class="${S.tab===k?"on":""}">${n}</button>`).join("")}</div></div>
      <div class="ywm-body">${S.tab==="list"?listHtml():S.tab==="compose"?composeHtml():nowHtml()}</div>${dockHtml()}${S.chatOpen?chatHtml():""}</div>`;
    if(S.mini && S.current) return miniHtml();
    return "";
  }
  function render(){
    const root=$("#ywAudioRoot");
    if (!root) return;
    root.innerHTML=rootHtml();
    wire();
    renderMini();
    if (S.open && S.tab==="now") document.dispatchEvent(new Event("yw:audio-render"));
  }

  function nowHtml(){const t=currentTrack();if(!t)return `<div class="ywm-page ywm-now"><div class="ywm-empty">還沒有音樂。<br>先去「歌單」匯入手機裡的音檔，或貼上網易雲／QQ 音樂分享。</div><div class="ywm-actions"><button class="ywm-btn red" data-tab="list">＋ 匯入音樂</button><button class="ywm-btn" data-voice-settings="">替 TA 挑聲音</button></div><p class="ywm-note">角色點歌、歌曲／歌詞討論、安靜模式與一起聽紀錄從第一次開啟就能使用。</p></div>`;
    return `<div class="ywm-page ywm-now"><div class="ywm-disc-wrap"><div class="ywm-disc ${S.playing?"playing":""}">${t.cover?`<img src="${esc(t.cover)}" alt="">`:""}</div></div>
      <h2 class="ywm-song">${esc(t.name)}</h2><div class="ywm-artist">${esc(t.artist||"未知歌手")}</div>
      <div class="ywm-badges"><span class="ywm-badge">${sourceName(t)}</span>${t.preview?`<span class="ywm-badge">30 秒試聽${t.previewName?`：${esc(t.previewName)}`:""}</span>`:""}</div>
      <div class="ywm-lyrics" id="ywmLyrics">${lyricsHtml()}</div>
      <div class="ywm-progress"><span id="ywmCur">${fmt(audio.currentTime)}</span><input id="ywmSeek" type="range" min="0" max="${audio.duration||t.duration||30}" step=".1" value="${audio.currentTime||0}"><span id="ywmDur">${fmt(audio.duration||t.duration||30)}</span></div>
      <div class="ywm-controls"><button data-repeat title="循環模式">${settings.repeat==="one"?"🔂":"🔁"}</button><button data-prev>⏮</button><button class="ywm-play" data-toggle>${S.playing?"⏸":"▶"}</button><button data-next>⏭</button><button data-chat title="邊聽邊聊">💬</button></div>
      <div class="ywm-actions"><button class="ywm-btn red" data-share>分享給 TA，一起聽</button><button class="ywm-btn" data-chat>邊聽邊聊</button><button class="ywm-btn" data-sing-new>請 TA 唱歌</button></div>
      <p class="ywm-note">歌詞支援 .lrc 同步歌詞；在歌單裡可為每首歌貼上歌詞。音樂持續播放時，可縮成右下角漂浮窗回聊天室。</p></div>`;
  }
  function lyricsHtml(){if(!S.lyrics.length)return `<div class="ywm-nolyric">${esc(currentTrack()?.lyricsText?"純文字歌詞":"暫無歌詞，享受音樂吧")}</div>`;return S.lyrics.map((l,i)=>`<div class="ywm-lyric-line ${i===S.lyricIndex?"on":""}" data-li="${i}">${esc(l.text)}</div>`).join("");}
  function dockHtml(){const t=currentTrack();if(!t||S.tab==="now")return "";return `<div class="ywm-dock"><div class="ywm-dock-info"><b>${esc(t.name)}</b><small>${esc(t.artist)} · ${sourceName(t)}</small></div><button data-toggle>${S.playing?"⏸":"▶"}</button><button data-tab="now">♫</button></div>`;}

  function listHtml(){const filter=S.listFilter||"all",visible=filter==="favorites"?S.tracks.filter(t=>t.favorite):S.tracks,favoriteCount=S.tracks.reduce((n,t)=>n+(t.favorite?1:0),0);return `<div class="ywm-page"><div class="ywm-section-title">匯入音樂<span>目前帳號的私人曲庫</span></div>
    <div class="ywm-import"><button data-import="local">📁 本機音樂<small>一次多選音檔 / .lrc</small></button><button class="netease" data-import="netease">網易雲音樂<small>${window.YWNcm?"WARMTH 一起聽":"貼上分享文字"}</small></button><button class="qq" data-import="qq">QQ 音樂<small>貼上分享文字</small></button></div>
    <p class="ywm-note">手機瀏覽器不能讀取網易雲／QQ App 的 DRM 音樂庫，所以不會要求你的帳密。分享匯入會建立歌曲資訊；播放時嘗試尋找 iTunes 30 秒試聽，完整歌曲請選「本機音樂」。</p>
    <div id="ywmImportBox">${S.importing?importHtml():""}</div>
    <div class="ywm-section-title">我的歌單<span>${S.tracks.length} 首</span></div>
    <div class="ywm-list-filters" role="group" aria-label="歌單篩選"><button data-filter="all" class="${filter==="all"?"on":""}" aria-pressed="${filter==="all"}">全部 ${S.tracks.length}</button><button data-filter="favorites" class="${filter==="favorites"?"on":""}" aria-pressed="${filter==="favorites"}">收藏 ${favoriteCount}</button></div>
    ${visible.length?visible.map((t,i)=>`<div class="ywm-track ${t.id===settings.currentId?"on":""}" data-track="${esc(t.id)}"><span class="ywm-track-index">${String(i+1).padStart(2,"0")}</span><div class="ywm-track-info"><div class="ywm-track-name">${esc(t.name)}</div><div class="ywm-track-meta">${esc(t.artist)} · ${sourceName(t)}${t.preview?" · 試聽":""}</div></div><button class="ywm-favorite ${t.favorite?"on":""}" data-favorite="${esc(t.id)}" aria-pressed="${!!t.favorite}" aria-label="${t.favorite?"取消收藏":"收藏"} ${esc(t.name)}" title="${t.favorite?"取消收藏":"收藏"}">${t.favorite?"♥":"♡"}</button><button data-lyric="${esc(t.id)}" title="編輯歌詞" aria-label="編輯 ${esc(t.name)} 歌詞">詞</button><button data-del="${esc(t.id)}" title="刪除" aria-label="刪除 ${esc(t.name)}">×</button></div>`).join(""):`<div class="ywm-empty">${filter==="favorites"&&S.tracks.length?"還沒有收藏歌曲，點歌曲右側的 ♡ 就能收藏":"歌單還是空的"}</div>`}
    <div id="ywmLyricEditor"></div></div>`;
  }
  function importHtml(){return `<div class="ywm-card"><div class="ywm-field"><span>${S.importSource==="qq"?"QQ 音樂":"網易雲"}分享文字 / 每行「歌手 - 歌名」</span><textarea id="ywmShareText" placeholder="例如：分享周杰伦的单曲《晴天》\n或：周杰倫 - 晴天"></textarea></div><div class="ywm-form-row"><button class="ywm-btn" data-cancel-import>取消</button><button class="ywm-btn red" data-parse-import>匯入歌單</button></div></div>`;}

  /* ---------- Eleven Music：真正的雲端作曲，完成後存入既有私人歌單 ---------- */
  const MUSIC_EXAMPLES=[
    {title:"霓虹雨夜",prompt:"新霓市午夜下著細雨，溫柔的 synthwave 與 lo-fi 節拍，電鋼琴、柔和合成器與遠處城市環境聲，像有人陪你在窗邊等天亮。",instrumental:true},
    {title:"留一盞燈",prompt:"一首溫暖、簡短的中文流行晚安歌，木吉他與鋼琴，真誠而克制，表達累了也沒關係、有人替你留一盞燈。",instrumental:false},
    {title:"城市慢跑",prompt:"清晨在河畔慢跑，明亮有推進力的 electro-pop，120 BPM，乾淨貝斯與輕快打擊樂，充滿重新開始的希望。",instrumental:true}
  ];
  function composeHtml(){
    const c=S.composeChar,v=S.compose,result=S.tracks.find(t=>t.id===S.composeResultId);
    if(!c){const list=S.composeChoices;return `<div class="ywm-page"><div class="ywm-section-title">AI 音樂創作</div>${list&&list.length?`<p class="ywm-compose-lead">請誰替這首作品點題？</p><div class="ywm-compose-examples">${list.map(x=>`<button data-compose-who="${esc(x.id)}">${esc(x.name)}</button>`).join("")}</div>`:`<div class="ywm-empty">${list?"還沒有角色。建立一位角色之後，就能請 TA 替作品點題。":"讀取角色…"}</div>`}</div>`;}
    return `<div class="ywm-page ywm-compose"><div class="ywm-section-title">AI 音樂創作<span>${esc(c.name)} 點題</span></div>
      <p class="ywm-compose-lead">描述此刻想聽的聲音。作品會使用你的 ElevenLabs 額度生成，完成後自動收進這台裝置的私人歌單。</p>
      ${!S.hasKey?`<div class="ywm-compose-key"><b>還沒連上 ElevenLabs</b><p>作曲用的是 ElevenLabs。到「我的 → 通知與聲音 → 聲音與通話 → 聲音服務」連接之後，回來就能生成。</p><button class="ywm-btn" data-voice-settings="#services">前往連接</button></div>`:""}
      <div class="ywm-compose-examples">${MUSIC_EXAMPLES.map((x,i)=>`<button data-music-example="${i}" ${S.composing?"disabled":""}>${esc(x.title)}</button>`).join("")}</div>
      <div class="ywm-field"><span>作品名稱<em>選填</em></span><input id="ywmComposeTitle" maxlength="80" value="${esc(v.title)}" placeholder="例如：雨停之前的晚安" ${S.composing?"disabled":""}></div>
      <div class="ywm-field"><span>音樂提示<b id="ywmPromptCount">${[...v.prompt].length}／2000</b></span><textarea id="ywmComposePrompt" maxlength="2000" placeholder="描述情緒、曲風、節奏、樂器，以及是否想聽人聲…" ${S.composing?"disabled":""}>${esc(v.prompt)}</textarea></div>
      <div class="ywm-compose-settings"><label class="ywm-field"><span>長度</span><select id="ywmComposeDuration" ${S.composing?"disabled":""}>${[[15000,"15 秒"],[30000,"30 秒"],[60000,"60 秒"]].map(([n,label])=>`<option value="${n}" ${v.duration===n?"selected":""}>${label}</option>`).join("")}</select></label>
      <label class="ywm-compose-toggle"><input id="ywmComposeInstrumental" type="checkbox" ${v.instrumental?"checked":""} ${S.composing?"disabled":""}><span><b>純音樂</b><small>不生成人聲</small></span></label></div>
      <button class="ywm-btn red ywm-compose-submit" data-compose-music ${!S.hasKey||S.composing||[...v.prompt].length<4?"disabled":""}>${S.composing?"Eleven Music 生成中…":"生成並存入私人歌單"}</button>
      ${S.composeStatus?`<div class="ywm-status ${S.composeStatus.kind}" role="status" aria-live="polite">${esc(S.composeStatus.text)}</div>`:""}
      ${result?`<div class="ywm-generated"><span class="ywm-generated-index">NEW</span><div class="ywm-generated-info"><b>${esc(result.name)}</b><small>${Math.round(result.duration)} 秒・${result.instrumental?"純音樂":"含人聲設定"}</small></div><button class="ywm-btn red" data-play-generated="${result.id}">播放</button><button class="ywm-btn" data-tab="list">收藏</button></div>`:""}
      <p class="ywm-note">Eleven Music 生成的是新音樂作品，不保證使用「${esc(c.name)}」的角色聲線，也不是聲音克隆。想聽 TA 用自己的聲音唱，到「我的 → 通知與聲音 → 聲音與通話 → 唱歌」請 TA 唱一首。生成歌曲可播放、刪除或分享給 TA；沒有授權歌詞時不會自動編造歌詞。</p></div>`;
  }
  function syncComposeForm(){
    if(!$("#ywAudioRoot")||S.tab!=="compose")return;
    S.compose={
      title:$("#ywmComposeTitle")?.value.trim()||"",
      prompt:$("#ywmComposePrompt")?.value.trim()||"",
      duration:Number($("#ywmComposeDuration")?.value)||30000,
      instrumental:!!$("#ywmComposeInstrumental")?.checked
    };
  }
  /** 後端的錯誤訊息後半段有時是供應商的原文（含模型代號、內部代碼）：看起來像代碼就只留前半句人話 */
  function plainError(msg){const t=String(msg||"").trim();const i=t.indexOf("：");if(i<0)return t;const tail=t.slice(i+1);return /[A-Za-z]+_[A-Za-z0-9_]+|[A-Za-z0-9]{16,}|\bid\b/i.test(tail)?t.slice(0,i)+"，請調整提示或時長。":t;}
  async function composeMusic(){
    if(S.composing)return;
    syncComposeForm();
    const v=S.compose,c=S.composeChar;
    if(!c)return toast("先選一位角色替這首作品點題",true);
    if([...v.prompt].length<4)return toast("請再多描述一點想聽的音樂",true);
    S.composing=true;S.composeResultId="";S.composeStatus={kind:"",text:"正在向 Eleven Music 送出創作請求。雲端生成需要一些時間，請不要重複提交。"};render();
    try{
      const r=await fetch("/api/music/compose",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({prompt:v.prompt,musicLengthMs:v.duration,instrumental:v.instrumental})});
      if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(plainError(j.error)||`生成失敗（${r.status}）`);}
      const blob=await r.blob();if(!blob.size)throw new Error("收到的音檔是空的，請再試一次");
      const now=Date.now();
      const track={id:"tr_em_"+now.toString(36)+Math.random().toString(36).slice(2,6),name:v.title||`${c.name}的${v.instrumental?"純音樂小品":"音樂小品"}`,artist:`${c.name} 點題・Eleven Music`,source:"elevenmusic",blob:new Blob([blob],{type:"audio/mpeg"}),lyricsText:"",duration:v.duration/1000,prompt:v.prompt,instrumental:v.instrumental,characterId:c.id,model:r.headers.get("x-music-model")||"music_v2_5",favorite:true,createdAt:now};
      await idbPut(track);
      S.composeResultId=track.id;S.composeStatus={kind:"ok",text:"作品已生成，並保存到這台裝置的私人歌單。"};
      await refreshTracks();
    }catch(e){S.composeStatus={kind:"bad",text:e.message||"生成失敗，請稍後再試"};}
    finally{S.composing=false;render();}
  }

  /* ---------- 創作要有一位「點題」的角色：通話中＝通話對象；從設定進來＝使用者剛點的那一位；都沒有就讓人選 ---------- */
  // 通話中（#/call/:id）：從通話紀錄找角色。
  async function callCharacter(){const m=location.hash.match(/#\/call\/([^/?&#]+)/);if(!m)return null;try{const call=await fetch(`/api/calls/${m[1]}`).then(r=>r.ok?r.json():null);const id=call&&(call.characterId||call.call?.characterId);if(!id)return null;const c=await fetch(`/api/characters/${encodeURIComponent(id)}`).then(r=>r.ok?r.json():null);if(c&&c.id){const b=await fetch("/api/bootstrap").then(r=>r.json()).catch(()=>null);const conv=(b?.conversations||[]).find(x=>x.type==="direct"&&x.members?.[0]===c.id);if(conv){settings.lastChatId=conv.id;persist();}return c;}}catch{}return null;}
  async function currentCharacter(){
    if(S.wantChar){try{const c=await fetch(`/api/characters/${encodeURIComponent(S.wantChar)}`).then(r=>r.ok?r.json():null);if(c&&c.id)return c;}catch{}}
    const byCall=await callCharacter();if(byCall)return byCall;const cid=chatId();if(!cid)return null;try{const b=await fetch("/api/bootstrap").then(r=>r.json());const conv=(b.conversations||[]).find(c=>c.id===cid);const charId=conv?.members?.[0];const c=(b.characters||[]).find(c=>c.id===charId);if(c){settings.lastChatId=cid;persist();return c;}}catch{}return null;}
  async function loadCompose(){
    S.composeChar=await currentCharacter();
    try{const k=await fetch("/api/settings/voice").then(r=>r.json());S.hasKey=!!(k.elevenlabsKey||k.env?.elevenlabs);}catch{S.hasKey=false;}
    if(!S.composeChar){try{const l=await fetch("/api/characters").then(r=>r.json());S.composeChoices=(Array.isArray(l)?l:[]).filter(c=>c&&c.id&&c.kind!=="npc").map(c=>({id:c.id,name:c.name}));}catch{S.composeChoices=[];}}
    render();
  }

  /* ---------- 播放 ---------- */
  let loadedRevision = -1, lastRead = null;
  function refreshTracks() {
    const revision=library.revision;
    if (!ownerId || !library.valid(revision)) return Promise.resolve(false);
    const pending=library.read();
    if (lastRead?.pending===pending) return lastRead.done;
    const entry={pending};
    lastRead=entry;
    entry.done=pending.then(rows=>{
      if (lastRead!==entry || !library.valid(revision)) return false;
      S.tracks=rows.slice().sort((a,b)=>(a.createdAt||0)-(b.createdAt||0));
      S.current=currentTrack();
      if (!S.current && settings.currentId) {
        // A first cloud copy may have remapped the local id.
        const mapped=Account.read(LS,{}).currentId;
        S.current=S.tracks.find(t=>t.id===mapped && t.migratedFrom?.trackId===settings.currentId)||null;
        if (S.current) settings.currentId=S.current.id;
      }
      if (!S.current) {settings.currentId=null;S.lyrics=[];S.lyricIndex=-1;}
      loadedRevision=revision;
      if(S.mini&&!$("#ywAudioRoot")){const root=document.createElement("div");root.id="ywAudioRoot";document.body.appendChild(root);}
      render();
      return true;
    }).catch(error=>{
      if (lastRead===entry && library.valid(revision)) {
        console.warn("暫時讀不到私人曲庫",error?.name);
        if (S.open) toast("無法讀取本機曲庫，請重新開啟再試。",true);
      }
      return false;
    }).finally(()=>{ if (lastRead===entry) lastRead=null; });
    return entry.done;
  }
  function initialTracks() {
    if (!document.hidden && ownerId && loadedRevision!==library.revision) return refreshTracks();
  }
  function writeFailed(error) {
    if (error?.name!=="AbortError") toast("無法更新本機曲庫，請檢查儲存空間後再試。",true);
  }
  async function toggleFavorite(id){
    const track=S.tracks.find(item=>item.id===id);if(!track)return;
    const revision=library.revision;
    const favorite=!track.favorite;
    await idbPut({...track,favorite});
    if (await refreshTracks() && library.valid(revision))
      toast(favorite?"已加入私人收藏":"已取消收藏");
  }
  function clearAccountPlayback(){
    audio.pause();audio.removeAttribute("src");audio.load();
    if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}
    lastRead=null; loadedRevision=-1;
    S.current=null;S.tracks=[];S.playing=false;S.lyrics=[];S.lyricIndex=-1;S.mini=false;S.chatOpen=false;S.chatMessages=[];
  }
  async function activateAccount(id){
    const next=Account.activate(id),changed=next!==ownerId;
    if(changed){
      clearAccountPlayback();ownerId=next;settings=Object.assign(defaultSettings(),Account.read(LS,{}));
      audio.volume=settings.volume;S.listFilter="all";S.composeResultId="";S.composeStatus=null;S.composeChar=null;S.wantChar="";S.composeChoices=null;
      S.compose={title:"",prompt:"",duration:30000,instrumental:false};S.composing=false;S.importing=false;S.mini=settings.mini;
      if(!ownerId)S.open=false;
    }
    render();await initialTracks();
  }
  async function resolveCloud(t){if(t.url)return t.url;if(cloudResolving)throw new Error("正在尋找試聽，請稍候");cloudResolving=true;toast("正在尋找這首歌的公開試聽…");try{const q=encodeURIComponent(`${t.name} ${t.artist||""}`);const r=await fetch(`https://itunes.apple.com/search?term=${q}&media=music&entity=song&country=TW&lang=zh_tw&limit=1`);const j=await r.json();const hit=j.results?.[0];if(!hit?.previewUrl)throw new Error("找不到公開試聽；請匯入本機音檔");t.url=hit.previewUrl;t.preview=true;t.previewName=hit.trackName||"";t.previewArtist=hit.artistName||"";t.duration=30;t.cover=hit.artworkUrl100?.replace("100x100","500x500");await idbPut(t);return t.url;}finally{cloudResolving=false;}}
  async function playTrack(id){const t=S.tracks.find(x=>x.id===id);if(!t)return;try{settings.currentId=id;settings.lastChatId=chatId();S.current=t;S.lyrics=parseLrc(t.lyricsText);S.lyricIndex=-1;persist();const hasBlob=t.source==="local"||t.source==="elevenmusic"||t.source==="sing";const src=hasBlob?URL.createObjectURL(t.blob):await resolveCloud(t);if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}if(hasBlob)objectUrl=src;audio.src=src;audio.volume=settings.volume;await audio.play();S.playing=true;S.tab="now";document.dispatchEvent(new CustomEvent("yw-music-play",{detail:{id:t.id,name:t.name,artist:t.artist||"",source:t.source,at:Date.now()}}));render();}catch(e){S.playing=false;render();toast(e.message||"播放失敗",true);}}
  async function toggle(){const t=currentTrack();if(!t){if(S.tracks[0])return playTrack(S.tracks[0].id);return open("list");}if(!audio.src)return playTrack(t.id);if(audio.paused){try{await audio.play();}catch(e){return toast(e.message,true);}}else audio.pause();}
  function step(dir){if(!S.tracks.length)return;let i=S.tracks.findIndex(t=>t.id===settings.currentId);i=(i+dir+S.tracks.length)%S.tracks.length;playTrack(S.tracks[i].id);}
  audio.addEventListener("play",()=>{window.WarmthOS?.music?.stopRadio?.();S.playing=true;render();});audio.addEventListener("pause",()=>{S.playing=false;render();});audio.addEventListener("ended",()=>{if(settings.repeat==="one"){audio.currentTime=0;audio.play();}else step(1);});
  audio.addEventListener("timeupdate",()=>{const cur=$("#ywmCur"),dur=$("#ywmDur"),seek=$("#ywmSeek");if(cur)cur.textContent=fmt(audio.currentTime);if(dur)dur.textContent=fmt(audio.duration);if(seek&&!seek.matches(":active")){seek.max=audio.duration||30;seek.value=audio.currentTime;}if(S.lyrics.length){let idx=-1;for(let i=0;i<S.lyrics.length;i++){if(S.lyrics[i].time<=audio.currentTime+.12)idx=i;else break;}if(idx!==S.lyricIndex){S.lyricIndex=idx;const box=$("#ywmLyrics");if(box){box.innerHTML=lyricsHtml();const on=$(".ywm-lyric-line.on",box);if(on)box.scrollTop=Math.max(0,on.offsetTop-box.clientHeight/2+17);}}}const miniLyric=$(".ywm-mini-lyric");if(miniLyric&&S.lyrics[idxSafe(S.lyricIndex)])miniLyric.textContent=S.lyrics[S.lyricIndex].text;});
  function idxSafe(i){return i>=0?i:0;}

  /* ---------- 匯入 ---------- */
  function pickFiles(){const inp=document.createElement("input");inp.type="file";inp.accept="audio/*,.lrc";inp.multiple=true;inp.onchange=()=>importFiles([...inp.files]);inp.click();}
  async function importFiles(files){const audios=files.filter(f=>f.type.startsWith("audio/")||/\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f.name));const lrcs=files.filter(f=>/\.lrc$/i.test(f.name));if(!audios.length){toast("請選擇音檔，也可以一起選 .lrc 歌詞",true);return {n:0,message:"請選擇音檔，也可以一起選 .lrc 歌詞"};}toast(`正在匯入 ${audios.length} 首…`);let n=0;
    const stamp=library.revision;
    for(const f of audios){try{const base=f.name.replace(/\.[^.]+$/,"");let name=base,artist="本機音樂";const parts=base.split(" - ");if(parts.length>=2){artist=parts.shift().trim();name=parts.join(" - ").trim();}const lrc=lrcs.find(l=>l.name.replace(/\.lrc$/i,"")===base);const lyricsText=lrc?await lrc.text():"";if(!library.valid(stamp))return {n};await idbPut({id:"tr_"+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name,artist,source:"local",blob:f,lyricsText,createdAt:Date.now()+n});n++;}catch(e){if(!library.valid(stamp))return {n};console.warn(e.name);}}
    await refreshTracks();const miss=audios.length-n,message=n?`已匯入 ${n} 首，音檔只保存在這台裝置`+(miss?`；${miss} 首沒有存進去（空間不夠或檔案讀不到）`:""):"沒有存進去：這台裝置的空間不夠，或檔案讀不到";toast(message,!n);return {n,message};
  }
  function parseShare(text,source){const tracks=[];String(text).split(/\r?\n/).map(x=>x.trim()).filter(Boolean).forEach(line=>{let name="",artist="未知歌手";let m=line.match(/分享(.+?)的(?:单曲|單曲)《([^》]+)》/)||line.match(/《([^》]+)》/);if(m){if(m[2]){artist=m[1].trim();name=m[2].trim();}else{name=m[1].trim();artist=line.split("《")[0].replace(/^分享/,"").trim()||"未知歌手";}}else if(line.includes(" - ")){const p=line.split(" - ");artist=p.shift().trim();name=p.join(" - ").trim();}else if(line.includes("-")){const p=line.split("-");artist=p.shift().trim();name=p.join("-").trim();}else if(/^https?:\/\//.test(line)){return;}else{name=line.replace(/分享.*?(单曲|單曲)/,"").trim();}if(name)tracks.push({name:name.slice(0,100),artist:artist.slice(0,80),source});});return tracks;}
  async function importShare(){const text=$("#ywmShareText")?.value.trim();const stamp=library.revision,found=parseShare(text,S.importSource);if(!found.length)return toast("沒有讀到歌曲，請貼上分享文字或「歌手 - 歌名」",true);for(let i=0;i<found.length;i++){if(!library.valid(stamp))return;await idbPut(Object.assign(found[i],{id:"tr_"+Date.now().toString(36)+Math.random().toString(36).slice(2,6)+i,lyricsText:"",createdAt:Date.now()+i}));}if(!library.valid(stamp))return;S.importing=false;await refreshTracks();toast(`已匯入 ${found.length} 首歌曲資訊；播放時會尋找公開試聽`);}
  async function editLyrics(id){const t=S.tracks.find(x=>x.id===id);if(!t)return;const box=$("#ywmLyricEditor");box.innerHTML=`<div class="ywm-card"><div class="ywm-field"><span>「${esc(t.name)}」歌詞（支援 LRC 時間軸）</span><textarea id="ywmLrcText" placeholder="[00:01.00]第一句歌詞">${esc(t.lyricsText||"")}</textarea></div><div class="ywm-form-row"><button class="ywm-btn" data-cancel-lrc>取消</button><button class="ywm-btn red" data-save-lrc="${id}">保存歌詞</button></div></div>`;box.scrollIntoView({behavior:"smooth"});}
  async function saveLyrics(id){const t=S.tracks.find(x=>x.id===id);if(!t)return;const lyricsText=$("#ywmLrcText")?.value||"";await idbPut({...t,lyricsText});if(id===settings.currentId){S.lyrics=parseLrc(lyricsText);S.lyricIndex=-1;}await refreshTracks();toast("歌詞已保存");}

  /* ---------- 邊聽邊聊：讀寫真正的餘溫訊息 ---------- */
  function chatHtml(){return `<div class="ywm" style="background:#171717f5;z-index:2"><div class="ywm-head"><button data-chat-close>‹</button><span class="ywm-head-title">邊聽邊聊</span><span class="ywm-note" style="margin-left:auto">${esc(currentTrack()?.name||"")}</span></div><div class="ywm-body" id="ywaChatBody" style="padding:14px">${S.chatMessages.length?S.chatMessages.map(m=>`<div style="display:flex;justify-content:${m.sender==="user"?"flex-end":"flex-start"};margin:8px 0"><div style="max-width:78%;padding:9px 12px;border-radius:14px;background:${m.sender==="user"?"#ec4141":"#ffffff12"};font-size:13px;line-height:1.6;white-space:pre-wrap">${esc(m.content)}</div></div>`).join(""):`<div class="ywm-empty">說點什麼，音樂不會中斷。</div>`}</div><form id="ywaChatForm" style="display:flex;gap:8px;padding:12px;padding-bottom:calc(12px + env(safe-area-inset-bottom,0px));background:#222"><input id="ywaChatInput" style="flex:1;border:1px solid #ffffff20;background:#111;color:#fff;border-radius:20px;padding:10px 15px;outline:none" placeholder="和 TA 聊聊這首歌…" autocomplete="off"><button class="ywm-btn red" type="submit">送出</button></form></div>`;}
  async function openChat(){const cid=chatId();if(!cid)return toast("請先從角色聊天室開啟一起聽",true);S.chatOpen=true;render();await loadChat();}
  async function loadChat(){const cid=chatId();if(!cid)return;try{const j=await fetch(`/api/conversations/${encodeURIComponent(cid)}/messages?limit=30`).then(r=>r.json());const arr=Array.isArray(j)?j:(j.messages||[]);S.chatMessages=arr.filter(m=>m.kind==="text"||m.kind==="action").slice(-30);const body=$("#ywaChatBody");if(body){body.innerHTML=S.chatMessages.map(m=>`<div style="display:flex;justify-content:${m.sender==="user"?"flex-end":"flex-start"};margin:8px 0"><div style="max-width:78%;padding:9px 12px;border-radius:14px;background:${m.sender==="user"?"#ec4141":"#ffffff12"};font-size:13px;line-height:1.6;white-space:pre-wrap">${esc(m.content)}</div></div>`).join("");body.scrollTop=body.scrollHeight;}}catch{}}
  async function sendChat(text){const cid=chatId();if(!cid||!text.trim())return;try{const r=await fetch(`/api/conversations/${encodeURIComponent(cid)}/messages`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text:text.trim()})});if(!r.ok)throw new Error("傳送失敗");await loadChat();let count=0;const timer=setInterval(async()=>{await loadChat();if(++count>=4)clearInterval(timer);},2200);}catch(e){toast(e.message,true);}}
  async function shareCurrent(){const t=currentTrack(),cid=chatId();if(!t)return;if(!cid)return toast("請先從角色聊天室開啟一起聽",true);try{const r=await fetch(`/api/conversations/${encodeURIComponent(cid)}/action`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({type:"music",title:t.name,artist:t.artist})});if(!r.ok)throw new Error("分享失敗");toast("已分享給 TA，回到聊天室繼續聊");close(true);location.hash=`#/chat/${cid}`;}catch(e){toast(e.message,true);}}

  /* ---------- 漂浮窗 ---------- */
  function miniHtml(){const t=currentTrack();return `<div class="ywm-mini" id="ywmMini"><div class="ywm-mini-cover">${t.cover?`<img src="${esc(t.cover)}">`:""}</div><div class="ywm-mini-info" data-mini-open><div class="ywm-mini-name">${esc(t.name)} · ${esc(t.artist)}</div><div class="ywm-mini-lyric">${esc(S.lyrics[S.lyricIndex]?.text||"正在一起聽")}</div></div><button data-toggle>${S.playing?"⏸":"▶"}</button><button class="ywm-mini-close" data-mini-close>×</button></div>`;}
  function renderMini(){/* 全螢幕與漂浮窗由同一個 root 管理，避免重複 */}
  function makeMiniDraggable(){const el=$("#ywmMini");if(!el)return;let start=null;el.addEventListener("pointerdown",e=>{if(e.target.closest("button,[data-mini-open]"))return;start={x:e.clientX,y:e.clientY,left:el.offsetLeft,top:el.offsetTop};el.setPointerCapture(e.pointerId);});el.addEventListener("pointermove",e=>{if(!start)return;el.style.left=Math.max(4,Math.min(innerWidth-el.offsetWidth-4,start.left+e.clientX-start.x))+"px";el.style.top=Math.max(4,Math.min(innerHeight-el.offsetHeight-4,start.top+e.clientY-start.y))+"px";el.style.right="auto";el.style.bottom="auto";});el.addEventListener("pointerup",()=>start=null);}

  function backToChat(){S.open=false;S.mini=false;settings.mini=false;persist();render();if(inOS())return;const cid=chatId();if(cid&&!location.hash.includes("/chat/"))location.hash=`#/chat/${encodeURIComponent(cid)}`;}

  /* ---------- 事件委派 ---------- */
  function wire(){const root=$("#ywAudioRoot");if(!root)return;root.onclick=e=>{const b=e.target.closest("button,[data-track],[data-mini-open]");if(!b)return;
    if(b.dataset.voiceSettings!=null)return goVoiceSettings(b.dataset.voiceSettings);
    if(b.dataset.composeWho){S.wantChar=b.dataset.composeWho;S.composeChar=null;S.composeChoices=null;render();loadCompose();return;}
    if(b.dataset.tab){syncComposeForm();S.tab=b.dataset.tab;S.importing=false;render();if(S.tab==="compose"&&!S.composeChar)loadCompose();return;}
    if(b.dataset.filter){S.listFilter=b.dataset.filter;S.tab="list";render();return;}
    if(b.hasAttribute("data-close"))return close(true);if(b.hasAttribute("data-back"))return backToChat();if(b.hasAttribute("data-toggle"))return toggle();if(b.hasAttribute("data-prev"))return step(-1);if(b.hasAttribute("data-next"))return step(1);
    if(b.hasAttribute("data-repeat")){settings.repeat=settings.repeat==="one"?"list":"one";persist();render();return;}
    if(b.hasAttribute("data-chat"))return openChat();if(b.hasAttribute("data-chat-close")){S.chatOpen=false;render();return;}if(b.hasAttribute("data-share"))return shareCurrent();
    if(b.dataset.track)return playTrack(b.dataset.track);if(b.dataset.import==="local")return pickFiles();if(b.dataset.import==="netease"&&window.YWNcm){window.YWNcm.open().then(ok=>{if(ok)return;toast("連不上手機上的網易雲伺服器（ncm_web），先改用貼上分享文字",true);S.importSource="netease";S.importing=true;render();});return;}
    if(b.dataset.import){S.importSource=b.dataset.import;S.importing=true;render();return;}
    if(b.hasAttribute("data-cancel-import")){S.importing=false;render();return;}if(b.hasAttribute("data-parse-import"))return importShare().catch(writeFailed);
    if(b.dataset.favorite)return toggleFavorite(b.dataset.favorite).catch(writeFailed);
    if(b.dataset.lyric)return editLyrics(b.dataset.lyric);if(b.dataset.del){idbDel(b.dataset.del).then(async()=>{if(settings.currentId===b.dataset.del){audio.pause();audio.removeAttribute("src");settings.currentId=null;S.current=null;persist();}await refreshTracks();}).catch(writeFailed);return;}
    if(b.hasAttribute("data-cancel-lrc")){$("#ywmLyricEditor").innerHTML="";return;}if(b.dataset.saveLrc)return saveLyrics(b.dataset.saveLrc).catch(writeFailed);
    if(b.dataset.musicExample!=null){syncComposeForm();const x=MUSIC_EXAMPLES[+b.dataset.musicExample];S.compose={...S.compose,title:x.title,prompt:x.prompt,instrumental:x.instrumental};S.composeStatus=null;render();return;}
    if(b.hasAttribute("data-compose-music"))return composeMusic();if(b.dataset.playGenerated)return playTrack(b.dataset.playGenerated);
    if(b.hasAttribute("data-sing-new")){
      // 正在通話、而且就是這個角色：直接在電話裡唱（TA 先回一句，接著唱；歌詞出現在通話畫面上）
      const yc=window.YWCall,st=yc&&yc.state,who=S.composeChar?.id||S.wantChar||"";
      if(st&&st.id&&yc.sing&&document.querySelector(".call.yc-on")&&(!who||!st.charId||st.charId===who)){close(false);yc.sing();return;}
      if(!who)return goVoiceSettings("#sing");
      if(window.YWSing){close(true);window.YWSing.open({characterId:who});}else toast("唱歌功能還沒載入",true);return;}
    if(b.hasAttribute("data-mini-open")){S.open=true;S.mini=false;settings.mini=false;persist();render();return;}if(b.hasAttribute("data-mini-close")){S.mini=false;settings.mini=false;persist();render();return;}
  };
    root.oninput=e=>{if(e.target.id==="ywmSeek"){audio.currentTime=+e.target.value;}
    if(e.target.id==="ywmComposePrompt"||e.target.id==="ywmComposeTitle"){syncComposeForm();const count=$("#ywmPromptCount");if(count)count.textContent=`${[...S.compose.prompt].length}／2000`;const submit=$("[data-compose-music]",root);if(submit)submit.disabled=!S.hasKey||S.composing||[...S.compose.prompt].length<4;}};
    root.onchange=e=>{if(e.target.id==="ywmComposeDuration"||e.target.id==="ywmComposeInstrumental")syncComposeForm();};
    const form=$("#ywaChatForm",root);if(form)form.onsubmit=e=>{e.preventDefault();const inp=$("#ywaChatInput");const text=inp.value;inp.value="";sendChat(text);};
    makeMiniDraggable();
  }

  /* ---------- 通話語音：共用同一個播放器 window.__ywCallAud ---------- */
  // 通話介面按需下載。下載前先用主頁真實手勢準備同一個播放器，
  // 否則 iOS 可能不允許非同步載入後的第一次播放。
  const readyPlayers=new WeakSet();
  let pending=null;
  unlock.callReady=a=>readyPlayers.has(a);
  unlock.callPending=a=>pending?.player===a;
  function primeCall(){
    const player=window.__ywCallAud;
    if(window.YWCall||!player||readyPlayers.has(player)||pending||!player.paused||player.src)return;
    let url;
    try{
      // 50ms 無聲 PCM，8kHz 單聲道 16 位元。
      const wav=new Uint8Array(44+800);
      wav.set([82,73,70,70,68,3,0,0,87,65,86,69,102,109,116,32,16,0,0,0,1,0,1,0,
        64,31,0,0,128,62,0,0,2,0,16,0,100,97,116,97,32,3,0,0]);
      url=URL.createObjectURL(new Blob([wav],{type:"audio/wav"}));
    }catch{return;}
    const release=()=>{
      if(pending?.release!==release)return;
      pending=null;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      // 若通話已接管播放器，不能觸碰新音源。
      if(player.src===url)try{player.pause();player.removeAttribute("src");player.load();}catch{}
    };
    const timer=setTimeout(release,4000);
    pending={player,release};
    try{
      player.src=url;
      const played=player.play();
      if(!played?.then)return;
      played.then(()=>{
        if(pending?.release===release)readyPlayers.add(player);
        release();
      },release);
    }catch{release();}
  }
  window.addEventListener("pagehide",()=>pending?.release());
  (function(){ try{ if(!window.__ywCallAud)window.__ywCallAud=new Audio(); }catch{} })();

  /* ---------- 聊天室入口與通話聲波（通話畫面只加聲波：設定都在「我的 → 通知與聲音 → 聲音與通話」） ---------- */
  function ensureChatButton(){const cid=location.hash.match(/#\/chat\/([^/?&#]+)/);if(!cid)return;const id=chatId();if(!id)return;if(id!==settings.lastChatId){settings.lastChatId=id;persist();}const composer=$(".composer.glass")||$(".composer");if(!composer||$(".ywa-chat-btn",composer))return;const b=document.createElement("button");b.type="button";b.className="ywa-chat-btn";b.title="一起聽";b.textContent="🎧";b.onclick=()=>open("now");const plus=$(".cbtn.plus",composer);composer.insertBefore(b,plus||composer.firstChild);}
  function ensureCallViz(){const call=$(".call");if(!call||$(".ywa-callviz",call))return;const top=$(".top",call);if(!top)return;const box=document.createElement("div");box.className="ywa-callviz";box.innerHTML=`<canvas width="600" height="80" role="img" aria-label="聲波"></canvas>`;top.appendChild(box);}
  /* 通話中的語音辨識不再顯示狀態文字（聆聽、收到語音、暫時性的錯誤都不打擾）；
     真的需要使用者處理的失敗由 yw-call-monitor.js 說一次並切到打字。這裡只記住最近的狀態給除錯用。 */
  let lastAsr=null;
  document.addEventListener("yw-asr-status",e=>{lastAsr=e.detail;});

  /* 聲波與通話的對話流程由 yw-call-monitor.js 管理。 */

  window.__ywAudio={
    get ducked(){return duckCount>0},get volume(){return audio.volume},get level(){return settings.volume},setVolume(v){settings.volume=Math.max(0,Math.min(1,Number(v)||0));persist();if(!duckCount)audio.volume=settings.volume;},get asrState(){return lastAsr},
    get open(){return S.open},get playing(){return S.playing},get current(){return currentTrack()},get ownerId(){return ownerId},
    get tracks(){return S.tracks.map(track=>({...track}))},
    // TA 唱的歌存進私人歌單（yw-sing.js 呼叫）
    saveSongTrack:async(o)=>{const now=Date.now();const t={id:"tr_sg_"+now.toString(36)+Math.random().toString(36).slice(2,6),name:String(o.name||"TA 唱的歌").slice(0,40),artist:String(o.artist||"TA"),source:o.source==="piano"?"piano":"sing",blob:o.blob,lyricsText:o.lyricsText||"",duration:o.duration||0,characterId:o.characterId||"",favorite:true,createdAt:now};await idbPut(t);await refreshTracks();return t;},
    audioEl:audio,playTrack,refreshTracks,toggleFavorite,importFiles,   // importFiles：音樂 App 的「本機」分頁（os/music-local.js）選檔後交過來存
    currentChatId:()=>chatId(),back:backToChat,openPanel:(tab,opts)=>open(tab,opts),openVoiceSettings:(hash)=>goVoiceSettings(hash||""),
    readOutputSpectrum:()=>{if(!analyser||!freqData)return null;analyser.getByteFrequencyData(freqData);return new Uint8Array(freqData);}
  };
  document.addEventListener("yowen:authenticated",event=>activateAccount(event.detail?.id).catch(error=>toast(error.message,true)));
  document.addEventListener("yowen:logout",()=>activateAccount("").catch(()=>{}));

  // Watch the composer/call only for the lifetime of that route. Streamed
  // text can change many times per frame, so keep already-mounted nodes.
  let route, target, attached;
  function mountControls() {
    if (document.hidden || !route || attached?.isConnected) return;
    if (route==="chat") {
      ensureChatButton();
      attached=$(".composer .ywa-chat-btn");
    } else {
      ensureCallViz();
      attached=$(".call .ywa-callviz");
    }
  }
  const observer=new MutationObserver(mountControls);
  function detachControls() {
    observer.disconnect();
    route=target=attached=null;
  }
  function followRoute() {
    detachControls();
    if (document.hidden || !document.body) return;
    route=/^#\/(chat|call)\/[^/?&#]+/.exec(location.hash)?.[1];
    if (!route) return;
    target=document.getElementById("root") || document.body;
    observer.observe(target,{childList:true,subtree:true});
    mountControls();
  }
  for (const name of ["hashchange","popstate","wos:call-route","wos:chat-route","pageshow"])
    window.addEventListener(name,followRoute);
  window.addEventListener("pagehide",detachControls);
  document.addEventListener("visibilitychange",()=>{followRoute();initialTracks();});
  function start() {
    followRoute();
    setTimeout(initialTracks,500);
  }
  if (document.readyState==="loading") document.addEventListener("DOMContentLoaded",start,{once:true});
  else start();
})();
