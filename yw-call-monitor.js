/* YWCall: 一對一通話。行為與測試見 docs/voice-os.md。
   speak(x, line, ch) 播放開場，send(x, text) 串流回覆，toggleMic(x) 開關麥克風。
   x = {id, ch, me, line, mine, mic, typing, toast}。離開時請 stop(id)。
   通話中的歌唱由 sing(text) 和 state.song 控制。各階段時間見 turns。
   字幕與通話紀錄共用 YWTurn.caption。原文的 [[zh …]] 只顯示，不朗讀。
   發言偵測與控制標記參考 Earshot「聽著呢」，出處與授權見 yw-call-turn.js。
   設定（localStorage，語音設定頁「通話」可以改）：
     yw_call_fast="off" 關掉低延遲／yw_call_barge="off" 開口不打斷／yw_call_wait="off" 不讓模型判斷說完沒有／yw_call_hum="off" 不要「嗯」
     yw_call_sub="zh|orig" 外語角色的字幕只顯示中文／只顯示原文（預設兩種並列）
     yw_call_danmu="off" 視訊時字幕不往上飄／yw_call_see="off" 視訊時不讓 TA 看見我／yw_call_snap="on" TA 可以抓拍（這三個在 yw-call-extras.js）
     yw_call_idle="off" 安靜時不自己找話說／yw_call_idle_pace="more" 多一點（預設少一點）／yw_call_bye="7|10|15|30|off" 安靜幾分鐘後道別（預設 10）
   除錯與測試：yw_call_sing_max="毫秒" 唱歌準備的上限；yw_call_debug="1" 把時間標記印在 console；yw_call_idle_scale="0.02" 把安靜時間表加速；yw_call_night="1|0" 強制夜裡／白天。
   時間標記（講完 → 辨識回來 → 送出 → 模型第一個字 → 第一段語音開始播）記在 YWCall.turns。 */
