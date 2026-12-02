/* 餘溫通話：對話引擎（window.YWCall）與安靜的聆聽畫面。
   通話畫面（index.html 裡壓縮過的舊 App）把三件事交給這裡：
     YWCall.speak(x, 整句, 角色)   TA 說一整句（接通後的開場白）
     YWCall.send(x, 使用者的話)    送出 → 後端邊生成邊回 → 一句一句合成語音、接著播，字幕跟著唸到的句子出現
     YWCall.toggleMic(x)           開／關麥克風（辨識方式由 YWSTT.auto 自己挑）
     YWCall.stop(id)               掛斷或離開：全部停掉
   x 是通話畫面給的把手：{ id, ch, me(使用者暱稱), line(字), mine(字), mic(開關), typing(開關), toast({title, body}) }。
   原則：
   - 聆聽的時候不出現說明文字。狀態只用麥克風鍵、頭像外圈與一條很輕的聲波表現；使用者說的話是一行淡淡的字幕。
   - 暫時性的問題（沒聽到聲音、單次連線失敗）安靜重試；只有需要使用者處理時才說一次，並直接切到打字讓通話繼續。
   - 插話：先聽到人聲就讓 TA 停一下（不是切掉）；辨識出真的有話才打斷並停掉還在生成的回覆；
     是雜音或喇叭傳回來的 TA 自己的聲音，就接著原本的地方說下去。
   - 時間標記（講完 → 辨識回來 → 送出 → 模型第一個字 → 第一段語音開始播）記在 YWCall.turns，
     localStorage.yw_call_debug = "1" 時會印在 console。 */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const lsGet = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
  const core = (t) => String(t || "").replace(/[\s，。、,.!?！？…~～—\-：:；;「」『』"'“”（）()]/g, "");
  const clean = (t) => String(t || "").replace(/\[\[(?!\s*zh(?![a-z]))[^\]]*\]\]/g, "").replace(/[（(][^）)]{0,40}[）)]/g, "").replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").replace(/[ \t]+/g, " ").trim();
  // 把句子接成一行字幕：前一句沒有標點收尾（模型用換行分句）就補一個空格，英文單字之間也補
  const glue = (a, b) => (!a ? b : a + (/[。！？!?，、…；;：:~～」』”）)\s]$/.test(a) ? (/[,.!?]$/.test(a) && /^[A-Za-z0-9]/.test(b) ? " " : "") : " ") + b);
  const hint = (code) => { try { if (window.YWVoiceHint) return window.YWVoiceHint(code); } catch { /* 略過 */ } return { title: "麥克風沒有開成功", body: "可以先用打字跟 TA 說話。" }; };

  // ---------- 狀態 ----------
  const S = {
    id: "", x: null, ch: null, voice: null, micOn: false, stopListen: null, engine: "",
    turnNo: 0, reader: null, genDone: true, said: [], lineAll: "", acc: "", mergeT: 0, holdT: 0, held: false, cutHeard: null,
    phase: "idle", userVoice: false, pend: null,
  };
  const turns = [];
  let turn = null;
  function mark(k, at) {
    if (!turn || turn.t[k] != null) return;
    turn.t[k] = at || Date.now();
    if (k === "audio1") {
      const t = turn.t, d = (a, b) => (t[a] != null && t[b] != null ? t[a] - t[b] : null), base = t.speechEnd != null ? "speechEnd" : "sent";
      turn.ms = { stt: d("sttBack", "speechEnd"), wait: d("sent", "sttBack"), firstToken: d("first", "sent"), firstSentence: d("seg1", "first"), tts: d("tts1Back", "tts1Req"), total: d("audio1", base), from: base };
      try { document.dispatchEvent(new CustomEvent("yw-call-timing", { detail: turn })); } catch { /* 略過 */ }
      if (lsGet("yw_call_debug") === "1") try { console.log("[call] timing", JSON.stringify(turn.ms)); } catch { /* 略過 */ }
    }
  }
  function newTurn() { turn = { n: turns.length + 1, t: {}, ms: null }; turns.push(turn); if (turns.length > 30) turns.shift(); if (S.pend) { turn.t.speechEnd = S.pend.endAt; turn.t.sttBack = S.pend.sttAt; S.pend = null; } }

  function setPhase(p) { if (S.phase === p) return; S.phase = p; paint(); ensureLoop(); }
  function paint() {
    const call = $(".call"); if (!call) return;
    const speak = S.phase === "speak", think = S.phase === "think";
    call.classList.add("yc-on");
    call.classList.toggle("yc-listen", S.micOn);
    call.classList.toggle("yc-hear", S.micOn && S.userVoice && !speak);
    call.classList.toggle("yc-think", think);
    call.classList.toggle("yc-speak", speak && !S.held);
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
      if (!unlocked && !cur && (a.paused || a.ended || !a.src)) {
        a.muted = false; a.src = silentUrl();
        const p = a.play();
        if (p && p.then) p.then(() => { unlocked = true; }, (e) => { if (e && e.name !== "NotAllowedError") unlocked = true; });
      }
    } catch { /* 略過 */ }
    try {
      const ss = window.speechSynthesis;
      if (ss && !warmed && !ss.speaking) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; ss.speak(u); warmed = true; }
    } catch { /* 略過 */ }
  }
  // 真的算「使用者手勢」的事件（放開手指、點擊、按鍵）才解鎖得了；一直試到成功為止
  ["pointerup", "touchend", "click", "keydown"].forEach((t) => document.addEventListener(t, () => { if (!unlocked || !warmed) unlock(); }, { capture: true, passive: true }));

  const fastOn = () => lsGet("yw_call_fast") !== "off";
  async function synth(text, prev) {
    const body = JSON.stringify({ text, characterId: S.ch && S.ch.id, fast: fastOn() || undefined, prev: fastOn() && prev ? prev.slice(-240) : undefined });
    for (let i = 0; i < 2; i++) {
      let r = null;
      try { r = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body }); } catch { r = null; }
      if (r && r.status === 200) { const buf = await r.arrayBuffer(); return { url: URL.createObjectURL(new Blob([buf], { type: r.headers.get("content-type") || "audio/mpeg" })), buf }; }
      if (r && (r.status === 204 || r.status === 404)) return { browser: true };   // 這個角色用裝置內建的聲音
      if (i === 0) await new Promise((res) => setTimeout(res, 350));               // 雲端語音單次失敗：安靜再試一次
    }
    return { browser: true, failed: true };
  }
  // 這一句的音量包絡（每 40ms 一格）：播放時聲波跟著真的聲音動，不用把播放器接進 Web Audio
  function envelope(buf) {
    try {
      const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return Promise.resolve(null);
      const oc = new OC(1, 1, 22050);
      return new Promise((res) => {
        const ok = (ab) => { const d = ab.getChannelData(0), step = Math.max(1, Math.round(ab.sampleRate * 0.04)), out = []; for (let i = 0; i < d.length; i += step) { let s = 0; const e = Math.min(d.length, i + step); for (let k = i; k < e; k += 4) s += d[k] * d[k]; out.push(Math.min(1, Math.sqrt(s / Math.max(1, (e - i) / 4)) * 3.2)); } res(out); };
        const p = oc.decodeAudioData(buf.slice(0), ok, () => res(null)); if (p && p.catch) p.catch(() => res(null));
      });
    } catch { return Promise.resolve(null); }
  }

  // ---------- 一句一句排隊播 ----------
  const Q = { items: [], gen: 0, busy: false };
  let cur = null;
  function prefetch() {
    let flying = 0;
    for (const it of Q.items) if (it.state === "loading") flying++;
    for (const it of Q.items.slice(0, 3)) {      // 只先合成正在說的和後面兩句：被打斷時不會白白合成一大串
      if (flying >= 2) break;                    // 語音服務常常只允許同時兩個請求
      if (it.state) continue;
      it.state = "loading"; flying++;
      if (it.first) mark("tts1Req");
      it.prep = synth(it.text, it.prev).then((r) => { it.state = "ready"; if (it.first) mark("tts1Back"); if (r.buf) envelope(r.buf).then((e) => { it.env = e; }); prefetch(); return r; }, () => { it.state = "ready"; prefetch(); return { browser: true, failed: true }; });
    }
  }
  function enqueue(text) {
    text = clean(text); if (!core(text)) return;
    const it = { text, prev: S.lineAll, first: !S.lineAll && !!turn && turn.t.seg1 == null, state: "", prep: null, env: null };
    if (it.first) mark("seg1");
    S.lineAll = glue(S.lineAll, text);
    (S.zq || (S.zq = [])).push(it);
    Q.items.push(it); prefetch(); pump();
  }
  async function pump() {
    if (Q.busy) return;
    Q.busy = true; const gen = Q.gen;
    while (Q.gen === gen && Q.items.length) {
      const it = Q.items[0];
      if (!it.prep) prefetch();
      const res = await it.prep;
      if (Q.gen !== gen) return;
      await play(it, res);
      if (Q.gen !== gen) return;
      Q.items.shift(); prefetch();
    }
    if (Q.gen !== gen) return;
    Q.busy = false; cur = null;
    if (S.genDone) idle();
  }
  function idle() { cur = null; try { window.YWSTT && window.YWSTT.playback && window.YWSTT.playback(false); } catch { /* 略過 */ } setPhase("idle"); }
  function play(it, res) {
    return new Promise((resolve) => {
      const me = cur = { it, resolve, kind: "", env: null, done: false, gone: false };
      S.said.push(it.text); S.sit = S.said.length === 1 ? [it] : (S.sit || []).concat(it);
      capLine();                                            // 字幕跟著唸到的句子出現（只說原文的角色：顯示中文字幕）
      setPhase("speak");
      try { window.YWSTT && window.YWSTT.playback && window.YWSTT.playback(true); } catch { /* 略過 */ }
      const finish = () => { if (me.done) return; me.done = true; if (res && res.url) setTimeout(() => { try { URL.revokeObjectURL(res.url); } catch { /* 略過 */ } }, 4000); resolve(); };
      me.finish = finish;
      const viaBrowser = () => { if (me.gone || me.done) return; me.kind = "ss"; speakBrowser(me, finish); };
      if (res && res.url) {
        const a = player(); me.kind = "el"; me.a = a;
        a.onended = () => { if (cur === me) finish(); };
        a.onerror = () => { if (cur === me && !me.gone) viaBrowser(); };
        a.onplaying = () => { mark("audio1"); };
        try { a.muted = false; a.src = res.url; } catch { /* 略過 */ }
        const p = a.play();
        if (p && p.catch) p.then(() => { unlocked = true; }, (e) => { if (me.gone || me.done || S.held || (e && e.name === "AbortError")) return; viaBrowser(); });
      } else viaBrowser();
    });
  }
  let ssDead = false;
  function speakBrowser(me, finish) {
    const ss = window.speechSynthesis, text = me.it.text, v = S.voice || (S.ch && S.ch.data && S.ch.data.voice) || {};
    const natural = 350 + Array.from(text).length * 210;
    let started = false;
    const end = () => { clearTimeout(me.guard); if (S.held && cur === me && !me.gone) { me.again = true; return; } finish(); };
    me.guard = setTimeout(end, ss && !ssDead ? natural * 2 + 2500 : natural);
    if (!ss || ssDead) return;                    // 出不了聲：字幕照正常語速走，通話不會卡住
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = v.language || "zh-TW"; u.rate = v.rate || 1; u.pitch = v.pitch || 1;
      const vs = ss.getVoices(), pick = (v.browserVoice && vs.find((o) => o.name === v.browserVoice)) || vs.find((o) => o.lang === u.lang) || vs.find((o) => /^zh/.test(o.lang) && /^zh/.test(u.lang));
      if (pick) u.voice = pick;
      u.onstart = () => { started = true; mark("audio1"); };
      u.onend = end; u.onerror = end;
      ss.speak(u);
      setTimeout(() => { if (!started && !me.done && cur === me && !ss.speaking) { ssDead = !warmed; clearTimeout(me.guard); me.guard = setTimeout(end, natural); } }, 900);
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
        if (me.kind === "el") { const p = me.a.play(); if (p && p.catch) p.catch(() => {}); }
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
    const heard = active && !nearEnd ? S.said.reduce(glue, "") : null;
    Q.gen++; Q.items = []; Q.busy = false;
    clearTimeout(S.holdT); S.held = false;
    if (cur) { const me = cur; me.gone = true; cur = null; clearTimeout(me.guard); try { if (me.kind === "el") me.a.pause(); else if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch { /* 略過 */ } me.resolve(); }
    if (S.reader) { try { S.reader.cancel(); } catch { /* 略過 */ } S.reader = null; }
    S.genDone = true;
    try { window.YWSTT && window.YWSTT.playback && window.YWSTT.playback(false); } catch { /* 略過 */ }
    return heard;
  }

  // ---------- 分句：邊收字邊切，第一句盡量早點出來 ----------
  // 只說原文的角色：回覆是「原文 [[zh 中文]]」，聲音只念原文，畫面字幕換成中文
  const capLine = () => { if (S.x) S.x.line((S.sit || []).map((o) => (o.sub != null ? o.sub : o.text)).filter(Boolean).reduce(glue, "")); };
  const subFor = (z) => { const q = S.zq || []; S.zq = []; z = String(z || "").trim(); if (!q.length || !z) return; q.forEach((o, k) => { o.sub = k === 0 ? z : ""; }); if (q.some((o) => (S.sit || []).indexOf(o) >= 0)) capLine(); };
  function splitter(onSeg) {
    let buf = "", n = 0; S.zq = [];
    const HARD = "。！？!?；;\n", SOFT = "，、,：:", CLOSE = "」』”’）)》】";
    function scan(final) {
      for (;;) {
        const zm = /\[\[\s*zh(?![a-z])\s*(?:text\s*=|[:：=])?\s*([^\]]*?)\s*\]\]/i.exec(buf);
        if (zm) { const pre = buf.slice(0, zm.index).replace(/\[\[[^\]]*\]\]/g, "").trim(); if (core(pre)) { n++; onSeg(pre); } subFor(zm[1]); buf = buf.slice(zm.index + zm[0].length); continue; }
        buf = buf.replace(/\[\[[^\]]*\]\]/g, "");
        const open = buf.lastIndexOf("[[");
        const lim = open >= 0 ? open : buf.length;   // [[ 還沒關起來：等它
        let at = -1;
        for (let i = 0; i < lim; i++) {
          const c = buf[i], len = Array.from(core(buf.slice(0, i + 1))).length;
          let hit = HARD.indexOf(c) >= 0 || c === "…" || (c === "." && /[A-Za-z]/.test(buf[i - 1] || "") && (i + 1 >= buf.length ? final : /\s/.test(buf[i + 1])));
          if (!hit && SOFT.indexOf(c) >= 0) hit = (n === 0 && len >= 5) || len >= 26;
          if (!hit && len >= 44) hit = true;
          if (!hit) continue;
          let j = i + 1;
          while (j < lim && (HARD.indexOf(buf[j]) >= 0 || buf[j] === "…" || CLOSE.indexOf(buf[j]) >= 0)) j++;
          if (j >= buf.length && !final && c !== "\n") { at = -2; break; }     // 後面可能還有接著的標點或引號：再等一個字
          if (Array.from(core(buf.slice(0, j))).length < 2) continue;         // 太短（「嗯…」）：併到下一句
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
  function adopt(x, ch) {
    if (x) S.x = x;
    const c = ch || (x && x.ch) || S.ch;
    if (x && x.id && x.id !== S.id) { S.id = x.id; S.voice = null; S.fresh = ""; S.turnNo = 0; }
    if (c && (!S.ch || S.ch.id !== c.id || S.fresh !== c.id)) {
      S.ch = c; S.fresh = c.id;
      // 舊 App 的角色資料只在開機時讀一次：聲音設定以後端現在的為準
      fetch("/api/characters").then((r) => (r.ok ? r.json() : [])).then((l) => { const f = (l || []).find((o) => o.id === c.id); if (f && S.ch && S.ch.id === c.id) { S.ch = f; S.voice = (f.data && f.data.voice) || null; } }).catch(() => {});
    }
    paint();
  }
  function speak(x, line, ch) {
    adopt(x, ch);
    cut();
    S.turnNo++; S.said = []; S.lineAll = ""; S.genDone = true; turn = null;
    if (x) x.line("");
    const sp = splitter(enqueue); sp.feed(clean(line)); sp.end();
    if (!Q.items.length && !Q.busy) { if (x) x.line(clean(line)); idle(); }
  }
  async function send(x, text) {
    text = String(text || "").trim();
    if (!text) return;
    adopt(x);
    clearTimeout(S.mergeT); S.acc = "";
    const c = cut(), heard = S.cutHeard != null ? S.cutHeard : c; S.cutHeard = null;
    const my = ++S.turnNo;
    newTurn(); mark("sent");
    S.said = []; S.lineAll = ""; S.genDone = false;
    S.x.mine(text); S.x.line("");
    setPhase("think");
    const failLine = () => { if (my !== S.turnNo) return; S.genDone = true; enqueue("喂？訊號好像不太好。"); };
    let res = null;
    try { res = await fetch("/api/calls/" + encodeURIComponent(S.id) + "/say", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(heard != null ? { text, stream: true, heard } : { text, stream: true }) }); } catch { res = null; }
    if (my !== S.turnNo) { try { res && res.body && res.body.cancel(); } catch { /* 略過 */ } return; }
    if (!res || !res.ok) return failLine();
    const sp = splitter(enqueue);
    if (!/event-stream/.test(res.headers.get("content-type") || "") || !res.body) {      // 後端不支援串流：一次回傳
      const j = await res.json().catch(() => null);
      if (my !== S.turnNo) return;
      mark("first"); S.genDone = true; sp.feed(clean((j && j.line) || "")); sp.end();
      if (!Q.items.length && !Q.busy) idle();
      return;
    }
    const reader = res.body.getReader(), dec = new TextDecoder(); S.reader = reader;
    let buf = "", finished = false, got = false;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (my !== S.turnNo) return;
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const data = buf.slice(0, i).split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).replace(/^ /, "")).join("\n");
          buf = buf.slice(i + 2);
          let o = null; try { o = JSON.parse(data); } catch { o = null; }
          if (!o) continue;
          if (o.d) { got = true; mark("first"); sp.feed(o.d); }
          if (o.done) { finished = true; if (!got && o.line) sp.feed(clean(o.line)); }   // 沒有串流片段（例如模型出錯時的替代句）：用整句
        }
      }
    } catch { /* 讀取中斷：當成講完 */ }
    if (my !== S.turnNo) return;
    S.reader = null; S.genDone = true; sp.end();
    if (!finished && !S.lineAll) return failLine();
    if (!Q.items.length && !Q.busy) idle();
  }

  // ---------- 麥克風 ----------
  function isEcho(t) {
    const a = core(t), b = core(S.lineAll);
    if (!a || !b || a.length < 3) return false;
    if (b.indexOf(a) >= 0) return true;
    let hit = 0; const n = a.length - 1;
    for (let i = 0; i < n; i++) if (b.indexOf(a.slice(i, i + 2)) >= 0) hit++;
    return n >= 2 && hit / n >= 0.7;
  }
  const talking = () => !!cur || Q.items.length > 0 || !S.genDone;
  function flush() { clearTimeout(S.mergeT); const t = S.acc.trim(); S.acc = ""; if (t && S.x) send(S.x, t); }
  function onFinal(t, meta) {
    t = String(t || "").trim(); if (!t) return;
    if (talking()) {
      if (isEcho(t)) { resume(); return; }            // 喇叭傳回來的 TA 自己的聲音：不算
      const h = cut(); if (S.cutHeard == null) S.cutHeard = h;   // 真的插話：TA 立刻停，還在生成的回覆一起停掉
      setPhase("idle");
    }
    if (!S.acc && meta) S.pend = { endAt: meta.endAt, sttAt: meta.sttAt };
    S.acc = (S.acc ? S.acc.replace(/[，,。.\s]+$/, "") + "，" : "") + t;
    if (S.x) S.x.mine(S.acc);
    clearTimeout(S.mergeT);
    // 合併視窗：從講完到現在安靜滿 0.9 秒就送出。雲端辨識等結果的那段時間本來就在聽（使用者再開口會知道），
    // 所以通常只要再等一下下；瀏覽器內建的句子切得碎一點，多等一點。使用者又開口了就等他講完。
    const quiet = meta && meta.endAt ? Date.now() - meta.endAt : 0;
    S.mergeT = setTimeout(flush, S.userVoice ? 2600 : S.engine === "cloud" ? Math.max(120, Math.min(400, 900 - quiet)) : 420);
  }
  function onInterim(t) {
    t = String(t || "");
    if (t === "…") return;
    if (!t) { if (S.held) resume(); if (S.acc) { clearTimeout(S.mergeT); S.mergeT = setTimeout(flush, 260); } return; }
    if (talking()) { if (isEcho(t)) return; if (core(t).length >= 2) hold(); else return; }
    clearTimeout(S.mergeT);
    if (S.x) S.x.mine(S.acc ? S.acc + "，" + t : t);
    if (S.acc) S.mergeT = setTimeout(flush, 3000);    // 講到一半沒下文：別讓前半句卡住
  }
  function onState(st, engine) {
    S.engine = engine || S.engine;
    if (st === "speaking") { S.userVoice = true; if (engine === "cloud" && talking()) hold(); if (S.acc) clearTimeout(S.mergeT); paint(); }
    else if (st === "listening") { S.userVoice = false; paint(); }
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
    const f = S.stopListen; S.stopListen = null; S.micOn = false; S.userVoice = false;
    if (f) try { f(); } catch { /* 略過 */ }
    stopMeter(); paint();
  }
  function toggleMic(x) {
    adopt(x); unlock();
    if (S.micOn) { stopMic(); if (S.acc) flush(); x.mic(false); return; }
    const Y = window.YWSTT;
    if (!Y || !Y.auto || !Y.canListen) { x.toast(hint("unsupported")); x.typing(true); return; }
    S.micOn = true; x.mic(true); S.engine = Y.engine || "";
    S.stopListen = Y.auto(onFinal, onInterim, true, {
      hints, onState,
      onError: (code) => {                           // 真的不能用，而且需要使用者處理：說一次，切到打字讓通話繼續
        stopMic();
        if (S.x) { const h = hint(code); S.x.mic(false); S.x.typing(true); S.x.toast({ title: h.title, body: /打字/.test(h.body) ? h.body : h.body + " 先幫你切到打字，通話不會斷。" }); }
      },
    });
    startMeter(); paint(); ensureLoop();
  }
  function stop(id) {
    if (id && S.id && id !== S.id) return;
    clearTimeout(S.mergeT); S.acc = ""; S.cutHeard = null; S.pend = null;
    stopMic(); cut(); S.turnNo++; S.said = []; S.lineAll = ""; S.x = null; S.id = ""; S.voice = null; S.phase = "idle";
  }

  // ---------- 聲波：真的聲音才會動 ----------
  // 雲端辨識用它已經打開的麥克風（YWSTT.level）；電腦上的瀏覽器辨識另外開一條只量音量的麥克風；
  // iPhone／iPad 的瀏覽器辨識不能再開第二條（會互搶），那時聲波只跟著辨識的狀態亮。
  let mStream = null, mCtx = null, mAn = null, mBuf = null, mTok = 0;
  async function startMeter() {
    const Y = window.YWSTT;
    if (!Y || (Y.use && Y.use()) || Y.ios || mStream || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    const tok = ++mTok;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      if (tok !== mTok || !S.micOn || S.engine === "cloud") { s.getTracks().forEach((t) => t.stop()); return; }
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { s.getTracks().forEach((t) => t.stop()); return; }
      mStream = s; mCtx = new AC(); mAn = mCtx.createAnalyser(); mAn.fftSize = 1024; mAn.smoothingTimeConstant = 0; mBuf = new Float32Array(mAn.fftSize);
      mCtx.createMediaStreamSource(s).connect(mAn);          // 不接到喇叭
      if (mCtx.resume) mCtx.resume().catch(() => {});
    } catch { /* 量不到音量沒關係，辨識照常 */ }
  }
  function stopMeter() {
    mTok++;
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
    if (me.kind === "el" && me.a && !me.a.paused) { const e = me.it.env; if (e && e.length) return e[Math.min(e.length - 1, Math.floor(me.a.currentTime / 0.04))] || 0; return 0.32 + 0.2 * Math.sin(performance.now() / 130) * Math.sin(performance.now() / 47); }
    if (me.kind === "ss") return 0.3 + 0.2 * Math.sin(performance.now() / 140) * Math.sin(performance.now() / 53);
    return 0;
  }
  const N = 40; let bars = new Array(N).fill(0), level = 0, raf = 0, src = "idle", lastLv = -1, phaseT = 0;
  function ensureLoop() { if (!raf && $(".call")) raf = requestAnimationFrame(tick); }
  function tick(now) {
    raf = 0;
    const call = $(".call"); if (!call) { src = "idle"; return; }
    let target = 0, next = "idle";
    if (S.phase === "speak") { target = outLevel(); next = "out"; }
    else if (S.micOn) { const r = micLevel(); target = Math.min(1, r * 6); next = r > 0.006 ? "mic" : "idle"; }
    src = next;
    level = reduced.matches ? target : level + (target - level) * (target > level ? 0.45 : 0.16);
    if (level < 0.002) level = 0;
    const lv = Math.round(level * 50) / 50;
    if (lv !== lastLv) { call.style.setProperty("--yc-lv", String(lv)); lastLv = lv; }
    const canvas = $(".ywa-callviz canvas", call);
    if (canvas) draw(canvas, now);
    const live = S.micOn || S.phase === "speak" || S.phase === "think" || level > 0 || bars.some((v) => v > 0.004);
    if (live && !document.hidden) raf = requestAnimationFrame(tick);
  }
  function draw(canvas, now) {
    const c = canvas.getContext("2d"), w = canvas.width, h = canvas.height, mid = h / 2, gap = w / N;
    c.clearRect(0, 0, w, h);
    phaseT = now / 1000;
    for (let i = 0; i < N; i++) {
      const edge = Math.sin(Math.PI * (i + 0.5) / N);                              // 兩端收細
      const wob = 0.55 + 0.45 * Math.sin(i * 0.9 + phaseT * (src === "out" ? 7 : 9)) * Math.sin(i * 0.37 - phaseT * 3.1);
      const target = src === "idle" ? 0 : level * edge * (0.35 + 0.65 * Math.abs(wob));
      bars[i] = reduced.matches ? target : bars[i] + (target - bars[i]) * 0.3;
      if (bars[i] < 0.003) bars[i] = 0;
      const bh = Math.max(2, bars[i] * h * 0.9), x = i * gap + gap / 2;
      const quiet = bars[i] === 0, a = quiet ? 0.2 + (S.micOn && !reduced.matches ? 0.07 * Math.sin(phaseT * 1.6 + i * 0.3) : 0) : (src === "mic" ? 0.92 : 0.62) * (0.45 + 0.55 * edge);
      c.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")";
      const bw = Math.max(2, gap * 0.28), r = bw / 2;
      c.beginPath();
      if (c.roundRect) c.roundRect(x - r, mid - bh / 2, bw, bh, r); else c.rect(x - r, mid - bh / 2, bw, bh);
      c.fill();
    }
    const lab = src === "mic" ? "你的聲音" : src === "out" ? "對方的聲音" : S.micOn ? "聆聽中" : "麥克風已關閉";
    if (canvas.dataset.src !== lab) { canvas.dataset.src = lab; canvas.setAttribute("aria-label", lab); }
  }

  // 通話畫面消失（掛斷、切走）：收乾淨
  let queued = false;
  new MutationObserver(() => {
    if (queued) return; queued = true;
    setTimeout(() => { queued = false; if (!$(".call")) { if (S.micOn || cur || Q.items.length || mStream) stop(); } else { paint(); ensureLoop(); } }, 300);
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) ensureLoop(); });
  window.addEventListener("pagehide", () => { stop(); });

  window.YWCall = {
    speak, send, toggleMic, stop, unlock, splitter,
    get turns() { return turns; }, get last() { return turns[turns.length - 1] || null; },
    get state() { return { id: S.id, phase: S.phase, micOn: S.micOn, engine: S.engine, held: S.held, queue: Q.items.length, speaking: !!cur, generating: !S.genDone, said: S.said.slice(), unlocked }; },
  };
  // 舊介面（其他檔案可能還在讀）
  window.__ywCallMonitor = { get micState() { return S.micOn ? (S.userVoice ? "speaking" : "active") : "idle"; }, get level() { return level; }, get drawSource() { return src; }, get running() { return S.micOn; }, get rafActive() { return !!raf; }, stop: stopMic };
})();
