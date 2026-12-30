/* 餘溫通話：對話引擎（window.YWCall）與安靜的聆聽畫面。
   通話畫面（index.html 裡壓縮過的舊 App）把三件事交給這裡：
     YWCall.speak(x, 整句, 角色)   TA 說一整句（接通後的開場白）
     YWCall.send(x, 使用者的話)    打字送出 → 後端邊生成邊回 → 一句一句合成語音、接著播，字幕跟著唸到的句子出現
     YWCall.toggleMic(x)           開／關麥克風（辨識方式由 YWSTT.auto 自己挑）
     YWCall.stop(id)               掛斷或離開：全部停掉
   x 是通話畫面給的把手：{ id, ch, me(使用者暱稱), line(字), mine(字), mic(開關), typing(開關), toast({title, body}) }。

   通話要像真的在講電話（做法參考 Earshot「聽著呢」，小工具在 yw-call-turn.js，出處與授權寫在那個檔頭）：
   - 你說話時它在聽：停頓約 0.8 秒就先把這一截交出去，由模型判斷你說完沒有。
   - 你想的時候它在等：話明顯沒說完時模型只回 [[wait]]，這裡繼續聽（停頓放寬到 2.2 秒；再 4 秒沒下文就照現有的回答），幾截話接成一句。
     TA 還在想（還沒開口）時你又開口：放棄那次回答，把剛說的併進去繼續聽。
   - 你插嘴它就停：TA 說話時點一下聲波或頭像就打斷；開口也能打斷（先停一下，辨識出真的有話才打斷；可在語音設定關掉）。
   - 你不出聲它也不冷場：回答慢時（送出 1.2 秒還沒有第一句，或下一句的語音等超過 1.5 秒）先用 TA 自己的聲音輕輕「嗯」一聲
     （預先合成、存在這台裝置；超過 1.5 秒的不用；兩次至少隔 6 秒；沒有雲端聲音就不放）；
     一陣子沒人說話，TA 會有小動靜、自己說一兩句（夜裡更輕更少；你說「等一下」就安靜等），很久之後道別，道別後 3 秒內出聲或點一下就不掛。
   - 不亂掛：模型認為你認真要走才寫 [[hangup]]（說完自動掛斷）；[[stay]] 就不因為安靜而掛。
   - 在電話裡唱歌：你說想聽歌（或模型在回覆最後寫 [[sing]]），TA 先回一句，接著直接在電話裡唱一首自己新寫的歌。
     歌由 yw-sing.js 的 YWSing.perform() 準備（TA 寫詞，ElevenLabs 作曲演唱；角色選了「TA 的聲音」就用 eleven_v3 清唱），
     你一開口要歌就開始，跟 TA 回話同時進行。作曲比較久：等太久 TA 會自然地說一兩句「等我一下」；再久就老實說今天唱不出來。
     唱不成（沒有金鑰、方案、額度、被拒絕……）不哼、不用假歌：TA 用自己的話說原因，歌詞留在畫面上，可以請 TA 念給你聽。
     歌聲走這裡已經啟動過的播放器，
     iPhone／iPad 不用再點一次。唱的時候不算安靜、不找話說；喇叭傳回來的歌聲不會被當成你說話；
     點一下聲波、頭像或歌詞，或開口說話就停；掛斷就停；唱完回到聆聽，通話紀錄記下唱了哪首，歌自動收進「TA 唱過的歌」。
   - 控制標記與語氣標記不會被唸出來，也不會出現在字幕和通話紀錄（兩邊用同一套清理：YWTurn.caption）；語氣標記只送給聽得懂的聲音。
   - 只說原文的角色（yw-nl.js）：回覆是「原文 [[zh 中文]]」。後端的清理留著字幕標記（YWTurn 的 {zh:true}），分句器在這裡拆開：
     聲音只念原文，畫面字幕顯示中文；通話紀錄存原始標記，掛斷時 ywNL 拆成原文＋字幕。寫死的中文台詞改用 ywNL.alt 的原文版。
   YWCall.sing(text)：畫面上的按鈕請 TA 唱歌（等於說了一句「唱首歌給我聽」）。YWCall.state.song：{ st, title, mode, why, source, time, prepMs }。
   畫面原則：聆聽的時候不出現說明文字。狀態只用頭像外圈、麥克風鍵外環與一條很輕的聲波表現；你說的話是一行淡淡的字幕。
     暫時性的問題安靜重試；只有需要你處理時才說一次，並直接切到打字讓通話繼續。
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
  // 把句子接成一行字幕：前一句沒有標點收尾（模型用換行分句）就補一個空格，英文單字之間也補
  const glue = (a, b) => (!a ? b : a + (/[。！？!?，、…；;：:~～」』”）)\s]$/.test(a) ? (/[,.!?]$/.test(a) && /^[A-Za-z0-9]/.test(b) ? " " : "") : " ") + b);
  const join = (a, b) => (T ? T.joinSaid(a, b) : !a ? b : !b ? a : a.replace(/[，,。.\s]+$/, "") + "，" + b);
  const hint = (code) => { try { if (window.YWVoiceHint) return window.YWVoiceHint(code); } catch { /* 略過 */ } return { title: "麥克風沒有開成功", body: "可以先用打字跟 TA 說話。" }; };

  const opt = {
    fast: () => lsGet("yw_call_fast") !== "off",
    barge: () => lsGet("yw_call_barge") !== "off",
    wait: () => !!T && lsGet("yw_call_wait") !== "off",
    hum: () => !!T && lsGet("yw_call_hum") !== "off",
    idle: () => !!T && lsGet("yw_call_idle") !== "off",
    sub: () => { const v = lsGet("yw_call_sub"); return v === "zh" || v === "orig" ? v : "both"; },
    pace: () => (lsGet("yw_call_idle_pace") === "more" ? "more" : "calm"),
    byeMin: () => { const v = lsGet("yw_call_bye"); if (v === "off") return 0; const n = parseFloat(v); return n > 0 ? n : 10; },
    scale: () => { const n = parseFloat(lsGet("yw_call_idle_scale")); return n > 0 ? n : 1; },
    night: () => { const v = lsGet("yw_call_night"); return v === "1" ? true : v === "0" ? false : T ? T.isNight() : false; },
  };
  const QUICK = T ? T.QUICK_PAUSE_MS : 800, PATIENT = T ? T.PATIENT_PAUSE_MS : 2200, GIVE_UP = T ? T.PATIENT_GIVE_UP_MS : 4000;
  const HUM_MS = 1200;        // 送出後這麼久模型還沒寫出第一句：先「嗯」一聲
  const HUM_MAY_MS = 2400;    // 用說的、可能還沒說完（模型可能回「等」）：等久一點才「嗯」，免得先出聲又安靜下來
  const HUM_GAP_MS = 1500;    // 下一句的語音這麼久還沒好：也先應一聲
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
    lastEnd: 0, lastText: "", carry: "",
  };
  const turns = [];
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
    const note=window.WarmthFluid?.note;
    if (!note || !timingSource || !Number.isFinite(t.sent) ||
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

  function setPhase(p) { if (S.phase === p) { paint(); return; } S.phase = p; paint(); ensureLoop(); }
  function paint() {
    const call = callView; if (!call?.isConnected) return;
    const speak = S.phase === "speak", think = S.phase === "think", listening = S.phase === "idle";
    const sing = S.phase === "sing", tap = talking() || F.playing || S.leaving || sing;
    call.classList.add("yc-on");
    call.classList.toggle("yc-sing", sing && G.st !== "play");                          // 在準備一首歌
    call.classList.toggle("yc-singing", sing && G.st === "play" && !G.needTap);         // 在唱
    call.classList.toggle("yc-listen", S.micOn);
    call.classList.toggle("yc-hear", S.micOn && S.userVoice && !speak);
    call.classList.toggle("yc-think", think && !S.gate);
    call.classList.toggle("yc-speak", speak && !S.held);
    call.classList.toggle("yc-wait", listening && !!S.prefix && !S.leaving);           // 等你把話說完
    call.classList.toggle("yc-hum", F.playing);                                         // 「嗯」
    call.classList.toggle("yc-still", listening && S.still && !S.prefix && !S.leaving); // 安靜了一陣子
    call.classList.toggle("yc-leave", S.leaving);                                       // 道別了，快掛了
    call.classList.toggle("yc-tap", tap);                                               // 聲波、頭像現在點得動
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
  async function synth(text, prev, controller, driver) {
    const signal = controller.signal;
    const body = JSON.stringify({ text, stream:driver ? true : undefined, characterId: S.ch && S.ch.id, fast: opt.fast() || undefined, prev: prev ? prev.slice(-240) : undefined });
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
  function envelope(buf, signal) {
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
            resolve(out);
          } catch { failed(); }
        };
        // Implementations support either the callbacks, a Promise, or both.
        const result = oc.decodeAudioData(signal ? buf : buf.slice(0), ok, failed);
        result?.then?.(ok, failed);
      } catch { failed(); }
    });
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
      return envelope(bytes, signal);
    }).then(data => {
      if (data && !signal.aborted) it.env = data;
    }).catch(() => { it.waveBlob = null; }).finally(() => { it.analysing = false; });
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
    if (!T || !opt.hum() || !S.ch || !S.id) return;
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
    if (my !== S.turnNo || F.playing || !F.items.length || !opt.hum() || (cur && !cur.done) || S.userVoice || S.gate || S.held || S.leaving) return false;   // cur 播完了還會留著，要看 done
    const now = performance.now();
    if (F.at && now - F.at < HUM_SPACING_MS) return false;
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
      try { a.muted = false; a.src = f.url; const p = a.play(); if (p && p.catch) p.catch(end); } catch { end(); }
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
      it.prep = synth(it.say, it.prev, it.controller,driver?.supported?.() ? driver : null).then(r => {
        if (gen !== Q.gen || it.released) { discardAudio(r.stream); return null; }
        if (r.stream) it.pendingAudio=r.stream;
        else it.state = "ready";
        if (it.first) mark("tts1Back");
        prefetch();
        if (!r.buf) return r;
        try {
          it.waveBlob = new Blob([r.buf], { type: r.type });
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
      if (it.state !== "ready" && !it.quiet) { const tn = S.turnNo; it.gapT = setTimeout(() => hum(tn), HUM_GAP_MS); }
      const res = await it.prep;
      clearTimeout(it.gapT);
      if (Q.gen !== gen) return;
      if (F.playing) { await F.done; if (Q.gen !== gen) return; }            // 「嗯」還沒收尾：等它說完再接
      if (S.gate) { await new Promise((r) => { S.gateWait = r; }); if (Q.gen !== gen) return; }   // 使用者好像還在說：先不要開口
      const gap = T ? T.segmentPause(S.lastText, performance.now() - S.lastEnd, !!S.lastEnd) : 0;  // 句與句之間的停頓（等語音的時間已經算進去）
      if (gap > 0) { await pauseUntil(gap, it.controller.signal); if (Q.gen !== gen) return; }
      await play(it, res);
      if (Q.gen !== gen) return;
      S.lastText = it.text; S.lastEnd = performance.now();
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
  function play(it, res) {
    return new Promise((resolve) => {
      const me = cur = { it, resolve, kind: "", env: null, done: false, gone: false };
      if (!it.quiet) {
        songAfterOff();
        S.said.push(it.text); S.sit = S.said.length === 1 ? [it] : (S.sit || []).concat(it);
        talk("char", { it });
        capLine();                                            // 字幕跟著唸到的句子出現（只說原文的角色：顯示中文字幕）
      }
      setPhase("speak");
      playback(true);
      const detach = () => {
        const a = me.a;
        if (me.streaming) { me.a=null; return; } // controller owns decoder cleanup
        if (!a) return;
        a.onended = a.onerror = a.onplaying = null;
        try { a.pause(); a.removeAttribute("src"); a.load(); } catch { /* 裝置差異 */ }
        me.a = null;
      };
      const finish = () => {
        if (me.done) return;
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
        me.started = unlocked = true;
        if (me.streaming && it.state === "ready") watchFile();
        mark("audio1");
      };
      const playFile = url => {
        const a = player(); me.kind = "el"; me.a = a;
        a.onended = () => { if (cur === me && me.kind === "el") finish(); };
        a.onerror = () => { if (cur === me && !S.held) viaBrowser(); };
        a.onplaying = started;
        try {
          a.muted = false; a.src = url;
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
        a.muted=false;
        res.driver.play(a,res.stream,{
          signal,rate:1,started,complete:received,keepComplete:wantsWave,buffered:received,
          ended(){ if (released()) finish(); },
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
    const ss = window.speechSynthesis, text = me.it.text, VF = window.YWVfx, v = VF && VF.moodVoice && me.it.mood ? VF.moodVoice(me.it.mood, voiceOf(), "shape").voice : voiceOf();
    const natural = 350 + Array.from(text).length * 210;
    let started = false;
    const serial = me.ssSerial = (me.ssSerial || 0) + 1;
    clearTimeout(me.guard); clearTimeout(me.startTimer);
    const end = () => { if (me.ssSerial !== serial || me.done) return; clearTimeout(me.guard); if (S.held && cur === me && !me.gone) { me.again = true; return; } finish(); };
    me.guard = setTimeout(end, ss && !ssDead ? natural * 2 + 2500 : natural);
    if (!ss || ssDead) return;                    // 出不了聲：字幕照正常語速走，通話不會卡住
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = v.language || "zh-TW"; u.rate = v.rate || 1; u.pitch = v.pitch || 1;
      const vs = ss.getVoices(), mine = v.browserVoice && vs.find((o) => o.name === v.browserVoice), N = window.YWSay;
      if (mine) u.voice = mine;
      if (N && N.fit) N.fit(u, { who: S.ch, voices: vs });   // 數字、符號整理成念得出來的樣子；沒選裝置聲音就挑最自然、同性別的那個
      else { const pick = vs.find((o) => o.lang === u.lang) || vs.find((o) => /^zh/.test(o.lang) && /^zh/.test(u.lang)); if (!mine && pick) u.voice = pick; }
      u.onstart = () => { if (!me.done && me.ssSerial === serial) { started = true; mark("audio1"); } };
      u.onend = end; u.onerror = end;
      ss.speak(u);
      if (!me.done) me.startTimer = setTimeout(() => { if (!started && !me.done && cur === me && !ss.speaking) { ssDead = !warmed; clearTimeout(me.guard); me.guard = setTimeout(end, natural); } }, 900);
    } catch { end(); }
  }
  function hold() {
    if (S.held || !cur || cur.done) return;
    S.held = true; clearTimeout(S.holdT);
    try { if (cur.kind === "el") cur.a.pause(); else if (window.speechSynthesis) { cur.again = true; window.speechSynthesis.cancel(); } } catch { /* 略過 */ }
    S.holdT = setTimeout(resume, 5000);          // 一直沒有辨識結果：接著說
    paint();
  }
  function resume() {
    if (!S.held) return;
    S.held = false; clearTimeout(S.holdT);
    const me = cur;
    if (me && !me.done && !me.gone) {
      try {
        if (me.kind === "el") { const p = me.a.play(); if (p && p.catch) p.catch(() => { if (!S.held) me.finish(); }); }
        else if (me.again) { me.again = false; speakBrowser(me, me.finish); }
      } catch { /* 略過 */ }
    }
    paint();
  }
  /** 停掉 TA 正在說的話、排隊中的語音與還在生成的回覆。回傳 TA 已經說出口的部分（沒有在說話就回 null） */
  function cut() {
    const active = !!cur || Q.items.length > 0 || !S.genDone;
    // 最後一句已經快講完才插話：當成 TA 講完了，通話紀錄不用改
    const nearEnd = S.genDone && Q.items.length <= 1 && !!cur && !cur.done && cur.kind === "el" && cur.a.duration > 0 && cur.a.currentTime > cur.a.duration - 0.35;
    const heard = active && !nearEnd ? saidRaw() : null;
    Q.gen++; Q.items.forEach(freeSpeech); Q.items = []; Q.busy = false;
    S.turnNo++;                                   // 還在讀的串流從這裡失效（不然剩下的半句會在被打斷之後才冒出來）
    clearTimeout(S.holdT); S.held = false;
    clearTimeout(S.gateT); S.gate = false;
    if (S.gateWait) { const w = S.gateWait; S.gateWait = null; w(); }
    stopHum();
    if (cur) {
      const me = cur; me.gone = true; cur = null;
      try { if (me.kind === "ss" && !me.done) window.speechSynthesis?.cancel(); } catch { /* 略過 */ }
      me.finish();
    }
    S.sayController?.abort(); S.sayController = null;
    S.subController?.abort(); S.subController = null;
    if (S.reader) { try { S.reader.cancel().catch(() => {}); } catch { /* 略過 */ } S.reader = null; }
    S.genDone = true; S.carry = "";
    playback(false);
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
    S.x.line(sit.map((o) => (mode === "orig" ? o.text : o.sub != null ? o.sub : o.nl ? "" : o.text)).filter(Boolean).reduce(glue, ""));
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
    try { const c = window.ywNL && window.ywNL.code(S.ch); if (c) el.lang = c; } catch { /* 略過 */ }
  }
  const clearLine = () => { if (S.x) S.x.line(""); origLine(""); };
  /** 告訴通話畫面的其他部分（彈幕、禮物……yw-call-extras.js）現在說了什麼 */
  function talk(who, d) { try { document.dispatchEvent(new CustomEvent("yw:call-talk", { detail: Object.assign({ who, id: S.id }, d) })); } catch { /* 略過 */ } }
  const subFor = (z) => { const q = S.zq || []; S.zq = []; z = clean(unq(z)); if (!q.length || !z) return; q.forEach((o, k) => { o.sub = k === 0 ? z : ""; }); if (q.some((o) => (S.sit || []).indexOf(o) >= 0)) capLine(); };
  /** TA 已經說出口的話（被打斷時交給後端改通話紀錄）：有字幕的句子帶著字幕標記，紀錄裡才留得住中文 */
  const saidRaw = () => (S.sit && S.sit.length === S.said.length ? S.sit.map((o) => o.text + (o.sub ? " [[zh " + o.sub + "]]" : "")) : S.said).reduce(glue, "");
  const nat = () => { try { return !!(window.ywNL && S.ch && window.ywNL.code(S.ch)); } catch { return false; } };
  /** 只說原文、要看字幕的角色：這句是不是原文（要等字幕；本來就是中文的句子照常顯示） */
  /** 只說原文、畫面要附中文（字幕開著）的角色 */
  const subsOn = () => { try { const n = nat() && window.ywNL.of(S.ch); return !!(n && n.subs); } catch { return false; } };
  const wantsSub = (t) => { try { const n = nat() && window.ywNL.of(S.ch); return !!(n && n.subs && (!n.test || n.test.test(t))); } catch { return false; } };
  /** 模型用括號附中文（「밥은 먹었어요? (吃飯了嗎？)」、或另起一行「（嗯，剛到家。）」）：跟聊天一樣當字幕，換成 [[zh …]]，不要被當成括號動作刪掉 */
  const parenSub = (t, final) => { try { const N = window.ywNL; return nat() && N.paren ? N.paren(t, S.ch, (S.zq || []).length > 0, final) : t; } catch { return t; } };
  const parenHold = (t) => { try { const N = window.ywNL; return nat() && N.parenOpen ? N.parenOpen(t, S.ch) : -1; } catch { return -1; } };
  /** 這一輪說完了，還有原文沒配到字幕（模型沒附）：請後端用聊天的補翻譯補一行（也寫回通話紀錄）；補到之前畫面不顯示原文，補不到才顯示原文 */
  function fillSubs() {
    const q = (S.zq || []).filter((o) => o.sub == null && o.nl); S.zq = [];
    if (!q.length) return;
    const parts = q.map((o) => o.text);
    const done = (z) => { q.forEach((o, k) => { if (o.sub != null) return; if (z) o.sub = k === 0 ? z : ""; else o.nl = false; }); if (q.some((o) => (S.sit || []).indexOf(o) >= 0)) capLine(); };
    if (!S.id) { done(""); return; }
    const signal = (S.subController = new AbortController()).signal;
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
  function splitter(onSeg) {
    let buf = "", n = 0; S.zq = []; S.mood = "";
    const HARD = "。！？!?；;\n", SOFT = "，、,：:", CLOSE = "」』”’）)》】";
    function scan(final) {
      for (;;) {
        buf = parenSub(buf, final);
        const zm = ZH_MARK.exec(buf);                  // 字幕標記：前面的原文先成一句（不等標點），字幕配給還沒配到的句子
        if (zm) { const pre = stripAll(buf.slice(0, zm.index)).trim(); if (core(pre)) { n++; onSeg(pre); } subFor(zm[1]); buf = buf.slice(zm.index + zm[0].length); continue; }
        buf = buf.replace(/\[\[[^\]]*\]\]/g, "");
        const open = buf.lastIndexOf("[[");
        let lim = open >= 0 ? open : buf.length;     // [[ 還沒關起來：等它
        const po = final ? -1 : parenHold(buf);      // 可能是括號字幕、還沒關起來：也等它
        if (po >= 0 && po < lim) lim = po;
        let at = -1;
        for (let i = 0; i < lim; i++) {
          const c = buf[i];
          if (c === "[") {                           // 語氣標記（[chuckles]、[murmuring, very close]）裡面不切；還沒收到 ] 就再等
            const k = buf.indexOf("]", i);
            if (k >= 0 && k - i <= 50) { i = k; continue; }
            if (k < 0 && !final && buf.length - i <= 50) break;
          }
          const len = Array.from(core(clean(buf.slice(0, i + 1)))).length;
          // 數字中間的逗號、冒號（1,280、3:30）不能切：切開的兩半分別合成會念成「三，三十」；下一個字還沒到就先等
          const inNum = /[,:：]/.test(c) && /\d/.test(buf[i - 1] || "") && (i + 1 >= buf.length ? !final : /\d/.test(buf[i + 1]));
          // 太長硬切時也不要切在英文字或數字的中間
          const inWord = /[\dA-Za-z]/.test(c) && (i + 1 >= buf.length ? !final : /[\dA-Za-z.,:]/.test(buf[i + 1]));
          let hit = HARD.indexOf(c) >= 0 || c === "…" || (c === "." && /[A-Za-z]/.test(buf[i - 1] || "") && (i + 1 >= buf.length ? final : /\s/.test(buf[i + 1])));
          if (!hit && SOFT.indexOf(c) >= 0 && !inNum) hit = (n === 0 && len >= 5) || len >= 26;
          if (!hit && len >= 44 && !inWord && !inNum) hit = true;
          if (!hit) continue;
          let j = i + 1;
          while (j < lim && (HARD.indexOf(buf[j]) >= 0 || buf[j] === "…" || CLOSE.indexOf(buf[j]) >= 0)) j++;
          if (j >= buf.length && !final && c !== "\n") { at = -2; break; }     // 後面可能還有接著的標點或引號：再等一個字
          if (Array.from(core(clean(buf.slice(0, j)))).length < 2) continue;  // 太短（「嗯…」）：併到下一句
          at = j; break;
        }
        if (at < 0) break;
        const seg = buf.slice(0, at).trim(); buf = buf.slice(at);
        if (core(seg)) { n++; onSeg(seg); }
      }
      if (final) { const rest = buf.replace(/\[\[[^\]]*$/, "").trim(); buf = ""; if (core(rest)) { n++; onSeg(rest); } }
    }
    return { feed(t) { buf += String(t || ""); scan(false); }, end() { scan(true); } };
  }

  // ---------- 開場白、送出 ----------
  function resetCall() {
    clearTimeout(S.patientT); clearTimeout(S.gateT); clearTimeout(S.graceT); clearIdle();
    S.prefix = ""; S.patient = false; S.asked = ""; S.gate = false; S.overlap = false;
    S.stay = false; S.waitMode = false; S.hangAfter = ""; S.leaving = false;
    S.quietSince = 0; S.idleStage = 0; S.lastIdle = ""; S.still = false; S.lastEnd = 0; S.lastText = ""; S.carry = "";
  }
  function adopt(x, ch) {
    if (viewClosed || window.YWIdn?.isCurrent?.() === false) return false;
    const changed = !!(x && x.id && x.id !== S.id);
    if (changed && S.id) stop(S.id);
    if (x) S.x = x;
    const c = ch || (x && x.ch) || S.ch;
    if (changed) {
      S.id = x.id; S.voice = null; S.fresh = ""; resetCall();
      S.release = window.WarmthTasks?.foreground();
    }
    if (c && (!S.ch || S.ch.id !== c.id || S.fresh !== c.id)) {
      S.callController?.abort(); clearHum();
      const signal = (S.callController = new AbortController()).signal;
      S.ch = c; S.fresh = c.id; S.voice = null;
      // 語音偏好可能已更新。相同角色再次接通時也不能沿用上一通的回應。
      // One detail read per call, shared with the visual adapter. Neither a
      // previous call nor a different character can change the current voice.
      S.appearance = fetch("/api/characters/" + encodeURIComponent(c.id), { signal })
        .then(r => r.ok ? r.json() : null)
        .then(f => {
          if (signal.aborted || !f || f.id !== c.id || S.ch?.id !== c.id) return null;
          S.ch = f; S.voice = f.data?.voice || null;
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
    cut();
    S.said = []; S.lineAll = ""; S.genDone = true; S.lastEnd = 0; turn = null;
    clearLine();
    const sp = splitter(enqueue); sp.feed(stripCtrl(line)); sp.end(); fillSubs();
    if (!Q.items.length && !Q.busy) { if (x) x.line(clean(line)); idle(); }
  }
  /** 打字送出（通話畫面呼叫）。打出來的話就是說完了，不用再讓模型判斷 */
  function send(x, text) {
    text = String(text || "").trim();
    if (!text) return;
    if (!adopt(x)) return;
    unlock(); heard();
    clearTimeout(S.mergeT); S.acc = "";
    return ask(text, { byVoice: false });
  }
  /** 問 TA 一輪。o.byVoice：用說的（這一截可能還沒說完）；o.again：把還沒被回答的那句再問一次；o.idle：安靜了幾分鐘，請 TA 自己說；o.bye：道別的原因 */
  async function ask(text, o) {
    o = o || {};
    if (!S.x || !S.id) return;
    const idleMin = o.idle || 0, bye = idleMin ? (o.bye || "") : "";
    const rejoin = !idleMin && (!!S.prefix || !!o.again);
    if (!idleMin) { text = join(S.prefix, String(text || "").trim()); if (S.gift) { text = S.gift + text; S.gift = ""; } if (!text) return; S.prefix = ""; }
    // 想聽歌：這一輪 TA 只要自然地回一句，歌同時開始準備。歌還在準備時對方又說了別的：照常回話，回完再唱（說不要了就不唱）
    const Y = YS(), midSong = (G.on && G.st === "play") || (S.songCut && Date.now() - S.songCut < 5000);
    let wantSing = !idleMin && Y && Y.wants ? Y.wants(text) : null;
    const again = SING_AGAIN.test(text);
    if (wantSing && midSong && !again) wantSing = null;     // 正在唱時說的話（「想聽你唱」）是在回應這首歌，不是要新的；「再一首、換一首」才是
    if (wantSing && !again && G.doneAt && Date.now() - G.doneAt < 60000 && SING_PRAISE.test(text)) wantSing = null;   // 剛唱完的稱讚、感謝：不是要新歌（每一首都是一次付費作曲）
    // 歌還在做（或做好了在等 TA 說完）時又說「唱給我聽嘛」「快點唱啦」：沿用這首，只讓 TA 回一句；說了「再、換、另一首」才重做
    // （同一句話再送一次——剛才被雜音蓋掉、重新接起來——也是沿用，不重做）
    if (wantSing && G.on && (G.st === "prep" || G.st === "ready") && (!again || G.ask === text)) { dbg("sing keep", G.st, text); wantSing = null; }
    S.songCut = 0;
    songAfterOff();
    if (G.on && (idleMin || wantSing || G.st === "play" || singStopWord(text))) songStop();
    if (wantSing) songPrep(text, wantSing);
    if (G.on && G.entered) { G.entered = false; songPanel(); }               // 先回話，回完再唱
    const singing = G.on ? (wantSing ? true : "soon") : false;
    const may = !idleMin && !!o.byVoice && !S.patient && opt.wait() && !singing;     // 這一截可能只是一部分：讓模型判斷說完沒有（要歌的話就是說完了）
    if (!idleMin) { S.patient = false; clearTimeout(S.patientT); if (T) S.waitMode = T.askedToWait(text); }
    clearIdle(); clearTimeout(S.mergeT);
    const c = cut(), heardTxt = S.cutHeard != null ? S.cutHeard : c; S.cutHeard = null;
    const my = ++S.turnNo;
    newTurn(o); mark("sent");
    S.said = []; S.lineAll = ""; S.genDone = false; S.lastEnd = 0;
    S.asked = idleMin ? "" : text; S.hangAfter = bye ? "bye" : "";
    S.x.mine(idleMin ? "" : text); clearLine();
    if (!idleMin) talk("user", { text });
    setPhase("think");
    if (!idleMin) armHum(my, may ? HUM_MAY_MS : HUM_MS);                    // 可能還沒說完（讓模型判斷）時多等一下：模型多半在 2 秒內就說「等」，你在想，TA 就安靜地等
    const body = { stream: true, night: opt.night() };
    if (idleMin) { body.idle = idleMin; if (bye) body.bye = bye; } else { body.text = text; if (may) body.mayContinue = true; if (rejoin) body.join = true; }
    if (heardTxt != null) body.heard = heardTxt;
    if (singing) body.sing = singing;
    // 剛才在 TA 會動的形象上摸過（通話畫面上或別處）：這一輪帶著，TA 會提到（yw-call-l2d.js；可能只說了半句時先不清）
    if (!bye && window.YWCallL2D) { const tc = window.YWCallL2D.touch(S.ch && S.ch.id, may); if (tc) body.touch = tc; }
    const failLine = () => {
      if (my !== S.turnNo) return;
      S.genDone = true; clearTimeout(F.t1); songStop();
      if (bye && T) sayLine(alt(T.byeLine(bye), bye === "asleep" ? "byenight" : "bye"));   // 道別句生不出來：用現成的（只說原文的角色說原文）
      else if (!idleMin) sayLine(alt("喂？訊號好像不太好。", "signal"));
      if (!Q.items.length && !Q.busy) idle();
    };
    let res = null;
    const signal = (S.sayController = new AbortController()).signal;
    try { res = await fetch("/api/calls/" + encodeURIComponent(S.id) + "/say", { signal, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); } catch { res = null; }
    if (my !== S.turnNo) { try { res?.body?.cancel().catch(() => {}); } catch { /* 略過 */ } return; }
    if (!res || !res.ok) return failLine();
    const sp = splitter(enqueue);
    if (!/event-stream/.test(res.headers.get("content-type") || "") || !res.body) {      // 後端不支援串流：一次回傳
      const j = await res.json().catch(() => null);
      if (my !== S.turnNo) return;
      mark("first"); S.genDone = true; sp.feed(stripCtrl((j && j.line) || "")); sp.end(); fillSubs();
      if (!Q.items.length && !Q.busy) idle();
      return;
    }
    const reader = res.body.getReader(), dec = new TextDecoder(); S.reader = reader;
    let buf = "", finished = false, got = false, flags = {};
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (my !== S.turnNo) return;
        buf += dec.decode(value, { stream: !done });
        // CRLF 可跨讀取邊界。保留最後未終止的片段，到 EOF 才沖出。
        buf = buf.replace(/\r\n/g, "\n");
        if (done) buf += "\n\n";
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const data = buf.slice(0, i).split("\n").filter(l => l.startsWith("data:")).map(l => l.slice(5).replace(/^ /, "")).join("\n");
          buf = buf.slice(i + 2);
          let d = null; try { d = JSON.parse(data); } catch { d = null; }
          if (!d) continue;
          if (d.d) { got = true; mark("first"); sp.feed(d.d); }
          if (d.done) { finished = true; flags = d; if (!got && d.line && !d.wait) sp.feed(stripCtrl(d.line)); break; }   // 沒有串流片段（例如模型出錯時的替代句）：用整句
        }
        if (done || finished) break;
      }
    } catch { /* 保留完整收到的片段 */ }
    finally {
      if (finished) reader.cancel().catch(() => {});
      try { reader.releaseLock(); } catch { /* 已由打斷流程釋放 */ }
      if (S.reader === reader) S.reader = null;
    }
    if (my !== S.turnNo) return;
    S.reader = null; S.genDone = true; clearTimeout(F.t1);
    if (flags.wait && may) return onWait(text);                  // 模型覺得話還沒說完：繼續聽
    sp.end(); fillSubs();
    if (flags.stay) S.stay = true;
    if (flags.snap) talk("snap");                                // TA 想幫你拍一張（視訊、而且你答應過）：yw-call-extras.js
    if (flags.hangup && !idleMin) S.hangAfter = "bye";
    if (flags.sing && !idleMin && !G.on && !S.hangAfter) songPrep(text, Y && Y.wants ? Y.wants(text) : null);   // 模型自己決定要唱（對方的說法這裡沒認出來）
    if ((!finished || flags.error) && !S.lineAll) return failLine();
    if ((!finished || flags.error) && S.lineAll && S.x?.toast) S.x.toast({ title: "通話回覆中斷", body: "已保留收到的字幕，可以繼續說話或打字。" });
    if (!Q.items.length && !Q.busy) idle();
  }
  function onWait(text) {
    dbg("wait", text);
    S.prefix = text; S.patient = true; S.asked = "";
    if (S.x) S.x.mine(text);
    clearLine();
    setPhase("idle");
    armGiveUp(GIVE_UP);
  }
  /** 手上還有一句沒被回答的話（模型說等、或是被打斷的雜音蓋掉了）：再等一下沒有下文，就照現有的回答 */
  function armGiveUp(ms) {
    clearTimeout(S.patientT);
    if (!S.prefix) return;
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
  function gateOn() {
    if (S.gate) return;
    S.gate = true; clearTimeout(S.gateT); clearTimeout(F.t1);
    // 雲端辨識知道這段聲音已經出聲多久：累積夠久就是真的在接著說。短促的聲音（咳一聲、碰到桌子）到不了，
    // 等辨識結果回來：有字就放棄那次回答，沒有字就照原本的回答。瀏覽器內建的辨識則看有沒有出字（onInterim）。
    const t0 = performance.now(), check = () => {
      if (!S.gate) return;
      let v = null; try { v = window.YWSTT && window.YWSTT.voice; } catch { v = null; }
      if (v && v.on && v.ms >= GATE_MS) { abandon(); return; }
      if (performance.now() - t0 > (S.engine === "cloud" ? 6000 : 3500)) { gateOff(); return; }   // 一直沒有結果：不要讓 TA 卡著不說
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
    const h = cut(); if (S.cutHeard == null) S.cutHeard = h == null ? "" : h;
    S.hangAfter = ""; S.asked = "";
    if (asked) { S.prefix = asked; if (S.x) S.x.mine(join(asked, S.acc)); armGiveUp(8000); }
    clearLine();
    dbg("abandon", asked);
    setPhase("idle");
  }
  /** 點一下聲波或頭像：TA 立刻停（在想也停）；正要掛電話就先不掛 */
  function interrupt() {
    unlock();
    if (S.leaving) { heard(); armIdle(); return true; }
    if (!talking() && !F.playing && !G.on) return false;
    songStop();                                                  // 在準備、在唱：都先不唱了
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
    const a = core(t), b = core(S.lineAll);
    if (!a || !b || a.length < 3) return false;
    if (b.indexOf(a) >= 0) return true;
    let hit = 0; const n = a.length - 1;
    for (let i = 0; i < n; i++) if (b.indexOf(a.slice(i, i + 2)) >= 0) hit++;
    return n >= 2 && hit / n >= 0.7;
  }
  function flush() {
    clearTimeout(S.mergeT);
    const t = S.acc.trim(); S.acc = "";
    if (!S.x) return;
    if (t) ask(t, { byVoice: true });
    else if (S.prefix) ask("", { byVoice: false, again: true });
  }
  function onFinal(t, meta) {
    t = String(t || "").trim(); if (!t) return;
    const overlap = S.overlap; S.overlap = false;
    if (S.cardSing) return;                                        // 唱歌卡片在唱：這時聽到的多半是歌
    if (G.on && G.st === "play") {
      const c = core(t);
      if (isEcho(t) || SING_NOISE.test(c)) return;                // 喇叭傳回來的歌聲（歌詞、啦啦啦）不算
      // 明確叫停（「停」「夠了」「別唱了」「stop」）：一個字也算，「開口就能打斷」關掉時也算。其他的話照「開口就能打斷」，太短的當成雜音
      if (!singStopWord(t) && (!opt.barge() || c.length < 2)) return;
      songStop(); S.songCut = Date.now();                         // 你開口了：先不唱，聽你說
    }
    if (talking()) {
      if (spoke()) {
        if (!opt.barge() || isEcho(t)) { resume(); return; }     // 設定成開口不打斷，或是喇叭傳回來的 TA 自己的聲音：不算
        const h = cut(); if (S.cutHeard == null) S.cutHeard = h;   // 真的插話：TA 立刻停，還在生成的回覆一起停掉
        S.hangAfter = "";
        setPhase("idle");
      } else abandon();                                          // TA 還在想：放棄那次回答，接著聽
    } else if (overlap && isEcho(t)) return;                       // TA 剛說完，回音才辨識回來
    heard(); clearTimeout(S.patientT);
    S.pend=meta ? {endAt:meta.endAt,sttAt:meta.sttAt} : null;
    S.acc = join(S.acc, t);
    if (S.x) S.x.mine(join(S.prefix, S.acc));
    clearTimeout(S.mergeT);
    // 講完後安靜滿 0.8 秒就交出去（模型說過「等一下」之後放寬到 2.2 秒）。雲端辨識等結果的那段時間本來就在聽，
    // 所以通常只要再等一下下；瀏覽器內建的辨識自己會多等一點才給結果。使用者又開口了就等他講完。
    const quiet = meta && meta.endAt ? Date.now() - meta.endAt : 0, pause = S.patient ? PATIENT : QUICK;
    S.mergeT = setTimeout(flush, S.userVoice ? 2600 : S.engine === "cloud" ? Math.max(60, pause - quiet) : S.patient ? Math.max(420, pause - quiet) : 420);
  }
  function onInterim(t) {
    t = String(t || "");
    if (t === "…") return;
    if (S.cardSing || (t && G.on && G.st === "play")) return;     // 在唱歌：等整句辨識出來再判斷是不是你在說話
    if (!t) {                                         // 剛才那段聲音不是話（雜音、太短、辨識不出字）
      if (S.held) resume();
      if (S.gate) gateOff();
      if (S.acc) { clearTimeout(S.mergeT); S.mergeT = setTimeout(flush, 260); }
      else if (S.prefix && !talking()) armGiveUp(S.patient ? PATIENT : 700);
      return;
    }
    if (talking()) {
      if (spoke()) { if (!opt.barge() || isEcho(t)) return; if (core(t).length >= 2) hold(); else return; }
      else if (core(t).length >= 2) abandon(); else return;
    }
    heard(); clearTimeout(S.patientT);
    clearTimeout(S.mergeT);
    if (S.x) S.x.mine(join(join(S.prefix, S.acc), t));
    if (S.acc || S.prefix) S.mergeT = setTimeout(flush, 3000);    // 講到一半沒下文：別讓前半句卡住
  }
  function onState(st, engine) {
    S.engine = engine || S.engine;
    if (st === "speaking") {
      S.userVoice = true;
      if (talking()) {
        S.overlap = true;
        if (spoke()) { if (engine === "cloud" && opt.barge()) hold(); }     // TA 在說話：先停一下，辨識出真的有話才打斷
        else if (!F.playing) gateOn();                                      // TA 還在想：先不要開口，確定是在接著說就放棄那次回答
      }
      if (S.acc) clearTimeout(S.mergeT);
      clearTimeout(S.patientT); clearIdle(); heard();
      paint();
    } else if (st === "listening") {
      S.userVoice = false; paint();
      if (S.prefix && !S.acc && !talking()) armGiveUp(S.patient ? GIVE_UP : 2500);   // 等辨識結果；真的沒有下文就照現有的回答
      if (!talking()) armIdle();
    }
    ensureLoop();
  }
  function hints() {
    const out = [], c = S.ch;
    if (c && c.name) out.push(String(c.name));
    try { const cu = c && c.data && c.data.speech && c.data.speech.callUser; if (cu) out.push(String(cu)); } catch { /* 略過 */ }
    if (S.x && S.x.me) out.push(String(S.x.me));
    return out.filter((v, i) => v && out.indexOf(v) === i);
  }
  function stopMic() {
    S.micToken = null;
    const f = S.stopListen; S.stopListen = null; S.micOn = false; S.userVoice = false;
    if (f) try { if (f.abort) f.abort(); else f(); } catch { /* 略過 */ }
    stopMeter(); paint();
  }
  function toggleMic(x) {
    if (!adopt(x)) return;
    unlock(); heard();
    if (S.micOn) { stopMic(); if (S.acc || S.prefix) flush(); x.mic(false); if (!talking()) armIdle(); return; }
    const Y = window.YWSTT;
    if (!Y || !Y.auto || !Y.canListen) { x.toast(hint("unsupported")); x.typing(true); return; }
    S.micOn = true; x.mic(true); S.engine = Y.engine || "";
    const token = S.micToken = {};
    const live = fn => (...args) => { if (token === S.micToken && S.micOn) return fn(...args); };
    const onError = live(code => {
      stopMic();
      if (S.x) {
        const h = hint(code);
        S.x.mic(false); S.x.typing(true);
        S.x.toast({ title: h.title, body: /打字/.test(h.body) ? h.body : h.body + " 先幫你切到打字，通話不會斷。" });
      }
      if (S.acc || S.prefix) flush();
      if (!talking()) armIdle();
    });
    try {
      const off = Y.auto(live(onFinal), live(onInterim), true, { hints, onState: live(onState), onError });
      if (token !== S.micToken) { if (off?.abort) off.abort(); else if (off) off(); return; }
      S.stopListen = off;
    } catch { onError("unsupported"); return; }
    startMeter(); paint(); ensureLoop();
    if (!talking()) armIdle();
  }
  function stop(id) {
    if (id && S.id && id !== S.id) return;
    clearTimeout(S.mergeT); S.acc = ""; S.cutHeard = null; S.pend = null;
    G.lyr = null; songStop(); songAfterOff(true);
    stopMic(); cut(); resetCall(); clearHum();
    S.callController?.abort(); S.callController = S.appearance = null;
    S.release?.(); S.release = null;
    S.sit = []; S.zq = []; S.ch = null; S.fresh = ""; S.engine = "";
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    const a = window.__ywCallAud;
    if (a) {
      a.onended = a.onerror = a.onplaying = null;
      try { a.pause(); a.removeAttribute("src"); a.load(); } catch { /* 略過 */ }
    }
    if (silent) { URL.revokeObjectURL(silent); silent = ""; }
    S.said = []; S.lineAll = ""; S.orig = ""; S.gift = ""; S.x = null; S.id = ""; S.voice = null; S.phase = "idle"; S.cardSing = false;
    document.dispatchEvent(new Event("yw:call-end"));
  }

  // ---------- 在電話裡唱歌 ----------
  // 歌由 YWSing.perform() 準備（寫歌詞 → 用 TA 的聲音一行一行合成 → 混音），這裡負責時機、播放、歌詞與打斷。
  //   G.st：prep 準備中／ready 準備好了、等 TA 把話說完／play 在唱／fail 沒準備成；唱完後 G.after 留一下讓你存進歌單
  const SING_MAX_MS = (() => { try { const v = +localStorage.getItem("yw_call_sing_max") || 0; return v ? Math.max(8000, v) : 100000; } catch { return 100000; } })();   // 準備超過這麼久：不唱了，老實說一聲（作曲本身早 10 秒放棄）。yw_call_sing_max＝測試用
  const SING_FILL = [11000, 34000];                              // 輪到歌、歌還沒好：這麼久之後 TA 說一句「等我一下」（最多兩次，不要一直講）
  const SING_FILL_LINES = [["還在錄，等我一下。", "嗯……再等我一下下。", "歌還在錄，等我一下喔。"], ["這首歌比較花時間，再給我一點時間。", "還在錄……再陪我等一下。"]];
  const SING_PRAISE = /謝|好聽|喜歡|剛剛|剛才|那首|唱得|真好|厲害|感動|哭了|讚/;
  const SING_LYR_MS = 26000;                                     // 唱不成：歌詞留在畫面上這麼久
  const SING_KEEP_MS = 12000;                                    // 唱完後「存進歌單」留這麼久
  // 不唱了：整句明顯是在叫停或拒絕唱歌才算（「不要太晚睡喔」「我等一下要去洗澡」不算）
  const SING_CANCEL = /(?:不要|別|不用|先不要?|不想|不必)(?:再|先|繼續|一直)?(?:唱|哼|聽(?:歌|了)?)|不(?:唱|聽)了|算了|停下來|停一下|先停|stop sing|never ?mind/i;
  const SING_STOP = /^(?:好啦?|欸|喂|那個|ok|okay)?(?:停+|停下|停停停|夠了|噓+|stop|stop it|不要了|不聽了|不唱了|別唱了?|不要唱了?|先這樣)(?:了|啦|吧|喔|哦|啊|嘛|拜託)*$/i;
  const SING_AGAIN = /再|換|另一首|下一首|another|one more|again/i;
  const singStopWord = (t) => SING_STOP.test(core(t)) || SING_CANCEL.test(String(t || ""));
  const SING_NOISE = /^[啦拉喇啊阿哦喔嗚嗯哼唔呀lLaAoOhHmMuUnN♪～~]+$|字幕|謝謝(?:觀看|收看|大家)|訂閱|點[贊讚]|音樂|music|thank(?:s| you) for watching/i;    // 哼唱版從喇叭傳回來辨識出的字，以及辨識模型聽到音樂時常編出來的句子
  const G = { on: false, st: "", tok: 0, job: null, perf: null, song: null, fail: null, entered: false, needTap: false, started: 0, li: -2, t: 0, prepT: 0, fillT: 0, fills: 0, waitAt: 0, askAt: 0, readyAt: 0, doneAt: 0, panel: null, after: null, lyr: null };
  /** 存進「TA 唱過的歌」（同一首只存一次） */
  function songKeep(p) { if (!p || p.kept) return; p.kept = true; try { const Y = YS(); if (Y && Y.keep) Y.keep(p).then((o) => { p.libId = o && o.id; }, () => { p.kept = false; }); } catch { p.kept = false; } }
  const YS = () => window.YWSing || null;
  const escH = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dropUrl = (p) => { if (p && p.url) { const u = p.url; setTimeout(() => { try { URL.revokeObjectURL(u); } catch { /* 略過 */ } }, 1500); } };
  /** 開始準備一首歌（不出聲）。text＝對方說的那句話 */
  function songPrep(text, w) {
    const Y = YS(); if (!Y || !Y.perform || !S.ch || !S.id) return false;
    songStop(); songAfterOff();
    const tok = ++G.tok;
    Object.assign(G, { on: true, st: "prep", told: false, ask: text, perf: null, song: null, fail: null, entered: false, needTap: false, started: 0, li: -2, t: 0, fills: 0, waitAt: 0, askAt: Date.now(), readyAt: 0 });
    dbg("sing prep", text);
    const job = G.job = Y.perform({ characterId: S.ch.id, theme: w && w.theme, extra: (w && w.extra) || text, quick: true, timeoutMs: SING_MAX_MS - 10000, on: (k, d) => { if (tok === G.tok && k === "song") { G.song = d.song; songPanel(); songZh(d.song); } } });
    job.promise.then((p) => {
      songKeep(p);                                                // 做好就存進「TA 唱過的歌」：已經用掉額度，還沒唱就被停掉、掛斷也不能丟
      if (tok !== G.tok) { dropUrl(p); return; }
      G.perf = p; G.song = p.song; G.st = "ready"; G.readyAt = Date.now(); clearTimeout(G.prepT); clearTimeout(G.fillT);
      dbg("sing ready", p.song.title, p.res.mode, p.res.fmt || "", p.source, G.readyAt - G.askAt + "ms");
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
    if (!song || song.zhAsked || !nat() || !S.id) return;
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
    if (G.fills >= SING_FILL.length) return;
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
    a.onplaying = () => { if (tok !== G.tok) return; unlocked = true; G.needTap = false; if (!G.started) { G.started = Date.now(); songLog(false); dbg("sing start", p.song.title); } songPanel(); paint(); };
    a.onended = () => { if (tok === G.tok) songDone(); };
    a.onerror = () => { if (tok !== G.tok || G.st !== "play") return; if (G.started) songStop(); else songTap(); };
    try { a.muted = false; a.src = p.url; } catch { /* 略過 */ }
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
    dbg("sing done", p.song.title);
    const a = player(); a.onended = null; a.onerror = null; a.onplaying = null;
    clearTimeout(G.prepT); clearTimeout(G.fillT); G.tok++; G.on = false; G.st = ""; G.job = null; G.perf = null; G.entered = false; G.doneAt = Date.now();
    playback(false); S.lineAll = "";
    G.after = { perf: p, saved: false, t: setTimeout(() => songAfterOff(), SING_KEEP_MS) };
    songClearSubs();
    songPanel();
    S.lastEnd = performance.now(); S.lastText = "";
    setPhase("idle"); heard(); armIdle();
  }
  /** 不唱了（被打斷、掛斷、換話題）。唱到一半的話，通話紀錄補一句「唱到一半」 */
  function songStop() {
    if (!G.on) return;
    const was = G.st, p = G.perf, sang = was === "play" && !!G.started;
    dbg("sing stop", was);
    clearTimeout(G.prepT); clearTimeout(G.fillT);
    try { if (G.job) G.job.cancel(); } catch { /* 略過 */ }
    if (was === "play") { const a = player(); a.onended = null; a.onerror = null; a.onplaying = null; try { a.pause(); } catch { /* 略過 */ } playback(false); S.lineAll = ""; }
    if (sang) songLog(true);
    if (G.entered || was === "play") songClearSubs();
    G.tok++; G.on = false; G.st = ""; G.job = null; G.perf = null; G.song = null; G.fail = null; G.entered = false; G.needTap = false; G.waitAt = 0;
    dropUrl(p);
    songPanel();
    if (S.phase === "sing") { S.phase = "idle"; paint(); }
  }
  /** 沒唱成（沒有金鑰、方案、額度、被拒絕、連不上、等太久）：TA 用自己的話老實說為什麼；說完歌詞留在畫面上（可以請 TA 念），通話紀錄記一筆 */
  function songFail() {
    const e = G.fail || {}, song = G.song;
    songStop();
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
    const p = G.perf; if (!p || !S.id) return;
    fetch("/api/calls/" + encodeURIComponent(S.id) + "/sang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: songTitleLog(p.song), lines: songLinesLog(p.song), mode: p.res.mode, source: p.source, note: (songWhy(p) || {}).note || "", partial: !!partial }) }).catch(() => {});
  }
  function songLevel() {
    const p = G.perf, e = p && p.res.env; if (!e || !e.length) return 0.35;
    const v = e[Math.min(e.length - 1, Math.floor(G.t / 0.04))] || 0;
    return v > 0.01 ? Math.min(1, Math.pow(v, 0.6) * 1.1) : 0;
  }
  /** 歌詞跟著播放器真正的時間走 */
  function songTick() {
    const p = G.perf, el = G.panel; if (!p || G.st !== "play" || !el) return;
    let t = 0; try { t = player().currentTime || 0; } catch { t = 0; }
    G.t = t;
    const tl = p.res.timeline; let li = -1;
    for (let i = 0; i < tl.lines.length; i++) if (t >= tl.lines[i].start - 0.3) li = i;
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
      // 先讓歌詞淡出，字幕才淡回來（同一個位置交叉淡化，畫面不跳）
      if (now || reduced.matches) { el.remove(); if (call) call.classList.remove("yc-song-on"); }
      else { el.classList.remove("in"); setTimeout(() => { if (!G.panel && call) call.classList.remove("yc-song-on"); }, 240); setTimeout(() => el.remove(), 520); }
      return;
    }
    if (!el) {
      el = G.panel = document.createElement("div"); el.className = "yc-song";
      el.innerHTML = '<p class="yc-song-t"><svg class="yc-note" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 17.5V5.2l9-2v11.6"/><ellipse cx="7" cy="17.6" rx="2.6" ry="2.1"/><ellipse cx="16" cy="14.9" rx="2.6" ry="2.1"/></svg><i aria-hidden="true"></i><b></b><small class="yc-song-z"></small></p><div class="yc-song-l"><div class="yc-song-r"></div></div><button type="button" class="yc-song-b" hidden></button>';
      top.appendChild(el);
      el.addEventListener("click", onSongClick);
      songPlace();
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
    }
    call.classList.add("yc-song-on");
    const song = af ? af.perf.song : G.song, st = af ? (af.unsung ? "lyrics" : af.saved ? "saved" : "done") : G.needTap ? "tap" : G.st === "play" ? "play" : "prep";
    el.dataset.st = st;
    if (song) el.dataset.named = "1"; else delete el.dataset.named;
    $(".yc-song-t b", el).textContent = song ? "《" + song.title + "》" : "";
    $(".yc-song-z", el).textContent = song && song.titleZh && subsOn() ? song.titleZh : "";
    if (el._song !== song) {
      el._song = song; G.li = -2;
      const roll = $(".yc-song-r", el); roll.style.transform = "";
      roll.innerHTML = song ? song.lines.map((l, i) => '<p class="yc-ln" data-ln="' + i + '">' + lyricHtml(l) + "</p>").join("") : "";
    }
    const b = $(".yc-song-b", el), label = st === "tap" ? "點一下，聽 TA 唱" : st === "done" ? "存進歌單" : st === "saved" ? "已存進歌單" : st === "lyrics" ? "念給我聽" : "";
    b.hidden = !label; b.textContent = label; b.disabled = st === "saved"; b.dataset.act = st === "tap" ? "play" : st === "done" ? "keep" : st === "lyrics" ? "read" : "";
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
  /** 歌詞那一塊放在聲波正下方，疊在字幕上面（唱歌時字幕區會留出它的高度：yw-call-monitor.css 的 .call.yc-song-on .subs） */
  function songPlace() {
    const el = G.panel, call = $(".call"), cv = call && $(".ywa-callviz canvas", call);
    if (!el || !cv) return;
    const y = cv.offsetParent === el.offsetParent ? cv.offsetTop + cv.offsetHeight + 14 : 0;     // 用版面座標（外層可能整個縮放過）
    if (y > 0) el.style.setProperty("--yc-song-y", y + "px");
  }
  window.addEventListener("resize", () => { if (G.panel) songPlace(); });
  function onSongClick(e) {
    const b = e.target && e.target.closest ? e.target.closest(".yc-song-b") : null;
    if (b && b.dataset.act === "play") {                       // 在這次點擊裡開始播（iPhone／iPad 這樣才出得了聲）
      const p = G.perf; if (!p || G.st !== "play") return;
      const a = player(); try { a.muted = false; a.src = p.url; const pr = a.play(); if (pr && pr.catch) pr.catch(() => songTap()); } catch { songTap(); }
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
  /** 用程式請 TA 唱（一起聽面板的「請 TA 唱歌」在通話中走這裡；通話畫面本身沒有這顆按鈕，想聽歌用說的或打字）：等於你說了一句想聽歌 */
  function sing(text) {
    if (!S.id || !S.x) return false;
    unlock(); heard();
    clearTimeout(S.mergeT); S.acc = "";
    ask(String(text || "唱首歌給我聽"), { byVoice: false });
    return true;
  }

  // ---------- 安靜的時候：小動靜、自己找話說、很久之後道別 ----------
  function clearIdle() { clearTimeout(S.idleT); clearTimeout(S.byeT); S.idleT = 0; S.byeT = 0; }
  const quietNow = () => !!S.id && !!S.x && S.phase === "idle" && !S.cardSing && !G.on && !talking() && !S.userVoice && !S.acc && !S.prefix && !S.leaving && !!$(".call");
  function plan() { return T.idlePlan({ night: opt.night(), wait: S.waitMode, stay: S.stay, muted: !S.micOn, pace: opt.pace(), byeMin: opt.byeMin(), sounds: cloudVoice() && opt.idle() }); }
  function armIdle() {
    clearIdle();
    if (!T || !S.id || !S.x || S.leaving || S.phase !== "idle" || S.cardSing || G.on || talking()) return;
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
      if (tok !== mTok || !S.micOn || S.engine === "cloud") { s.getTracks().forEach((t) => t.stop()); return; }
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
    const Y = window.YWSTT;
    if (Y && Y.stream && Y.level) return Y.level();
    if (mAn && mBuf) { try { mAn.getFloatTimeDomainData(mBuf); } catch { return 0; } let s = 0; for (let i = 0; i < mBuf.length; i++) s += mBuf[i] * mBuf[i]; return Math.sqrt(s / mBuf.length); }
    return S.userVoice ? 0.05 : 0;
  }
  function outLevel() {
    const me = cur;
    if (!me || me.done || S.held) return 0;
    if (me.kind === "el" && me.a && !me.a.paused) {
      analysePlaying(me);
      const e = me.it.env; if (e && e.length) { const v = e[Math.min(e.length - 1, Math.floor(me.a.currentTime / 0.04))] || 0; return v > 0.01 ? Math.min(1, Math.pow(v, 0.6) * 1.5) : 0; }   // 小聲的地方撐開一點：TA 說話時聲波要是活的（點它就能打斷）
      return 0.32 + 0.2 * Math.sin(performance.now() / 130) * Math.sin(performance.now() / 47); }
    if (me.kind === "ss") return 0.3 + 0.2 * Math.sin(performance.now() / 140) * Math.sin(performance.now() / 53);
    return 0;
  }
  const N = 40; let bars = new Array(N).fill(0), level = 0, raf = 0, src = "idle", lastLv = -1, phaseT = 0;
  function ensureLoop() { if (!raf && !document.hidden && !viewHidden && callView?.isConnected) raf = requestAnimationFrame(tick); }
  function tick(now) {
    raf = 0;
    const call = callView; if (!call?.isConnected || viewHidden) { src = "idle"; return; }
    let target = 0, next = "idle";
    if (S.phase === "speak") { target = outLevel(); next = "out"; }
    else if (S.phase === "sing") { songTick(); if (G.st === "play" && !G.needTap) { target = songLevel(); next = "out"; } }
    else if (F.playing) { target = 0.2 + 0.08 * Math.sin(now / 160); next = "out"; }                // 「嗯」：很小的一下
    else if (S.micOn) { const r = micLevel(); target = Math.min(1, r * 6); next = r > 0.006 ? "mic" : "idle"; }
    src = next;
    level = reduced.matches ? target : level + (target - level) * (target > level ? 0.45 : 0.16);
    if (level < 0.002) level = 0;
    const lv = Math.round(level * 50) / 50;
    const canvas = $(".ywa-callviz canvas", call);
    if (canvas && canvas.getClientRects().length) draw(canvas, now);
    if (lv !== lastLv) {
      call.style.setProperty("--yc-lv", String(lv));
      pulseStyle = call.getAttribute("style");
      lastLv = lv;
    }
    const live = S.micOn || S.phase === "speak" || S.phase === "think" || S.phase === "sing" || F.playing || S.leaving || !!S.prefix || level > 0 || bars.some((v) => v > 0.004);
    if (live && !document.hidden) raf = requestAnimationFrame(tick);
  }
  function draw(canvas, now) {
    const c = canvas.getContext("2d"), w = canvas.width, h = canvas.height, mid = h / 2, gap = w / N;
    c.clearRect(0, 0, w, h);
    phaseT = now / 1000;
    const waiting = (S.phase === "idle" && !!S.prefix && !S.leaving) || (S.phase === "sing" && G.st !== "play"), still = S.phase === "idle" && S.still && !waiting && !S.leaving;
    const fade = S.leaving ? Math.max(0, 1 - (performance.now() - (S.graceAt || 0)) / 3000) : 1;      // 快掛了：點點慢慢暗下去
    for (let i = 0; i < N; i++) {
      const edge = Math.sin(Math.PI * (i + 0.5) / N);                              // 兩端收細
      const wob = 0.55 + 0.45 * Math.sin(i * 0.9 + phaseT * (src === "out" ? 7 : 9)) * Math.sin(i * 0.37 - phaseT * 3.1);
      const target = src === "idle" ? 0 : level * edge * (0.35 + 0.65 * Math.abs(wob));
      bars[i] = reduced.matches ? target : bars[i] + (target - bars[i]) * 0.3;
      if (bars[i] < 0.003) bars[i] = 0;
      const quiet = bars[i] === 0;
      // 等你把話說完：一道很慢的波從左到右，像在點頭說「我在聽，你慢慢講」
      const ripple = quiet && waiting && !reduced.matches ? Math.max(0, Math.sin(phaseT * 2.1 - i * 0.3)) * edge : 0;
      const bh = Math.max(2, bars[i] * h * 0.9, 2 + ripple * 5), x = i * gap + gap / 2;
      let a;
      if (!quiet) a = (src === "mic" ? 0.92 : 0.76) * (0.45 + 0.55 * edge);
      else if (waiting) a = 0.3 + ripple * 0.42;
      else if (still) a = 0.12;
      else a = 0.2 + (S.micOn && !reduced.matches ? 0.07 * Math.sin(phaseT * 1.6 + i * 0.3) : 0);
      c.fillStyle = "rgba(255,255,255," + (a * fade).toFixed(3) + ")";
      const bw = Math.max(2, gap * 0.28), r = bw / 2;
      c.beginPath();
      if (c.roundRect) c.roundRect(x - r, mid - bh / 2, bw, bh, r); else c.rect(x - r, mid - bh / 2, bw, bh);
      c.fill();
    }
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
    if (hidden) { cancelAnimationFrame(raf); raf = 0; }
    else ensureLoop();
    document.dispatchEvent(new Event("yw:call-visibility"));
  }
  function view(node) {
    if (viewClosed || callView === node) return;
    viewChanges.disconnect();
    displayChanges.disconnect();
    exposure?.disconnect();
    callView = node;
    pulseStyle = null; lastLv = -1;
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
  function closeView() {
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
  document.addEventListener("yw:owner-leaving", () => { leaving = true; closeView(); }, {once:true});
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
    if (S.phase === "idle" && !talking() && !G.on && !S.userVoice && !S.acc) { const g = S.gift; S.gift = ""; ask(g); }
    return true;
  }
  window.YWCall = {
    gift, speak, send, toggleMic, stop, unlock, splitter, interrupt, sing, view, appearance,
    get viewHidden() { return viewHidden; },
    get viewNode() { return callView; },
    get turns() { return turns; }, get last() { return turns[turns.length - 1] || null; },
    get state() {
      return {
        id: S.id, charId: S.ch ? S.ch.id : "", phase: S.phase, micOn: S.micOn, engine: S.engine, held: S.held, queue: Q.items.length, speaking: !!cur, generating: !S.genDone, said: S.said.slice(), unlocked,
        waiting: !!S.prefix, patient: S.patient, prefix: S.prefix, gate: S.gate, stay: S.stay, waitMode: S.waitMode, leaving: S.leaving, hangAfter: S.hangAfter,
        idleStage: S.idleStage, still: S.still, quietMs: S.quietSince ? Date.now() - S.quietSince : 0, hums: F.items.length, humming: F.playing, tagStyle: style(),
        song: G.on || G.after ? { st: G.after ? (G.after.unsung ? "lyrics" : G.after.saved ? "saved" : "done") : G.st, fail: G.fail ? G.fail.code || "" : G.after && G.after.unsung ? G.after.fail.code || "" : "", fills: G.fills, entered: G.entered, needTap: G.needTap, title: (G.song || (G.after && G.after.perf.song) || {}).title || "", mode: G.perf ? G.perf.res.mode : G.after ? G.after.perf.res.mode : "", why: G.perf ? G.perf.res.why : G.after ? G.after.perf.res.why : "", source: G.perf ? G.perf.source : G.after ? G.after.perf.source : "", time: G.t, seconds: G.perf ? G.perf.seconds : 0, prepMs: G.readyAt ? G.readyAt - G.askAt : 0 } : null,
        cardSing: !!S.cardSing,
      };
    },
  };
  view($(".call"));
  // 舊介面（其他檔案可能還在讀）
  window.__ywCallMonitor = { get micState() { return S.micOn ? (S.userVoice ? "speaking" : "active") : "idle"; }, get level() { return level; }, get drawSource() { return src; }, get running() { return S.micOn; }, get rafActive() { return !!raf; }, stop: stopMic };
})();
