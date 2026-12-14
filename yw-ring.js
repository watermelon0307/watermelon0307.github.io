/* 餘溫：通話鈴聲（WARMTH OS 外殼載入，掛在 top 的 window.YWRing）
   - 系統自帶十種鈴聲，全部用 WebAudio 即時合成（不載任何外部音檔）
   - 撥出時的「回鈴音」與 TA 打來的「來電鈴聲」分開設定；每位角色可以有自己的鈴聲，沒設就用全域
   - 自訂鈴聲：上傳音檔（10 MB 以內）或從「一起聽」的歌單挑一首，存在這台裝置的 IndexedDB，可以裁一段循環
   - iPhone 自動播放限制：撥號那一下（使用者手勢）解鎖；來電時還沒解鎖就先只震動，第一次點畫面時補響
   API：play(kind 'out'|'in', characterId, opts) → handle.stop(fade)；preview(toneId)；stop()；tones；settings()；save(patch)；
        setChar(id, {in, out})；custom.list/add/update/remove/fromTrack；unlock()；level()（測試用的音量）；state()
   原生出口（之後做成 App 時用）：YWRing.useAdapter({ play(kind, characterId, toneId, opts) → { stop() } | null })
     - 網頁版不設 adapter，一律用 WebAudio。
     - Android：來電可改用 ConnectionService（自管理的通話）＋系統通知頻道的鈴聲，App 在背景也會響；回鈴音仍可用 WebAudio。
     - iOS：來電用 CallKit（CXProvider.reportNewIncomingCall，鈴聲檔放 App bundle，設定 ringtoneSound）；
       App 在背景時只能靠 PushKit VoIP 推播喚醒，不能自己在背景播 WebAudio。
     adapter.play 回傳 null 表示「這次交給網頁版」，所以原生版可以只接來電、不接試聽。 */
