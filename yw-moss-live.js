/* MOSS-Live 是明確選用、按用量計費的即時語音服務。
   只在通話裡授權麥克風後連線。由通話控制器持有同一個生命週期、字幕、語言路由和狀態。
   取樣為 16 kHz S16LE、20 ms 一包，回放使用 24 kHz 的 PCM。
   服務缺少文字入口，使用者切回打字時須先釋放即時收音。不在失敗時把收音轉送到別的服務。 */
(() => {
  "use strict";
  if (window.YWMossLive) return;
  const ls = { get: (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } }, set: (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* 略過 */ } } };

  // ---------- 多語 ----------
  const DICT = {
    "moss.engine": { "zh-Hant": "即時語音引擎", "zh-Hans": "实时语音引擎", ja: "リアルタイム音声エンジン", ko: "실시간 음성 엔진", en: "Realtime voice engine" },
    "moss.st.checking": { "zh-Hant": "正在確認後台…", "zh-Hans": "正在确认后台…", ja: "サーバーを確認中…", ko: "서버 확인 중…", en: "Checking the server…" },
    "moss.st.ready": { "zh-Hant": "後台已設定金鑰，可以用", "zh-Hans": "后台已设置密钥，可以用", ja: "サーバーにキーが設定済みで使えます", ko: "서버에 키가 설정돼 있어 쓸 수 있어요", en: "Key is set on the server — ready" },
    "moss.st.nokey": { "zh-Hant":"尚未設定 MOSS 金鑰，仍可打字", "zh-Hans":"尚未设置 MOSS 密钥，仍可打字", ja:"MOSS 設定が必要です", ko:"MOSS 키 필요", en:"A MOSS key is required. Text is available." },
    "moss.st.down": { "zh-Hant":"無法連線到 MOSS，仍可打字", "zh-Hans":"无法连接到 MOSS，仍可打字", ja:"MOSS に接続できません", ko:"MOSS 연결 실패", en:"MOSS is offline. Text is available." },
    "moss.voice": { "zh-Hant": "MOSS-Live 的聲音", "zh-Hans": "MOSS-Live 的声音", ja: "MOSS-Live の声", ko: "MOSS-Live 목소리", en: "MOSS-Live voice" },
    "moss.voice.default": { "zh-Hant": "MOSS 預設聲音", "zh-Hans": "MOSS 默认声音", ja: "MOSS の標準の声", ko: "MOSS 기본 목소리", en: "MOSS default voice" },
    "moss.voice.sub": { "zh-Hant": "MOSS-Live 用它自己的聲音庫，跟角色在餘溫設的聲音不同", "zh-Hans": "MOSS-Live 用它自己的声音库，跟角色在余温设的声音不同", ja: "MOSS-Live は独自の音声ライブラリを使うため、余温でキャラに設定した声とは異なります", ko: "MOSS-Live는 자체 목소리 목록을 써서 여운에서 캐릭터에 설정한 목소리와 달라요", en: "MOSS-Live uses its own voice library, separate from the voice set for the character in Warmth" },
    "moss.price": { "zh-Hant": "價格參考：語音約 ¥0.15／分鐘，每次接通先預扣 3 分鐘，同一個帳號最多 3 條", "zh-Hans": "价格参考：语音约 ¥0.15／分钟，每次接通先预扣 3 分钟，同一个账号最多 3 条", ja: "料金の目安：音声は約 ¥0.15／分、接続ごとに 3 分ぶんを先に確保、1 アカウント最大 3 本", ko: "요금 참고: 음성 약 ¥0.15/분, 연결마다 3분을 먼저 예치, 계정당 최대 3개", en: "Price guide: voice about ¥0.15/min, 3 minutes held on each connect, up to 3 lines per account" },
  };
  const LANG = () => { const v = ls.get("warmth.lang"); return DICT["moss.engine"][v] ? v : /^zh-(cn|sg|hans)/i.test(navigator.language || "") ? "zh-Hans" : "zh-Hant"; };
  const t = (k) => { const r = DICT[k]; if (!r) return k; const I = window.WarmthI18n; if (I && I.t) { const v = I.t(k, ""); if (v) return v; } return r[LANG()] || r["zh-Hant"]; };
  try { if (window.WarmthI18n && window.WarmthI18n.extend) window.WarmthI18n.extend(DICT); } catch { /* 略過 */ }

  // ---------- 連線位置與登入 ----------
  // 設定頁在 iframe 裡：自己沒載登入設定時，向上層（同網域）借
  const up = (k) => { for (const w of [window, window.parent, window.top]) { try { if (w && w[k]) return w[k]; } catch { /* 不同網域 */ } } return null; };
  const cfg = () => up("YOWEN_AUTH_CONFIG") || {};
  const fnUrl = () => { const sb = String(cfg().supabaseUrl || "").replace(/\/+$/, ""); return sb ? sb + "/functions/v1/moss-live" : ""; };
  const wsUrl = () => fnUrl().replace(/^http/, "ws");
  function storedToken() { try { const s = JSON.parse(localStorage.getItem("yowen_supabase_auth_v1") || "null"); const tk = s && (s.access_token || (s.currentSession && s.currentSession.access_token)); return tk ? String(tk) : ""; } catch { return ""; } }
  async function token() { try { const Y = up("YowenID"); if (Y && typeof Y.accessToken === "function") return (await Y.accessToken()) || storedToken(); } catch { /* 略過 */ } return storedToken(); }

  let probeCache = null;
  async function probe(force) {
    if (!force && probeCache && Date.now() - probeCache.at < 60_000) return probeCache.v;
    const u = fnUrl();
    let v = { deployed: false, configured: false };
    if (u) try { const r = await fetch(u, { cache: "no-store" }); const j = r.ok ? await r.json() : null; if (j && j.ok) v = { deployed: true, configured: !!j.configured }; } catch { /* 沒部署 */ }
    probeCache = { at: Date.now(), v };
    return v;
  }
  async function voices() {
    const u = fnUrl(); if (!u) return [];
    const tk = await token(); if (!tk) return [];
    try { const r = await fetch(u + "?voices=1", { headers: { Authorization: "Bearer " + tk }, cache: "no-store" }); const j = await r.json(); return r.ok && Array.isArray(j.voices) ? j.voices : []; } catch { return []; }
  }
  const enabled = () => (window.WarmthRhythm?.engine?.() || ls.get("yw_call_engine")) === "moss";
  const setEngine = (v) => window.WarmthRhythm ? window.WarmthRhythm.setEngine(v||"hybrid") : ls.set("yw_call_engine", v === "moss" ? "moss" : "");

  // ---------- 角色 → persona.prompt ----------
  function speakLang(ch) {
    const d = (ch && ch.data) || {};
    const n = d.nativeLang && (typeof d.nativeLang === "string" ? d.nativeLang : d.nativeLang.code);
    if (n && n !== "zh") return n;
    const v = String((d.voice && d.voice.language) || "").toLowerCase();
    if (/^ja/.test(v)) return "ja"; if (/^ko/.test(v)) return "ko"; if (/^en/.test(v)) return "en"; if (/^zh-hk|^yue/.test(v)) return "yue"; if (/^fr/.test(v)) return "fr"; if (/^es/.test(v)) return "es";
    return "zh";
  }
  const str = (v) => (v == null ? "" : typeof v === "string" ? v.trim() : Array.isArray(v) ? v.map(str).filter(Boolean).join("、") : typeof v === "object" ? Object.values(v).map(str).filter(Boolean).join("；") : String(v));
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  function personaPrompt(ch, me) {
    const d = (ch && ch.data) || {}, L = [];
    const add = (k, v, n) => { const s = str(v); if (s) L.push(k + "：" + clip(s, n || 600)); };
    L.push("你是「" + (ch.name || "TA") + "」。");
    add("年齡", d.age, 20); add("性別", d.gender, 20); add("職業", d.occupation, 80); add("和對方的關係", d.relation, 120);
    add("人設", d.persona, 1400); add("外貌", d.appearance, 500); add("背景", d.background, 1600);
    const sp = d.speech || {};
    add("口癖", sp.catchphrases, 200); add("說話方式", sp.notes, 300); if (sp.callUser) L.push("你叫對方「" + str(sp.callUser) + "」。"); else if (me) L.push("對方叫「" + me + "」。");
    add("喜歡", d.likes, 300); add("討厭", d.dislikes, 300); add("雷點", d.landmines, 200); add("絕對不做", d.neverDo, 300);
    return clip(L.join("\n"), 8000);
  }
  function instructions(ch,sense,safety="") {
    const R=window.WarmthRhythm;
    const voice=R?.profile(ch?.id);
    const language=sense?.policy(ch);
    return [
      "你是餘溫的 AI 角色，維持人設與自然口語，不宣稱自己是真人。不假裝能看見畫面、讀取私人訊息或執行外部操作。",
      "只說電話裡聽得到的句子，勿朗讀標記。避免親密或性話題，未經請求不索取個人資料，不猜測身分、籍貫或心理狀態。",
      "對方在思考、補充、要求暫停、和別人說話或只是發出噪音時安靜等待。等聽到完整發言再簡短回應。只做口語交流，不演唱或重現既有歌曲與歌詞。",
      voice&&R.rules(voice.p,voice.m),
      language?.mode==="auto"?"隨最新完整發言的主要語言回覆，引用或借詞不換語言。明確指定回覆語言的指示優先。":language?.prompt,
      safety
    ].filter(Boolean).join("\n");
  }

  // ---------- 聲音：擷取（16 kHz S16LE）與播放（24 kHz） ----------
  const WORKLET = `class P extends AudioWorkletProcessor{constructor(){super();this.r=sampleRate/16000;this.p=0;this.b=new Int16Array(320);this.i=0;this.mute=false;this.port.onmessage=e=>{if(e.data&&'mute'in e.data){this.mute=!!e.data.mute;this.i=0;this.b.fill(0)}}}
process(ins){const x=ins[0]&&ins[0][0];if(!x||this.mute)return true;let p=this.p;while(p<x.length){const i=Math.floor(p),f=p-i,a=x[i],b=i+1<x.length?x[i+1]:a;let s=this.mute?0:a+(b-a)*f;s=s<-1?-1:s>1?1:s;this.b[this.i++]=s<0?s*32768:s*32767;if(this.i===320){this.port.postMessage(this.b.buffer,[this.b.buffer]);this.b=new Int16Array(320);this.i=0}p+=this.r}this.p=p-x.length;return true}}
registerProcessor('yw-moss-cap',P);`;

  let sess=null;
  const supported=()=>!!(window.AudioContext||window.webkitAudioContext)&&!!window.WebSocket&&!!navigator.mediaDevices?.getUserMedia;
  const stopTracks=m=>m?.getTracks?.().forEach(t=>{ t.onended=null;try { t.stop(); } catch {} });
  const owner=()=>window.YWIdn?.isCurrent?.()!==false;
  const cancelled=()=>new Error("cancelled");
  class Session {
    constructor({x,id,ch,notify,failed,store,sense,caption,device}) {
      sess?.close();
      Object.assign(this,{x,id,ch,notify,failed,store,sense,caption,device});
      this.ws=null;this.connected=false;this.closed=false;this.phase="connecting";this.muted=false;
      this.silent=false;this.userSpeaking=false;this.playing=false;this.blocked=false;
      this.inLevel=0;this.outLevel=0;this.voiceFrames=0;this.drops=0;
      this.q=[];this.next=0;this.rate=24000;
      this.mic=null;this.cap=[];this.node=null;
      this.runs=new Map();this.retired=new Set();this.inputs=new Set();
      this.lastRun="";this.suppress=false;this.pendingText="";this.fragments="";this.safety="";
      this.signal=new AbortController();
      sess=this;
    }
    valid(){return !this.closed&&sess===this&&owner();}
    check(){if(!this.valid()) {this.close();throw cancelled();}}
    state(p){
      if (!this.valid()||this.phase===p) return;
      this.phase=p;this.notify(this);
    }
    send(o) {
      if (!this.valid()||this.ws?.readyState!==1) return false;
      try {
        this.ws.send(o instanceof ArrayBuffer?o:JSON.stringify(o));
        return true;
      } catch { this.fail("network");return false; }
    }
    clearCaption(run) {
      if (run && run!==this.sub?.run) return;
      this.sub?.task.abort();
      this.sub=null;
    }
    // Keep translation off the third-party route. A missing installed model
    // leaves the received caption in place and never changes the audio path.
    async subtitle(run,row) {
      const L=window.WarmthPolyglot,policy=this.sense?.policy(this.ch);
      if (!row.final||!this.caption||!policy?.caption||!L?.catalogue[policy.caption]) return;
      const spoken=L.detect(row.text,policy.locale,this.sense.prefs);
      if (spoken.primary===policy.caption && !spoken.mixed) return;
      const task=new AbortController(),sub=this.sub={run,task};
      const text=await L.deviceSubtitle(row.text,spoken.primary,policy.caption,task.signal);
      if (!this.valid()||this.sub!==sub) return;
      this.sub=null;
      if (text) {
        row.sub=text.slice(0,800);
        if (row.phrase) row.phrase.sub=row.sub;
        this.caption(policy.captions==="both"?row.text:"",text);
      } else if (!this.localNotice) {
        this.localNotice=true;
        this.x.toast?.({title:"已保留原文",body:"MOSS 僅使用裝置字幕翻譯，目前無法翻譯這組語言。"});
      }
    }
    configure() {
      this.clearCaption();
      if (!this.valid()||this.ws?.readyState!==1) return;
      this.send({action:"session.update",session:{
        persona:{name:clip(this.ch.name||"TA",90),prompt:personaPrompt(this.ch)},
        instructions:instructions(this.ch,this.sense,this.safety)
      }});
    }
    async start() {
      this.check();
      const u=wsUrl();
      if (!/^wss:\/\//.test(u)) throw new Error("config");
      const AC=window.AudioContext||window.webkitAudioContext;
      this.ac=new AC({latencyHint:"interactive"});
      await this.ac.resume(); this.check();
      this.routeOutput(this.ac);
      const tk=await token(); this.check();
      if (!tk) throw new Error("login");
      // A late device permission cannot attach or incur a bill.
      const options={echoCancellation:true,noiseSuppression:this.sense?.prefs.noise!==false,autoGainControl:true,channelCount:1};
      if(this.device) options.deviceId={exact:this.device};
      let mic;
      try {mic=await navigator.mediaDevices.getUserMedia({audio:options});}
      catch(e) { throw new Error(e.name==="NotAllowedError"?"permission":"device"); }
      if (!this.valid()) {stopTracks(mic);throw cancelled();}
      this.mic=mic;
      for (const t of mic.getAudioTracks()) t.onended=()=>this.fail("device");
      await this.capture(this.ac);
      this.check();
      const voice=ls.get("warmth.local.call.mossVoice")||ls.get("yw_moss_voice");
      const ws=this.ws=new WebSocket(u,["warmth-moss","bearer."+tk]);
      ws.binaryType="arraybuffer";
      let step="attach";
      this.timer=setTimeout(()=>this.fail("timeout"),15000);
      ws.onopen=()=>this.send({action:"attach_session",session_id:null});
      ws.onerror=()=>this.fail("network");
      ws.onclose=e=>this.fail(e.code===4003?"config":e.code===4001?"login":"disconnected");
      ws.onmessage=ev=>{
        if (!this.valid()) return this.close();
        if (typeof ev.data!=="string") {
          if (this.connected) this.audio(ev.data);
          return;
        }
        if (ev.data.length>262144) return this.fail("service");
        let event;
        try {event=JSON.parse(ev.data);} catch {return;}
        if (!event||typeof event.action!=="string") return;
        const a=event.action,d=event.data||{};
        if (a==="warmth.error"||a==="error"||d.error) {
          this.fail(d.code==="auth"?"login":d.code==="no_key"?"config":"service");return;
        }
        if (a==="session.closed") {this.fail("disconnected");return;}
        if (this.connected) {this.event(a,d);return;}
        if(step==="attach"&&a==="session_attached"){
          this.sid=d.session_id||"";
          if (voice && voice!=='default') {step="voice";this.send({action:"change_voice",voice_name:voice});}
          else {step="update";this.configure();}
        } else if(step==="voice"&&a==="voice_changed"){
          step="update";this.configure();
        } else if(step==="update"&&a==="session.updated"){
          step="media";
          this.send({action:"media.configure",output_audio:{format:"pcm16",sample_rate:24000}});
        } else if(step==="media"&&a==="media.configured"){
          const rate=d.output_audio?.sample_rate||24000;
          if(![16000,22050,24000,44100,48000].includes(rate)) return this.fail("service");
          this.rate=rate;clearTimeout(this.timer);
          this.connected=true;step="live";this.setMute(false);
        }
      };
    }
    async changeInput(device) {
      if (!this.connected||!this.valid()||this.muted||this.switching) return false;
      let stream;
      this.switching=true;
      try {
        const audio={echoCancellation:true,noiseSuppression:this.sense?.prefs.noise!==false,autoGainControl:true,channelCount:1};
        if(device) audio.deviceId={exact:device};
        stream=await navigator.mediaDevices.getUserMedia({audio,video:false});
        if (!this.valid()||this.muted||!stream.getAudioTracks().length) return false;
        const source=this.ac.createMediaStreamSource(stream);
        source.connect(this.node);this.cap[0].disconnect();this.cap[0]=source;
        stopTracks(this.mic);this.mic=stream;
        stream.getAudioTracks()[0].onended=()=>this.fail("device");
        this.device=device;return true;
      } catch {return false;}
      finally {if(stream!==this.mic) stopTracks(stream);this.switching=false;}
    }
    async capture(ac) {
      let work=!!(ac.audioWorklet&&window.AudioWorkletNode);
      if (work) {
        const url=URL.createObjectURL(new Blob([WORKLET],{type:"application/javascript"}));
        try {await ac.audioWorklet.addModule(url);} catch {work=false;}
        finally {URL.revokeObjectURL(url);}
      }
      this.check();
      const source=ac.createMediaStreamSource(this.mic);
      const sink=ac.createGain();sink.gain.value=0;
      this.cap=[source,sink];
      let node;
      if (work) {
        node=new AudioWorkletNode(ac,"yw-moss-cap",{numberOfInputs:1,numberOfOutputs:1,channelCount:1});
        node.port.onmessage=e=>this.captureFrame(e.data);
      } else {
        node=ac.createScriptProcessor(1024,1,1);
        const r=ac.sampleRate/16000;let p=0,out=new Int16Array(320),i=0;
        node.onaudioprocess=e=>{
          if (!this.connected||this.muted||this.closed) { i=0;p=0;return; }
          const data=e.inputBuffer.getChannelData(0);
          for(;p<data.length;p+=r) {
            const k=Math.floor(p),frac=p-k;
            const value=Math.max(-1,Math.min(1,data[k]*(1-frac)+(data[k+1]??data[k])*frac));
            out[i++]=value<0?value*32768:value*32767;
            if (i===320) { this.captureFrame(out.buffer);out=new Int16Array(320);i=0; }
          }
          p-=data.length;
        };
      }
      this.node=node;this.cap.push(node);
      source.connect(node);node.connect(sink);sink.connect(ac.destination);
    }
    captureFrame(buffer) {
      if (!this.valid()||this.muted||!this.connected||this.ws?.readyState!==1) return;
      // Do not replay a backlog several seconds late on a poor connection.
      if (this.ws.bufferedAmount>32000) {
        if (++this.drops>=85) this.fail("network");
        return;
      }
      this.drops=0;
      const pcm=new Int16Array(buffer);
      const input=this.wave||(this.wave=new Float32Array(320));
      let energy=0;
      for(let i=0;i<Math.min(320,pcm.length);i++) {input[i]=pcm[i]/32768;energy+=input[i]**2;}
      this.inLevel=Math.sqrt(energy/320);
      if (this.inLevel>.018) {
        if (++this.voiceFrames>2&&!this.userSpeaking) {
          this.userSpeaking=true;this.sense?.start();
          if(!this.playing) this.state("hearing");
        }
        this.gap=0;this.sense?.sample(input,16000);
      } else {
        this.voiceFrames=0;
        if (this.userSpeaking&&++this.gap>=6) {
          this.userSpeaking=false;this.sense?.pause();
          if (!this.playing) this.idle();
        }
      }
      this.send(buffer);
    }
    idle(){
      this.state(this.playing?"speaking":this.muted?"muted":this.suppress?"waiting":this.userSpeaking?"hearing":"listening");
    }
    routeOutput(ac) {
      const gain=this.gain=ac.createGain();
      gain.gain.value=this.silent?0:1;
      const analyser=ac.createAnalyser();analyser.fftSize=512;
      gain.connect(analyser);analyser.connect(ac.destination);
      this.output={spectrum:b=>analyser.getByteFrequencyData(b)};
      const wave=new Float32Array(512);
      this.poll=setInterval(()=>{
        if (!this.playing||this.closed) {this.outLevel=0;return;}
        analyser.getFloatTimeDomainData(wave);
        let sum=0;for (let i=0;i<wave.length;i++) sum+=wave[i]*wave[i];
        this.outLevel=Math.sqrt(sum/wave.length);
      },32);
    }
    speaker(on) {
      this.silent=!on;
      if(this.gain) this.gain.gain.value=on?1:0;
      this.notify(this);
    }
    setMute(value) {
      if (!this.valid()) return;
      this.muted=!!value;
      for(const t of this.mic?.getTracks()||[]) t.enabled=!this.muted;
      try {this.node?.port?.postMessage({mute:this.muted});} catch {}
      this.send({action:"mic_state",enabled:!this.muted});
      if(this.muted) {this.clearCaption();this.inLevel=0;this.userSpeaking=false;this.sense?.pause();}
      this.x.mic(!this.muted);
      this.idle();this.notify(this);
    }
    remember(set,id) {
      if(!id) return;
      set.add(id);if(set.size>64) set.delete(set.values().next().value);
    }
    heard(a,d) {
      if (this.muted) return;
      const text=clip(String(d.text||"").trim(),3000);
      const id=d.turn_id||d.item_id;
      if(!text||id&&this.inputs.has(id)) return;
      this.clearCaption();
      if (a==="input.transcript.updated") {
        this.sense?.partial(text,{speaking:this.playing});
        this.x.mine(text);return;
      }
      this.remember(this.inputs,id);
      const next=this.sense?.plan(text,{endpoint:true},{speaking:this.playing,expectAnswer:!!this.safety&&!this.fragments});
      if (next?.action==="ignore") {
        this.x.mine(this.fragments);
        if (next.kind!=="feedback") {this.suppress=true;this.interrupt();}
        return;
      }
      if(next?.action==="hold"||next?.action==="cancel") {
        this.suppress=true;this.interrupt();
        if(["open","held"].includes(next.kind)) this.fragments=clip((this.fragments+" "+text).trim(),4000);
        if (next.action==="cancel") { this.fragments="";this.sense.clear(); }
        this.x.mine(this.fragments||text);this.idle();return;
      }
      this.suppress=false;
      const line=(this.fragments+(next?.kind==="resume"&&this.fragments?"":" "+text)).trim();
      this.fragments="";
      this.sense?.commit(line);
      this.x.mine(line);
      const status=this.store?.append("user",line);
      this.safety=status||"";
      this.configure();
    }
    continueListening() {
      if (!this.valid()||this.userSpeaking) return false;
      // MOSS does not accept text turns. Unlock the next spoken turn only.
      this.suppress=false;this.sense?.clear();this.idle();return true;
    }
    event(a,d) {
      if (a.startsWith("input.transcript.")) {
        if (/^input\.transcript\.(updated|done|revised)$/.test(a)) this.heard(a,d);
        return;
      }
      const id=d.run_id||this.lastRun;
      if (!id||this.retired.has(id)) return;
      if (this.suppress||a==="response.interrupted"||a==="response.audio.stop"||
          a==="response.ended"&&d.status!=="completed") {
        this.stopRun(id,d.turn_id);return;
      }
      let row=this.runs.get(id);
      if (!row) {
        if(this.runs.size>=8) this.stopRun(this.runs.keys().next().value);
        this.runs.set(id,row={turn:d.turn_id||"",text:"",started:false,done:false});
      }
      this.lastRun=id;
      if (a==="response.audio.context") {
        this.ctxNext={run:id,turn:row.turn,chunk:d.chunk_id};
      } else if (a==="response.audio.done") {
        row.done=true;this.maybeCompleted(id);
      } else if (a==="output.transcript.updated"||a==="output.transcript.done") {
        const text=clip(String(d.text||""),4000);
        if(text) {
          this.clearCaption();
          row.text=text;row.final=a.endsWith(".done");
          if (this.caption) this.caption("",text); else this.x.line(text);
          if(row.final) this.subtitle(id,row);
          this.maybeCompleted(id);
        }
      }
    }
    audio(buf) {
      const c=this.ctxNext;this.ctxNext=null;
      if (!c||!this.runs.has(c.run)||this.suppress||!this.valid()) return;
      if(!buf?.byteLength||buf.byteLength%2||buf.byteLength>this.rate*20||this.q.length>=256||
          this.next-this.ac.currentTime>30) return this.fail("network");
      const pcm=new Int16Array(buf);
      const ab=this.ac.createBuffer(1,pcm.length,this.rate);
      const data=ab.getChannelData(0);
      for(let i=0;i<pcm.length;i++) data[i]=pcm[i]/32768;
      const node=this.ac.createBufferSource();node.buffer=ab;node.connect(this.gain);
      // Only increase the playout lead at a real underrun, never stretch
      // or overlap PCM that has already been scheduled.
      const now=this.ac.currentTime;
      const late=this.q.length&&now>this.next+.008;
      this.lead=this.sense?.prefs.adapt?
        late?Math.min(.14,(this.lead||.022)+.014):Math.max(.022,(this.lead||.022)-.0003):.022;
      const at=this.next>now?this.next:now+this.lead;
      const item={node,at,dur:ab.duration,...c};
      this.next=at+ab.duration;
      node.onended=()=>{
        const i=this.q.indexOf(item);
        if (i<0||!this.valid()) return;
        this.q.splice(i,1);node.disconnect();
        this.send({action:"playback.chunk.completed",run_id:c.run,turn_id:c.turn,chunk_id:c.chunk});
        this.maybeCompleted(c.run);
      };
      this.q.push(item);
      this.runs.get(c.run).started=true;
      this.playing=true;this.state("speaking");
      try {node.start(at);} catch {this.fail("service");}
    }
    maybeCompleted(id) {
      const row=this.runs.get(id);
      if (!row?.done||this.q.some(c=>c.run===id)) return;
      if (!row.played) {
        this.send({action:"playback.completed",run_id:id,turn_id:row.turn});
        row.played=true;this.playing=!!this.q.length;
        this.idle();
      }
      if(!row.started||!row.final||!row.text||!this.valid()) return;
      this.store.append("char",row.text,row);
      this.runs.delete(id);this.remember(this.retired,id);
    }
    stopRun(run,turn) {
      this.clearCaption(run);
      if (!run||this.retired.has(run)) return;
      const now=this.ac?.currentTime||0,head=this.q.find(c=>c.run===run);
      if(this.ctxNext?.run===run) this.ctxNext=null;
      const played=head?Math.max(0,Math.min(head.dur,now-head.at)*1000):0;
      this.q=this.q.filter(c=>{
        if(c.run!==run) return true;
        c.node.onended=null;
        try {c.node.stop();c.node.disconnect();} catch {}
        return false;
      });
      this.runs.delete(run);this.remember(this.retired,run);
      if (!this.q.length) this.next=0;
      this.send({action:"playback.stopped",run_id:run,turn_id:turn||head?.turn||"",played_audio_ms:Math.round(played)});
      this.playing=!!this.q.length;this.idle();
    }
    interrupt() {
      this.clearCaption();
      const playing=this.playing;
      for (const run of Array.from(this.runs.keys())) this.stopRun(run);
      if (playing) this.x.line("");
      this.idle();return playing;
    }
    fail(code) {
      if(!this.valid()) return;
      this.close();
      this.failed(code);
    }
    close() {
      if (this.closed) return;
      this.closed=true;this.connected=false;
      clearTimeout(this.timer);clearInterval(this.poll);
      this.clearCaption();
      this.signal.abort();
      this.q.splice(0).forEach(c=>{c.node.onended=null;try {c.node.stop();c.node.disconnect();} catch {}});
      this.runs.clear();this.inputs.clear();this.retired.clear();this.ctxNext=null;
      this.fragments=this.pendingText="";
      stopTracks(this.mic);this.mic=null;
      if(this.node?.port) {this.node.port.onmessage=null;this.node.port.close();}
      else if(this.node) this.node.onaudioprocess=null;
      this.node=null;this.wave=null;
      for (const node of this.cap) try {node.disconnect();} catch {}
      this.cap=[];this.gain?.disconnect();
      this.ac?.close()?.catch(()=>{});this.ac=null;
      if (sess===this) sess=null;
      const ws=this.ws;this.ws=null;
      if (ws) {
        ws.onmessage=ws.onopen=ws.onerror=ws.onclose=null;
        try {if(ws.readyState===1) ws.send(JSON.stringify({action:"session.close"}));} catch {}
        try {ws.close();} catch {}
      }
    }
  }
  function hook() {
    if(!window.YWCall) return false;
    window.YWCall.__moss=true;
    return true;
  }
  if (!hook()) window.addEventListener("yw:call-runtime",hook,{once:true});
  window.addEventListener("pagehide",()=>sess?.close());
  document.addEventListener("yw:owner-leaving",()=>sess?.close());
  window.YWMossLive={
    enabled,setEngine,probe,voices,t,Call:Session,supported,
    get active() { return sess?{id:sess.id,muted:sess.muted,queued:sess.q.length,connected:sess.connected}:null; },
    _persona:personaPrompt,_instructions:instructions,_speakLang:speakLang
  };
})();