(() => {
  "use strict";
  // A retry may win a race with a slow previous module load.
  if (window.YWCall) return;
  const $ = (s, el = document) => el.querySelector(s);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const lsGet = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
  const T = window.YWTurn || null;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const core = (t) => String(t || "").replace(/[\s，。、,.!?！？…~～—\-：:；;「」『』"'“”（）()]/g, "");
  const stripAll = (t) => String(t || "").replace(/\[\[[^\]]*\]\]/g, "");
  // 餵給分句器之前：控制標記照刪，字幕標記 [[zh …]] 留著（只說原文的角色回「原文 [[zh 中文]]」，分句器拆開：聲音只念原文、畫面顯示中文）
  const stripCtrl = (t) => String(t || "").replace(/\[\[(?!\s*(?:zh(?![a-z])|中文|字幕))[^\]]*\]\]/gi, "");
  // 給人看的字：控制標記、語氣標記、括號動作、表情符號都拿掉
  const clean = (t) => (T ? T.caption(t) : stripAll(t).replace(/[（(][^）)]{0,40}[）)]/g, "").replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "")).replace(/[ \t]+/g, " ").replace(/ +([，。！？、…；：～」』）])/g, "$1").trim();
  // Caption and interruption history share the same spacing. Keep CJK
  // and Southeast Asian word boundaries tight. Latin, Cyrillic, Hangul
  // and Arabic need spaces even when they don't start with an ASCII letter.
  const unspaced=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Khmer}\p{Script=Lao}\p{Script=Myanmar}]/u;
  function glue(a,b) {
    if (!a||!b) return a||b||"";
    const tight=/[。！？，、；：～」』）\s]$/u.test(a)||/^[\s，。！？、…；：,.:;!?」』”）)]/u.test(b)||
      unspaced.test(String.fromCodePoint(b.codePointAt(0)))&&
      (unspaced.test(a.slice(-2))||/[.,!?;:~…”)ー]$/u.test(a));
    return a+(tight?"":" ")+b;
  }
  const join = (a, b) => (T ? T.joinSaid(a, b) : !a ? b : !b ? a : a.replace(/[，,。.\s]+$/, "") + "，" + b);
  const hint = (code) => { try { if (window.YWVoiceHint) return window.YWVoiceHint(code); } catch { /* 略過 */ } return { title: "麥克風沒有開成功", body: "可以先用打字跟 TA 說話。" }; };

  const opt = {
    fast: () => S.tone ? S.tone.m !== "studio" : lsGet("yw_call_fast") !== "off",
    barge: () => (lsGet("warmth.local.call.barge")||lsGet("yw_call_barge")) !== "off",
    wait: () => !!T && (S.sense ? S.sense.prefs.semantic : lsGet("yw_call_wait") !== "off"),
    hum: () => !!T && lsGet("yw_call_hum") === "on",
    idle: () => !!T && lsGet("yw_call_idle") === "on",
    sub: () => { if (S.language) return ({translated:"zh",original:"orig",both:"both"})[S.language.captions]||"orig";
      const v = lsGet("yw_call_sub"); return v === "zh" || v === "orig" ? v : "both"; },
    pace: () => (lsGet("yw_call_idle_pace") === "more" ? "more" : "calm"),
    byeMin: () => { const v = lsGet("yw_call_bye"); if (v === "off") return 0; const n = parseFloat(v); return n > 0 ? n : 10; },
    scale: () => { const n = parseFloat(lsGet("yw_call_idle_scale")); return n > 0 ? n : 1; },
    night: () => { const v = lsGet("yw_call_night"); return v === "1" ? true : v === "0" ? false : T ? T.isNight() : false; },
  };
  const PATIENT = T ? T.PATIENT_PAUSE_MS : 2200, GIVE_UP = T ? T.PATIENT_GIVE_UP_MS : 4000;
  const HUM_MS = 1200;        // 送出後這麼久模型還沒寫出第一句：先「嗯」一聲
  const HUM_MAY_MS = 2400;    // 用說的、可能還沒說完（模型可能回「等」）：等久一點才「嗯」，免得先出聲又安靜下來
  const HUM_GAP_MS = 1500;    // 首句語音還在合成時才考慮應一聲
  const HUM_SPACING_MS = 6000;
  const HUM_MAX_S = 1.5;      // 小聲音最長這麼久
  const GATE_MS = 400;        // TA 還在想時，使用者出聲累積這麼久：是在接著說（短促的雜音到不了）

  // ---------- 狀態 ----------
  const S = {
    id: "", x: null, ch: null, voice: null, micOn: false, stopListen: null, engine: "",
    turnNo: 0, reader: null, genDone: true, said: [], lineAll: "", acc: "", mergeT: 0, holdT: 0, held: false, cutHeard: null,
    phase: "idle", userVoice: false, pend: null,
    prefix: "", patient: false, patientT: 0, asked: "", gate: false, gateT: 0, gateWait: null, overlap: false,   // 話輪
    stay: false, waitMode: false, hangAfter: "", leaving: false, graceT: 0,                                      // 掛電話
    quietSince: 0, idleStage: 0, idleT: 0, byeT: 0, lastIdle: "", still: false,                                   // 安靜
    lastEnd: 0, lastRest: 0, lastSpace: 0, lastText: "", carry: "", tone:null, receipt:null, deliberate:false, bringBack:false,
    mutedOutput:false, captions:true, lastVoiceAt:0, guardVoice:0, waitResult:false, draft:"",
    sense:null, language:null, action:null, revision:null, fallback:"", lastPolicy:null,
  };
  const rhythm = () => window.WarmthRhythm;
  function tune(text="") {
    S.tone=rhythm()?.profile(S.ch?.id,text,S.language?.mode,S.language?.delivery)||null;
  }
  function track(id,n,callback) {
    if (S.id===id && S.turnNo===n && typeof callback==="function") S.receipt=callback;
  }
  const turns = [];
  // A four-bar solo take may own the mic only while voice recognition
  // and remote audio are both off. Never use the AI/RTC stream as input.
  let rehearsal=null;
  function reserveSolo(id,score) {
    const safe=()=>{
      const track=musicState();
      return !!id&&id===S.id&&!!score&&score===track.score&&track.mode==="hum"&&
        track.rights?.origin==="local-score"&&track.rights.vocal==="synth"&&
        !S.live&&!S.micOn&&!S.stopListen&&!S.screen&&!S.userVoice&&!S.mutedOutput&&
        !window.YWSTT?.stream&&!S.leaving&&!S.hangAfter&&!G.on&&!F.playing&&!S.cardSing&&
        S.phase==="idle"&&!talking()&&!viewHidden&&!document.hidden&&!!callView?.isConnected&&
        window.YWIdn?.isCurrent?.()!==false;
    };
    if(rehearsal||!safe())return;
    const ctrl=rehearsal=new AbortController();
    clearIdle();
    ctrl.signal.addEventListener("abort",()=>{
      if(rehearsal===ctrl)rehearsal=null;
    },{once:true});
    return {
      signal:ctrl.signal,
      valid:()=>ctrl===rehearsal&&safe(),
      release(){
        if(rehearsal!==ctrl)return;
        ctrl.abort();
        if(S.id===id&&S.phase==="idle") {heard();armIdle();}
      }
    };
  }
  let turn = null;
  function mark(k, at) {
    if (!turn || turn.t[k] != null) return;
    turn.t[k] = at || Date.now();
    if (k === "audio1") {
      const t = turn.t, d = (a, b) => (t[a] != null && t[b] != null ? t[a] - t[b] : null), base = t.speechEnd != null ? "speechEnd" : "sent";
      turn.ms = { stt: d("sttBack", "speechEnd"), wait: d("sent", "sttBack"), firstToken: d("first", "sent"), firstSentence: d("seg1", "first"), tts: d("tts1Back", "tts1Req"), total: d("audio1", base), from: base, hum: turn.hum || 0 };
      try { reportTurn(t); } catch { /* metrics are optional */ }
      try { document.dispatchEvent(new CustomEvent("yw-call-timing", { detail: turn })); } catch { /* 略過 */ }
      if (lsGet("yw_call_debug") === "1") try { console.log("[call] timing", JSON.stringify(turn.ms)); } catch { /* 略過 */ }
    }
  }
  // Use playback callbacks for end-to-end latency. No identifiers, text,
  // wall-clock timestamps or raw turn objects go to the profiler.
  let timingSource="";
  function reportTurn(t) {
    const measure=rhythm()?.note;
    const note=(key,ms)=>{
      const label={"call-spoken":"spoken","call-typed":"typed","call-first":"firstToken"};
      if (label[key]) measure?.(label[key],ms);
      window.WarmthFluid?.note?.(key,ms);
    };
    if (t.sent>=t.sttBack) measure?.("turnWait",t.sent-t.sttBack);
    if (t.tts1Back>=t.tts1Req) measure?.("synthesis",t.tts1Back-t.tts1Req);
    if (!timingSource || !Number.isFinite(t.sent) ||
        !Number.isFinite(t.audio1) || t.audio1<t.sent) return;
    if (timingSource==="spoken" && Number.isFinite(t.speechEnd) &&
        t.speechEnd<=t.sttBack && t.sttBack<=t.sent)
      note("call-spoken",t.audio1-t.speechEnd);
    if (timingSource==="typed") note("call-typed",t.audio1-t.sent);
    if (t.sent<=t.first && t.first<=t.audio1) note("call-first",t.first-t.sent);
    if (t.sent<=t.tts1Req && t.tts1Req<=t.audio1) note("call-prepare",t.audio1-t.tts1Req);
  }
  function newTurn(options) {
    const pending=S.pend;
    S.pend=null;
    timingSource=options.again || options.idle || options.byVoice==null ? "" :
      options.byVoice ? "spoken" : "typed";
    turn={n:(turns[turns.length-1]?.n || 0)+1,t:{},ms:null,hum:0};
    turns.push(turn);
    if (turns.length>30) turns.shift();
    if (pending && timingSource==="spoken") {
      turn.t.speechEnd=pending.endAt;
      turn.t.sttBack=pending.sttAt;
    }
  }
  const dbg = (...a) => { if (lsGet("yw_call_debug") === "1") try { console.log("[call]", ...a); } catch { /* 略過 */ } };

  const voiceOf = () => S.voice || (S.ch && S.ch.data && S.ch.data.voice) || {};
  const style = () => (T ? T.tagStyle(voiceOf()) : "");
  const cloudVoice = () => { const p = voiceOf().provider; return !!p && p !== "browser"; };
  const talking = () => !!cur || Q.items.length > 0 || !S.genDone;       // TA 這一輪還沒結束（在想、在說、還有句子排著）
  const spoke = () => !!cur || S.said.length > 0;                          // TA 這一輪已經開口了
  const playback = (on) => { try { window.YWSTT && window.YWSTT.playback && window.YWSTT.playback(on); } catch { /* 略過 */ } };

  function setPhase(p) { if(p!=="idle")rehearsal?.abort(); if (S.phase === p) { paint(); return; } S.phase = p; paint(); ensureLoop(); }
  function paint() {
    const call = callView; if (!call?.isConnected) return;
    const speak = S.phase === "speak", think = S.phase === "think", listening = S.phase === "idle";
    const sing = S.phase === "sing", tap = talking() || !!(S.live?.response||S.live?.playing) || F.playing || S.leaving || sing;
    call.classList.toggle("yc-sub-off",S.captions===false);
    call.classList.add("yc-on");
    call.classList.toggle("yc-sing", sing && G.st !== "play");                          // 在準備一首歌
    call.classList.toggle("yc-singing", sing && G.st === "play" && !G.needTap);         // 在唱
    call.classList.toggle("yc-listen", S.micOn);
    call.classList.toggle("yc-hear", S.micOn && S.userVoice && !speak);
    call.classList.toggle("yc-think", think && !S.gate);
    call.classList.toggle("yc-speak", speak && !S.held);
    call.classList.toggle("yc-wait", listening && !!(S.prefix||S.deliberate) && !S.leaving);           // 等你把話說完
    call.classList.toggle("yc-hum", F.playing);                                         // 「嗯」
    call.classList.toggle("yc-still", listening && S.still && !S.prefix && !S.leaving); // 安靜了一陣子
    call.classList.toggle("yc-leave", S.leaving);                                       // 道別了，快掛了
    call.classList.toggle("yc-tap", tap);                                               // 聲波、頭像現在點得動
    if (window.WarmthCallPanel && window.YWCall) window.WarmthCallPanel.paint(call,window.YWCall.state);
    const av = $(".top>div:first-child", call), cv = $(".ywa-callviz canvas", call), lab = S.leaving ? "點一下，先不要掛" : sing ? "點一下，先不唱了" : "點一下打斷";
    [av, cv].forEach((el) => {
      if (!el) return;
      if (tap) { el.setAttribute("role", "button"); el.setAttribute("tabindex", "0"); if (el === av) el.setAttribute("aria-label", lab); else el.dataset.tap = lab; }
      else { el.removeAttribute("tabindex"); if (el === av) { el.removeAttribute("role"); el.removeAttribute("aria-label"); } else { el.setAttribute("role", "img"); delete el.dataset.tap; } }
    });
  }

  // ---------- 出聲：共用播放器（iPhone／iPad 要在點擊當下解鎖過，之後才能隨時播） ----------
  let unlocked = false, warmed = false, silent = "";
  const player = () => window.__ywCallAud || (window.__ywCallAud = new Audio());
  function silentUrl() {
    if (silent) return silent;
    const n = 400, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), W = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    W(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); W(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); W(36, "data"); v.setUint32(40, n * 2, true);
    silent = URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
    return silent;
  }
  function unlock() {
    try {
      const a = player();
      const boot = window.YWAudioUnlock;
      if (boot?.callReady?.(a)) unlocked = true;
      if (!unlocked && !boot?.callPending?.(a) && !cur && !F.playing && (a.paused || a.ended || !a.src)) {
        a.muted = false;
        const warmup = silentUrl();
        // 同一次觸碰會帶來 pointerup、touchend 與 click，重試時沿用已載入的音訊。
        if (a.src !== warmup) a.src = warmup;
        const p = a.play();
        if (p && p.then) p.then(() => { unlocked = true; }, (e) => { if (e && e.name !== "NotAllowedError") unlocked = true; });
      }
    } catch { /* 略過 */ }
    try {
      const ss = window.speechSynthesis;
      if (ss && !warmed && !ss.speaking) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; ss.speak(u); warmed = true; }
    } catch { /* 略過 */ }
  }
  // 開機會用 click() 略過舊開場與導覽，不能在這兩次程式點擊重設同一個播放器。
  // WebKit 可能還在讀取前一段靜音。保留手指放開、點擊與按鍵的實際手勢。
  ["pointerup", "touchend", "click", "keydown"].forEach((t) => document.addEventListener(t, (event) => {
    if (event.isTrusted && (!unlocked || !warmed)) unlock();
  }, { capture: true, passive: true }));

  // WebKit can stall if a very fast first reply replaces the silent
  // gesture clip while the decoder is still opening it. Keep synthesis
  // running; wait only for the shared player we are about to reuse.
  function warmingPlayer() {
    const a = window.__ywCallAud;
    if (!a || a.paused || a.ended) return null;
    return (!unlocked && silent && a.src === silent || window.YWAudioUnlock?.callPending?.(a)) ? a : null;
  }
  function handoff(a,signal) {
    return new Promise(resolve => {
      const events = ["playing","ended","pause","error","abort"];
      const timer = setTimeout(done,600); // a suspended tab can lose media events
      function done() {
        clearTimeout(timer);
        signal.removeEventListener("abort",done);
        for (const event of events) a.removeEventListener(event,done);
        resolve();
      }
      signal.addEventListener("abort",done,{once:true});
      for (const event of events) a.addEventListener(event,done);
    });
  }

  function pauseUntil(ms, signal) {
    if (signal.aborted) return Promise.resolve();
    return new Promise(resolve => {
      const timer = setTimeout(done, ms);
      function done() { clearTimeout(timer); signal.removeEventListener("abort", done); resolve(); }
      signal.addEventListener("abort", done, { once: true });
    });
  }
  // 只有服務明確拒絕的限流才可重試。連線中斷時，供應商可能已合成及計費。
  function discardAudio(r) {
    try { if (!r?.body?.locked) r?.body?.cancel().catch(()=>{}); } catch {}
  }
  const playbackRate=()=>Math.min(1.5,Math.max(.6,(S.tone?.p.speed||1)*(S.language?.rate||1)));
  function utteranceLocale(text) {
    if (!S.language) return "";
    const L=window.WarmthPolyglot,locale=S.language.locale;
    if (S.language.locales.length>1 || S.language.mode==="mix") {
      const d=L.detect(text,locale,S.sense?.prefs);
      if (!d.uncertain && (S.language.mode==="mix"||S.language.locales.includes(d.primary))) return d.primary;
    }
    return locale;
  }
  function voiceNotice(id) {
    S.captions=true;
    S.fallback=window.WarmthPolyglot.name(id)+"暫無相容音色，顯示字幕";
    paint();
  }
  // Prefer shaping the generated speech. Unrecognised engines only get
  // a gentle, pitch-preserving local tempo change. Never do both.
  function cloudPhrasing(v,d) {
    if (!d || !["elevenlabs","openai","fish"].includes(v.provider)) return;
    const rate=Math.round((Number(v.rate)||1)*d.rate*1000)/1000;
    const voice={rate:v.provider==="elevenlabs" ? Math.max(.7,Math.min(1.2,rate)) : Math.max(.5,Math.min(2,rate))};
    if (v.provider==="openai" && d.guide) {
      const existing=String(v.instruct||"").trim();
      const combined=(existing?existing+" ":"")+d.guide;
      if (combined.length<=400) voice.instruct=combined;
    }
    return voice;
  }
  function mediaRate(it) {
    return Math.min(1.5,Math.max(.6,playbackRate()*(it.shape?1:it.delivery?.rate||1)));
  }
  async function synth(text, prev, controller, driver, locale, shape) {
    const signal = controller.signal;
    if (S.mutedOutput) return {silent:true};
    if (locale&&!cloudVoice()) return {browser:true};
    if (S.tone?.p.words) text=rhythm().pronounce(text,S.tone.p);
    let voice;
    if (locale) {
      const L=window.WarmthPolyglot, v=voiceOf();
      if (L.compatibility(locale,v)==="none" || L.compatibility(locale,v)==="unknown"&&
          !["zh","ja","ko","en","es","fr","de","it","pt","yue"].includes(L.root(locale)) && L.locale(v.language)!==locale) {
        if (S.language?.preserve) { voiceNotice(locale); return {silent:true}; }
        return {browser:true};
      }
      voice={language:L.browser(locale),callLocale:locale,callKeepVoice:S.language?.preserve!==false};
    }
    if (shape) voice={...voice,...shape};
    const body = JSON.stringify({ text, voice, stream:driver ? true : undefined, characterId: S.ch && S.ch.id, fast: opt.fast() || undefined, prev: prev ? prev.slice(-240) : undefined });
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      for (let busy = 0; !signal.aborted; busy++) {
        const r = await fetch("/api/tts", { method: "POST", signal, headers: { "content-type": "application/json" }, body });
        if (signal.aborted) { discardAudio(r); break; }
        if (r.status === 200) {
          if (driver?.streamed(r)) return {stream:r,driver};
          const buf = await r.arrayBuffer();
          if (signal.aborted || !buf.byteLength) break;
          return { buf, type: r.headers.get("content-type") || "audio/mpeg" };
        }
        if (r.status === 204 || r.status === 404) return { browser: true };
        let msg = ""; try { msg = String((await r.json()).error || ""); } catch { /* 無錯誤內文 */ }
        if (busy >= 3 || r.headers.get("x-yw-retry") === "handled" || !(r.status === 429 || /錯誤 429/.test(msg))) break;
        const retry = Number(r.headers.get("retry-after")) * 1000;
        if (retry >= 30000) break;
        await pauseUntil(Math.max([500, 1100, 2200][busy], retry || 0), signal);
      }
    } catch { /* 中斷、逾時或讀取失敗，仍在本輪才改用裝置聲音 */ }
    finally { clearTimeout(timer); }
    return { browser: true, failed: true };
  }
  // 這一句的音量包絡（每 40ms 一格）：播放時聲波跟著真的聲音動，不用把播放器接進 Web Audio
  // Audio for cached filler clips is still needed by the caller. Split
  // that case from playback-only data, which can transfer its buffer.
  function envelope(buf, signal, onSpeech) {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC || signal?.aborted) return Promise.resolve(null);
    return new Promise(resolve => {
      let settled = false;
      const failed = () => { settled = true; resolve(null); };
      try {
        const oc = new OC(1, 1, 22050);
        const ok = ab => {
          if (settled) return;
          settled = true;
          if (signal?.aborted) return failed();
          try {
            const d = ab.getChannelData(0);
            const step = Math.max(1, Math.round(ab.sampleRate * 0.04));
            const out = new Float32Array(Math.ceil(d.length / step));
            for (let i = 0; i < d.length; i += step) {
              const e = Math.min(d.length, i + step);
              let sum = 0;
              for (let k = i; k < e; k += 4) sum += d[k] * d[k];
              out[i / step] = Math.min(1, Math.sqrt(sum / Math.max(1, (e - i) / 4)) * 3.2);
            }
            if (onSpeech && out.some(x=>x>.05)) onSpeech(ab);
            resolve(out);
          } catch { failed(); }
        };
        // Implementations support either the callbacks, a Promise, or both.
        const result = oc.decodeAudioData(signal ? buf : buf.slice(0), ok, failed);
        result?.then?.(ok, failed);
      } catch { failed(); }
    });
  }

  // Ordinary TTS files only. Scan exact zeroes on complete PCM frames.
  // A quiet consonant (even +/-1 on the right channel) ends the scan.
  // Keep the provider's file intact. Return Blob parts, not a second PCM copy.
  function pcmEdges(buf) {
    const n=buf?.byteLength;
    if (!n || n<44 || n>8388608) return null;
    const v=new DataView(buf), u16=i=>v.getUint16(i,true), u32=i=>v.getUint32(i,true);
    // Canonical RIFF/WAVE, 16-byte fmt, one data chunk. No offsets to repair.
    if (v.getUint32(0)!==0x52494646 || u32(4)!==n-8 || v.getUint32(8)!==0x57415645 ||
        v.getUint32(12)!==0x666d7420 || u32(16)!==16 || u16(20)!==1 ||
        v.getUint32(36)!==0x64617461 || u32(40)!==n-44 || u16(34)!==16) return null;
    const channels=u16(22), rate=u32(24), size=channels*2;
    if ((channels!==1 && channels!==2) || rate<8000 || rate>96000 ||
        u16(32)!==size || u32(28)!==size*rate || (n-44)%size) return null;
    const samples=(n-44)/size, keep=Math.ceil(rate*.015), min=Math.ceil(rate*.12);
    if (samples<2*min) return null;
    const zero=i=>size===2 ? v.getUint16(44+i*2)===0 : v.getUint32(44+i*4)===0;
    // Long silences may be intentional. Bound work even for a blank file.
    const limit=Math.min(samples,rate*2);
    let head=0, tail=0;
    while (head<limit && zero(head)) head++;
    while (tail<limit && zero(samples-1-tail)) tail++;
    if (head===limit || tail===limit || samples-head-tail<rate*.08) return null;
    const left=head>=min?head-keep:0, right=tail>=min?tail-keep:0;
    if (!left && !right) return null;
    const header=buf.slice(0,44), start=44+left*size, bytes=n-start-right*size;
    const h=new DataView(header);
    h.setUint32(4,36+bytes,true);
    h.setUint32(40,bytes,true);
    // Speech decoders can dither either edge. Count only the played
    // near-silence (at most 48 ms per side, every channel within 4 LSB)
    // against the pause between phrases. Never trim those samples.
    const limitQuiet=Math.min(Math.floor(rate*.048),Math.floor((samples-head-tail)/2));
    function quietFrames(i,step) {
      let frames=0;
      while (frames<limitQuiet) {
        const pos=44+(i+frames*step)*size;
        if (Math.abs(v.getInt16(pos,true))>4 ||
            (channels===2 && Math.abs(v.getInt16(pos+2,true))>4)) break;
        frames++;
      }
      return frames;
    }
    return {parts:[header,new Uint8Array(buf,start,bytes)],
      lead:(head-left+quietFrames(head,1))*1000/rate,
      rest:(tail-right+quietFrames(samples-1-tail,-1))*1000/rate};
  }

  // Reuse a completed file's existing display decode. Require digital
  // silence on every channel, including samples the waveform subsamples.
  function silentTail(ab) {
    const {length,sampleRate,numberOfChannels:channels}=ab;
    if (!(sampleRate>=8000 && sampleRate<=96000 && (channels===1 || channels===2)
        && length>sampleRate*.5)) return null;
    let tail=Math.min(length,2*sampleRate);
    for (let i=0;i<channels;i++) {
      const data=ab.getChannelData(i);
      if (data.length!==length) return null;
      let n=0;
      while (n<tail && data[length-1-n]===0) n++;
      if (n<sampleRate*.4) return null;
      tail=n;
    }
    return tail===Math.min(length,2*sampleRate)?null:
      {duration:length/sampleRate,end:(length-tail)/sampleRate};
  }

  // Finish only after the player has actually traversed the speech.
  // Never seek through a compressed file, wait for a decode, or act on
  // incomplete streams. Removing a queued item aborts its listener.
  function watchTail(me, tail, signal) {
    const a=me.a;
    if (!tail || !a || me.it.state!=="ready" || me.done || signal.aborted) return;
    a.addEventListener("timeupdate",()=>{
      if (me!==cur || me.done || me.gone || me.a!==a || S.held || signal.aborted ||
          a.paused || a.seeking || a.readyState<2 || !Number.isFinite(a.duration) ||
          Math.abs(a.duration-tail.duration)>.04) return;
      const now=a.currentTime, rate=a.playbackRate;
      if (!(rate>=.6 && rate<=1.5 && now>=tail.end+.06+.15*rate && now<a.duration-.05)) return;
      if (me.streaming && (a.buffered.length!==1 || a.buffered.end(0)<a.duration-.04)) return;
      const played=a.played;
      if (played.length!==1 || played.start(0)>.05 || played.end(0)<now-.05) return;
      me.it.heardRest=Math.floor((now-tail.end-.04)*1000/rate);
      me.finish(true);
    },{signal});
  }

  function wantsWave() {
    return !viewHidden && !document.hidden && callView?.isConnected;
  }
  // Only analyse speech we are actually showing. Prefetch and playback
  // share the original Blob. No second request, no waiting for a decode.
  function analysePlaying(me) {
    const it = me.it;
    if (!me.started || !it.waveBlob || it.analysing || !wantsWave()) return;
    const signal = it.controller?.signal;
    if (!signal || signal.aborted) return;
    it.analysing = true;
    const blob = it.waveBlob;
    Promise.resolve().then(() => {
      if (!signal.aborted && wantsWave()) return blob.arrayBuffer();
    }).then(bytes => {
      if (!bytes || signal.aborted || !wantsWave()) return;
      it.waveBlob = null;
      const check=!it.quiet && !it.markedPause && /^audio\/(?:mpeg|mp3)(?:;|$)/i.test(blob.type);
      return envelope(bytes,signal,check?ab=>watchTail(me,silentTail(ab),signal):null);
    }).then(data => {
      if (data && !signal.aborted) it.env = data;
    }).catch(() => { it.waveBlob = null; }).finally(() => { it.analysing = false; });
  }

  // Count only full, quiet frames following audible speech in the
  // display envelope. Do not count silence that was skipped.
  function trailingRest(it) {
    if (it.heardRest!=null) return it.heardRest;
    const end=(it.restMs||0)/mediaRate(it);
    const env=it.env;
    if (!env?.length) return end;
    let i=env.length-1;
    while (i>=0 && env[i]<.009) i--;
    if (i<0 || i>=env.length-2 || !env.some(v=>v>.05)) return end;
    return Math.max(end,Math.min(400,(env.length-i-2)*40/mediaRate(it)));
  }

  // ---------- 回答慢時先輕輕「嗯」一聲：用 TA 自己的聲音預先合成，存在這台裝置（每個角色、每種聲音設定各一份） ----------
  const F = { key: "", items: [], playing: false, done: Promise.resolve(), end: null, at: 0, last: -1, t1: 0 };
  let humDb = null;
  function idb() {
    if (!humDb) humDb = new Promise((res) => { try { const r = indexedDB.open("yw_call_hum", 1); r.onupgradeneeded = () => r.result.createObjectStore("a"); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); } catch { res(null); } });
    return humDb;
  }
  const idbReq = (mode, fn) => idb().then((d) => (d ? new Promise((res) => { try { const q = fn(d.transaction("a", mode).objectStore("a")); q.onsuccess = () => res(q.result == null ? null : q.result); q.onerror = () => res(null); } catch { res(null); } }) : null));
  function clearHum() {
    clearTimeout(F.loadTimer);
    F.controller?.abort(); F.controller = null;
    stopHum();
    for (const x of F.items) URL.revokeObjectURL(x.url);
    F.items = []; F.key = ""; F.last = -1; F.at = 0;
  }
  async function loadHum() {
    if (!T || !opt.hum() || !S.ch || !S.id || S.tone?.p.filler===0) return;
    const v = voiceOf(), id = S.ch.id;
    if (!cloudVoice()) { clearHum(); return; }                // 沒有雲端聲音就不放
    const key = [id, v.provider, v.voiceId || "", v.model || "", v.rate || 1, v.stability == null ? "" : v.stability, v.similarity == null ? "" : v.similarity, opt.fast() ? "f" : "n"].join("|");
    if (F.key === key) return;
    clearHum();
    F.key = key;
    const controller = F.controller = new AbortController(), signal = controller.signal;
    for (const text of T.fillerLines(style())) {
      for (let n = 0; n < 60 && !signal.aborted && Q.items.some(it => it.state === "loading"); n++) await pauseUntil(250, signal);
      if (signal.aborted || !S.id) return;
      let rec = await idbReq("readonly", st => st.get(key + "|" + text));
      if (signal.aborted) return;
      if (!rec || !rec.buf) {
        const timer = setTimeout(() => controller.abort(), 30000);
        try {
          const r = await fetch("/api/tts", { method: "POST", signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ text, characterId: id, fast: opt.fast() || undefined }) });
          if (r.status !== 200 || signal.aborted) return;
          rec = { buf: await r.arrayBuffer(), type: r.headers.get("content-type") || "audio/mpeg", at: Date.now() };
          if (signal.aborted || !rec.buf.byteLength) return;
          idbReq("readwrite", st => st.put(rec, key + "|" + text));
        } catch { return; }
        finally { clearTimeout(timer); }
      }
      const env = await envelope(rec.buf), sec = env ? env.length * 0.04 : 0;
      if (signal.aborted) return;
      if (sec > HUM_MAX_S) continue;                          // 這個聲音把它唸得太長：不用（TA 的回答不該被一聲「嗯」拖住）
      F.items.push({ text, sec, url: URL.createObjectURL(new Blob([rec.buf], { type: rec.type || "audio/mpeg" })) });
    }
    // 這個角色換過聲音設定：舊的那一份丟掉
    idbReq("readonly", (st) => st.getAllKeys()).then((ks) => { if (signal.aborted) return; (ks || []).forEach((k) => { if (String(k).indexOf(id + "|") === 0 && String(k).indexOf(key + "|") !== 0) idbReq("readwrite", (st) => st.delete(k)); }); });
  }
  function hum(my) {
    if (S.mutedOutput || my !== S.turnNo || F.playing || !F.items.length || warmingPlayer() || !opt.hum() || (cur && !cur.done) || S.userVoice || S.gate || S.held || S.leaving) return false;   // cur 播完了還會留著，要看 done
    const now = performance.now();
    const frequency=S.tone?.p.filler??20;
    // A thinking sound is at most a single acknowledgment. Never insert
    // one into a sentence just because the next chunk is still loading.
    if (!frequency || turn?.hum || S.said.length || S.waitResult ||
        F.at && now-F.at<HUM_SPACING_MS*(1+(100-frequency)/50)) return false;
    const pool = F.items.filter((x, i) => i !== F.last), f = pool[Math.floor(Math.random() * pool.length)] || F.items[0];
    F.last = F.items.indexOf(f); F.at = now; F.playing = true;
    if (turn) { turn.hum = (turn.hum || 0) + 1; if (turn.t.hum == null) turn.t.hum = Date.now(); }
    dbg("hum", f.text);
    playback(true);
    F.done = new Promise((res) => {
      const a = player(); let over = false, guard = 0;
      const end = () => { if (over) return; over = true; clearTimeout(guard); F.playing = false; F.end = null; if (a.onended === end) a.onended = null; if (a.onerror === end) a.onerror = null; if (!cur) playback(false); paint(); res(); };
      guard = setTimeout(() => { try { if (!cur) a.pause(); } catch { /* 略過 */ } end(); }, (f.sec ? f.sec * 1000 + 250 : HUM_MAX_S * 1000 + 200));
      F.end = end;
      a.onended = end; a.onerror = end; a.onplaying = null;
      try { a.muted = S.mutedOutput; a.src = f.url; a.preservesPitch=true; a.defaultPlaybackRate=a.playbackRate=playbackRate(); const p = a.play(); if (p && p.catch) p.catch(end); } catch { end(); }
    });
    paint(); ensureLoop();
    return true;
  }
  function stopHum() { clearTimeout(F.t1); if (!F.playing) return; try { player().pause(); } catch { /* 略過 */ } if (F.end) F.end(); }
  function armHum(my, ms) {
    clearTimeout(F.t1);
    if (!opt.hum() || !F.items.length) return;
    F.t1 = setTimeout(() => { if (my === S.turnNo && turn && turn.t.seg1 == null && S.phase === "think") hum(my); }, ms || HUM_MS);
  }

  // ---------- 一句一句排隊播 ----------
  const Q = { items: [], gen: 0, busy: false };
  let cur = null;
  function freeSpeech(it) {
    if (!it || it.released) return;
    it.released = true;
    clearTimeout(it.gapT);
    it.controller?.abort();
    if (it.pendingAudio) { discardAudio(it.pendingAudio);it.pendingAudio=null; }
    if (it.audioUrl) URL.revokeObjectURL(it.audioUrl);
    it.audioUrl = ""; it.controller = it.prep = it.env = it.waveBlob = null;
    it.prev = it.say = ""; // 字幕與通話記錄只需 text / sub
  }
  function prefetch() {
    let flying = 0;
    for (const it of Q.items) if (it.state === "loading") flying++;
    for (const it of Q.items.slice(0, 3)) {      // 只先合成正在說的和後面兩句：被打斷時不會白白合成一大串
      if (flying >= 2) break;                    // 語音服務常常只允許同時兩個請求
      if (it.state) continue;
      it.state = "loading"; flying++;
      if (it.first) mark("tts1Req");
      const gen = Q.gen;
      it.controller = new AbortController();
      // Only the first audible sentence needs an early decoder. Prefetched
      // sentences keep their ordinary file path and two-request limit.
      const driver=!it.prev && !it.quiet && cloudVoice() && window.YWVoiceStream;
      it.prep = synth(it.say, it.prev, it.controller,driver?.supported?.() ? driver : null,it.locale,it.shape).then(r => {
        if (gen !== Q.gen || it.released) { discardAudio(r.stream); return null; }
        if (r.stream) it.pendingAudio=r.stream;
        else it.state = "ready";
        if (it.first) mark("tts1Back");
        prefetch();
        if (!r.buf) return r;
        try {
          const edges=!it.quiet && !it.markedPause && /^audio\/(?:x-)?wav(?:;|$)/i.test(r.type)
            ? pcmEdges(r.buf) : null;
          if (edges) { it.leadMs=edges.lead; it.restMs=edges.rest; }
          it.waveBlob = new Blob(edges?.parts||[r.buf], { type: r.type });
          it.audioUrl = URL.createObjectURL(it.waveBlob);
          return { url: it.audioUrl };
        } catch { return { browser: true, failed: true }; }
      });
    }
  }
  function enqueue(raw, o) {
    raw = stripAll(raw);
    if (S.carry) { raw = S.carry + raw; S.carry = ""; }
    const text = clean(raw), st = style(), F = window.YWVfx;
    // 〔溫柔〕這類情緒語氣：寫在句首，沒有換就一路帶到這一輪說完（一句一句合成，每一句都要帶著）
    if (F && F.mood) { const m = F.mood(raw); if (m) S.mood = m; }
    const mood = o && o.quiet ? "" : S.mood || "";
    if (!core(text)) { if (st && /[\[(<]/.test(raw)) S.carry = raw.trim() + " "; return; }     // 只有語氣標記（例如單獨一個 [sighs]）：併到下一句前面
    // text＝給人看的；say＝送去合成的（這個聲音聽得懂語氣標記時才保留標記）
    const it = { text, say: (mood && !(st && F.mood(raw)) ? "〔" + mood + "〕" : "") + (st ? raw.trim() : text), mood, prev: S.lineAll, quiet: !!(o && o.quiet), nl: !(o && o.quiet) && wantsSub(text), first: !S.lineAll && !!turn && turn.t.seg1 == null, state: "", prep: null, env: null };
    it.markedPause=/(?:\[(?:(?:short|long) )?pause\]|<break\b)/i.test(raw);
    it.locale=utteranceLocale(text);
    if (!it.quiet && S.tone) {
      it.delivery=rhythm().delivery?.(text,it.prev,S.tone,!!mood||it.markedPause);
      it.shape=cloudPhrasing(voiceOf(),it.delivery);
    }
    if (it.first) mark("seg1");
    S.lineAll = glue(S.lineAll, text);
    if (!it.quiet) (S.zq || (S.zq = [])).push(it);     // 等字幕標記（只說原文的角色）
    Q.items.push(it); prefetch(); pump();
  }
  async function pump() {
    if (Q.busy) return;
    Q.busy = true; const gen = Q.gen;
    while (Q.gen === gen && Q.items.length) {
      const it = Q.items[0];
      if (!it.prep) prefetch();
      if (it.first && it.state !== "ready" && !it.quiet && F.items.length) { const tn = S.turnNo; it.gapT = setTimeout(() => hum(tn), HUM_GAP_MS); }
      const res = await it.prep;
      clearTimeout(it.gapT);
      if (Q.gen !== gen) return;
      const warm = !S.mutedOutput && (res?.url || res?.stream) && warmingPlayer();
      if (warm) { await handoff(warm,it.controller.signal); if (Q.gen !== gen) return; }
      if (F.playing) { await F.done; if (Q.gen !== gen) return; }            // 「嗯」還沒收尾：等它說完再接
      if (S.gate) { await new Promise((r) => { S.gateWait = r; }); if (Q.gen !== gen) return; }   // 使用者好像還在說：先不要開口
      // Existing mood and pause controls win. Only use the next line's
      // cue when available. Count both preparation time and quiet audio.
      const space=S.lastSpace??(it.markedPause?0:it.delivery?.before);
      const gap = S.tone && S.lastEnd ? rhythm().gap(S.lastText,performance.now()-S.lastEnd+S.lastRest+(it.leadMs||0)/mediaRate(it),S.tone.p,S.tone.m,space) :
        T ? T.segmentPause(S.lastText, performance.now() - S.lastEnd, !!S.lastEnd) : 0;  // 句與句之間的停頓（等語音的時間已經算進去）
      if (gap > 0) { await pauseUntil(gap, it.controller.signal); if (Q.gen !== gen) return; }
      if (S.gate) { await new Promise(r=>{S.gateWait=r;}); if (Q.gen!==gen) return; }
      await play(it, res);
      if (Q.gen !== gen) return;
      if (it.complete&&!it.gone&&it.text) rememberPhrase(it);
      S.lastText = it.text; S.lastEnd = performance.now(); S.lastRest=it.rest||0; S.lastSpace=it.delivery?.space??(it.markedPause?0:undefined);
      Q.items.shift(); prefetch();
    }
    if (Q.gen !== gen) return;
    Q.busy = false; cur = null;
    if (S.genDone) idle();
  }
  /** TA 這一輪說完了：回到聆聽。該掛就進入道別後的 3 秒，否則開始算安靜的時間 */
  function idle() {
    cur = null; playback(false);
    if (G.on && !S.hangAfter) { songEnter(); return; }      // 答應要唱的歌：話說完就唱
    if (G.lyr) { const l = G.lyr; G.lyr = null; if (!S.hangAfter) songLyrics(l); }   // 唱不成：原因說完了，歌詞留在畫面上
    setPhase("idle");
    if (S.gift && !S.hangAfter) { const g = S.gift; S.gift = ""; ask(g); return; }
    if (S.hangAfter) { S.hangAfter = ""; songStop(); startGrace(); return; }
    armIdle();
  }
  function reveal(me) {
    const it=me.it;
    if (it.shown || me.gone || cur!==me) return;
    it.shown=true;
    if (!it.quiet) {
      songAfterOff();
      if (!S.said.length) S.sit=[];
      S.said.push(it.text); S.sit.push(it);
      talk("char",{it}); capLine();
    }
    setPhase("speak");
  }
  function play(it, res) {
    return new Promise((resolve) => {
      const me = cur = { it, resolve, kind: "", env: null, done: false, gone: false };
      if (S.mutedOutput||res?.silent) {
        // Text-only playback. Do not open a speaker or a speech synthesizer.
        reveal(me);
        me.finish=()=>{clearTimeout(me.guard);me.done=true;freeSpeech(it);resolve();};
        me.guard=setTimeout(()=>{it.complete=true;me.finish();},Math.max(450,Math.min(6000,it.text.length*145)));
        return;
      }
      playback(true);
      const detach = () => {
        const a = me.a;
        if (me.streaming) { me.a=null; return; } // controller owns decoder cleanup
        if (!a) return;
        a.onended = a.onerror = a.onplaying = null;
        try { a.pause(); a.removeAttribute("src"); a.load(); } catch { /* 裝置差異 */ }
        me.a = null;
      };
      const finish = (complete=false) => {
        if (me.done) return;
        if (complete && me.started && !me.gone) {
          it.complete=true;
          if (me.kind==="el") it.rest=trailingRest(it);
        }
        if (!me.gone && !it.shown) reveal(me);
        me.done = true; clearTimeout(me.guard); clearTimeout(me.startTimer);
        detach(); freeSpeech(it); resolve();
      };
      me.finish = finish;
      const viaBrowser = () => {
        if (me.gone || me.done || me.kind === "ss") return;
        // 播出半句之後中斷，保留字幕，不把句子從頭再念一遍。
        if (it.quiet || me.started) return finish();
        me.kind = "ss"; detach();
        if (S.held) me.again=true;
        else speakBrowser(me, finish);
      };
      // File players can lose both 'ended' and 'error' after a route
      // change. Start this guard only after download, never while the
      // stream driver is still waiting for bytes.
      function watchFile() {
        let position = 0;
        clearTimeout(me.guard);
        const check = () => {
          if (cur !== me || me.done || me.gone || me.kind !== "el" || !me.a) return;
          const time = me.a.currentTime || 0;
          if (!S.held && !(document.hidden && me.a.paused) && time <= position) {
            if (time > 0 || me.started) finish();
            else viaBrowser();
            return;
          }
          position = time;
          me.guard = setTimeout(check, 15000);
        };
        me.guard = setTimeout(check, 15000);
      }
      const started = () => {
        if (cur!==me || me.done || me.gone || me.kind!=="el" || me.started) return;
        me.started = unlocked = true; reveal(me);
        if (me.streaming && it.state === "ready") watchFile();
        mark("audio1");
      };
      const playFile = url => {
        const a = player(); me.kind = "el"; me.a = a;
        a.onended = () => { if (cur === me && me.kind === "el") finish(true); };
        a.onerror = () => { if (cur === me && !S.held) viaBrowser(); };
        a.onplaying = started;
        try {
          a.muted = S.mutedOutput; a.src = url; a.preservesPitch=true; a.defaultPlaybackRate=a.playbackRate=mediaRate(it);
          watchFile();
          if (S.held) return;  // resume() continues this same element
          const p = a.play();
          if (p && p.catch) p.then(() => { unlocked = true; }, () => { if (!S.held) viaBrowser(); });
        } catch { viaBrowser(); }
      };
      if (!res?.stream) return res?.url ? playFile(res.url) : viaBrowser();
      it.pendingAudio=null;
      const a=player(), signal=it.controller.signal;
      me.kind="el"; me.a=a; me.streaming=true;
      const active=()=>cur===me && !me.done && !me.gone && !signal.aborted;
      const released=()=>{
        if (!active() || !me.streaming) return false;
        // YWVoiceStream has already revoked its MediaSource URL.
        me.a=null; me.streaming=false;
        return true;
      };
      const received=blob=>{
        if (!active()) return;
        if (me.streaming && me.started) watchFile();
        it.state="ready";
        if (blob) it.waveBlob=blob;
        prefetch();
      };
      try {
        a.muted=S.mutedOutput; a.preservesPitch=true;
        res.driver.play(a,res.stream,{
          signal,rate:mediaRate(it),started,complete:received,keepComplete:wantsWave,buffered:received,
          ended(){ if (released()) finish(true); },
          failed(partial){
            if (!released()) return;
            if (partial) me.started=true;
            viaBrowser();
          },
          fallback(blob){
            if (!released()) return;
            try {
              // Decoder unavailable before first sound. Use these same
              // bytes, never a second provider request.
              it.audioUrl=URL.createObjectURL(blob);
              received(blob);
              playFile(it.audioUrl);
            } catch { viaBrowser(); }
          }
        });
      } catch {
        if (released()) {
          discardAudio(res.stream);
          viaBrowser();
        }
      }
    });
  }
  let ssDead = false;
  function speakBrowser(me, finish) {
    const offset=me.it.heard||0;
    const ss = window.speechSynthesis, text = me.it.text.slice(offset), VF = window.YWVfx, v = VF && VF.moodVoice && me.it.mood ? VF.moodVoice(me.it.mood, voiceOf(), "shape").voice : voiceOf();
    const natural = 350 + Array.from(text).length * 210;
    let started = false;
    const serial = me.ssSerial = (me.ssSerial || 0) + 1;
    clearTimeout(me.guard); clearTimeout(me.startTimer);
    const end = () => { if (me.ssSerial !== serial || me.done) return; clearTimeout(me.guard); if (S.held && cur === me && !me.gone) { me.again = true; return; } finish(); };
    me.armGuard=()=>{clearTimeout(me.guard);me.guard=setTimeout(end,ss&&!ssDead?natural*2+2500:natural);};
    me.armGuard();
    if (!ss || ssDead) { reveal(me); return; }                    // 出不了聲：字幕照正常語速走，通話不會卡住
    try {
      const profile=S.tone?.p;
      // A system reader cannot render voice effects. Keep them for a
      // capable service, but never pronounce cue names on fallback.
      const plain=VF?.toTts && VF.has?.(text) ? VF.toTts(text,"") : text;
      if (!core(plain)) return end();
      const spoken=profile?.words ? rhythm().pronounce(plain,profile) : plain;
      const u = new SpeechSynthesisUtterance(spoken);
      u.lang = v.language || "zh-TW"; u.rate = v.rate || 1; u.pitch = v.pitch || 1;
      const vs = ss.getVoices(), mine = v.browserVoice && vs.find((o) => o.name === v.browserVoice), N = window.YWSay;
      let autoVoice;
      // Choose the language before expanding digits, dates or units.
      // Never replace a high-quality device voice with the first result.
      if (me.it.locale) {
        const L=window.WarmthPolyglot;
        const selected=L.deviceVoice(me.it.locale,S.language?.preserve?v.browserVoice:"",vs,S.ch);
        if (vs?.length&&!selected) {
          voiceNotice(me.it.locale); reveal(me);clearTimeout(me.guard);
          me.guard=setTimeout(()=>{me.it.complete=true;end();},Math.min(6000,natural));return;
        }
        u.lang=selected?.lang||L.browser(me.it.locale);
        if (selected && !(selected===mine && S.language?.preserve)) autoVoice=selected;
        else u.voice=selected||null;
      } else if (mine) u.voice=mine;
      // Keep YWSay's pitch compensation for a matching automatic voice.
      // Explicit selections keep their original pitch.
      if (N?.fit) N.fit(u,{who:S.ch,voices:autoVoice?[autoVoice]:vs,pick:!!autoVoice||!me.it.locale});
      else if (!u.voice && !me.it.locale) {
        const pick=vs.find(o=>o.lang===u.lang);
        if (pick) u.voice=pick;
      }
      if (autoVoice && !u.voice) u.voice=autoVoice;
      if (profile) {
        const d=me.it.delivery;
        u.rate=Math.max(.5,Math.min(2,(u.rate||1)*playbackRate()*(d?.rate||1)));
        u.pitch=Math.max(.5,Math.min(1.8,(u.pitch||1)*(d?.lift||1)));
      }
      u.onstart = () => { if (!me.done && me.ssSerial === serial && cur===me) {
        started=me.started=true; reveal(me); mark("audio1");
      } };
      u.onboundary = e => {
        if (!started || S.held || me.done || me.gone || me.ssSerial!==serial || u.text!==text || !Number.isSafeInteger(e.charIndex)) return;
        // Only words before the *start* of this boundary were confirmed.
        if (e.charIndex>0 && e.charIndex<=text.length && !/[\udc00-\udfff]/.test(text[e.charIndex]||""))
          me.it.heard=Math.max(me.it.heard||0,offset+e.charIndex);
      };
      u.onend = () => { if (started && !S.held && !me.done && me.ssSerial===serial) me.it.complete=true; end(); };
      u.onerror = (e) => {
        if (me.it.locale && me.ssSerial===serial && !me.gone && !me.done &&
            /language-unavailable|voice-unavailable/.test(e?.error)) voiceNotice(me.it.locale);
        end();
      };
      ss.speak(u);
      if (!me.done) me.startTimer = setTimeout(() => { if (!started && !me.done && cur === me && !ss.speaking) { ssDead = !warmed; clearTimeout(me.guard); me.guard = setTimeout(end, natural); } }, 900);
    } catch { end(); }
  }
  // A shape cue on the authorised mic can only pause a resumable
  // renderer. Wait for speech confirmation before cancelling browser
  // synthesis, changing the transcript, or altering playback history.
  function anticipate(ms) {
    if(!ms||S.held||S.userVoice||S.waitResult||S.mutedOutput||!opt.barge())return;
    if(G.st==="play")songDuck(true);
    else if(cur?.started&&cur.kind==="el"&&!cur.a.paused)hold(ms);
  }
  // Preserve a browser's actual playhead on a short nod, even on voices
  // with no word-boundary events. Some platforms implement pause() by
  // cancelling. Only trust it when this utterance really stayed alive.
  function pauseDevice(me) {
    const ss=window.speechSynthesis;
    if(!ss)return;
    if(me.started&&ss.speaking&&!ss.pending&&!ss.paused&&ss.pause&&ss.resume){
      try {
        ss.pause();
        if(ss.paused){
          me.devicePause=ss;
          if(ss.speaking&&!me.again){clearTimeout(me.guard);return;}
        }
      } catch { /* fall back to the last confirmed word */ }
    }
    me.again=true;
    ss.cancel();
  }
  function releaseDevice(me) {
    const ss=me.devicePause;me.devicePause=null;
    if(!ss)return;
    if(!me.gone&&!me.again)me.armGuard();
    try{if(ss.paused)ss.resume();}
    catch{
      if(me.gone)return;
      me.again=true;
      me.ssSerial++;
      try{ss.cancel();}catch{}
    }
  }
  function hold(provisional=0) {
    if (S.held || !cur || cur.done) return;
    S.held = true; cur.nod=false; clearTimeout(S.holdT);
    try { if (cur.kind === "el") cur.a.pause(); else pauseDevice(cur); } catch { /* 略過 */ }
    S.provisional=provisional;
    if (!provisional && cur.started && S.lastVoiceAt>0) rhythm()?.note("barge",performance.now()-S.lastVoiceAt);
    S.holdT=setTimeout(()=>{ if (!S.userVoice && !S.waitResult) resume(); },provisional?220:5000);
    paint();
  }
  function resume() {
    if (!S.held) return;
    S.held = false; clearTimeout(S.holdT);
    const me = cur;
    if (me && !me.done && !me.gone) {
      try {
        if (me.kind === "el") { const p = me.a.play(); if (p && p.catch) p.catch(() => { if (!S.held) me.finish(); }); }
        else {
          releaseDevice(me);
          if (me.again&&!me.done) { me.again = false; speakBrowser(me, me.finish); }
        }
      } catch { /* 略過 */ }
    }
    paint();
  }
  /** 停掉 TA 正在說的話、排隊中的語音與還在生成的回覆。回傳 TA 已經說出口的部分（沒有在說話就回 null） */
  function cut() {
    const active = !!cur || Q.items.length > 0 || !S.genDone;
    S.stopEdge?.();
    const receipt=S.receipt; S.receipt=null;
    // A queued sentence is not heard. A file's elapsed fraction is not a
    // character offset (silence, numbers, translations and prosody vary).
    const visible=active ? confirmed() : [];
    const heard=active ? visible.map(o=>o.text+(o.sub?" [[zh "+o.sub+"]]":"")).reduce(glue,"") : null;
    Q.gen++; Q.items.forEach(freeSpeech); Q.items = []; Q.busy = false;
    S.turnNo++;                                   // 還在讀的串流從這裡失效（不然剩下的半句會在被打斷之後才冒出來）
    clearTimeout(S.holdT); S.held = false;
    clearTimeout(S.gateT); S.gate = false;
    if (S.gateWait) { const w = S.gateWait; S.gateWait = null; w(); }
    stopHum();
    if (cur) {
      const me = cur; me.gone = true; cur = null;
      try { if (me.kind === "ss" && !me.done) window.speechSynthesis?.cancel(); } catch { /* 略過 */ }
      releaseDevice(me);
      me.finish();
    }
    S.sayController?.abort(); S.sayController = null;
    S.subController?.abort(); S.subController = null;
    if (S.reader) { try { S.reader.cancel().catch(() => {}); } catch { /* 略過 */ } S.reader = null; }
    S.genDone = true; S.carry = "";
    playback(false);
    if (active) {
      S.sit=visible; S.said=visible.map(o=>o.text); S.zq=[];
      S.lineAll=visible.map(o=>o.text).reduce(glue,"");
      if (S.x) capLine();
      if (receipt) try { if(receipt(heard)) return null; } catch { /* 舊版後端下輪補回 */ }
    }
    return heard;
  }

  // ---------- 只說原文的角色：字幕 ----------
  // 回覆是「原文 [[zh 中文]]」（yw-nl.js 的格式）。分句器把字幕標記拆出來：前面還沒配到字幕的句子（S.zq）第一句拿整段中文、其他留空；
  // 聲音只念原文（it.text／it.say），畫面字幕換成中文（capLine）。通話紀錄由後端存原始標記，掛斷時 ywNL 拆成原文＋字幕。
  const ZH_MARK = /\[\[\s*(?:zh(?:-[A-Za-z]{2,4})?(?![a-z])|中文|字幕)\s*(?:text\s*=|[:：=])?\s*((?:(?!\]\]|\[\[)[^\n])*?)\s*\]\]/i;
  const PAIR = { "「": "」", "『": "』", '"': '"', "“": "”" };
  const unq = (z) => { z = String(z || "").trim(); const c = z.charAt(0), e = PAIR[c], m = z.slice(1, -1); return e && z.length > 1 && z.slice(-1) === e && m.indexOf(c) < 0 && m.indexOf(e) < 0 ? m.trim() : z; };
  /** 畫面上的字：外語角色預設原文一行（小字）、中文一行；設定可以只看中文或只看原文。中文還沒到時先看得到原文 */
  const capLine = () => {
    if (!S.x) return;
    const sit = S.sit || [], mode = opt.sub(), abroad = (o) => o.sub != null || o.nl;
    S.x.line(sit.map((o) => (mode === "orig" ? o.text : o.sub != null ? o.sub : o.nl && mode==="both" ? "" : o.text)).filter(Boolean).reduce(glue, ""));
    origLine(mode === "both" ? sit.filter(abroad).map((o) => o.text).reduce(glue, "") : "");
    talk("sub");
  };
  /** 原文那一行：接在 React 管的字幕後面，用順序排到中文上面。沒有字就整行拿掉 */
  function origLine(t) {
    S.orig = t || "";
    const box = $(".subs", callView || document); if (!box) return;
    let el = $(".yc-orig", box);
    if (!t) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.className = "yc-orig"; box.appendChild(el); }
    if (el.textContent !== t) el.textContent = t;
    try { const c = S.language?.locale||window.ywNL && window.ywNL.code(S.ch); if (c) el.lang = c; } catch { /* 略過 */ }
  }
  const clearLine = () => { if (S.x) S.x.line(""); origLine(""); };
  /** 告訴通話畫面的其他部分（彈幕、禮物……yw-call-extras.js）現在說了什麼 */
  function talk(who, d) { try { document.dispatchEvent(new CustomEvent("yw:call-talk", { detail: Object.assign({ who, id: S.id }, d) })); } catch { /* 略過 */ } }
  const subFor = (z) => { const q = S.zq || []; S.zq = []; z = clean(unq(z)); if (!q.length || !z) return; q.forEach((o, k) => { o.sub = k === 0 ? z : ""; if(o.phrase)o.phrase.sub=o.sub; }); if (q.some((o) => (S.sit || []).indexOf(o) >= 0)) capLine(); };
  function confirmed() {
    if (!S.said.length) return [];
    const list=[];
    for (const o of S.sit || []) {
      if (!o.complete) {
        const text=o.text.slice(0,o.heard||0).trimEnd();
        if (text) list.push({text,complete:true});
        break;
      }
      list.push(o);
    }
    return list;
  }
  const nat = () => { if (S.language) return !S.language.locale.startsWith("zh-"); try { return !!(window.ywNL && S.ch && window.ywNL.code(S.ch)); } catch { return false; } };
  /** 只說原文、要看字幕的角色：這句是不是原文（要等字幕；本來就是中文的句子照常顯示） */
  /** 只說原文、畫面要附中文（字幕開著）的角色 */
  const subsOn = () => { try { const n = nat() && window.ywNL.of(S.ch); return !!(n && n.subs); } catch { return false; } };
  const wantsSub = (t) => { if (S.language) return !!S.language.caption && S.language.locale!==S.language.caption; try { const n = nat() && window.ywNL.of(S.ch); return !!(n && n.subs && (!n.test || n.test.test(t))); } catch { return false; } };
  /** 模型用括號附中文（「밥은 먹었어요? (吃飯了嗎？)」、或另起一行「（嗯，剛到家。）」）：跟聊天一樣當字幕，換成 [[zh …]]，不要被當成括號動作刪掉 */
  const parenSub = (t, final) => { try { const N = window.ywNL; return nat() && N.paren ? N.paren(t, S.ch, (S.zq || []).length > 0, final) : t; } catch { return t; } };
  const parenHold = (t) => { try { const N = window.ywNL; return nat() && N.parenOpen ? N.parenOpen(t, S.ch) : -1; } catch { return -1; } };
  /** 這一輪說完了，還有原文沒配到字幕（模型沒附）：請後端用聊天的補翻譯補一行（也寫回通話紀錄）；補到之前畫面不顯示原文，補不到才顯示原文 */
  function fillSubs() {
    const q = (S.zq || []).filter((o) => o.sub == null && o.nl); S.zq = [];
    if (!q.length) return;
    const parts = q.map((o) => o.text);
    const done = (z) => { q.forEach((o, k) => { if (o.sub != null) return; if(z){o.sub=k===0?z:"";if(o.phrase)o.phrase.sub=o.sub;}else o.nl=false; }); if (q.some((o) => (S.sit || []).indexOf(o) >= 0)) capLine(); };
    if (!S.id) { done(""); return; }
    S.subController?.abort();
    const signal = (S.subController = new AbortController()).signal;
    if (S.language?.localCaptions||S.sense?.prefs.localCaptions||window.ywNL?.deviceCaptions?.()) {
      const L=window.WarmthPolyglot,policy=S.language||S.sense?.policy();
      if (!L?.deviceSubtitle||!policy?.caption) {done("");return;}
      const text=parts.join(" "),spoken=L.detect(text,policy.locale,S.sense?.prefs);
      L.deviceSubtitle(text,spoken.primary,policy.caption,signal).then(sub=>{
        if(signal.aborted)return;
        done(clean(sub));
        if(!sub && !S.localNotice) {
          S.localNotice=true;
          S.x?.toast?.({title:"已保留原文",body:"目前無法在這台裝置翻譯這組語言。"});
        }
      });
      return;
    }
    if (S.language) {
      const translate=window.WarmthCallContext?.translate;
      if (!translate||!S.language.caption) {done("");return;}
      Promise.resolve(translate(S.id,S.ch.id,parts.join(" "),S.language.caption,signal))
        .then(sub=>{ if (!signal.aborted) done(clean(sub||"")); },
              ()=>{ if (!signal.aborted) done(""); });
      return;
    }
    fetch("/api/calls/" + encodeURIComponent(S.id) + "/subtitle", { signal, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: parts.reduce(glue, ""), parts }) })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { if (!signal.aborted) done(j && j.sub ? clean(unq(j.sub)) : ""); });
  }
  /** 寫死的中文台詞：只說原文的角色換成同樣意思的「原文 [[zh 中文]]」（ywNL.alt；沒有 yw-nl.js 就照舊） */
  const alt = (zh, kind) => { try { return window.ywNL && window.ywNL.alt && S.ch ? window.ywNL.alt(S.ch, zh, kind) : zh; } catch { return zh; } };
  /** 現成的一句（可能帶字幕標記）：走分句器，聲音只念原文、字幕顯示中文 */
  function sayLine(line, o) {
    if (!ZH_MARK.test(String(line || ""))) { enqueue(line, o); return; }        // 沒有字幕標記（說中文的角色）：照原本整句一次
    const sp = splitter((seg) => enqueue(seg, o)); sp.feed(stripCtrl(line)); sp.end();
  }
  /** 小動靜：只說原文的角色不要冒出中文的自言自語（「好安靜喔……」），只留語氣標記和哼一聲 */
  const soundText = (t) => { if (!nat()) return t; const m = /^((?:\[[^\]]*\]|\([^)]*\)|\s)*)([\s\S]*)$/.exec(String(t || "")); return m && /[^嗯唔哈啊咳噠啦—…、，。！？\s]/.test(m[2]) ? m[1] + "嗯——嗯……" : t; };

  // ---------- 分句：邊收字邊切，第一句盡量早點出來 ----------
  // A length limit requests a phrase break, not a UTF-16 slice. At a
  // packet edge the next character may still be part of the same word.
  // Spaced languages can wait for a space. Consult the browser dictionary
  // only for long, unpunctuated runs that need word segmentation.
  let wordBreaks;
  function phraseEdge(text,end,lim) {
    if(end>=lim)return false;
    const after=text.slice(end,end+2);
    if(/^[\p{M}\u200d]/u.test(after)||text[end-1]==="\u200d")return false;
    if(/\s/u.test(text[end-1])||/^\s/u.test(after))return true;
    if(!unspaced.test(String.fromCodePoint(text.codePointAt(end))))return false;
    if(wordBreaks===undefined){
      try { wordBreaks=new Intl.Segmenter(undefined,{granularity:"word"}); }
      catch { wordBreaks=null; }
    }
    if(!wordBreaks)return /[\u3041-\u30ff\u3400-\u9fff]/u.test(text[end]);
    return wordBreaks.segment(text.slice(0,lim)).containing(end)?.index===end;
  }
  // Stop at a thought, not at the first available comma. Keep hesitations
  // and list items with their sentence. A short answer such as 「可以啊，」
  // can start playback while the explanation is still being generated.
  // Only the opening needs an early hand-off. Some models stream entire
  // breaths without punctuation. Wait for *both* the end of one idea and
  // the next connector. Keep quotes, captions, names, numbers and tags intact.
  const bridge=/^(?:[\p{sc=Han}]{5,}[了吧啦喔囉呢呀啊耶](?=然[後后]|所以|不[過过]|不然|[還还]是|但是|要不要|那就|接下[來来])|[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}ー]{4,}(?:だね|だよ|ですよ|ました)(?=それで|じゃあ|でも|次は)|[a-z]+(?:['’][a-z]+)?(?: [a-z]+(?:['’][a-z]+)?){3,}?(?= (?:but|because|and then|although|so (?:we|you|I)) ))/iu;
  const jpClause=/(?:したら|てから|たけど|だけど|だから|ですが|なので|しくて|だよね|でしたら|だったら|ってから|ましたが|てみて)$/u;
  function clauseStart(phrase,mark,size,min,line) {
    if(/[（(「『《【“][^）)」』》】”]*$/.test(line))return false;
    if(mark==="、")return size>=Math.max(min,7)&&jpClause.test(phrase);
    if(size>=min)return true;
    return min<=5&&size>=3&&/^[\p{Script=Han}]{2,3}[了啦吧啊呀喔囉耶呢哦]$/u.test(phrase);
  }
  const fillerOnly=/^(?:[嗯哦喔啊呃唔]+|u+h+|u+m+|h+m+|えっと|あのー?|음+)$/i;
  function splitter(onSeg) {
    let buf="", n=0, timer=0, pending=false, closed=false;
    const round=S.turnNo, settings=S.tone?.settings, first=settings?.first||5, max=settings?.max||44;
    S.zq=[]; S.mood="";
    const HARD="。！？!?；;\n…؟؛۔।॥։។", SOFT="，、,：:،", CLOSE="」』”’）)》】\"»";
    function stopEdge() {
      clearTimeout(timer); timer=0;
      if (S.stopEdge===stopEdge) S.stopEdge=null;
    }
    function scan(final,edge=false) {
      pending=false;
      for (;;) {
        buf=parenSub(buf,final);
        const zm=ZH_MARK.exec(buf);
        if (zm) {
          const pre=stripAll(buf.slice(0,zm.index)).trim();
          if (core(pre)) { n++; onSeg(pre); }
          subFor(zm[1]); buf=buf.slice(zm.index+zm[0].length); continue;
        }
        buf=buf.replace(/\[\[[^\]]*\]\]/g,"");
        const open=buf.lastIndexOf("[["), po=final?-1:parenHold(buf);
        const lim=Math.min(buf.length,open>=0?open:Infinity,po>=0?po:Infinity);
        let at=-1;
        for (let i=0;i<lim;i++) {
          const c=buf[i], next=buf[i+1]||"", last=buf[i-1]||"";
          if (c==="[") {
            const k=buf.indexOf("]",i);
            if (k>=0 && k-i<=50) { i=k; continue; }
            if (k<0 && !final && buf.length-i<=50) break;
          }
          // Inspect potential boundaries only. The old path ran the caption
          // cleaner for every prefix of every incoming token.
          const hard=HARD.includes(c), soft=SOFT.includes(c);
          if (!hard && !soft && c!=="." && i+1<max) continue;
          if (/[\ud800-\udbff]/.test(c)) continue;
          if(c===":" && /(?:^|\s)https?$/i.test(buf.slice(Math.max(0,i-6),i))) continue;
          const number=/[,，،:：.]/.test(c) && /\p{N}/u.test(last) && (!next ? !final : /\p{N}/u.test(next));
          if (number) { if (!next) pending=true; continue; }
          // A model can pause after a period or deliver the closing
          // quote separately. Allow a little more time for another
          // token than after unambiguous punctuation. Never put an
          // address, abbreviation or decimal on the edge timer.
          const period=c==="." && /[\p{L}\p{M}\p{N}]/u.test(last) &&
            (!next || /\s/.test(next) || CLOSE.includes(next)) &&
            !/(?:^|\s)(?:Mr|Mrs|Dr|Prof|Ms|St|Sr|Jr|vs|e\.g|i\.e|etc|(?:[a-z]\.)*[a-z]|(?:https?:\/\/|www\.)\S+|\S+@\S+)$/i.test(buf.slice(0,i));
          if (c==="." && !next && !final && !period) { pending=true; break; }
          if (!hard && !soft && !period && (c==="."||!phraseEdge(buf,i+1,lim))) continue;
          const line=clean(buf.slice(0,i+1)),phrase=core(line);
          const len=Array.from(phrase).length;
          if (!hard && !period && len<max &&
              !(soft && (n===0 ? clauseStart(phrase,c,len,first,line) : len>=26&&c!=="、"))) continue;
          // If the provider already sent the end of a short sentence,
          // let the voice carry across its comma in one request. Never
          // wait for more tokens just to join it.
          if (soft && len<max && i+1<lim) {
            const tail=buf.slice(i+1,Math.min(lim,1+(unspaced.test(phrase)?18:Math.min(max,42))));
            if (/^[^。！？；\n!?;…؟[〔]{1,40}(?:[。！？；\n!?;…؟]|\.(?:\s|$))/u.test(tail)) continue;
          }
          let j=i+1;
          while (j<lim && (HARD.includes(buf[j]) || CLOSE.includes(buf[j]))) j++;
          if (len<2 || len<=6&&fillerOnly.test(phrase)) { i=j-1; continue; }
          if (j>=buf.length && !final && !edge && c!=="\n") {
            // Only wait a small grace period for a closing quotation mark.
            // A model that pauses between sentences must not gate the TTS.
            pending=true;
            // A later sentence can also arrive just before a long model
            // stall. Preload it at a clear stop. Only split early at
            // a comma for the opening clause.
            if (hard || period || !n&&soft) {
              S.stopEdge=stopEdge;
              timer=setTimeout(()=>{
                stopEdge();
                if (!closed && S.turnNo===round) scan(false,true);
              },period?(S.tone?.m==="studio"?150:S.tone?.m==="flash"?62:98):
                S.tone?.m==="studio"?60:S.tone?.m==="flash"?8:hard?14:22);
            }
            break;
          }
          at=j; break;
        }
        if (at<0) break;
        const seg=buf.slice(0,at).trim(); buf=buf.slice(at);
        if (core(seg)) { n++; onSeg(seg); }
      }
      if (final) {
        const rest=buf.replace(/\[\[[^\]]*$/,"").trim(); buf="";
        if (core(rest)) { n++; onSeg(rest); }
      }
    }
    return {
      feed(t) {
        if (closed || !t) return;
        stopEdge(); buf+=String(t);
        if (!pending && buf.length<max && !/[。！？!?；;\n…؟؛۔।॥։។，、,：:،.\]）)]/.test(t)) {
          if(!n&&first<=5&&buf.length>=8&&buf.length>t.length){
            const part=bridge.exec(buf)?.[0];
            if(part){ n++;buf=buf.slice(part.length);onSeg(part); }
          }
          return;
        }
        scan(false);
        // A model can stall on a very short, complete acknowledgement.
        // Let a quick follow-up stay in the same breath. On a genuine
        // stall, only a plain device phrase can go first. Do not create
        // extra provider requests or split a quote, a list or a voice tag.
        if (!n&&!pending&&!timer&&first<=5&&buf.length<=20&&
            rhythm()?.canLead?.(buf)&&!cloudVoice()) {
          S.stopEdge=stopEdge;
          timer=setTimeout(()=>{
            stopEdge();
            if (closed||S.turnNo!==round) return;
            const part=buf.trim();buf="";n++;
            onSeg(part);
          },first<5?78:120);
        }
      },
      end() { if (!closed) { stopEdge(); closed=true; scan(true); } }
    };
  }

  // ---------- 開場白、送出 ----------
  function resetCall() {
    clearTimeout(S.patientT); clearTimeout(S.gateT); clearTimeout(S.graceT); clearIdle();
    S.prefix = ""; S.patient = false; S.asked = ""; S.gate = false; S.overlap = false;
    S.stay = false; S.waitMode = false; S.hangAfter = ""; S.leaving = false;
    S.revision=null; S.deliberate=false; S.bringBack=false; S.draft=""; S.waitResult=false; S.lastVoiceAt=0;
    S.tone=null; S.receipt=null; clearTimeout(S.guardVoice);
    S.quietSince = 0; S.idleStage = 0; S.lastIdle = ""; S.still = false; S.lastEnd = 0; S.lastText = ""; S.carry = "";
  }
  // Only delivered character captions from this call. Keep a small
  // volatile buffer so a subtitle can be selected after the next sentence.
  // Do not retain the queue item, audio buffers, request or microphone.
  function rememberPhrase(line) {
    if (!S.id||!line.text||!S.study) return;
    const entry={text:line.text.slice(0,800),sub:line.sub?.slice(0,800)||"",
      locale:S.sense?.policy()?.locale||S.language?.locale||""};
    S.study.push(entry);
    if (S.study.length>48) S.study.shift();
    line.phrase=entry;
  }
  function adopt(x, ch) {
    if (viewClosed || window.YWIdn?.isCurrent?.() === false) return false;
    const changed = !!(x && x.id && x.id !== S.id);
    if (changed && S.id) stop(S.id);
    if (x) S.x = x;
    const c = ch || (x && x.ch) || S.ch;
    if (changed) {
      S.id = x.id; S.voice = null; S.fresh = ""; resetCall();
      S.mutedOutput=false; S.captions=true;S.study=[];
      S.release = window.WarmthTasks?.foreground();
    }
    if (c && (!S.ch || S.ch.id !== c.id || S.fresh !== c.id)) {
      S.callController?.abort(); clearHum();
      const signal = (S.callController = new AbortController()).signal;
      S.ch = c; S.fresh = c.id; S.voice = null; tune();
      if (window.WarmthVoiceSense && window.WarmthPolyglot) {
        S.sense?.close();
        let previewing=false;
        S.sense=new window.WarmthVoiceSense.Session(c,{onChange(type,state){
          const next=state?.language_source==="acoustic-preview";
          const redraw=next!==previewing;
          previewing=next;
          if (redraw||type==="reply_language.changed"||type==="language.changed") paint();
        }});
        S.language=null; S.action=null; S.fallback=""; S.localNotice=false;
      }
      if (window.WarmthRTC && ["webrtc","socket"].includes(rhythm()?.route(S.id,c)) && window.WarmthCallContext?.ready?.(S.id,c.id))
        window.WarmthRTC.warm();
      const pref=S.sense?.prefs;
      const mode=rhythm()?.route(S.id,c);
      const pcm=["webrtc","socket","pack","scribe","hybrid"].includes(mode);
      const warmPack=mode==="pack";
      const warmTurn=pcm&&mode!=="socket"&&pref?.turnAudio&&pref.semantic;
      const warmWide=pcm&&pref?.wideAudio&&pref.previewAudio&&pref.nonverbal&&pref.detect&&!pref.listen;
      const warmSound=pcm&&mode!=="socket"&&pref?.soundAudio&&pref.nonverbal;
      if(warmPack||warmTurn||warmWide||warmSound) {
        // Load an already installed local pack while the call opens. No
        // fetch of model weights, microphone access or transcript here.
        import("./os/call-pack.mjs").then(m=>{
          if(warmPack)m.prepare(signal).catch(()=>{});
          if(warmTurn)m.turnPack.prepare(signal).catch(()=>{});
          if(warmWide)m.widePack.prepare(signal).catch(()=>{});
          if(warmSound)m.soundPack.prepare(signal).catch(()=>{});
        }).catch(()=>{});
      }
      // 語音偏好可能已更新。相同角色再次接通時也不能沿用上一通的回應。
      // One detail read per call, shared with the visual adapter. Neither a
      // previous call nor a different character can change the current voice.
      S.appearance = fetch("/api/characters/" + encodeURIComponent(c.id), { signal })
        .then(r => r.ok ? r.json() : null)
        .then(f => {
          if (signal.aborted || !f || f.id !== c.id || S.ch?.id !== c.id) return null;
          S.ch = f; S.voice = f.data?.voice || null;
          if (S.sense) {
            S.sense.role=f; S.sense.router.role=window.WarmthPolyglot.voiceLocale(f);
          }
          return { id: f.id, name: f.name, data: { stage: f.data?.stage } };
        }, () => null);
      S.appearance.then(() => {
        if (!signal.aborted && S.id && opt.hum()) F.loadTimer = setTimeout(loadHum, 1500);
      });
    }
    if (!callView?.isConnected) view($(".call"));
    if (callView) scheduleView();
    paint();
    return true;
  }
  function appearance(id, callId) {
    if (!callId || callId !== S.id || id !== S.ch?.id) return Promise.resolve(null);
    const pending = S.appearance;
    return Promise.resolve(pending).then(data =>
      !viewClosed && callId === S.id && pending === S.appearance ? data : null);
  }
  function speak(x, line, ch) {
    if (!adopt(x, ch)) return;
    cut(); tune();
    S.said = []; S.lineAll = ""; S.genDone = true; S.lastEnd = 0; turn = null;
    clearLine();
    if (line) S.receipt=window.WarmthCallContext?.opening?.(S.id,S.ch?.id) || null;
    const sp = splitter(enqueue); sp.feed(stripCtrl(line)); sp.end(); fillSubs();
    if (!Q.items.length && !Q.busy) { if (x) x.line(clean(line)); idle(); }
  }
  /** 打字送出（通話畫面呼叫）。打出來的話就是說完了，不用再讓模型判斷 */
  function screenTarget() {
    if(window.YWScreen?.callShare?.(S.id))return;
    if(rehearsal||!S.x||!S.id||!S.ch||viewHidden||document.hidden||!callView?.isConnected||
        window.YWIdn?.isCurrent?.()===false||!navigator.mediaDevices?.getDisplayMedia)return;
    if(S.live) {
      const link=S.live;
      if(S.engine==="moss"||!link.connected||link.recover||link.closed)return;
      return {label:"OpenAI Realtime",single:true,
        valid:()=>S.live===link&&link.connected&&!link.closed&&!link.recover};
    }
    const target=window.WarmthCallContext?.display?.(S.id,S.ch.id);
    if(target)return {label:target.label,single:false,valid:()=>!S.live&&target.valid()};
  }
  function stopScreen() {
    const handle=S.screen;
    if(!handle)return;
    S.screen=null;
    handle.stop();paint();
  }
  function screenFrame(id,turn) {
    const handle=S.screen;
    if(!handle||!id||id!==S.id||S.turnNo!==turn||handle.turn!==turn||S.live)return;
    handle.turn=null;
    let frame;
    try {frame=handle.take();} catch {}
    if(!frame||!handle.repeat)stopScreen();
    return frame;
  }
  function shareScreen(handle,text) {
    if(window.YWScreen?.callShare?.(S.id))return false;
    if(!S.x||S.screen||handle.id!==S.id||viewHidden||document.hidden||
        S.userVoice||S.waitResult||S.leaving||G.on||!handle.valid())return false;
    unlock();heard();
    if(S.live) {
      if(handle.repeat||!S.live.connected||S.live.userSpeaking||S.live.inputOrder?.length)return false;
      const size=S.live.pc?.sctp?.maxMessageSize||262144;
      const image=handle.take(Math.max(0,Math.min(450000,size-8192)));
      return !!image&&S.live.typed(text,image);
    }
    S.screen=handle;
    handle.onstop=()=>{if(S.screen===handle){S.screen=null;paint();}};
    clearTimeout(S.mergeT);S.acc="";
    ask(text,{screen:true});paint();
    return true;
  }
  function send(x, text, correction=false) {
    if(correction && (!S.id||x.id!==S.id||S.sense?.paused||S.patient||S.userVoice||S.waitResult||
       S.prefix||S.acc||S.live?.userSpeaking||S.live?.inputOrder?.length||S.live?.fragments?.length||
       S.engine==="moss"||S.leaving||G.on)) {
      x.toast({title:"更正還沒送出",body:"請先完成目前這一輪，草稿會保留在輸入框。"});
      return false;
    }
    text = String(text || "").trim();
    if (!text) return;
    if (!adopt(x)) return false;
    unlock(); heard();
    if (S.live&&!correction&&songInput(text)) return;
    if (S.live&&S.engine==="moss") {
      // The selected service has no text channel. Typing leaves its
      // microphone and stops the billable session before sending text.
      stopNative(); x.mic(false);
    }
    if (S.live) {
      const sent=S.live.typed(text);
      if (!sent) x.toast({title:"尚未送出",body:"連線尚未就緒，請稍後再試。"});
      return sent;
    }
    clearTimeout(S.mergeT); S.acc = "";
    return ask(text, { byVoice: false, typed:true, correction });
  }
  /** 問 TA 一輪。o.byVoice：用說的（這一截可能還沒說完）；o.again：把還沒被回答的那句再問一次；o.idle：安靜了幾分鐘，請 TA 自己說；o.bye：道別的原因 */
  async function ask(text, o) {
    o = o || {};
    if (!S.x || !S.id) return;
    S.revision=null; S.deliberate=false; S.draft="";
    const idleMin = o.idle || 0, bye = idleMin ? (o.bye || "") : "";
    const rejoin = !idleMin && (!!S.prefix || !!o.again);
    if (!idleMin && S.sense && !o.again && !o.system) {
      const source=join(S.prefix,String(text||"").trim());
      if (source) {
        S.sense.commit(source,{},!o.byVoice);
        S.language=S.sense.policy();
        S.fallback="";
      }
    }
    if (!idleMin) { text = join(S.prefix, String(text || "").trim()); if (S.gift) { text = S.gift + text; S.gift = ""; } if (!text) return; S.prefix = ""; }
    // Only explicit user requests can launch a performance. The model
    // has no authority to start Music or to spend the caller's credits.
    if (!idleMin && !o.again && !o.system && !o.screen && !o.correction && songInput(text,!!o.byVoice,S.sense?.lastInfo?.confidence)) return;
    songAfterOff();
    const may = !idleMin && !!o.byVoice && !S.patient && opt.wait();     // 讓模型也能保留發言權
    if (!idleMin) { S.patient = false; clearTimeout(S.patientT); if (T) S.waitMode = T.askedToWait(text); }
    clearIdle(); clearTimeout(S.mergeT);
    const c = cut(), heardTxt = S.cutHeard != null ? S.cutHeard : c; S.cutHeard = null;
    const my = ++S.turnNo;
    tune(idleMin?"":text);
    newTurn(o); mark("sent");
    S.said = []; S.lineAll = ""; S.genDone = false; S.lastEnd = 0;
    S.asked = idleMin ? "" : text; S.hangAfter = bye ? "bye" : "";
    S.x.mine(idleMin ? "" : text, !idleMin&&o.byVoice&&!o.again ? S.sense?.router?.primary||"auto" : null);
    clearLine();
    if (!idleMin) talk("user", { text });
    setPhase("think");
    if (!idleMin) armHum(my, may ? HUM_MAY_MS : HUM_MS);                    // 可能還沒說完（讓模型判斷）時多等一下：模型多半在 2 秒內就說「等」，你在想，TA 就安靜地等
    const body = { stream: true, playback: my, night: opt.night() };
    S.vision=null;
    if(S.screen&&!idleMin&&!o.again&&!o.system&&!o.correction&&(o.screen||S.screen.repeat&&(o.byVoice||o.typed))) {
      S.screen.turn=my;body.display=true;
    } else if(!S.screen&&!S.live&&!idleMin&&!o.again&&!o.system&&!o.correction&&(o.byVoice||o.typed)&&
              !viewHidden&&!document.hidden&&callView?.isConnected) {
      const permit=window.YWScreen?.callPermit?.(S.id);
      if(permit){S.vision={turn:my,...permit};body.shareVision=true;}
    }
    if (idleMin) { body.idle = idleMin; if (bye) body.bye = bye; } else { body.text = text; if (may) body.mayContinue = true; if (rejoin) body.join = true; }
    if (heardTxt != null) body.heard = heardTxt;
    // 剛才在 TA 會動的形象上摸過（通話畫面上或別處）：這一輪帶著，TA 會提到（yw-call-l2d.js；可能只說了半句時先不清）
    if (!bye && window.YWCallL2D) { const tc = window.YWCallL2D.touch(S.ch && S.ch.id, may); if (tc) body.touch = tc; }
    const failLine = () => {
      if (my !== S.turnNo) return;
      S.genDone = true; clearTimeout(F.t1); songStop();
      if (bye && T) sayLine(alt(T.byeLine(bye), bye === "asleep" ? "byenight" : "bye"));   // 道別句生不出來：用現成的（只說原文的角色說原文）
      else if (!idleMin) sayLine(alt("喂？訊號好像不太好。", "signal"));
      if (!Q.items.length && !Q.busy) idle();
    };
    const ctrl=S.sayController=new AbortController(), {signal}=ctrl;
    // A live call must leave "thinking" if the upstream stalls, including
    // transports with no abort support. No automatic replay of the request.
    function bounded(work) {
      return new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>ctrl.abort(),30000);
        function cleanup() {
          clearTimeout(timeout);
          signal.removeEventListener("abort",abort);
        }
        function abort() {cleanup();reject(signal.reason);}
        signal.addEventListener("abort",abort,{once:true});
        if(signal.aborted)abort();
        work.then(value=>{cleanup();resolve(value);},e=>{cleanup();reject(e);});
      });
    }
    const sp=splitter(enqueue);
    let reader=null, finished=false, got=false, flags={};
    try {
      const pending=fetch("/api/calls/"+encodeURIComponent(S.id)+"/say", {
        signal,method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)
      }).then(res=>{
        if(signal.aborted||my!==S.turnNo||!res?.ok) {
          try {res?.body?.cancel().catch(()=>{});} catch {}
          return null;
        }
        return res;
      });
      const res=await bounded(pending);
      if(my!==S.turnNo)return;
      if(!res)return failLine();
      const stream=/event-stream/i.test(res.headers.get("content-type")||"");
      // Both JSON and SSE carry turn controls (notably 'wait'). Read
      // each body under the same watchdog so a stuck JSON read is releasable.
      if(!res.body?.getReader){
        flags=await bounded(res.json())||{};
        finished=true;
      }else{
        reader=S.reader=res.body.getReader();
        const dec=new TextDecoder();
        let buf="";
        for(;;){
          const {value,done}=await bounded(reader.read());
          if(my!==S.turnNo)return;
          buf+=dec.decode(value,{stream:!done});
          if(!stream){
            if(!done)continue;
            flags=JSON.parse(buf)||{};
            finished=true;
            break;
          }
          // CRLF can span two reads. Only flush a final event at EOF.
          buf=buf.replace(/\r\n/g,"\n");
          if(done)buf+="\n\n";
          let i;
          while((i=buf.indexOf("\n\n"))>=0){
            const data=buf.slice(0,i).split("\n").filter(l=>l.startsWith("data:")).map(l=>l.slice(5).replace(/^ /,"")).join("\n");
            buf=buf.slice(i+2);
            let d;
            try {d=JSON.parse(data);} catch {continue;}
            if(typeof d?.d==="string"&&d.d){got=true;mark("first");sp.feed(d.d);}
            if(d?.done){finished=true;flags=d;break;}
          }
          if(done||finished)break;
        }
      }
    } catch { /* Retain completed sentences without speaking a truncated tail. */ }
    finally {
      if(reader){
        try {reader.cancel().catch(()=>{});} catch {}
        try {reader.releaseLock();} catch {}
        if(S.reader===reader)S.reader=null;
      }
    }
    if(my!==S.turnNo)return;
    S.genDone=true;clearTimeout(F.t1);
    if(flags.wait&&may&&!got)return onWait(text);
    if(!got&&typeof flags.line==="string"&&flags.line&&!flags.wait){
      mark("first");sp.feed(stripCtrl(flags.line));
    }
    if(finished&&!flags.error)sp.end();
    else S.stopEdge?.();
    fillSubs();
    if (flags.stay) S.stay = true;
    if (flags.snap) talk("snap");                                // TA 想幫你拍一張（視訊、而且你答應過）：yw-call-extras.js
    if (flags.hangup && !idleMin) S.hangAfter = "bye";
    if ((!finished || flags.error) && !S.lineAll) return failLine();
    if ((!finished || flags.error) && S.lineAll && S.x?.toast) S.x.toast({ title: "通話回覆中斷", body: "已保留收到的字幕，可以繼續說話或打字。" });
    if (!Q.items.length && !Q.busy) idle();
  }
  function onWait(text) {
    dbg("wait"); S.deliberate=true;
    S.prefix = text; S.patient = true; S.asked = "";
    if (S.x) S.x.mine(text);
    clearLine();
    setPhase("idle");
    // A semantic wait is not a reason to prompt on a timer.
  }
  /** 手上還有一句沒被回答的話（模型說等、或是被打斷的雜音蓋掉了）：再等一下沒有下文，就照現有的回答 */
  function armGiveUp(ms) {
    clearTimeout(S.patientT);
    if (S.deliberate || !S.prefix) return;
    S.patientT = setTimeout(() => {
      if (!S.prefix || !S.id || S.leaving) return;
      if (S.userVoice || S.acc || talking()) { armGiveUp(1500); return; }
      ask("", { byVoice: false, again: true });
    }, ms);
  }

  // ---------- 話輪：使用者出聲 ----------
  /** 使用者出聲了，或做了什麼（打字、點畫面）：安靜的計時重來；正要掛就不掛了 */
  function heard() {
    S.quietSince = 0; S.idleStage = 0; S.still = false;
    if (S.leaving) cancelGrace();
  }
  const pcmInput=(engine=S.engine)=>engine==="cloud"||engine==="pack";
  function gateOn() {
    if (S.gate) return;
    S.gate = true; clearTimeout(S.gateT); clearTimeout(F.t1);
    // 雲端辨識知道這段聲音已經出聲多久：累積夠久就是真的在接著說。短促的聲音（咳一聲、碰到桌子）到不了，
    // 等辨識結果回來：有字就放棄那次回答，沒有字就照原本的回答。瀏覽器內建的辨識則看有沒有出字（onInterim）。
    const t0 = performance.now(), check = () => {
      if (!S.gate) return;
      let v = null; try { v = window.YWSTT && window.YWSTT.voice; } catch { v = null; }
      if (!S.sense && v && v.on && v.ms >= GATE_MS) { abandon(); return; }
      if (!S.userVoice && !v?.pending && performance.now() - t0 > (pcmInput() ? 6000 : 3500)) { gateOff(); return; }   // 一直沒有結果：不要讓 TA 卡著不說
      S.gateT = setTimeout(check, 100);
    };
    S.gateT = setTimeout(check, 150);
    paint();
  }
  function gateOff() {
    if (!S.gate) return;
    S.gate = false; clearTimeout(S.gateT);
    if (S.gateWait) { const w = S.gateWait; S.gateWait = null; w(); }
    paint();
  }
  /** TA 還沒開口，使用者又接著說：放棄那次回答，把剛才那句留著，等下跟新說的接成一句 */
  function abandon() {
    const asked = S.asked;
    const h = cut(); if (S.cutHeard == null) S.cutHeard = h;
    S.hangAfter = ""; S.asked = "";
    if (asked) { S.prefix = asked; if (S.x) S.x.mine(join(asked, S.acc)); armGiveUp(8000); }
    clearLine();
    dbg("abandon");
    setPhase("idle");
  }
  /** 點一下聲波或頭像：TA 立刻停（在想也停）；正要掛電話就先不掛 */
  function interrupt() {
    unlock();
    if (G.on) { if(!songPause()) songStop();return true; }
    if (S.live) return S.live.interrupt();
    if (S.leaving) { heard(); armIdle(); return true; }
    if (!talking() && !F.playing) return false;
    S.sense?.interrupt("manual");
    const h = cut(); if (S.cutHeard == null && h != null) S.cutHeard = h;
    S.hangAfter = "";
    heard(); setPhase("idle"); armIdle();
    return true;
  }
  document.addEventListener("click", (e) => {
    const t = e.target && e.target.closest ? e.target.closest(".call .ywa-callviz canvas, .call .top>div:first-child") : null;
    if (t && $(".call.yc-on")) interrupt();
  });
  // 唱歌卡片（從別的入口打開的那一張）在通話中出聲：TA 先不說話、不算安靜、喇叭的歌聲不當成你在說話
  document.addEventListener("yw-sing-play", (e) => {
    if (!S.id) return;
    const on = !!(e.detail && e.detail.on);
    if (on === !!S.cardSing) return;
    S.cardSing = on;
    if (on) { songStop(); cut(); clearIdle(); playback(true); setPhase("idle"); } else { playback(false); armIdle(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const t = e.target && e.target.closest ? e.target.closest(".call .ywa-callviz canvas, .call .top>div:first-child") : null;
    if (t && t.getAttribute("role") === "button" && interrupt()) e.preventDefault();
  });

  function isEcho(t) {
    const a = core(t), b = core(G.on && G.st==="play" ? S.lineAll : S.said.slice(-3).join(""));
    if (!a || !b || a.length < 3) return false;
    if (b.indexOf(a) >= 0) return true;
    let hit = 0; const n = a.length - 1;
    for (let i = 0; i < n; i++) if (b.indexOf(a.slice(i, i + 2)) >= 0) hit++;
    return n >= 2 && hit / n >= 0.7;
  }
  function flush(rechecked=false) {
    clearTimeout(S.mergeT);
    if (!S.x || !S.micOn || S.deliberate || S.userVoice || S.waitResult) return;
    // Give a possible new onset one short window to become speech.
    // A confirmed onset cancels mergeT. A click cannot renew this timer.
    if (!rechecked && pcmInput() && S.sense?.prefs.patience && window.YWSTT?.voice?.emerging) {
      S.mergeT=setTimeout(()=>flush(true),140);
      return;
    }
    const t=S.acc.trim(); S.acc="";
    if (t) ask(t,{byVoice:true});
    else if (S.prefix) ask("",{byVoice:false,again:true});
  }
  // Only the most recent unsent ASR chunk after an explicit hold can
  // be removed, then restored until another turn arrives. Keep the
  // language cue and timing context paired with the matching text.
  function draftStep() {
    const {fragments,currentGaps,chunkCue}=S.sense;
    return {text:S.acc,fragments,currentGaps,chunkCue};
  }
  function reviseState() {
    const d=S.revision;
    if (!d||!S.x||!S.id||S.id!==d.call||S.turnNo!==d.turn||!S.deliberate||
        !S.sense?.paused||S.phase!=="idle"||S.live||S.leaving||G.on||
        S.acc!==(d.removed?d.before:d.after).text) return "";
    return d.removed?"restore":"remove";
  }
  function reviseWaiting(action) {
    if (!action||action!==reviseState()||S.userVoice||S.waitResult||S.draft||
        pcmInput()&&window.YWSTT?.voice?.pending) return false;
    const d=S.revision;
    d.removed=!d.removed;
    const {text,...context}=d.removed?d.before:d.after;
    S.acc=text;
    Object.assign(S.sense,context);
    S.x.mine(join(S.prefix,text));
    paint();
    return true;
  }
  function holdFloor(kind,t,before) {
    clearIdle(); clearTimeout(S.mergeT); clearTimeout(S.patientT);
    if (talking() || F.playing) {
      const h=cut(); if (S.cutHeard==null) S.cutHeard=h;
      S.hangAfter="";
    }
    heard(); S.waitMode=true; S.deliberate=true; S.asked="";
    S.pend=null; S.draft="";
    // A filler or pause command isn't content and shouldn't be billed as
    // a model turn. Keep the unfinished clause only in this call.
    if (kind==="open"||kind==="held") {
      const joined=join(S.acc,t);
      S.acc=joined.slice(-20000);
      if (kind==="held" && before && S.sense?.paused && joined===S.acc && before.text!==joined)
        S.revision={call:S.id,turn:S.turnNo,before,after:draftStep(),removed:false};
    }
    S.x?.mine(join(S.prefix,S.acc)||t);
    setPhase("idle");
    if (kind==="open" && S.acc.length>=30 && !S.userVoice) hum(S.turnNo);
  }
  function discardNoise(defer=false) {
    S.draft="";
    if (S.deliberate||S.prefix) paint();
    if (S.userVoice||defer||pcmInput()&&window.YWSTT?.voice?.pending) return;
    songUnduck();resume(); gateOff();
    if (S.deliberate) return;
    if (S.acc) { clearTimeout(S.mergeT); S.mergeT=setTimeout(flush,180); }
    else if (S.prefix && !talking()) armGiveUp(S.patient?PATIENT:700);
  }
  function onFinal(t, meta) {
    t=String(t||"").trim();
    const R=rhythm();
    if (cur) cur.nod=false;
    const overlap=S.overlap; S.overlap=false; S.waitResult=!!meta?.pendingChunks||S.userVoice&&pcmInput(); S.draft="";
    clearTimeout(S.guardVoice);
    if (S.cardSing) return;
    const during=talking()||overlap||G.st==="play";
    // The PCM queue already reserves the floor while the caller is
    // speaking or a later recording is unresolved. A new onset during
    // a forced split is not *semantic* evidence of an incomplete clause:
    // if the next clip only contains noise, let discardNoise() release a
    // complete sentence. Explicit holds and dangling clauses still win.
    const observed=meta?.continues&&Number.isInteger(meta.pendingChunks)?{...meta,continues:false}:meta;
    const before=S.sense?.paused && !S.live ? draftStep() : null;
    const plan=S.sense?.plan(t,observed||{},{
      speaking:during,patient:S.patient,mode:R?.resolve(R.mode(),t),pause:S.tone?.p.pause,
      afterQuestion:!during&&S.lastEnd>0&&S.sit?.at(-1)?.complete&&/[?？؟][」』”’")）\s]*$/u.test(S.lastText)
    });
    const kind=plan?.kind||R?.classify(t)||"complete";
    S.action=plan;
    if (!t || kind==="noise" || plan?.action==="ignore") { discardNoise(meta?.pendingChunks>0); return; }
    S.revision=null;
    if ((G.on||G.take?.paused||G.after)&&plan?.action!=="clarify") {
      // Controls do not pass through the LLM or start a second billable turn.
      const command=music()?.intent(t,{active:true});
      if (command && (["pause","stop"].includes(command.kind)||
          (G.take?.paused&&!S.userVoice&&!meta?.pendingChunks&&["resume","replay"].includes(command.kind))) && songInput(t,true)) {
        if(kind==="stop") { S.sense.paused=true;holdFloor(kind,t); }
        return;
      }
      if (command && !["sing","language"].includes(command.kind) &&
          !S.userVoice&&!meta?.pendingChunks&&plan?.action==="reply"&&songInput(t,true)) return;
      if (G.on) {
        if(G.st==="play"&&(isEcho(t)||SING_NOISE.test(core(t)))) {songUnduck();return;}
        if(G.st==="play"&&!opt.barge()&&kind!=="stop") {songUnduck();return;}
        if(!songPause()) songStop();
        if(kind==="stop"&&S.sense) S.sense.paused=true;
      }
    }
    if (plan?.action==="cancel") {
      S.acc=S.prefix=S.asked=""; S.sense.clear();
      if(G.on) songStop();
      holdFloor(kind,t);return;
    }

    if (kind==="stop") { holdFloor(kind,t); return; }
    if (kind==="thinking" && !opt.wait()) { discardNoise(meta?.pendingChunks>0); return; }
    if (talking()) {
      if (spoke()) {
        if (!opt.barge() || isEcho(t)) { discardNoise(meta?.pendingChunks>0); return; }
        const h=cut(); if (S.cutHeard==null) S.cutHeard=h;
        S.hangAfter=""; setPhase("idle");
      } else abandon();
    } else if (overlap && isEcho(t)) return;
    if (meta?.confidence>0 && meta.confidence<.32) {
      if (S.deliberate||S.prefix) paint();
      // Do not save the uncertain guess as something the caller said.
      if (!S.userVoice && !S.deliberate && !S.acc && !S.prefix) {
        S.said=[]; S.lineAll=""; turn=null;
        sayLine(alt("剛才那句沒聽清楚，可以再說一次嗎？","signal"));
      }
      return;
    }
    heard(); clearTimeout(S.patientT); clearTimeout(S.mergeT);
    if (plan?.action==="hold" || (kind==="thinking" || kind==="open") && opt.wait()) { holdFloor(kind,t,before); return; }
    S.bringBack=kind==="resume";
    S.deliberate=false; S.waitMode=false;
    S.pend=meta ? {endAt:meta.endAt,sttAt:meta.sttAt} : null;
    if (!S.bringBack || !S.acc && !S.prefix) S.acc=join(S.acc,t);
    S.x?.mine(join(S.prefix,S.acc));
    if (Number.isFinite(meta?.endAt)) R?.note("caption",Date.now()-meta.endAt);
    paint();
    // A final may belong to a previous cloud chunk while the caller is
    // already continuing. Never send a timer-generated turn mid-sentence.
    if (S.userVoice || meta?.pendingChunks>0) return;
    const gap=meta?.endAt ? Math.max(0,Date.now()-meta.endAt) : 0;
    const wait=plan?.wait??R?.timing(opt.wait()?kind:"complete",{
      browser:S.engine==="browser",quiet:gap,patient:S.patient,
      mode:R.resolve(R.mode(),S.acc),pause:S.tone?.p.pause
    }) ?? 120;
    S.mergeT=setTimeout(flush,wait);
  }
  // An interim nod can yield the floor before the final arrives. Only
  // unpause a live playhead after the acoustic edge. Keep the turn open
  // for a correction, and never restart a cancelled system utterance.
  function heardNod() {
    if(cur?.nod && S.overlap && S.waitResult && S.held && !S.draft && !cur.again &&
       (cur.devicePause || cur.kind==="el")) resume();
  }
  function onInterim(t) {
    if (cur) cur.nod=false;
    t=String(t||"").trim();
    if (t==="…" || S.cardSing) return;
    if (t&&G.st==="play") {
      const hint=S.sense?.partial(t,{speaking:true});
      if (["feedback","noise","other","background"].includes(hint)||isEcho(t)) songUnduck();
      else songDuck();
      return;
    }
    if (!t) { S.waitResult=false; clearTimeout(S.guardVoice); discardNoise(); return; }
    const kind=S.sense?.partial(t,{speaking:talking()})||rhythm()?.classify(t);
    if (kind==="feedback" && cur && S.held && (S.engine==="browser" || S.engine==="scribe")) {
      cur.nod=true;
      if (!S.userVoice && S.engine==="scribe") heardNod();
    }
    if (["noise","background","other","feedback"].includes(kind)) return;
    // An interim "等一下" can still become "等一下我要出門".
    // Yield sound immediately but only the final can latch a pause,
    // truncate heard history, or abandon an in-flight response.
    if (talking()) {
      if (kind!=="stop" && core(t).length<2) return;
      if (spoke()) {
        if (kind!=="stop" && (!opt.barge() || isEcho(t))) return;
        hold();
      } else gateOn();
    }
    heard(); clearTimeout(S.patientT); clearTimeout(S.mergeT);
    if (t!==S.draft) {
      S.draft=t;
      S.x?.mine(join(join(S.prefix,S.acc),t));
    }
  }
  function onState(st, engine) {
    S.engine=engine||S.engine;
    if (pcmInput(engine) && (mStream || mCtx)) stopMeter();
    if (st==="speaking") {
      if (S.userVoice) {
        if (cur?.nod && S.waitResult && opt.barge()) { cur.nod=false; hold(); }
        return;
      }
      if(S.held&&S.provisional){rhythm()?.note("barge",S.provisional);S.provisional=0;}
      S.userVoice=true; S.waitResult=true;
      S.sense?.start();
      const v=window.YWSTT?.voice;
      S.lastVoiceAt=performance.now()-(pcmInput(engine) && v?.on ? Math.min(v.ms,320) : 0);
      if (F.playing) stopHum();
      if (G.st==="play") songDuck();
      if (talking()) {
        S.overlap=true;
        if (spoke()) { if (opt.barge()) hold(); }
        else gateOn();
      }
      clearTimeout(S.guardVoice); clearTimeout(S.mergeT); clearTimeout(S.patientT); clearIdle(); heard();
      paint();
    } else if (st==="listening") {
      S.userVoice=false; S.sense?.pause(); paint();
      if (engine==="scribe" && cur?.nod) queueMicrotask(heardNod);
      if (S.waitResult) {
        clearTimeout(S.guardVoice);
        S.guardVoice=setTimeout(()=>{
          if (!S.userVoice && S.waitResult && !(pcmInput(engine)&&window.YWSTT?.voice?.pending)) { S.waitResult=false; discardNoise(); }
        },pcmInput(engine)?9000:3500);
      }
      if (S.prefix && !S.acc && !talking() && !S.waitResult) armGiveUp(S.patient?GIVE_UP:2500);
      if (!talking()) armIdle();
    }
    ensureLoop();
  }
  function hints() {
    const out = [], c = S.ch;
    if (c && c.name) out.push(String(c.name));
    try { const cu = c && c.data && c.data.speech && c.data.speech.callUser; if (cu) out.push(String(cu)); } catch { /* 略過 */ }
    if (S.x && S.x.me) out.push(String(S.x.me));
    if (S.tone?.p.words) out.push(...rhythm().dictionary(S.tone.p).map(d=>d[0]));
    return out.filter((v, i) => v && out.indexOf(v) === i);
  }
  function stopMic(ending=false) {
    S.micToken = null;
    const f = S.stopListen; S.stopListen = null; S.micOn = false; S.userVoice = false;
    clearTimeout(S.mergeT); clearTimeout(S.patientT); clearTimeout(S.guardVoice);
    S.sense?.pause(); S.sense?.clear(); S.action=null; S.revision=null;
    S.pendingKind=""; S.acc=S.prefix=S.draft=""; S.pend=null; S.overlap=S.deliberate=S.patient=S.waitResult=false;
    if (!ending) { if (S.held) resume(); if (S.gate) gateOff(); }
    if (f) try { if (f.abort) f.abort(); else f(); } catch { /* 略過 */ }
    stopMeter();if(!ending) songUnduck();paint();
  }
  function callStatus() {
    if (S.live) return S.live.phase;
    if (S.micOn&&S.engine==="pack"&&!window.YWSTT?.voice?.ready)return "preparing";
    if (S.micOn&&S.engine==="scribe"&&!S.stopListen?.connected)return "connecting";
    if (S.leaving) return "leaving";
    if (S.held || S.gate) return "interrupted";
    if (S.userVoice) return "hearing";
    if (F.playing) return "feedback";
    if (S.phase==="speak" || S.phase==="sing") return S.mutedOutput?"caption":"speaking";
    if (S.phase==="think") return S.bringBack?"resuming":"thinking";
    if (S.deliberate || S.prefix) return "waiting";
    return S.micOn?"listening":"muted";
  }
  function toggleCaptions() {
    S.captions=!S.captions;paint();return S.captions;
  }
  function toggleSpeaker() {
    S.mutedOutput=S.live?.blocked?false:!S.mutedOutput;
    if (S.live) { S.live.speaker(!S.mutedOutput); if (G.st==="play") player().muted=S.mutedOutput; }
    else {
      if (window.__ywCallAud) window.__ywCallAud.muted=S.mutedOutput;
      if (S.mutedOutput) {
        stopHum();
        if (cur?.kind==="ss" && !cur.done) {
          cur.it.complete=true;cur.finish();
          try { window.speechSynthesis?.cancel(); } catch {}
        }
      }
    }
    if (S.mutedOutput) S.captions=true;
    paint();return !S.mutedOutput;
  }
  function noteChannel() {
    const live=S.live;
    if(!live||!["webrtc","socket"].includes(S.engine)||!live.connected||live.closed||live.recover||
       !window.WarmthCallContext?.reference)return;
    const selected=live.memory;
    if(selected&&!callReference(live))live.memory=null;
    return {selected:live.memory?.id||"",apply(note){
      if(S.live!==live||live.closed||!live.connected||live.recover||viewHidden||document.hidden)return false;
      live.memory=note?{id:note.id,createdAt:note.createdAt,content:note.content,state:note.state}:null;
      if(note&&!callReference(live)){live.memory=null;return false;}
      return true;
    }};
  }
  function callReference(live) {
    if(!live?.memory||S.live!==live||live.closed)return "";
    try {
      const text=window.WarmthCallContext?.reference?.(S.id,S.ch?.id,live.memory);
      if(text)return text;
    } catch {}
    live.memory=null;
    return "";
  }
  function stopNative() {
    if (!S.live) return;
    const call=S.live; S.live=null;
    S.micOn=S.userVoice=false;S.engine="";
    call.close();
    setPhase("idle");
  }
  function startNative(x,engine="webrtc") {
    stopScreen();
    const moss=engine==="moss";
    const api=moss?window.YWMossLive:window.WarmthRTC,context=window.WarmthCallContext;
    const fallback=why=>{
      S.live=null;S.micOn=S.userVoice=false;S.engine="";
      x.mic(false);x.typing(true);
      const notes={
        permission:"未授權麥克風。",device:"收音裝置已中斷。",unsupported:"此裝置不支援選定的即時通話方式。",
        login:"請先登入餘溫。",config:moss?"請確認 MOSS 站台設定。":"請在模型設定確認個人 OpenAI 金鑰和即時語音權限。",quota:"語音服務忙碌或已達額度。",
        timeout:"連線逾時。",network:"連線不穩。",disconnected:"連線已中斷。",service:"語音服務暫時無法回覆。"
      };
      x.toast({title:"即時語音已停止",body:(notes[why]||notes.network)+"可改用原本的文字對話。"});
      setPhase("idle");
    };
    if (!api?.supported?.(engine)) return fallback(moss?"service":"unsupported");
    if (!context?.live || !moss&&!context.ready?.(x.id,S.ch?.id)) return fallback("config");
    if(G.on&&!songPause()) songStop();
    cut(); clearIdle(); clearHum(); clearTimeout(S.mergeT);
    S.revision=null; S.acc=S.prefix=S.asked=""; S.bringBack=S.deliberate=false;
    S.cutHeard=null; S.said=[]; S.sit=[]; S.lineAll=""; turn=null;
    const original=context.live(x.id,S.ch.id);
    if (!original) return fallback("config");
    const store={recent:original.recent,reference:()=>callReference(live),append(who,text,line) {
      const result=original.append(who,text);
      if(S.id===x.id&&who==="char"&&text) rememberPhrase(line||{text});
      return result;
    }};
    tune();
    S.engine=engine;S.micOn=true;
    const live=S.live=new api.Call({
      id:S.id,ch:S.ch,x,store,engine,sense:S.sense,device:S.sense?.device,
      music:{anticipate,duck:songDuck,unduck:songUnduck,input:songInput,pause:songPause,active:()=>G.on,
        control(text) {
          if (!songAllowed()||!G.on&&!G.take?.paused&&!G.after) return false;
          const cmd=music().intent(text,{active:true});
          return !!(cmd&&["pause","stop","resume","replay"].includes(cmd.kind)&&songControl(cmd));
        },
        yield(text,kind) {
          if (!G.on) return;
          const cmd=music()?.intent(text,{active:true});
          if(cmd?.kind==="stop") songControl(cmd);
          else if (!songPause()) songStop();
          if (kind==="stop") S.sense.paused=true;
        }
      },
      caption(original,translated) {
        if (S.live!==live || S.id!==x.id) return;
        origLine(original);x.line(translated);
      },
      notify(call) {
        if (S.live!==call || S.id!==x.id) return;
        S.micOn=!call.muted; S.userVoice=call.userSpeaking;
        const p=call.phase;
        if (p==="reconnecting"&&G.on) {if(!songPause())songStop();}
        if(G.on&&G.entered) { setPhase("sing"); ensureLoop();return; }
        setPhase(p==="speaking"?"speak":["connecting","thinking","retrieving","reconnecting"].includes(p)?"think":"idle");
        ensureLoop();
      },
      failed(code) { if (S.live===live && S.id===x.id) fallback(code); }
    });
    live.silent=S.mutedOutput; x.mic(true); clearLine();
    setPhase("think");
    live.start().catch(e=>live.fail(moss?e?.message||"service":"service"));
  }
  function toggleMic(x) {
    if (rehearsal||!adopt(x)) return;
    unlock(); heard();
    if (S.live) {
      if (!S.live.connected) { stopNative(); x.mic(false); }
      else S.live.setMute(!S.live.muted);
      return;
    }
    if (S.micOn) { stopMic(); x.mic(false); if (!talking()) armIdle(); return; }
    const engine=rhythm()?.route(S.id,S.ch);
    if (["webrtc","socket","moss"].includes(engine)) { startNative(x,engine); return; }
    startHybridInput(x);
  }
  function startHybridInput(x) {
    const Y = window.YWSTT;
    const selected=rhythm()?.engine(),scribe=selected==="scribe",pack=selected==="pack",localOnly=selected==="device"||pack;
    if(pack&&!Y?.pack){x.toast(hint("pack-support"));x.typing(true);return;}
    if (scribe?(!window.WarmthScribe||!window.WarmthVoiceLink):(!Y||!Y.auto||(!localOnly&&!Y.canListen))) {
      x.toast(hint(localOnly?"local-unavailable":"unsupported")); x.typing(true); return;
    }
    S.micOn = true; S.engine = scribe?"scribe":pack?"pack":localOnly?"browser":Y.engine||""; x.mic(true);
    const token = S.micToken = {};
    const live = fn => (...args) => { if (token === S.micToken && S.micOn) return fn(...args); };
    const onError = live(code => {
      stopMic();
      if (S.x) {
        const h = code==="cloud-terms" ? {title:"已關閉 Scribe 收音",body:"尚未確認辨識詞的計費狀態。"} : hint(code);
        S.x.mic(false); S.x.typing(true);
        S.x.toast({ title: h.title, body: /打字/.test(h.body) ? h.body : h.body + " 先幫你切到打字，通話不會斷。" });
      }
      if (!talking()) armIdle();
    });
    try {
      const listen=scribe?window.WarmthScribe.listen:Y.auto.bind(Y);
      const off = listen(live(onFinal), live(onInterim), true, {
        id:S.id,cid:S.ch.id,hints, localOnly, pack, onTerms:live(paint), onState: live(onState), onQuiet:live(heardNod), onOverlap:live(anticipate), onError, sense:S.sense,
        terms:()=>S.tone?.p.packTerms?rhythm().dictionary(S.tone.p).map(([w])=>w):null,
        playing:()=>!!(cur||G.on||F.playing),
        callEnd:()=>S.deliberate ? 440 : S.tone?.settings.end || 300
      });
      if (token !== S.micToken) { if (off?.abort) off.abort(); else if (off) off(); return; }
      S.stopListen = off;
    } catch { onError("unsupported"); return; }
    if(!scribe&&!localOnly)startMeter(); paint(); ensureLoop();
    if (!talking()) armIdle();
  }
  function stop(id) {
    if (id && S.id && id !== S.id) return;
    rehearsal?.abort();
    clearTimeout(S.mergeT); S.acc = ""; S.cutHeard = null; S.pend = null;
    G.lyr = null; songStop(); songAfterOff(true); G.take=G.options=null; G.song=G.perf=null;G.duck=false;
    stopScreen();stopNative(); stopMic(true); cut(); resetCall(); clearHum();
    window.WarmthCallPanel?.close();
    S.sense?.close(); S.sense=S.language=S.action=null; S.fallback="";
    S.callController?.abort(); S.callController = S.appearance = null;
    S.release?.(); S.release = null;
    S.sit = []; S.zq = []; S.ch = null; S.fresh = ""; S.engine = "";
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    level=0;src="idle";bars.fill(0);bins.fill(0);lastWave="";
    const a = window.__ywCallAud;
    if (a) {
      a.onended = a.onerror = a.onplaying = null;
      try { a.pause(); a.removeAttribute("src"); a.load(); } catch { /* 略過 */ }
    }
    if (a?.sinkId) {
      // An output device belongs to this call alone.
      a.setSinkId?.("")?.catch(()=>{});
      window.__ywCallAud=null;unlocked=false;
    }
    if (silent) { URL.revokeObjectURL(silent); silent = ""; }
    S.study=null;
    S.said = []; S.lineAll = ""; S.orig = ""; S.gift = ""; S.x = null; S.id = ""; S.voice = null; S.phase = "idle"; S.cardSing = false;
    document.dispatchEvent(new Event("yw:call-end"));
  }

  // ---------- 在電話裡唱歌 ----------
  // 原創演唱與本機哼唱只共用播放介面。通話處理計時、字幕、插話和接續。
  //   G.st：prep 準備中／ready 準備好了、等 TA 把話說完／play 在唱／fail 沒準備成；唱完後 G.after 留一下讓你存進歌單
  const SING_MAX_MS = (() => { try { const v = +localStorage.getItem("yw_call_sing_max") || 0; return v ? Math.max(8000, v) : 100000; } catch { return 100000; } })();   // 準備超過這麼久：不唱了，老實說一聲（作曲本身早 10 秒放棄）。yw_call_sing_max＝測試用
  const SING_FILL = [11000, 34000];                              // 輪到歌、歌還沒好：這麼久之後 TA 說一句「等我一下」（最多兩次，不要一直講）
  const SING_FILL_LINES = [["還在錄，等我一下。", "嗯……再等我一下下。", "歌還在錄，等我一下喔。"], ["這首歌比較花時間，再給我一點時間。", "還在錄……再陪我等一下。"]];
  const SING_LYR_MS = 26000;                                     // 唱不成：歌詞留在畫面上這麼久
  const SING_KEEP_MS = 12000;                                    // 唱完後「存進歌單」留這麼久
  const SING_NOISE = /^(?:[啦拉喇啊阿哦喔嗚嗯哼唔呀♪～~]+|(?:la|hm|oh|ah|mm|na){2,}|字幕|謝謝(?:觀看|收看|大家)|訂閱|點[贊讚]|音樂|music|thank(?:s|you)forwatching)$/i;    // 哼唱版從喇叭傳回來辨識出的字，以及辨識模型聽到音樂時常編出來的句子
  const G = { on: false, st: "", tok: 0, job: null, perf: null, song: null, fail: null, entered: false, needTap: false, started: 0, li: -2, t: 0, prepT: 0, fillT: 0, fills: 0, waitAt: 0, askAt: 0, readyAt: 0, doneAt: 0, panel: null, after: null, lyr: null };
  const music=()=>window.WarmthSinging;
  function songMessage(body) { S.x?.toast?.({title:"餘溫 · 演唱",body}); }
  function songTake(p,at=0,paused=false) {
    if (!p?.blob) return;
    const x=G.options||{};
    // Keep at most one decoded performance for this call. The URL
    // belongs to the player only and is never stored in the bookmark.
    G.take={p:{...p,url:""},prefs:x.prefs,at,paused,rate:G.rate||1};
  }
  // A detected onset only pauses the local renderer. If the recognition
  // turns out to be feedback/noise we can resume without losing a note.
  function songDuck(provisional=false) {
    if(!provisional)clearTimeout(G.earlyT);
    if (G.st!=="play"||G.needTap||G.duck||!opt.barge()) return;
    const a=player();
    if (!a.paused) {
      G.duck=true; G.duckAt=performance.now();
      if(provisional)G.earlyT=setTimeout(songUnduck,220);
      a.pause();paint();
    }
  }
  function songUnduck() {
    clearTimeout(G.earlyT);
    if (!G.duck||G.st!=="play") return;
    const tok=G.tok;G.duck=false;
    try {
      player().play()?.catch(()=>{ if (G.tok===tok&&G.st==="play") songTap(); });
    } catch { songTap(); }
    paint();
  }
  function songPause() {
    if(G.st!=="play"||!G.perf) return false;
    const p=G.perf, at=player().currentTime||0;
    songTake(p,at,true);songStop(true);
    // A pause in the player must not unlock a "wait" in the conversation.
    setPhase("idle");return true;
  }
  function songInterrupt() {
    if (S.live) {
      S.live.interrupt();
      S.live.cancelPending?.();
    }
    const heardText=cut();
    if(S.cutHeard==null && heardText!=null) S.cutHeard=heardText;
    S.revision=null; S.hangAfter="";S.acc=S.prefix=S.draft=S.asked="";
    S.waitMode=S.deliberate=S.patient=S.waitResult=false;
    clearTimeout(S.guardVoice);clearTimeout(S.mergeT);clearTimeout(S.patientT);
    clearIdle();heard();S.sense?.clear();G.lyr=null;
    songAfterOff(true);
  }
  function songAllowed() {
    return !!(S.id&&S.ch&&S.x&&music()&&window.YWIdn?.isCurrent?.()!==false&&!S.cardSing&&
      (!S.live||["webrtc","socket"].includes(S.engine)&&S.live.connected&&!S.live.recover));
  }
  // Resume at the start of the interrupted lyric or instrumental beat.
  // No second composition, and no word that was never played is logged.
  function songResume(fromStart=false) {
    if (!songAllowed()) return false;
    const take=G.take;
    if (!take?.p||G.on) return false;
    const p=take.p;
    const cues=p.res.timeline?.events?.length?p.res.timeline.events:p.res.timeline?.lines||[];
    let at=fromStart?0:take.at;
    if (at>0) {
      const mark=cues.filter(x=>x.start<=at).at(-1);
      if(mark&&at-mark.start<2.5) at=mark.start;
    }
    songInterrupt();
    const replay=fromStart||!take.paused; take.paused=false;
    Object.assign(G,{tok:G.tok+1,on:true,job:null,st:"ready",rate:take.rate,seek:at,duck:false,
      options:{prefs:take.prefs},perf:{...p,url:URL.createObjectURL(p.blob)},song:p.song,
      started:replay?0:Date.now(),fail:null,fills:0,readyAt:0,askAt:0,needTap:false,told:true,li:-2});
    songEnter();return true;
  }
  function songStart(options,edit=null) {
    if(!songAllowed()) { songMessage("目前的通話引擎尚未支援演唱。");return false; }
    if(!options||options.error) { songMessage(options?.error||"請先設定演唱方式。");return false; }
    const {prefs,topic}=options;
    if (prefs.singMode!=="hum"&&!YS()?.perform) {songMessage("唱歌服務尚未備妥。");return false;}
    if (prefs.singMode==="voice"&&!YS().rights?.(S.ch)) {songMessage("請先確認角色音色的歌唱授權。");return false;}
    if (edit && prefs.singMode!=="hum") return false;
    if (G.on) songStop(!!edit);
    songInterrupt();
    const w={theme:topic||"一段日常風景",extra:"",...options};
    if (edit) {w.at=edit.at;w.score=edit.score;w.started=edit.started;}
    if (!songPrep(topic,w)) return false;
    songEnter();return true;
  }
  function songTune(cmd) {
    const take=G.take,p=G.perf||take?.p,live=G.st==="play",prefs=G.options?.prefs||take?.prefs;
    if (!p||!prefs||G.on&&!live) return false;
    const tuned=music().adjust(prefs,cmd);
    if (p.res.mode==="hum") {
      const at=cmd.at??(live?player().currentTime:take?.at||0);
      const options=music().request({...tuned,topic:p.song.title});
      const score=cmd.score||p.res.score;
      return songStart(options,{score,at:at*prefs.bpm/tuned.bpm,started:at?(G.started||Date.now()):0});
    }
    if (cmd.semitones) {songUnduck();songMessage("已完成的雲端錄音不能即時變調。可以在授權清唱前指定調性。");return true;}
    const rate=Math.min(1.5,Math.max(.65,tuned.bpm/(p.res.prefs?.bpm||p.song.bpm||90)));
    if(live) {
      player().preservesPitch=true;player().playbackRate=rate;
      G.rate=rate;G.options.prefs=tuned;
      songUnduck();
    } else {
      take.rate=rate;take.prefs=tuned;
      if(take.paused) return songResume();
    }
    paint();return true;
  }
  async function songRecall(id) {
    if (!songAllowed()||!YS()?.recall||!id) return false;
    const token=G.tok,call=S.id,role=S.ch;
    const p=await YS().recall(role,id);
    // The owner may have ended the call or chosen another track while
    // the offline Blob was loading. Never play in a different session.
    if(!p||!songAllowed()||S.id!==call||S.ch!==role||token!==G.tok||S.userVoice) return false;
    songStop();songAfterOff(true);
    G.options={prefs:music().validate({...p.res.prefs,singMode:p.res.mode})};
    G.rate=1;
    songTake(p);
    return songResume(true);
  }
  function songControl(cmd) {
    if (!cmd||!S.id||!music()) return false;
    if (cmd.kind==="stop") {
      if(cmd.storedId&&cmd.storedId!==(G.perf||G.take?.p)?.libId)return false;
      songStop();songAfterOff(true);G.take=null;S.sense?.clear();
      clearIdle();paint();return true;
    }
    if (cmd.kind==="pause") {
      if(!songPause()&&G.on) songStop();
      return true;
    }
    if (cmd.kind==="resume"||cmd.kind==="replay") {
      const replay=cmd.kind==="replay";
      if (G.st==="play"&&replay) songPause();
      if (G.on) {songUnduck();return true;}
      return songResume(replay);
    }
    if(cmd.kind==="tune") return songTune(cmd);
    if(cmd.kind==="save") {
      const p=G.perf||G.take?.p;
      if(!p||!YS()) return false;
      if(p.libId) {songMessage("已收進角色歌本。");return true;}
      songKeep(p,true);return true;
    }
    if(cmd.kind==="export") return music().download(G.perf||G.take?.p,cmd.type);
    return false;
  }
  function songInput(text,speech=false,confidence) {
    if (!songAllowed() || S.cardSing) return false;
    const active=!!(G.on||G.take?.paused||G.after&&!G.after.unsung);
    const cmd=music().intent(text,{active});
    if (!cmd) {
      if (G.on&&G.st==="play") {
        if (speech&&(isEcho(text)||SING_NOISE.test(core(text)))) {songUnduck();return true;}
        if (speech&&!opt.barge()) return true;
        songPause();
      } else if(G.on&&G.st==="prep") songStop();
      return false;
    }
    if (cmd.kind==="protected") {
      songPause();songMessage("這裡只能創作全新的歌曲。請選一個日常主題。");return true;
    }
    if (cmd.kind!=="language"&&cmd.kind!=="sing") {
      const done=songControl(cmd);
      if (done) S.x.mine("");
      if(G.duck) songUnduck();
      return done;
    }
    if (G.on&&G.st==="prep"&&cmd.kind==="sing"&&G.ask===text) return true;
    let prefs=music().settings(S.ch.id);
    const changing=cmd.kind==="language";
    const source=G.perf||G.take?.p;
    if (changing) {
      if (!source||source.res.mode==="hum") {
        if (G.on&&!songPause()) songStop();
        return false;
      }
      prefs=source.res.prefs||prefs;
    }
    const singMode=cmd.mode==="hum"?"hum":cmd.mode==="voice"||prefs.singMode==="voice"?"voice":"song";
    const topic=changing?source.song.title:cmd.topic;
    const lang=cmd.language||prefs.songLanguage;
    if (G.on) {if(!songPause()) songStop();}
    const options=music().request({...prefs,singMode,topic,songLanguage:lang},S.sense?.policy()?.locale);
    // No model tag, ASR partial or reply from a role can authorize spending.
    // A request for a second language is a new track, not a local edit.
    if (singMode!=="hum"&&(!prefs.handsFree||!cmd.explicit||changing||options.error||
        speech&&!(confidence>=.8)||singMode==="voice"&&!YS()?.rights(S.ch))) {
      songInterrupt();setPhase("idle");
      window.WarmthCallPanel?.open("music",S.ch.id,true,{topic,singing:{...prefs,singMode,songLanguage:lang}});
      return true;
    }
    if (options.error) { songMessage(options.error);return true; }
    const ok=songStart(options);G.ask=text;
    return ok;
  }
  function musicState() {
    const p=G.perf||G.take?.p;
    return {available:songAllowed(),mode:p?.res.mode||"",name:p?.song?.title||"",paused:!!G.take?.paused,
      active:G.st==="play",preparing:G.on&&G.st==="prep",score:p?.res?.score||null,
      stored:!!p?.libId,storedId:p?.libId||"",saving:!!p?.kept&&!p.libId,rights:p?.rights||null,prefs:G.options?.prefs||G.take?.prefs||null};
  }
  document.addEventListener("yw:singing-revoked",({detail})=>{
    if(S.ch?.id===detail?.id&&G.options?.prefs?.singMode==="voice") songControl({kind:"stop"});
  });
  function songKeep(p,feedback=false) {
    if (!p||p.kept||window.YWIdn?.isCurrent?.()===false||!YS()?.keep) return;
    const id=S.id;
    p.kept=true;
    YS().keep(p,feedback===true).then(o=>{
      p.libId=o?.id;p.kept=!!p.libId;
      if(G.take?.p.blob===p.blob) {G.take.p.libId=p.libId;G.take.p.kept=p.kept;}
      if (S.id===id) paint();
      if(feedback&&S.id===id) songMessage(p.libId?"已收進角色歌本。":"未能儲存作品，請再試一次。");
    },()=>{
      p.kept=false;
      if(G.take?.p.blob===p.blob) G.take.p.kept=false;
      if(feedback&&S.id===id) songMessage("此裝置無法儲存，請檢查剩餘空間。");
    });
  }
  const YS = () => window.YWSing || null;
  const escH = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dropUrl = (p) => { if (p && p.url) { const u = p.url; setTimeout(() => { try { URL.revokeObjectURL(u); } catch { /* 略過 */ } }, 1500); } };
  /** 開始準備一首歌（不出聲）。text＝對方說的那句話 */
  function songPrep(text, w) {
    const Y=YS(),mv=music(); if(!S.ch||!S.id||!mv) return false;
    const tok=++G.tok;
    const local=w.prefs.singMode==="hum";
    Object.assign(G,{on:true,st:"prep",told:false,ask:text,perf:null,song:null,fail:null,
      entered:false,needTap:false,started:w.started||0,li:-2,t:0,fills:0,waitAt:0,askAt:Date.now(),readyAt:0,
      duck:false,options:w,seek:w.at||0,rate:1,take:null});
    const job=G.job=local?mv.perform(S.ch,w):Y.perform({
      characterId:S.ch.id,theme:w.theme,extra:"",quick:true,written:w.written,
      dna:w.prefs,language:w.language,mode:w.prefs.singMode,timeoutMs:SING_MAX_MS-4000,
      on:(k,d)=>{
        if(tok===G.tok&&k==="song") {G.song=d.song;songPanel();if(!S.live&&!d.song.authored)songZh(d.song);}
      }
    });
    job.promise.then((p) => {
      if (tok!==G.tok || window.YWIdn?.isCurrent?.()===false || G.st!=="prep") {dropUrl(p);return;}
      if(!local) songKeep(p);
      G.perf = p; G.song = p.song; G.st = "ready"; G.readyAt = Date.now(); clearTimeout(G.prepT); clearTimeout(G.fillT);
      dbg("sing ready", p.res.mode, p.res.fmt || "", p.source, G.readyAt - G.askAt + "ms");
      if (G.entered) songPlay(); else songPanel();
    }, (e) => {
      if (tok !== G.tok || (e && e.code === "cancelled" && G.st !== "prep")) return;
      dbg("sing failed", e && (e.code || e.message)); G.st = "fail"; G.fail = e; if (e && e.song) G.song = e.song; clearTimeout(G.prepT); clearTimeout(G.fillT);
      if (G.entered) songFail();
    });
    clearTimeout(G.prepT);
    G.prepT = setTimeout(() => {
      if (tok !== G.tok || G.st !== "prep") return;
      const Y2 = YS(), w2 = Y2 && Y2.why ? Y2.why("timeout") : null, e = new Error("timeout");
      Object.assign(e, { code: "timeout", song: G.song }, w2 || {});
      try { job.cancel(); } catch { /* 略過 */ }
      G.st = "fail"; G.fail = e; clearTimeout(G.fillT); if (G.entered) songFail();
    }, SING_MAX_MS);
    return true;
  }
  /** 只說原文的角色：作詞模型沒附中文的歌名、歌詞，用補翻譯補上（不寫進通話紀錄），補到就放進歌詞那一塊 */
  function songZh(song) {
    if (!song || song.zhAsked || !nat() || !S.id || S.sense?.prefs.localCaptions || window.ywNL?.deviceCaptions?.()) return;
    song.zhAsked = true;
    const ask = (text, put) => fetch("/api/calls/" + encodeURIComponent(S.id) + "/subtitle", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, keep: false }) })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { const z = j && j.sub ? clean(unq(j.sub)) : ""; if (z) put(z); });
    const el = () => (G.panel && G.panel._song === song ? G.panel : null);
    if (!song.titleZh && wantsSub(song.title)) ask(song.title, (z) => { song.titleZh = z; const e = el(); if (e) $(".yc-song-z", e).textContent = z; });
    song.lines.forEach((l, i) => {
      if (l.zh || !wantsSub(l.text)) return;
      ask(l.text, (z) => { l.zh = z; const e = el(), ln = e && e.querySelector('.yc-ln[data-ln="' + i + '"]'); if (ln && !ln.querySelector(".yc-lz")) ln.insertAdjacentHTML("beforeend", '<small class="yc-lz">' + escH(z) + "</small>"); });
    });
  }
  /** TA 把話說完了：輪到歌。還沒準備好就安靜地等（畫面是一道慢慢的波和歌名） */
  function songEnter() {
    if (G.st === "ready" && !G.told && G.perf && songWhy(G.perf)) { G.told = true; clearIdle(); songSay(songWhy(G.perf).say); return; }   // 先交代原因，不要先閃一下歌詞
    G.entered = true; clearIdle();
    S.phase = "sing"; paint(); ensureLoop(); songPanel();
    if (G.st === "ready") songPlay(); else if (G.st === "fail") songFail();
    else songFillArm();
  }
  /** 歌還在做：等了一陣子 TA 自然地說一句「等我一下」（最多兩次；你正在說話、TA 正在說就不插嘴） */
  function songFillArm() {
    clearTimeout(G.fillT);
    if (!G.waitAt) G.waitAt = Date.now();
    if (G.fills >= SING_FILL.length||S.live||G.options?.prefs.singMode==="hum"||S.sense?.prefs.silent) return;
    const tok = G.tok, due = SING_FILL[G.fills] - (Date.now() - G.waitAt);
    G.fillT = setTimeout(() => {
      if (tok !== G.tok || G.st !== "prep" || !G.entered || S.phase !== "sing") return;
      if (talking() || S.userVoice || S.acc || S.prefix) { songFillArm(); return; }
      const opts = SING_FILL_LINES[G.fills++];
      dbg("sing fill", G.fills);
      const zh = opts[Math.floor(Math.random() * opts.length)];
      songSay(nat() ? alt(zh, "singwait" + G.fills) : zh);
    }, Math.max(400, due));
  }
  function songPlay() {
    const p = G.perf, tok = G.tok; if (!p || !G.on) return;
    if (!G.told) {                                               // 這首是哼的、或是現成的示範歌：TA 先用一句話老實交代，再唱
      G.told = true; const why = songWhy(p);
      if (why) { songSay(why.say); return; }
    }
    G.st = "play"; G.li = -2; G.t = 0; G.needTap = false;
    S.lineAll = p.song.lines.map((l) => l.text).join("，");      // 喇叭傳回來的歌詞：當成 TA 自己的聲音，不算你在說話
    playback(true);
    const a = player();
    a.onplaying = () => { if (tok !== G.tok) return; unlocked = true; G.needTap = false; if (!G.started) { G.started = Date.now(); songLog(false); dbg("sing start", p.res.mode); } songPanel(); paint(); };
    a.onended = () => { if (tok === G.tok) songDone(); };
    a.onerror = () => { if (tok !== G.tok || G.st !== "play") return; if (G.started) songStop(); else songTap(); };
    try {
      a.muted=S.mutedOutput; a.src=p.url;
      a.preservesPitch=true;a.playbackRate=G.rate||1;
      if (G.seek) a.currentTime=Math.max(0,Math.min(G.seek,p.seconds-.1));
    } catch { /* tap fallback */ }
    let pr = null; try { pr = a.play(); } catch (e) { pr = Promise.reject(e); }
    if (pr && pr.catch) pr.catch((e) => { if (tok !== G.tok || G.st !== "play" || (e && e.name === "AbortError")) return; songTap(); });
    songPanel(); paint(); ensureLoop();
  }
  /** 唱之前要先交代的事。say：TA 唱之前說的那句；note：通話紀錄裡的註記。平常的歌回 null。
      （以前的「哼唱版」已經拿掉：唱不成就老實說，見 songFail）
      只說原文的角色：用 ywNL 的原文台詞（原文＋中文字幕；songSay 走分句器，聲音只念原文）。通話紀錄的註記維持中文 */
  function songWhy(p) {
    if (p.source !== "demo") return null;
    const zh = "新的詞我一時寫不出來，先用一首現成的詞唱給你聽。", note = "AI 這次沒寫出新詞，唱的是現成的示範歌詞";
    return { say: nat() ? alt(zh, "demowhy_fail") : zh, note };
  }
  /** 唱之前 TA 先說一句（歌名與歌詞先收起來，字幕顯示這句）；說完 idle() 會再走 songEnter() → songPlay() */
  function songSay(line) {
    G.entered = false; songPanel();
    S.said = []; S.lineAll = ""; S.genDone = true; S.lastEnd = 0; turn = null;
    if (S.x) S.x.mine("");
    sayLine(line);                                               // 帶字幕標記的（只說原文的角色）走分句器：聲音只念原文
    if (!Q.items.length && !Q.busy) idle();
  }
  /** 平台不讓它自己開始（這通電話的播放器還沒被點擊啟動過）：請你點一下，不假裝在唱 */
  function songTap() { G.needTap = true; dbg("sing needs a tap"); songPanel(); paint(); }
  /** 唱完了：回到聆聽；歌名留一下，可以存進歌單 */
  function songDone() {
    const p = G.perf; if (!G.on || !p) return;
    songTake(p);G.duck=false;
    dbg("sing done", p.res.mode);
    const a = player(); a.onended = null; a.onerror = null; a.onplaying = null;
    clearTimeout(G.prepT); clearTimeout(G.fillT); G.tok++; G.on = false; G.st = ""; G.job = null; G.perf = null; G.entered = false; G.doneAt = Date.now();
    playback(false); S.lineAll = "";
    G.after = { perf: p, saved: false, t: setTimeout(() => songAfterOff(), SING_KEEP_MS) };
    songClearSubs();
    songPanel();
    S.lastEnd = performance.now(); S.lastRest=S.lastSpace=0; S.lastText = "";
    setPhase("idle"); heard(); armIdle();
  }
  /** 不唱了（被打斷、掛斷、換話題）。唱到一半的話，通話紀錄補一句「唱到一半」 */
  function songStop(pausing=false) {
    clearTimeout(G.earlyT);
    if (!G.on) return;
    G.duck=false;
    const was = G.st, p = G.perf, sang = was === "play" && !!G.started;
    dbg("sing stop", was);
    clearTimeout(G.prepT); clearTimeout(G.fillT);
    try { if (G.job) G.job.cancel(); } catch { /* 略過 */ }
    if (was === "play") { const a = player(); a.onended = null; a.onerror = null; a.onplaying = null; try { a.pause(); } catch { /* 略過 */ } playback(false); S.lineAll = ""; }
    if (sang&&!pausing) songLog(true);
    if (G.entered || was === "play") songClearSubs();
    G.tok++; G.on = false; G.st = ""; G.job = null; G.perf = null; G.song = null; G.fail = null; G.entered = false; G.needTap = false; G.waitAt = 0;
    dropUrl(p);
    songPanel();
    if (S.phase === "sing") { S.phase = "idle"; paint(); }
  }
  /** 沒唱成（沒有金鑰、方案、額度、被拒絕、連不上、等太久）：TA 用自己的話老實說為什麼；說完歌詞留在畫面上（可以請 TA 念），通話紀錄記一筆 */
  function songFail() {
    const e = G.fail || {}, song = G.song, privateLyrics=!!(song?.authored||G.options?.written);
    songStop();
    if (privateLyrics) {songMessage(e.plain||"這次未能演唱，請檢查音樂服務。");return;}
    if (S.live||G.options?.prefs.singMode==="hum") {
      songMessage(e.plain||e.say||"無法完成演唱。");
      if(song) songLyrics({song,fail:e});
      return;
    }
    S.said = []; S.lineAll = ""; S.genDone = true; S.lastEnd = 0; turn = null;
    const say = e.say ? (song ? e.say : e.say.replace(/歌詞先.*$/, "").replace(/，$/, "。")) : "唔……這次沒唱成。等一下再唱給你聽，好不好？";
    if (song && S.id) {
      G.lyr = { song, fail: e };
      const note = (e.plain || "這次沒唱成") + (e.fix ? "。" + e.fix : "");
      fetch("/api/calls/" + encodeURIComponent(S.id) + "/sang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: songTitleLog(song), lines: songLinesLog(song), mode: "unsung", source: e.source || "", note }) }).catch(() => {});
    }
    // 只說原文的角色：寫死的中文原因換成同樣意思的原文（沒寫出詞／現成的詞／有歌詞／沒有歌詞），走分句器
    if (nat()) sayLine(alt(say, e.code === "nolyrics" ? "singfail" : !song ? "unsung" : /^noai/.test(e.code || "") ? "unsung_demo" : "unsung_lyr"));
    else enqueue(say);
    if (!Q.items.length && !Q.busy) idle();
  }
  /** 唱不成時，TA 說完原因之後把歌詞留在畫面上（「念給我聽」→ TA 用平常的聲音念） */
  function songLyrics(l) {
    songAfterOff(true);
    G.after = { perf: { song: l.song, res: { mode: "unsung", why: l.fail.code || "", timeline: null }, source: "" }, unsung: true, fail: l.fail, saved: false, t: setTimeout(() => songAfterOff(), SING_LYR_MS) };
    songPanel();
    // 通話中不跳提示：TA 已經用自己的話說了原因；白話的原因與怎麼解決寫在通話紀錄那一筆，打開唱歌卡片也看得到
  }
  /** 唱完或停了：字幕不要回到唱之前的那句（「好啊，等我想一下」看起來像又要唱了），安靜地回到聆聽 */
  function songClearSubs() { S.said = []; S.lineAll = ""; if (S.x) { try { clearLine(); S.x.mine(""); } catch { /* 略過 */ } } }
  function songAfterOff(now) {
    const af = G.after; if (!af) return;
    clearTimeout(af.t); G.after = null;
    dropUrl(af.perf);
    songPanel(now);
  }
  /** 通話紀錄裡的歌名與歌詞：只說原文的角色附中文 */
  const songTitleLog = (song) => song.title + (song.titleZh ? "（" + song.titleZh + "）" : "");
  const songLinesLog = (song) => song.lines.map((l) => l.text + (l.zh ? "「" + l.zh + "」" : ""));
  /** 通話紀錄：開始唱的時候記一筆（歌名與歌詞）；唱到一半停了再補註 */
  function songLog(partial) {
    const p = G.perf; if (!p || !S.id || p.song?.authored) return;
    fetch("/api/calls/" + encodeURIComponent(S.id) + "/sang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: songTitleLog(p.song), lines: songLinesLog(p.song), mode: p.res.mode, source: p.source, note: (songWhy(p) || {}).note || "", partial: !!partial }) }).catch(() => {});
  }
  function songLevel() {
    const p = G.perf, e = p && p.res.env; if (!e || !e.length) return 0;
    const v = e[Math.min(e.length - 1, Math.floor(G.t / 0.04))] || 0;
    return v > 0.01 ? Math.min(1, Math.pow(v, 0.6) * 1.1) : 0;
  }
  /** 歌詞跟著播放器真正的時間走 */
  const timeMark=t=>Math.floor((t||0)/60)+":"+String(Math.floor(t||0)%60).padStart(2,"0");
  function songTick() {
    const p = G.perf, el = G.panel; if (!p || G.st !== "play") return;
    let t = 0; try { t = player().currentTime || 0; } catch { t = 0; }
    G.t = t;
    if (!el) return;
    if(el._bar&&p.seconds>0) {
      const percent=(Math.min(1,t/p.seconds)).toFixed(3);
      if(el._pct!==percent) {el._bar.style.transform="scaleX("+percent+")";el._pct=percent;}
    }
    const tl = p.res.timeline; let li = -1;
    for (let i = 0; i < tl.lines.length; i++) if (t >= tl.lines[i].start - 0.3) li = i;
    if (el._dots) {
      const beat=Math.max(0,Math.min(tl.lines.length*8-1,Math.floor(t*(p.res.prefs?.bpm||90)/30)));
      if(el._beat!==beat) {
        const part=beat>>5,changed=el._beat>>5!==part;
        el._beat=beat;
        const notes=p.res.score.notes;
        el._dots.forEach((n,i)=>{
          const start=notes[i].tick;
          if(changed)n.style.display=start>>5===part?"":"none";
          if(start>>5!==part)return;
          const now=start<=beat&&start+notes[i].duration>beat;
          n.classList.toggle("now",now);
          if(now&&el._reading) {
            const note=notes[i];
            const lane=note.readings?.[0]&&!(note.rests&1)&&p.res.prefs.lead?0:1;
            const word=!(note.rests&(1<<lane))&&(lane===0||p.res.prefs.harmony)&&note.readings?.[lane];
            el._reading.textContent=word||"";
          }
          n.classList.toggle("seen",start<=beat);
        });
      }
      if(el._clock&&el._s!==Math.floor(t)) {
        el._s=Math.floor(t);
        el._clock.textContent=timeMark(t)+" / "+timeMark(p.seconds);
      }
      return;
    }
    if (li !== G.li) {
      G.li = li;
      const roll = $(".yc-song-r", el), ps = el.querySelectorAll(".yc-ln");
      ps.forEach((n, i) => { n.classList.toggle("on", i === li); n.classList.toggle("past", i < li); });
      if (roll) { const on = ps[Math.max(0, li)]; roll.style.transform = "translateY(" + (on && ps[0] ? -(on.offsetTop - ps[0].offsetTop) : 0) + "px)"; }
    }
    if (li < 0) return;
    const ev = tl.events;
    if (!ev.length) {                                             // 一句一句對（ElevenLabs 不回每個字的時間）：唱到的那一句整句亮
      const on = el.querySelector('.yc-ln[data-ln="' + li + '"]');
      if (on && on.dataset.lit !== "1") { on.dataset.lit = "1"; on.querySelectorAll("span").forEach((sp) => sp.style.setProperty("--f", "100%")); }
      return;
    }
    for (let i = 0; i < ev.length; i++) {
      if (ev[i].line !== li) continue;
      const sp = el.querySelector('.yc-ln[data-ln="' + li + '"] span[data-k="' + ev[i].k + '"]'); if (!sp) continue;
      const f = Math.max(0, Math.min(1, (t - ev[i].start) / Math.max(0.12, Math.min(ev[i].dur, 0.45)))), v = (f * 100).toFixed(0) + "%";
      if (sp.dataset.f !== v) { sp.dataset.f = v; sp.style.setProperty("--f", v); }
    }
  }
  /** 歌詞那一塊（放在聲波下面，取代字幕的位置）。狀態：prep 準備中／play 在唱／tap 請點一下／done 唱完了／saved 已存 */
  function songPanel(now) {
    const call = $(".call"), top = call && $(".top", call);
    const af = G.after, show = !!top && ((G.on && G.entered) || !!af);
    let el = G.panel && G.panel.isConnected ? G.panel : null;
    if (!show) {
      if (!el) { if (call && !G.panel) call.classList.remove("yc-song-on"); return; }
      G.panel = null;
      el.remove();
      if (call) call.classList.remove("yc-song-on");
      return;
    }
    if (!el) {
      el = G.panel = document.createElement("div"); el.className = "yc-song";
      el.innerHTML = '<div class="yc-song-main"><p class="yc-song-t"><svg class="yc-note" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 17.5V5.2l9-2v11.6"/><ellipse cx="7" cy="17.6" rx="2.6" ry="2.1"/><ellipse cx="16" cy="14.9" rx="2.6" ry="2.1"/></svg><b></b><small class="yc-song-z"></small></p><div class="yc-song-l"><div class="yc-song-r"></div></div></div><button type="button" class="yc-song-b"></button><i class="yc-song-bar" aria-hidden="true"></i>';
      el._bar=el.querySelector(".yc-song-bar");
      call.insertBefore(el,call.querySelector(":scope>.ctrls"));
      el.addEventListener("click", onSongClick);
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
    }
    call.classList.add("yc-song-on");
    const song = af ? af.perf.song : G.song, st = af ? (af.unsung ? "lyrics" : af.saved ? "saved" : "done") : G.needTap ? "tap" : G.st === "play" ? "play" : "prep";
    el.dataset.st = st;
    if (song) el.dataset.named = "1"; else delete el.dataset.named;
    $(".yc-song-t b", el).textContent = song?.title||"正在準備演唱";
    $(".yc-song-z", el).textContent = song && song.titleZh && subsOn() ? song.titleZh : "";
    if (el._song !== song) {
      el._song = song; G.li = -2;
      const roll = $(".yc-song-r", el); roll.style.transform = "";
      el._dots=el._clock=el._reading=null; el._s=el._beat=-1;
      const data=(af?.perf||G.perf)?.res;
      el.classList.toggle("yc-synth",!!data?.score);
      if(data?.score) {
        const notes=data.score.notes,pitches=notes.map(n=>n.pitch);
        const low=Math.min(...pitches),range=Math.max(Math.max(...pitches)-low,5);
        const legend=document.createElement("div");
        legend.className="yc-notes";legend.setAttribute("aria-hidden","true");
        el._dots=notes.map(n=>{
          const dot=document.createElement("i");
          dot.style.flexGrow=n.duration;
          if(n.tick>=32)dot.style.display="none";
          if(n.rests&1)dot.classList.add("yc-rest");
          dot.style.top=(89-81*(n.pitch-low)/range)+"%";
          legend.append(dot);
          return dot;
        });
        const detail=document.createElement("div");detail.className="yc-clock";
        detail.append(data.prefs.bpm+" BPM");
        if(notes.some(n=>n.readings?.some(Boolean))) {
          el._reading=document.createElement("b");
          el._reading.className="yc-reading";
          detail.append(el._reading);
        }
        el._clock=document.createElement("span");
        detail.append(el._clock);
        roll.replaceChildren(legend,detail);
      } else roll.innerHTML = song ? song.lines.map((l, i) => '<p class="yc-ln" data-ln="' + i + '">' + lyricHtml(l) + "</p>").join("") : "";
    }
    if (af&&el._clock) el._clock.textContent=timeMark(af.perf.seconds);
    const b = $(".yc-song-b", el);
    const [act,label]=({
      play:["pause","暫停演唱"],prep:["cancel","取消"],tap:["play","開始播放"],done:["keep","存進歌單"],
      saved:["","已存入"],lyrics:["read","讀歌詞"]
    })[st];
    b.textContent=act==="pause"?"":label;
    b.setAttribute("aria-label",label);b.disabled=!act;b.dataset.act=act;
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", st === "prep" ? "TA 正在準備一首歌" + (song ? "《" + song.title + "》" : "") : st === "play" ? "TA 正在唱《" + song.title + "》，點一下可以打斷" : st === "tap" ? "歌準備好了" : st === "lyrics" ? "TA 寫的歌詞《" + (song ? song.title : "") + "》，這次沒有唱成" : "TA 唱了《" + (song ? song.title : "") + "》");
  }
  /** 一句歌詞：一個音節一個 span（跟著唱的進度亮起來）；原句詞與詞之間的空白留著（韓文、英文），有中文就在下面小一號顯示 */
  function lyricHtml(l) {
    const txt = String(l.text || ""); let pos = 0;
    const syl = l.syl.map((sy, k) => {
      const at = txt.indexOf(sy, pos), gap = at > pos ? txt.slice(pos, at) : "";
      if (at >= 0) pos = at + sy.length;
      return (k && /\s/.test(gap) ? '<i class="sp"> </i>' : "") + '<span data-k="' + k + '">' + escH(sy) + "</span>";
    }).join("");
    return syl + (l.zh && subsOn() ? '<small class="yc-lz">' + escH(l.zh) + "</small>" : "");
  }
  function onSongClick(e) {
    const b = e.target && e.target.closest ? e.target.closest(".yc-song-b") : null;
    if(b?.dataset.act==="pause") return songControl({kind:"pause"});
    if(b?.dataset.act==="cancel") return songControl({kind:"stop"});
    if (b && b.dataset.act === "play") {                       // 在這次點擊裡開始播（iPhone／iPad 這樣才出得了聲）
      const p = G.perf; if (!p || G.st !== "play") return;
      const a=player(),tok=G.tok;
      try {
        a.muted=S.mutedOutput;
        if(a.src!==p.url) a.src=p.url;
        a.playbackRate=G.rate||1;
        a.play()?.catch(()=>{if(G.tok===tok)songTap();});
      } catch {songTap();return;}
      G.needTap = false; songPanel(); paint();
      return;
    }
    if (b && b.dataset.act === "read") {                      // 唱不成：請 TA 用平常的聲音把歌詞念出來（字幕跟著念）
      const af = G.after; if (!af || !af.unsung) return;
      const song = af.perf.song; songAfterOff();
      unlock(); heard(); clearIdle();
      S.said = []; S.lineAll = ""; S.genDone = true; S.lastEnd = 0; turn = null;
      if (nat()) sayLine(["《" + song.title + "》" + (song.titleZh ? " [[zh 《" + song.titleZh + "》]]" : "")].concat(song.lines.map((l) => l.text + (l.zh ? " [[zh " + l.zh + "]]" : ""))).join("\n"));
      else enqueue("《" + song.title + "》。" + song.lines.map((l) => l.text).join("，") + "。");
      return;
    }
    if (b && b.dataset.act === "keep") {
      const af = G.after, Y = YS(); if (!af || !Y || !Y.toPlaylist) return;
      clearTimeout(af.t);
      Y.toPlaylist(af.perf).then(() => { if (G.after !== af) return; af.saved = true; songPanel(); af.t = setTimeout(() => songAfterOff(), 2600); },
        (er) => { if (S.x) S.x.toast({ title: "沒有存成功", body: String((er && er.message) || "歌單現在開不起來，等一下再試。") }); if (G.after === af) af.t = setTimeout(() => songAfterOff(), 4000); });
      return;
    }
    if (G.on && S.phase === "sing") interrupt();               // 點歌詞也能打斷
  }
  /** 其他入口只傳入本人的請求，不接受模型產生的演唱標記。 */
  function sing(text) {
    if (!S.id||!S.x) return false;
    unlock();heard();
    if(!songAllowed()) {songMessage("本次通話尚未支援演唱。");return false;}
    return songInput(String(text||"唱一首原創歌曲"),false);
  }

  // ---------- 安靜的時候：小動靜、自己找話說、很久之後道別 ----------
  function clearIdle() { clearTimeout(S.idleT); clearTimeout(S.byeT); S.idleT = 0; S.byeT = 0; }
  const quietNow = () => !!S.id && !!S.x && S.phase === "idle" && !S.deliberate && !S.sense?.prefs.silent && !S.cardSing && !G.on && !talking() && !S.userVoice && !S.acc && !S.prefix && !S.leaving && !!$(".call");
  function plan() { return T.idlePlan({ night: opt.night(), wait: S.waitMode, stay: S.stay, muted: !S.micOn, pace: opt.pace(), byeMin: opt.byeMin(), sounds: cloudVoice() && opt.idle() }); }
  function armIdle() {
    clearIdle();
    if (rehearsal || S.deliberate || S.live || G.take?.paused || !T || !S.id || !S.x || S.leaving || S.phase !== "idle" || S.cardSing || G.on || talking()) return;
    const p = plan(), k = opt.scale();
    const since = S.quietSince || (S.quietSince = Date.now()), left = (ms) => Math.max(0, ms * k - (Date.now() - since));
    const step = opt.idle() ? p.steps[S.idleStage] : null;
    if (step) S.idleT = setTimeout(() => {
      if (!quietNow()) return;
      S.idleStage++; S.still = true; dbg("idle", step.kind, step.minute || step.level);
      if (step.kind === "sound") sound(soundText(S.lastIdle = T.idleSound(S.lastIdle, opt.night(), step.level, style())));
      else ask("", { idle: step.minute });
    }, left(step.at));
    if (p.bye) S.byeT = setTimeout(() => {
      if (!quietNow()) return;
      dbg("idle bye", p.reason);
      if (p.quiet) { hang(); return; }                // 說好不掛的：很久很久以後安靜地結束
      S.still = true;
      ask("", { idle: Math.max(1, Math.round(p.bye / 60000)), bye: p.reason });
    }, left(p.bye));
  }
  /** 一個小動靜（輕咳、哼一下）：用 TA 自己的聲音，不出字幕、不進通話紀錄 */
  function sound(text) {
    S.said = []; S.lineAll = ""; S.genDone = true; S.lastEnd = 0; turn = null;
    enqueue(text, { quiet: true });
    if (!Q.items.length && !Q.busy) idle();
  }
  function startGrace() {
    clearIdle();
    if (!T) { hang(); return; }
    S.leaving = true; paint(); ensureLoop();
    clearTimeout(S.graceT);
    S.graceAt = performance.now();
    S.graceT = setTimeout(() => { if (S.leaving) hang(); }, T.GRACE_MS);
  }
  function cancelGrace() { clearTimeout(S.graceT); if (!S.leaving) return; S.leaving = false; dbg("stay on the line"); paint(); }
  /** TA 掛電話：走跟使用者按「掛斷」一樣的路（存通話紀錄、回到聊天） */
  function hang() {
    S.leaving = false; clearIdle(); clearTimeout(S.graceT);
    const id = S.id, red = $(".call .ctrls .c.red"), btn = red && red.closest ? red.closest("button") : null;
    dbg("hang up");
    try { document.dispatchEvent(new CustomEvent("yw-call-hangup", { detail: { id, by: "char" } })); } catch { /* 略過 */ }
    if (btn) { btn.click(); return; }
    stop();
    if (id) fetch("/api/calls/" + encodeURIComponent(id) + "/end", { method: "POST" }).catch(() => {});
  }

  // ---------- 聲波：真的聲音才會動 ----------
  // 雲端辨識用它已經打開的麥克風（YWSTT.level）；電腦上的瀏覽器辨識另外開一條只量音量的麥克風；
  // iPhone／iPad 的瀏覽器辨識不能再開第二條（會互搶），那時聲波只跟著辨識的狀態亮。
  let mStream = null, mSource = null, mCtx = null, mAn = null, mBuf = null, mTok = 0;
  async function startMeter() {
    const Y = window.YWSTT;
    if (!Y || (Y.use && Y.use()) || Y.ios || mStream || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    const tok = ++mTok;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      if (tok !== mTok || !S.micOn || pcmInput()) { s.getTracks().forEach((t) => t.stop()); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { s.getTracks().forEach((t) => t.stop()); return; }
      mStream = s; mCtx = new AC(); mAn = mCtx.createAnalyser(); mAn.fftSize = 1024; mAn.smoothingTimeConstant = 0; mBuf = new Float32Array(mAn.fftSize);
      mSource = mCtx.createMediaStreamSource(s); mSource.connect(mAn);          // 不接到喇叭
      if (mCtx.resume) mCtx.resume().catch(() => {});
    } catch { if (tok === mTok) stopMeter(); }
  }
  function stopMeter() {
    mTok++;
    try { mSource?.disconnect(); mAn?.disconnect(); } catch { /* 未接上音訊節點 */ }
    mSource = null;
    if (mStream) mStream.getTracks().forEach((t) => { try { t.stop(); } catch { /* 略過 */ } });
    try { if (mCtx && mCtx.close) mCtx.close().catch(() => {}); } catch { /* 略過 */ }
    mStream = null; mCtx = null; mAn = null; mBuf = null;
  }
  function micLevel() {
    if (S.live) return S.live.inLevel||0;
    if (S.engine==="scribe")return S.stopListen?.level||0;
    const Y = window.YWSTT;
    if (Y && Y.stream && Y.level) return Y.level();
    if (mAn && mBuf) { try { mAn.getFloatTimeDomainData(mBuf); S.sense?.sample(mBuf,mCtx.sampleRate); } catch { return 0; } let s = 0; for (let i = 0; i < mBuf.length; i++) s += mBuf[i] * mBuf[i]; return Math.sqrt(s / mBuf.length); }
    return 0;
  }
  function outLevel() {
    if (S.live) return Math.min(1,(S.live.outLevel||0)*7);
    if (S.mutedOutput) return 0;
    const me = cur;
    if (!me || me.done || S.held) return 0;
    if (me.kind === "el" && me.a && !me.a.paused) {
      analysePlaying(me);
      const e = me.it.env; if (e && e.length) { const v = e[Math.min(e.length - 1, Math.floor(me.a.currentTime / 0.04))] || 0; return v > 0.01 ? Math.min(1, Math.pow(v, 0.6) * 1.5) : 0; }   // 小聲的地方撐開一點：TA 說話時聲波要是活的（點它就能打斷）
    }
    // Browser speech synthesis has no PCM output. Its status changes,
    // but a synthetic envelope must not be presented as microphone energy.
    return 0;
  }
  const N=40, bars=new Float32Array(N), bins=new Uint8Array(128);
  let level=0,raf=0,src="idle",lastLv=-1,lastDraw=0,lastWave="",canvasNode=null;
  function ensureLoop() { if (!raf && !document.hidden && !viewHidden && callView?.isConnected) raf=requestAnimationFrame(tick); }
  function tick(now) {
    raf=0;
    const call=callView;
    if (!call?.isConnected || viewHidden) { src="idle";return; }
    let target=0, next="idle";
    if (S.phase==="speak") {target=outLevel();next="out";}
    else if (S.phase==="sing") {
      songTick();
      if (G.st==="play"&&!G.needTap&&!G.duck&&!S.mutedOutput) {target=songLevel();next="out";}
    } else if (F.playing) next="out";
    else if (S.micOn) {
      const r=micLevel();
      target=r>.006?Math.min(1,r*6):0;
      if (target) next="mic";
    }
    src=next;
    level=reduced.matches?target:level+(target-level)*(target>level?.48:.2);
    if (level<.003) level=0;
    const lv=Math.round(level*50)/50;
    if (!canvasNode?.isConnected) {
      canvasNode=$(".ywa-callviz canvas",call);
      lastWave="";
    }
    // A statically muted call only draws once. Do not force layout on
    // animation frames. Visibility and ownership are handled by view().
    const key=[src,S.phase,S.micOn,S.leaving,S.held,canvasNode?.dataset.tap,
      document.documentElement?.classList?.contains("wk-night")].join("|");
    if (canvasNode && (key!==lastWave || ((level || bars.some(v=>v>0)) &&
        now-lastDraw>=(reduced.matches?120:15)))) {
      lastWave=key;lastDraw=now;draw(canvasNode);
    }
    if (lv!==lastLv) {
      call.style.setProperty("--yc-lv",String(lv));
      pulseStyle=call.getAttribute("style");lastLv=lv;
    }
    if (S.micOn||S.phase==="speak"||S.phase==="sing"||level||bars.some(v=>v>0)) ensureLoop();
  }
  function draw(canvas) {
    const c=canvas.getContext("2d"),w=canvas.width,h=canvas.height,mid=h/2,gap=w/N;
    if (!c) return;
    c.clearRect(0,0,w,h);
    let spectrum=false;
    if (level>0) try {
      const analyser=src==="out"?S.live?.output:S.live?.input;
      if (analyser?.spectrum) {analyser.spectrum(bins);spectrum=true;}
      else if (src==="mic"&&mAn?.getByteFrequencyData) {mAn.getByteFrequencyData(bins);spectrum=true;}
    } catch { /* A disconnected node has no further signal. */ }
    if (spectrum) {
      for (let i=0;i<N;i++) {
        const energy=bins[Math.floor(1+100*(i/N)**1.5)]/255;
        bars[i]=Math.min(1,energy*Math.min(1.2,level*2+.08));
      }
    } else if (level) {
      // Only an RMS envelope is available from decoded files or STT.
      bars.copyWithin(0,1);bars[N-1]=level;
    } else bars.fill(0);
    const dark=document.documentElement?.classList?.contains("wk-night");
    c.fillStyle=dark?"#b5dbff":"#315f94";
    for(let i=0;i<N;i++) {
      const v=bars[i],bw=Math.max(3,gap*.32),bh=Math.max(bw,v*h*.93);
      const x=i*gap+(gap-bw)/2;
      c.globalAlpha=v?Math.min(1,.5+v*.7):S.micOn?.4:.21;
      c.beginPath();
      if (c.roundRect) c.roundRect(x,mid-bh/2,bw,bh,bw/2);
      else c.rect(x,mid-bh/2,bw,bh);
      c.fill();
    }
    c.globalAlpha=1;
    const lab = (S.phase === "sing" ? (G.st === "play" ? "TA 在唱歌" : "TA 在準備一首歌") : src === "mic" ? "你的聲音" : src === "out" ? "對方的聲音" : S.micOn ? "聆聽中" : "麥克風已關閉") + (canvas.dataset.tap ? "，" + canvas.dataset.tap : "");
    if (canvas.dataset.src !== lab) { canvas.dataset.src = lab; canvas.setAttribute("aria-label", lab); }
  }

  // React attaches the root via a stable ref. Only observe a mounted call,
  // never every message, clock or widget update on the desktop.
  let callView = null, viewQueued = false, viewClosed = false, viewHidden = false;
  let offscreen = false, leaving = false, measure = false;
  const viewChanges = new MutationObserver(records => {
    if (!callView?.isConnected || records.some(r => callView.contains(r.target))) scheduleView();
  });
  // A level update changes only the visual pulse. Measuring layout
  // again for this one write forces a second style pass every frame.
  let pulseStyle = null;
  const displayChanges = new MutationObserver(records => {
    const own = pulseStyle !== null && records.length === 1 && records[0].target === callView &&
      records[0].attributeName === "style" && callView?.getAttribute("style") === pulseStyle;
    pulseStyle = null;
    if (!own) syncVisibility();
  });
  const exposure = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.target !== callView) continue;
      offscreen = !entry.isIntersecting;
      syncVisibility();
    }
  }) : null;
  function syncVisibility() {
    const el = callView;
    const hidden = !el || viewClosed || document.hidden || offscreen || el.hidden ||
      !el.getClientRects().length || getComputedStyle(el).visibility === "hidden";
    measure = false;
    if (hidden === viewHidden) return;
    viewHidden = hidden;
    if (hidden) { rehearsal?.abort();stopScreen();cancelAnimationFrame(raf); raf = 0; }
    else ensureLoop();
    document.dispatchEvent(new Event("yw:call-visibility"));
  }
  function view(node) {
    if (viewClosed || callView === node) return;
    viewChanges.disconnect();
    displayChanges.disconnect();
    exposure?.disconnect();
    callView = node;
    pulseStyle=null; lastLv=-1; canvasNode=null; lastWave="";bars.fill(0);
    offscreen = false;
    if (node) {
      viewChanges.observe(node,{subtree:true, childList:true});
      measure = true;
      for (let p=node; p; p=p.parentElement) {
        displayChanges.observe(p,{attributeFilter:["hidden","class","style"]});
      }
      // Also handle removal outside React, without observing unrelated subtrees.
      for (let p=node.parentElement; p; p=p.parentElement) viewChanges.observe(p,{childList:true});
      exposure?.observe(node);
    }
    scheduleView();
  }
  function scheduleView() {
    if (viewQueued || viewClosed) return;
    viewQueued = true;
    queueMicrotask(() => {
      viewQueued = false;
      if (viewClosed) return;
      if (!callView?.isConnected) {
        const current = $(".call");
        if (current) { view(current); return; }
        if (callView) view(null);
        if (S.id || S.micOn || cur || Q.items.length || mStream) stop();
        return;
      }
      if (measure) syncVisibility();
      paint(); ensureLoop();
      if (S.orig && !$(".yc-orig", callView)) origLine(S.orig);      // 接起來的第一句：字幕那一格比話晚一步才畫出來
      document.dispatchEvent(new Event("yw:call-view"));
    });
  }
  function deviceInfo() {
    const active=S.micOn;
    const stream=S.live?.local||S.live?.mic||S.stopListen?.stream||(active?window.YWSTT?.stream:null);
    const input=stream?.getAudioTracks?.()[0];
    const output=(S.live?.sink||S.live?.remote||S.live?.ac)||(!S.live&&cloudVoice()?player():null);
    return {
      inId:S.sense?.device||"",outId:output?.sinkId||"",
      canIn:!!input&&active&&input.readyState==="live"&&S.engine!=="browser"&&(!S.live||S.live.connected),
      canOut:!!output?.setSinkId,
      link:S.live?.link?{...S.live.link}:null,label:input?.label||"",engine:S.engine,headset:window.YWSTT?.headset===true
    };
  }
  async function changeDevice(kind,id) {
    const owner=S.id, session=S.sense, info=deviceInfo();
    if (!owner||!session||typeof id!=="string"||id.length>512||window.YWIdn?.isCurrent?.()===false) return false;
    try {
      if (kind==="input"&&info.canIn) {
        if (S.live) {
          const live=S.live;
          if (!await live.changeInput(id)||S.live!==live||S.id!==owner) return false;
          session.device=id;
        } else {
          // The speech recognizer owns its worklet and capture lease.
          // Restart only that lease between utterances, not the AI call.
          if (S.userVoice||S.acc||S.waitResult||S.deliberate||S.prefix) return false;
          const x=S.x;
          if (!x||S.engine==="browser") return false;
          stopMic(); session.device=id;startHybridInput(x);
        }
      } else if (kind==="output"&&info.canOut) {
        const sink=(S.live?.sink||S.live?.remote||S.live?.ac)||player();
        await sink.setSinkId(id);
        if(S.id!==owner || session!==S.sense) {
          sink.setSinkId("")?.catch(()=>{});return false;
        }
      } else return false;
      return owner===S.id&&session===S.sense;
    } catch {return false;}
  }
  function configure() {
    if (!S.id) return;
    S.sense?.configure();
    if(S.language&&S.sense)S.language.compactVoice=S.sense.prefs.compactVoice;
    if (S.sense?.prefs.localCaptions) S.subController?.abort();
    if (!talking()) tune();
    S.live?.configure();
    paint();
  }
  document.addEventListener("yw:voice-preferences",configure);
  function closeView() {
    window.WarmthCallPanel?.close();
    viewClosed = true;
    viewChanges.disconnect();
    displayChanges.disconnect();
    exposure?.disconnect();
    callView = null;
    offscreen = false;
    viewHidden = true;
    stop();
  }
  document.addEventListener("visibilitychange", syncVisibility);
  function clearMetrics() {
    turns.length=0;
    rhythm()?.clear?.();
  }
  document.addEventListener("yw:owner-leaving", () => { leaving = true; closeView(); clearMetrics(); }, {once:true});
  window.addEventListener("pagehide", closeView);
  window.addEventListener("pageshow", e => {
    if (!e.persisted || leaving || window.YWIdn?.isCurrent?.() === false) return;
    viewClosed = false;
    view($(".call"));
  });
  window.addEventListener("storage", e => {
    if (!callView || !S.id) return;
    if (e.key === null || /(?:^|:)(yw_call_(?:l2d|avatar)|warmth\.avatar\.(?:bind|rev))$/.test(e.key))
      scheduleView();
  });

  /** 通話裡送了禮物（yw-call-extras.js）：TA 正在說話就等這句說完，不打斷；對方先開口了就跟那一句一起送 */
  function gift(text) {
    text = String(text || "").trim(); if (!text || !S.id || !S.x) return false;
    S.gift = (S.gift || "") + text;
    if (S.live&&S.engine==="moss") {stopNative();S.x.mic(false);}
    if (S.live) { const note=S.gift;S.gift="";return S.live.typed(note); }
    if (S.phase === "idle" && !talking() && !G.on && !S.userVoice && !S.acc) { const g = S.gift; S.gift = ""; ask(g); }
    return true;
  }
  window.YWCall = {
    toggleSpeaker,toggleCaptions,configure,deviceInfo,changeDevice,
    shareScreen,screenFrame,stopScreen,screenTarget,noteChannel,
    visionPermit(id,turn) {
      const permit=S.vision;
      if(!permit || !id || id!==S.id || turn!==S.turnNo || turn!==permit.turn)return;
      S.vision=null;
      return {take:permit.take,current:()=>id===S.id && turn===S.turnNo && !S.screen &&
        !S.live && !viewHidden && !document.hidden && !!callView?.isConnected && permit.current()};
    },
    get inputLevel() { return S.micOn ? micLevel() : 0; },
    reviseWaiting,
    continueListening() {
      // A quiet microphone can still have a final transcript in flight.
      if (!S.x || S.userVoice || S.waitResult) return false;
      if (S.live) return S.live.continueListening();
      if (!S.deliberate && !S.prefix && !S.sense?.paused) return false;
      unlock();
      S.revision=null; S.sense?.clear(); S.waitMode=false; S.deliberate=false;
      clearTimeout(S.mergeT); clearTimeout(S.patientT);
      if (!S.acc&&!S.prefix) { S.x.mine(""); paint();return true; }
      if (S.acc) { const text=S.acc;S.acc="";ask(text,{byVoice:true}); }
      else ask("",{byVoice:false,again:true});
      return true;
    },
    gift, speak, send, toggleMic, stop, unlock, splitter, interrupt, sing, view, appearance, track,
    songStart,songControl,songRecall,reserveSolo,get music(){ return musicState(); },
    policy(id) { return id&&S.id===id?S.language:null; },
    get preferences() { return S.sense?.prefs||null; },
    get studySignal(){ return S.callController?.signal; },
    get phrases(){ return window.YWIdn?.isCurrent?.()===false?[]:(S.study||[]).map(v=>({...v})); },
    get voice() { return voiceOf(); },
    get perception() { return S.sense?.state||null; },
    get turnPrediction() { return S.stopListen?.prediction??null; },
    get scribeMode() { return S.stopListen?.termsMode||""; },
    get scribeTerms() { return S.micOn&&S.engine==="scribe"?S.stopListen?.terms:null; },
    get metrics() { return rhythm()?.stats() || {}; },
    get latency() {
      for(let i=turns.length-1;i>=0;i--){
        const span=rhythm()?.latency?.(turns[i].t);
        if(span)return span;
      }
      return null;
    },
    clearMetrics,
    get viewHidden() { return viewHidden; },
    get viewNode() { return callView; },
    get turns() { return turns; }, get last() { return turns[turns.length - 1] || null; },
    get state() {
      return {
        id: S.id, charId: S.ch ? S.ch.id : "", phase: S.phase, micOn: S.micOn, engine: S.engine, held: S.held, queue: Q.items.length, speaking: !!(cur||S.live?.playing), generating: !S.genDone || !!(S.live?.response && !S.live.response.done),
        sharing:!!S.screen,realtime:!!S.live,fallback:S.fallback, action:S.action?.kind||"", paused:!!S.sense?.paused,
        output: !S.mutedOutput && !S.live?.blocked, captions:S.captions, status:callStatus(), mode:S.tone?.m || "", said: S.said.slice(), unlocked,
        revision:reviseState(),
        turnPending: !!(S.userVoice||S.waitResult||S.live?.userSpeaking||S.live?.inputOrder?.length),
        waiting: !!(S.prefix||S.deliberate), patient: S.patient, prefix: S.prefix, gate: S.gate, stay: S.stay, waitMode: S.waitMode, leaving: S.leaving, hangAfter: S.hangAfter,
        idleStage: S.idleStage, still: S.still, quietMs: S.quietSince ? Date.now() - S.quietSince : 0, hums: F.items.length, humming: F.playing, tagStyle: style(),
        song: G.on || G.after ? { duck: !!G.duck, st: G.after ? (G.after.unsung ? "lyrics" : G.after.saved ? "saved" : "done") : G.st, fail: G.fail ? G.fail.code || "" : G.after && G.after.unsung ? G.after.fail.code || "" : "", fills: G.fills, entered: G.entered, needTap: G.needTap, title: (G.song || (G.after && G.after.perf.song) || {}).title || "", mode: G.perf ? G.perf.res.mode : G.after ? G.after.perf.res.mode : "", why: G.perf ? G.perf.res.why : G.after ? G.after.perf.res.why : "", source: G.perf ? G.perf.source : G.after ? G.after.perf.source : "", time: G.st==="play" ? player().currentTime||0 : G.t, seconds: G.perf ? G.perf.seconds : 0, prepMs: G.readyAt ? G.readyAt - G.askAt : 0 } : null,
        cardSing: !!S.cardSing,
      };
    },
  };
  view($(".call"));
  // 舊介面（其他檔案可能還在讀）
  window.__ywCallMonitor = { get micState() { return S.micOn ? (S.userVoice ? "speaking" : "active") : "idle"; }, get level() { return level; }, get drawSource() { return src; }, get running() { return S.micOn; }, get rafActive() { return !!raf; }, stop: stopMic };
})();