(() => {
  "use strict";
  if (window.YWRing) return;

  const LS = "yw_ring_v1";
  const DEF = { outOn: true, inOn: true, vibrate: true, dndSilent: true, volume: 0.7, outTone: "classic", inTone: "nocturne", chars: {} };
  const MAX_BYTES = 10 * 1024 * 1024;

  /* 系統鈴聲：名字、英文副標、一句風格說明、建議用途 */
  const TONES = [
    { id: "classic", name: "經典回鈴", en: "Classic Ringback", desc: "嘟——嘟——，老式電話等待接通的聲音", use: "out" },
    { id: "retro", name: "復古電話", en: "Rotary Bell", desc: "金屬鈴舌敲兩下，桌上那支轉盤電話", use: "in" },
    { id: "chime", name: "玻璃風鈴", en: "Glass Chime", desc: "窗邊的玻璃風鈴，被風輕輕碰響", use: "in" },
    { id: "nocturne", name: "夜曲鋼琴", en: "Nocturne", desc: "小調琶音，深夜裡慢慢彈的鋼琴", use: "in" },
    { id: "musicbox", name: "八音盒", en: "Music Box", desc: "發條轉動的小旋律，清脆又有點懷舊", use: "in" },
    { id: "stardust", name: "星塵鐘聲", en: "Stardust Bell", desc: "遠方的鐘聲帶著回音，像星星落下", use: "in" },
    { id: "heartbeat", name: "溫柔心跳", en: "Heartbeat", desc: "低低的心跳聲，貼在胸口聽的那種", use: "out" },
    { id: "marimba", name: "雨夜木琴", en: "Rainy Marimba", desc: "木琴輕敲，背後是細細的雨聲", use: "in" },
    { id: "pulse", name: "星港脈衝", en: "Harbor Pulse", desc: "乾淨的電子脈衝，像霓虹港口的訊號", use: "out" },
    { id: "harp", name: "晨光豎琴", en: "Morning Harp", desc: "豎琴一路滑上去再落下，像清晨的光", use: "in" },
  ];
  const SYS = new Set(TONES.map((t) => t.id));

  const readJSON = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v && typeof v === "object" ? v : d; } catch { return d; } };
  let S = Object.assign({}, DEF, readJSON(LS, {}));
  if (!S.chars || typeof S.chars !== "object") S.chars = {};
  const emit = () => { try { window.dispatchEvent(new CustomEvent("yw-ring-change", { detail: settings() })); } catch { /* 略過 */ } };
  function settings() { return JSON.parse(JSON.stringify(S)); }
  function save(patch) {
    if (!patch || typeof patch !== "object") return settings();
    for (const k of Object.keys(DEF)) if (k in patch && k !== "chars") S[k] = patch[k];
    S.volume = Math.max(0, Math.min(1, Number(S.volume) || 0));
    try { localStorage.setItem(LS, JSON.stringify(S)); } catch { /* 空間不夠就只影響這次 */ }
    if (bus) bus.gain.setTargetAtTime(S.volume * 0.62, ctx.currentTime, 0.05);
    emit();
    return settings();
  }
  function setChar(id, v) {
    if (!id) return;
    const o = Object.assign({}, S.chars[id] || {}, v || {});
    for (const k of ["in", "out"]) if (!o[k]) delete o[k];
    if (Object.keys(o).length) S.chars[id] = o; else delete S.chars[id];
    try { localStorage.setItem(LS, JSON.stringify(S)); } catch { /* 略過 */ }
    emit();
  }
  function toneFor(kind, characterId) {
    const c = characterId && S.chars[characterId];
    const id = (c && c[kind]) || (kind === "out" ? S.outTone : S.inTone);
    return id || (kind === "out" ? DEF.outTone : DEF.inTone);
  }

  /* ---------- 勿擾：沿用設定頁「通知與聲音 › 訊息通知、深夜勿擾」（warmth.settings 的 notify／dnd／dndFrom／dndTo） ---------- */
  function inDnd(d = new Date()) {
    if (window.YWPreferences) return window.YWPreferences.quiet(undefined, d);
    const st = readJSON("warmth.settings", null);
    const on = st ? st.dnd !== false && st.notify !== false : true;
    if (!on) return false;
    const mins = (s) => { const m = String(s || "").match(/^(\d{1,2}):(\d{2})$/); return m ? (+m[1]) * 60 + (+m[2]) : -1; };
    const a = mins((st && st.dndFrom) || "23:00"), b = mins((st && st.dndTo) || "08:00");
    if (a < 0 || b < 0 || a === b) return false;
    const t = d.getHours() * 60 + d.getMinutes();
    return a < b ? t >= a && t < b : t >= a || t < b;
  }

  /* ---------- 音訊圖：每個聲音 → 這次播放的音量 → 總音量 → 壓縮（防爆音）→ 分析器 → 喇叭；另有一路殘響 ---------- */
  let ctx = null, bus = null, comp = null, an = null, verb = null, verbIn = null, abuf = null;
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC({ latencyHint: "playback" }); } catch { try { ctx = new AC(); } catch { return null; } }
    bus = ctx.createGain(); bus.gain.value = S.volume * 0.62;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    an = ctx.createAnalyser(); an.fftSize = 1024; abuf = new Float32Array(an.fftSize);
    bus.connect(comp); comp.connect(an); an.connect(ctx.destination);
    // 殘響：程序產生的衰減雜訊當脈衝響應
    try {
      const len = Math.round(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      verb = ctx.createConvolver(); verb.buffer = ir;
      verbIn = ctx.createGain(); verbIn.gain.value = 0.22;
      verbIn.connect(verb); verb.connect(bus);
    } catch { verb = null; verbIn = null; }
    return ctx;
  }
  const running = () => !!ctx && ctx.state === "running";
  function unlock() {
    const c = ensure();
    if (!c) return false;
    if (c.state !== "running") {
      try { c.resume().catch(() => {}); } catch { /* 略過 */ }
      try { const b = c.createBuffer(1, 1, 22050), n = c.createBufferSource(); n.buffer = b; n.connect(c.destination); n.start(0); } catch { /* 略過 */ }
    }
    return true;
  }
  // 外殼頁本身的點擊一律順手解鎖（畫面 iframe 的點擊由 armUnlock 另外接）
  ["pointerdown", "touchend", "keydown"].forEach((t) => document.addEventListener(t, () => { if (ctx && ctx.state !== "running") unlock(); }, { capture: true, passive: true }));

  /* ---------- 合成的小積木 ---------- */
  function vca(t, a, peak, d, dest) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    g.connect(dest);
    return g;
  }
  function tone(o) {   // { type, f, t, a, d, peak, dest, wet, detune, f2 }
    const osc = ctx.createOscillator();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(o.f, o.t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, o.t + (o.glide || o.d * 0.6));
    if (o.detune) osc.detune.value = o.detune;
    const g = vca(o.t, o.a || 0.006, o.peak, o.d, o.dest);
    osc.connect(g);
    if (o.wet && verbIn) { const s = ctx.createGain(); s.gain.value = o.wet; g.connect(s); s.connect(verbIn); }
    osc.start(o.t); osc.stop(o.t + (o.a || 0.006) + o.d + 0.05);
    return g;
  }
  function bell(f, t, d, peak, dest, wet, ratio) {   // FM 鐘聲：非整數倍的調變比 → 金屬感
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain();
    car.frequency.value = f; mod.frequency.value = f * (ratio || 1.4);
    mg.gain.setValueAtTime(f * 2.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + d * 0.7);
    mod.connect(mg); mg.connect(car.frequency);
    const g = vca(t, 0.004, peak, d, dest);
    car.connect(g);
    if (wet && verbIn) { const s = ctx.createGain(); s.gain.value = wet; g.connect(s); s.connect(verbIn); }
    car.start(t); mod.start(t); car.stop(t + d + 0.08); mod.stop(t + d + 0.08);
  }
  function pluck(f, t, peak, dest, d, wet) {    // 撥弦／音梳：基音＋兩個泛音，很快衰減
    tone({ f, t, a: 0.003, d: d || 0.9, peak, dest, wet });
    tone({ f: f * 2, t, a: 0.002, d: (d || 0.9) * 0.45, peak: peak * 0.28, dest, wet });
    tone({ f: f * 3.01, t, a: 0.002, d: (d || 0.9) * 0.22, peak: peak * 0.12, dest, wet });
  }
  function piano(f, t, peak, dest, d) {
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass";
    lp.frequency.setValueAtTime(Math.min(9000, f * 9), t); lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.6), t + (d || 1.6));
    lp.connect(dest);
    if (verbIn) { const s = ctx.createGain(); s.gain.value = 0.35; lp.connect(s); s.connect(verbIn); }
    tone({ type: "triangle", f, t, a: 0.004, d: d || 1.6, peak, dest: lp });
    tone({ f: f * 2, t, a: 0.003, d: (d || 1.6) * 0.5, peak: peak * 0.35, dest: lp, detune: 3 });
    tone({ f: f * 0.5, t, a: 0.006, d: (d || 1.6) * 0.8, peak: peak * 0.18, dest: lp });
  }
  function marimba(f, t, peak, dest) {
    tone({ f, t, a: 0.002, d: 0.55, peak, dest, wet: 0.15 });
    tone({ f: f * 3.93, t, a: 0.001, d: 0.08, peak: peak * 0.45, dest });
    tone({ f: f * 9.2, t, a: 0.001, d: 0.03, peak: peak * 0.12, dest });
  }
  let noiseBuf = null;
  function noise(t, d, peak, dest, freq, q) {
    if (!noiseBuf) { const n = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate); const x = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1; }
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = freq || 2400; bp.Q.value = q || 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + Math.min(0.6, d / 3)); g.gain.setValueAtTime(peak, t + d - Math.min(0.6, d / 3)); g.gain.linearRampToValueAtTime(0.0001, t + d);
    src.connect(bp); bp.connect(g); g.connect(dest);
    src.start(t, Math.random()); src.stop(t + d + 0.05);
  }
  const N = (m) => 440 * Math.pow(2, (m - 69) / 12);   // MIDI → Hz

  /* ---------- 十種系統鈴聲：每個函式排好「一圈」的音，回傳這一圈多長（秒） ---------- */
  const PAT = {
    classic(t, o) {   // 440＋480 Hz 雙音：響 1.4 秒、停 2.6 秒
      for (const f of [440, 480]) {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.03); g.gain.setValueAtTime(0.06, t + 1.37); g.gain.linearRampToValueAtTime(0.0001, t + 1.42);
        osc.connect(g); g.connect(o); osc.start(t); osc.stop(t + 1.46);
      }
      return 4.0;
    },
    retro(t, o) {     // 兩陣鈴舌連敲（22 Hz 的顫動），停頓
      for (const s of [0, 0.62]) {
        const g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t + s); g.gain.linearRampToValueAtTime(0.17, t + s + 0.02); g.gain.setValueAtTime(0.17, t + s + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + s + 0.52);
        lfo.type = "square"; lfo.frequency.value = 22; lg.gain.value = 0.5;
        const amp = ctx.createGain(); amp.gain.value = 0.5; lfo.connect(lg); lg.connect(amp.gain);
        for (const f of [1180, 1563, 2350]) { const osc = ctx.createOscillator(); osc.type = "triangle"; osc.frequency.value = f; const pg = ctx.createGain(); pg.gain.value = f > 2000 ? 0.25 : 0.6; osc.connect(pg); pg.connect(amp); osc.start(t + s); osc.stop(t + s + 0.56); }
        amp.connect(g); g.connect(o); lfo.start(t + s); lfo.stop(t + s + 0.56);
      }
      return 2.9;
    },
    chime(t, o, k) {  // 高音五聲音階、隨機時間的玻璃泛音
      const sc = [84, 86, 88, 91, 93, 96, 98];
      let r = (k * 9301 + 49297) % 233280;
      const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
      for (let i = 0; i < 6; i++) {
        const f = N(sc[Math.floor(rnd() * sc.length)]), at = t + i * 0.32 + rnd() * 0.18, p = 0.045 + rnd() * 0.035;
        tone({ f, t: at, a: 0.002, d: 2.2, peak: p, dest: o, wet: 0.6 });
        tone({ f: f * 2.76, t: at, a: 0.002, d: 0.9, peak: p * 0.35, dest: o, wet: 0.6 });
        tone({ f: f * 5.4, t: at, a: 0.001, d: 0.35, peak: p * 0.15, dest: o, wet: 0.6 });
      }
      return 3.4;
    },
    nocturne(t, o, k) {   // A 小調：Am → F → C → E 的分解和弦，上面一顆旋律音
      const prog = [[57, 64, 69, 72, 76], [53, 60, 65, 69, 72], [48, 55, 64, 67, 72], [52, 59, 64, 68, 71]];
      const ch = prog[k % prog.length];
      ch.forEach((m, i) => piano(N(m), t + i * 0.17, 0.13 - i * 0.008, o, 1.8));
      piano(N(ch[4] + 12), t + 0.95, 0.09, o, 1.4);
      piano(N(ch[3] + 12), t + 1.35, 0.07, o, 1.4);
      return 2.3;
    },
    musicbox(t, o, k) {   // 原創的小旋律，兩句輪流
      const A = [[84, 0], [88, 0.24], [91, 0.48], [96, 0.72], [95, 1.2], [91, 1.44], [88, 1.68], [86, 2.16]];
      const B = [[84, 0], [86, 0.24], [88, 0.48], [91, 0.72], [93, 1.2], [91, 1.44], [88, 1.92], [84, 2.4]];
      (k % 2 ? B : A).forEach(([m, d]) => pluck(N(m), t + d, 0.13, o, 1.1, 0.35));
      pluck(N(60), t, 0.06, o, 1.6, 0.2); pluck(N(67), t + 1.2, 0.05, o, 1.6, 0.2);
      return 3.0;
    },
    stardust(t, o) {   // FM 鐘＋高音閃光＋回音
      bell(N(67), t, 3.2, 0.12, o, 0.7, 1.4);
      bell(N(74), t + 0.55, 2.8, 0.1, o, 0.7, 1.4);
      bell(N(79), t + 1.1, 2.6, 0.09, o, 0.7, 1.4);
      for (let i = 0; i < 4; i++) tone({ f: N(95 + (i % 2) * 3), t: t + 0.2 + i * 0.37, a: 0.002, d: 0.6, peak: 0.025, dest: o, wet: 0.9 });
      return 3.6;
    },
    heartbeat(t, o) {   // 撲通、撲通（音高下滑的低頻）＋很淡的和聲墊底
      for (const s of [0, 0.3, 1.1, 1.4]) tone({ f: 96, f2: 44, glide: 0.14, t: t + s, a: 0.005, d: 0.26, peak: s % 1.1 ? 0.22 : 0.3, dest: o });
      for (const m of [60, 64, 67]) tone({ f: N(m), t, a: 0.8, d: 1.6, peak: 0.016, dest: o, wet: 0.4 });
      return 2.2;
    },
    marimba(t, o, k) {   // D 小調五聲的木琴＋雨聲
      const ph = [[74, 0], [77, 0.2], [81, 0.4], [79, 0.8], [77, 1.0], [74, 1.2], [72, 1.6], [74, 2.0]];
      ph.forEach(([m, d], i) => marimba(N(m + (k % 2 && i > 4 ? 2 : 0)), t + d, 0.16, o));
      noise(t, 3.2, 0.012, o, 3800, 0.5);
      return 3.2;
    },
    pulse(t, o) {   // 濾過的方波脈衝：短短長、短短長
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; lp.Q.value = 4; lp.connect(o);
      [[0, 1320], [0.14, 1320], [0.28, 1760], [0.7, 1320], [0.84, 1320], [0.98, 1980]].forEach(([d, f], i) => tone({ type: "square", f, t: t + d, a: 0.004, d: i % 3 === 2 ? 0.3 : 0.08, peak: 0.15, dest: lp, wet: 0.2 }));
      return 2.4;
    },
    harp(t, o) {   // 豎琴滑音上行、再落下兩個音
      const up = [62, 66, 69, 74, 78, 81, 86, 90];
      up.forEach((m, i) => pluck(N(m), t + i * 0.065, 0.1, o, 1.5, 0.5));
      pluck(N(86), t + 1.0, 0.09, o, 1.6, 0.5); pluck(N(81), t + 1.3, 0.09, o, 1.8, 0.5);
      return 3.2;
    },
  };

  /* ---------- 自訂鈴聲（IndexedDB） ---------- */
  let dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise((res, rej) => {
      try {
        const r = indexedDB.open("yw_ring_db", 1);
        r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains("tones")) d.createObjectStore("tones", { keyPath: "id" }); };
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error || new Error("裝置不允許儲存"));
      } catch (e) { rej(e); }
    });
    dbP.catch(() => { dbP = null; });
    return dbP;
  }
  const tx = (mode, fn) => db().then((d) => new Promise((res, rej) => { const t = d.transaction("tones", mode), st = t.objectStore("tones"); const r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }));
  const strip = (x) => ({ id: x.id, name: x.name, type: x.type, size: x.size, dur: x.dur, start: x.start, len: x.len, src: x.src, at: x.at });
  let customCache = [];
  const decoded = new Map();
  function refreshCustom() { return tx("readonly", (st) => st.getAll()).then((all) => { customCache = (all || []).map(strip).sort((a, b) => a.at - b.at); return customCache; }).catch(() => customCache); }
  function decode(blob) {
    if (!ensure()) return Promise.reject(new Error("這個瀏覽器不能播放音訊"));
    return blob.arrayBuffer().then((ab) => new Promise((res, rej) => {
      try { const p = ctx.decodeAudioData(ab, res, () => rej(new Error("讀不出這個音檔，換 mp3 或 m4a 試試"))); if (p && p.catch) p.catch(() => {}); } catch (e) { rej(e); }
    }));
  }
  function getBuffer(id) {
    if (decoded.has(id)) return Promise.resolve(decoded.get(id));
    return tx("readonly", (st) => st.get(id)).then((rec) => { if (!rec || !rec.blob) throw new Error("找不到這個鈴聲"); return decode(rec.blob); }).then((buf) => { decoded.set(id, buf); return buf; });
  }
  const OK_TYPE = /^audio\/|^video\/mp4$/i, OK_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|caf)$/i;
  const custom = {
    list: () => refreshCustom(),
    get cached() { return customCache.slice(); },
    add(file, name) {
      if (!file) return Promise.reject(new Error("沒有選到檔案"));
      if (!(OK_TYPE.test(file.type || "") || OK_EXT.test(file.name || ""))) return Promise.reject(new Error("請選音檔（mp3、m4a、wav、ogg…）"));
      if (file.size > MAX_BYTES) return Promise.reject(new Error("音檔超過 10 MB，請先裁短一點"));
      return decode(file).then((buf) => {
        const id = "cu_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const nm = String(name || file.name || "我的鈴聲").replace(/\.[a-z0-9]{2,5}$/i, "").trim().slice(0, 24) || "我的鈴聲";
        const rec = { id, name: nm, type: file.type || "", size: file.size, blob: file, dur: buf.duration, start: 0, len: Math.min(buf.duration, 30), src: "upload", at: Date.now() };
        decoded.set(id, buf);
        return tx("readwrite", (st) => st.put(rec)).then(() => refreshCustom()).then(() => { emit(); return strip(rec); });
      });
    },
    fromTrack(track) {
      if (!track || !track.blob) return Promise.reject(new Error("這首歌是線上試聽，不能當鈴聲；請選匯入到裝置的歌"));
      const f = track.blob;
      if (f.size > MAX_BYTES * 2) return Promise.reject(new Error("這首歌太大了（超過 20 MB）"));
      return decode(f).then((buf) => {
        const id = "cu_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const rec = { id, name: String(track.name || "歌單裡的歌").slice(0, 24), type: f.type || "", size: f.size, blob: f, dur: buf.duration, start: Math.min(buf.duration * 0.3, Math.max(0, buf.duration - 20)), len: Math.min(buf.duration, 20), src: "track", at: Date.now() };
        decoded.set(id, buf);
        return tx("readwrite", (st) => st.put(rec)).then(() => refreshCustom()).then(() => { emit(); return strip(rec); });
      });
    },
    /** 波形（編輯鈴聲時畫在畫面上）：回傳 n 個 0～1 的峰值 */
    peaks(id, n) {
      n = Math.max(8, Math.min(240, n | 0 || 80));
      return getBuffer(id).then((buf) => {
        const d = buf.getChannelData(0), step = Math.max(1, Math.floor(d.length / n)), out = [];
        let mx = 0.0001;
        for (let i = 0; i < n; i++) { let m = 0; const a = i * step, b = Math.min(d.length, a + step); for (let j = a; j < b; j += 8) { const v = Math.abs(d[j]); if (v > m) m = v; } out.push(m); if (m > mx) mx = m; }
        return out.map((v) => v / mx);
      });
    },
    update(id, patch) {
      return tx("readonly", (st) => st.get(id)).then((rec) => {
        if (!rec) throw new Error("找不到這個鈴聲");
        if (patch.name != null) rec.name = String(patch.name).trim().slice(0, 24) || rec.name;
        if (patch.start != null) rec.start = Math.max(0, Math.min(rec.dur - 1, Number(patch.start) || 0));
        if (patch.len != null) rec.len = Math.max(2, Math.min(60, Number(patch.len) || 10));
        if (rec.start + rec.len > rec.dur) rec.len = Math.max(1, rec.dur - rec.start);
        return tx("readwrite", (st) => st.put(rec)).then(() => refreshCustom()).then(() => { emit(); return strip(rec); });
      });
    },
    remove(id) {
      decoded.delete(id);
      return tx("readwrite", (st) => st.delete(id)).then(() => refreshCustom()).then(() => {
        // 正在用這首的設定退回系統預設
        let ch = false;
        if (S.outTone === id) { S.outTone = DEF.outTone; ch = true; }
        if (S.inTone === id) { S.inTone = DEF.inTone; ch = true; }
        for (const k of Object.keys(S.chars)) for (const w of ["in", "out"]) if (S.chars[k][w] === id) { delete S.chars[k][w]; ch = true; }
        if (ch) save({});
        emit();
      });
    },
  };
  refreshCustom();
  function toneName(id) {
    const t = TONES.find((x) => x.id === id);
    if (t) return t.name;
    const c = customCache.find((x) => x.id === id);
    return c ? c.name : "經典回鈴";
  }

  /* ---------- 播放 ---------- */
  let cur = null, seq = 0;
  function startVoice(h) {
    if (h.stopped || h.live) return;
    if (!ensure()) return;
    if (!running()) {
      // 在點擊裡呼叫的話 resume 很快就會好；不在點擊裡（例如來電）就等下一次點畫面
      h.pending = true;
      try { ctx.resume().then(() => { if (h.pending && !h.stopped && running()) startVoice(h); }).catch(() => {}); } catch { /* 略過 */ }
      armUnlock();
      return;
    }
    h.pending = false; h.live = true;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(1, ctx.currentTime + (h.fadeIn || 0.06));
    g.connect(bus);
    h.g = g;
    if (SYS.has(h.tone)) {
      const fn = PAT[h.tone];
      let next = ctx.currentTime + 0.05, k = 0;
      const pump = () => {
        if (h.stopped) return;
        while (next < ctx.currentTime + 1.4) { next += fn(next, g, k++); if (h.once && k >= h.once) { h.endAt = next; break; } }
        if (h.once && k >= h.once) { h.t = setTimeout(() => h.stop(false), Math.max(0, (h.endAt - ctx.currentTime) * 1000) + 200); return; }
        h.t = setTimeout(pump, 300);
      };
      pump();
    } else {
      getBuffer(h.tone).then((buf) => {
        if (h.stopped) return;
        const rec = customCache.find((x) => x.id === h.tone) || { start: 0, len: buf.duration };
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        src.loopStart = Math.max(0, rec.start || 0); src.loopEnd = Math.min(buf.duration, (rec.start || 0) + (rec.len || buf.duration));
        // 音量對齊系統鈴聲：量循環那一段的 RMS，太大聲的音檔壓下來
        if (buf.__norm == null) {
          const d = buf.getChannelData(0), a0 = Math.floor(src.loopStart * buf.sampleRate), a1 = Math.min(d.length, Math.floor(src.loopEnd * buf.sampleRate));
          let s2 = 0, n = 0; for (let i = a0; i < a1; i += 7) { s2 += d[i] * d[i]; n++; }
          const r = Math.sqrt(s2 / Math.max(1, n)) || 0.1;
          buf.__norm = Math.max(0.08, Math.min(1, 0.045 / r));
        }
        const cg = ctx.createGain(); cg.gain.value = buf.__norm; src.connect(cg); cg.connect(g);
        src.start(ctx.currentTime + 0.02, src.loopStart);
        h.src = src;
        if (h.once) h.t = setTimeout(() => h.stop(true), Math.min(8000, (rec.len || 6) * 1000));
      }).catch(() => {
        // 自訂鈴聲讀不到（例如被刪了）：改用系統預設，不要沒聲音
        if (h.stopped) return;
        h.live = false; h.tone = h.kind === "out" ? DEF.outTone : DEF.inTone;
        try { g.disconnect(); } catch { /* 略過 */ }
        startVoice(h);
      });
    }
  }
  function vibrateLoop(h) {
    if (h.kind !== "in" || !S.vibrate || !navigator.vibrate) return;
    const buzz = () => { try { if (!navigator.userActivation || navigator.userActivation.hasBeenActive) navigator.vibrate([380, 180, 380]); } catch { /* 不支援 */ } };
    buzz();
    h.vib = setInterval(() => { if (h.stopped) { clearInterval(h.vib); return; } buzz(); }, 2600);
  }
  function makeHandle(kind, characterId, toneId, opts) {
    const h = {
      id: ++seq, kind, characterId: characterId || "", tone: toneId, once: opts.once || 0, fadeIn: opts.fadeIn, silent: !!opts.silent,
      stopped: false, live: false, pending: false, startedAt: Date.now(),
      get playing() { return !h.stopped && h.live; },
      stop(fade) {
        if (h.stopped) return;
        h.stopped = true;
        clearTimeout(h.t); clearInterval(h.vib);
        try { if (h.kind === "in" && navigator.vibrate) navigator.vibrate(0); } catch { /* 略過 */ }
        if (h.g && ctx) {
          const now = ctx.currentTime, f = fade === false ? 0.03 : 0.45;
          try { h.g.gain.cancelScheduledValues(now); h.g.gain.setValueAtTime(Math.max(0.0001, h.g.gain.value), now); h.g.gain.exponentialRampToValueAtTime(0.0001, now + f); } catch { /* 略過 */ }
          const g = h.g, src = h.src;
          setTimeout(() => { try { if (src) src.stop(); } catch { /* 略過 */ } try { g.disconnect(); } catch { /* 略過 */ } }, f * 1000 + 120);
        }
        if (cur === h) cur = null;
        emitState();
      },
    };
    return h;
  }
  const stateListeners = new Set();
  function emitState() { for (const fn of stateListeners) { try { fn(state()); } catch { /* 略過 */ } } }
  function state() { return { playing: !!(cur && cur.playing), pending: !!(cur && cur.pending), kind: cur ? cur.kind : "", tone: cur ? cur.tone : "", characterId: cur ? cur.characterId : "", ctx: ctx ? ctx.state : "none" }; }

  let nativeAdapter = null, hushUntil = 0;
  /** 接聽的那一下：幾秒內不要再響來電（舊 App 的通話畫面打開時還在「響鈴中」，不要重新響起來） */
  function hush(ms) { hushUntil = Date.now() + (ms || 4000); if (cur && cur.kind === "in") cur.stop(false); }
  /** 開始響鈴。kind：'out'＝撥出時的回鈴、'in'＝來電。opts：{ bypassDnd（叫醒電話）, tone（指定鈴聲）} */
  function play(kind, characterId, opts) {
    opts = opts || {};
    kind = kind === "out" ? "out" : "in";
    const toneId = opts.tone || toneFor(kind, characterId);
    if (cur && !cur.stopped && cur.kind === kind && cur.characterId === (characterId || "") && !cur.preview) return cur;   // 同一通電話：沿用正在響的
    if (cur) cur.stop(false);
    if (nativeAdapter && typeof nativeAdapter.play === "function") {
      let nh = null;
      try { nh = nativeAdapter.play(kind, characterId || "", toneId, opts); } catch { nh = null; }
      if (nh && typeof nh.stop === "function") {
        const h = makeHandle(kind, characterId, toneId, {});
        h.live = true; h.native = nh;
        const st = h.stop;
        h.stop = (f) => { try { nh.stop(f); } catch { /* 略過 */ } st(f); };
        cur = h; emitState();
        return h;
      }
    }
    if (kind === "in" && Date.now() < hushUntil) { const q = makeHandle(kind, characterId, toneId, { silent: true }); q.stopped = false; return q; }
    const off = kind === "out" ? !S.outOn : (!S.inOn || (S.dndSilent && !opts.bypassDnd && inDnd()));
    const h = makeHandle(kind, characterId, toneId, { silent: off });
    cur = h;
    if (kind === "in" && !(S.dndSilent && !opts.bypassDnd && inDnd())) vibrateLoop(h);
    if (!off) startVoice(h);
    emitState();
    return h;
  }
  /** 試聽：響一到兩圈就停（自訂鈴聲最多 8 秒）；再按一次同一個會停 */
  function preview(toneId) {
    unlock();
    if (cur && cur.preview && cur.tone === toneId && !cur.stopped) { cur.stop(true); return null; }
    if (cur) cur.stop(false);
    const h = makeHandle("preview", "", toneId, { once: SYS.has(toneId) ? (toneId === "classic" || toneId === "heartbeat" || toneId === "pulse" ? 2 : 1) : 1 });
    h.preview = true;
    cur = h;
    startVoice(h);
    emitState();
    return h;
  }
  function stop(fade) { if (cur) cur.stop(fade); }

  /* 還沒解鎖音訊時：在外殼與每個畫面（同源 iframe）聽第一次點擊，點到就補響 */
  let armed = false;
  function armUnlock() {
    if (armed) return;
    armed = true;
    const docs = [document];
    try { document.querySelectorAll("iframe").forEach((f) => { try { if (f.contentDocument) docs.push(f.contentDocument); } catch { /* 跨網域略過 */ } }); } catch { /* 略過 */ }
    const fire = () => {
      unlock();
      setTimeout(() => {
        if (!running()) return;
        armed = false;
        docs.forEach((d) => { try { ["pointerdown", "touchend", "keydown"].forEach((t) => d.removeEventListener(t, fire, true)); } catch { /* 略過 */ } });
        if (cur && cur.pending && !cur.stopped) startVoice(cur);
      }, 60);
    };
    docs.forEach((d) => { try { ["pointerdown", "touchend", "keydown"].forEach((t) => d.addEventListener(t, fire, true)); } catch { /* 略過 */ } });
  }

  /** 自我檢查用：把一種系統鈴聲離線算一圈，回傳 { rms, peak, centroid（頻譜重心 Hz）}，不會發出聲音 */
  function measure(id, secs) {
    const fn = PAT[id];
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!fn || !OAC) return Promise.resolve(null);
    const sr = 22050, len = Math.round(sr * (secs || 3));
    const off = new OAC(1, len, sr);
    const keep = { ctx, bus, verbIn, noiseBuf };
    try {
      ctx = off; noiseBuf = null;
      bus = off.createGain(); bus.gain.value = 0.62 * 0.7;
      const cp = off.createDynamicsCompressor(); cp.threshold.value = -16; cp.knee.value = 10; cp.ratio.value = 5;
      bus.connect(cp); cp.connect(off.destination);
      verbIn = null;
      let t = 0.02, k = 0;
      while (t < len / sr) t += fn(t, bus, k++);
    } finally { ctx = keep.ctx; bus = keep.bus; verbIn = keep.verbIn; noiseBuf = keep.noiseBuf; }
    return off.startRendering().then((buf) => {
      const d = buf.getChannelData(0);
      let s2 = 0, pk = 0, zc = 0;
      for (let i = 0; i < d.length; i++) { s2 += d[i] * d[i]; pk = Math.max(pk, Math.abs(d[i])); if (i && (d[i] >= 0) !== (d[i - 1] >= 0)) zc++; }
      return { rms: Math.sqrt(s2 / d.length), peak: pk, zcr: Math.round(zc / 2 / (d.length / sr)) };
    });
  }
  /** 測試與音量條用：目前輸出的 RMS（0～1） */
  function level() {
    if (!an || !running()) return 0;
    an.getFloatTimeDomainData(abuf);
    let s = 0; for (let i = 0; i < abuf.length; i++) s += abuf[i] * abuf[i];
    return Math.sqrt(s / abuf.length);
  }

  window.YWRing = Object.freeze({
    get tones() { return TONES.map((t) => Object.assign({}, t)); },
    toneName, toneFor, settings, save, setChar, play, preview, stop, hush, unlock, level, measure, state, inDnd, custom,
    onState(fn) { stateListeners.add(fn); return () => stateListeners.delete(fn); },
    /** 原生 App 的鈴聲出口（見檔頭）；傳 null 取消 */
    useAdapter(a) { nativeAdapter = a && typeof a === "object" ? a : null; },
    get native() { try { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); } catch { return false; } },
    MAX_BYTES,
  });
})();
