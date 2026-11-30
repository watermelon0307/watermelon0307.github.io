/* 餘溫 DEBATE CLUB · 辯論社（核心）
   工具、儲存（localStorage warmth.debate.*）、AI 呼叫（/api/ai/design）、角色（/api/characters）、
   聲音（Web Audio 合成的鋼琴＋弦樂氛圍配樂、柔和鐘聲、朗讀 /api/tts → speechSynthesis）。
   畫面在 debate.js、議事流程在 debate-room.js、示範腳本在 debate-demo.js。 */
(function () {
  'use strict';
  const DC = (window.DC = window.DC || {});
  const W = window.WOS || null;
  DC.W = W;
  DC.live = !!(W && W.live);

  // ---------- 小工具 ----------
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad = (n, w) => String(n).padStart(w || 2, '0');
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); };
  const uid = (p) => (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function dateStr(ts, withTime) {
    const d = new Date(ts || Date.now());
    const s = d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
    return withTime ? s + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : s;
  }
  const WEEK = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  // 句子切分（中文標點；保留結尾的引號）
  function sentences(text) {
    const t = String(text || '').replace(/\s*\n+\s*/g, '\n').trim();
    if (!t) return [];
    const out = t.match(/[^。！？!?；;\n]+[。！？!?；;]*[」』”）)]*|\n/g) || [t];
    return out.map((x) => x.trim()).filter(Boolean);
  }
  Object.assign(DC, { $, $$, esc, clamp, pad, mmss, uid, sleep, clone, dateStr, WEEK, sentences });

  let toastT = 0;
  DC.toast = function (msg) {
    const el = $('#dc-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('on'), 2800);
  };

  // ---------- 儲存 ----------
  const KEY = {
    cur: 'warmth.debate.current.v1', idx: 'warmth.debate.archive.v1', vol: 'warmth.debate.vol.', favs: 'warmth.debate.favs.v1',
    custom: 'warmth.debate.custom.v1', saved: 'warmth.debate.saved.v1', prefs: 'warmth.debate.prefs.v1', seq: 'warmth.debate.seq', ui: 'warmth.debate.ui.v1',
  };
  function read(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function write(k, v) {
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (e) { DC.toast('裝置的儲存空間滿了，這次的變更沒有存起來'); return false; }
  }
  DC.store = {
    KEY, read, write,
    favs: () => read(KEY.favs, []),
    isFav: (id) => read(KEY.favs, []).indexOf(id) >= 0,
    toggleFav(id) { const f = read(KEY.favs, []); const i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else f.unshift(id); write(KEY.favs, f); return i < 0; },
    custom: () => read(KEY.custom, []),
    saveCustom(list) { return write(KEY.custom, list); },
    saved: () => read(KEY.saved, []),
    addSaved(item) { const a = read(KEY.saved, []); a.unshift(item); write(KEY.saved, a.slice(0, 300)); },
    delSaved(id) { write(KEY.saved, read(KEY.saved, []).filter((x) => x.id !== id)); },
    nextNo() { const n = (read(KEY.seq, 0) | 0) + 1; write(KEY.seq, n); return n; },
    peekNo() { return (read(KEY.seq, 0) | 0) + 1; },
    index: () => read(KEY.idx, []),
    volume: (id) => read(KEY.vol + id, null),
    saveVolume(s) {
      const sum = {
        id: s.id, no: s.no, title: s.motion.title, motionId: s.motion.id, category: s.motion.category, catZh: s.motion.catZh,
        at: s.createdAt, done: Date.now(), winner: s.verdict ? s.verdict.winner : null, format: s.format, demo: !!s.demo,
        cast: ['aff1', 'aff2', 'aff3', 'neg1', 'neg2', 'neg3'].map((k) => s.seats[k]).filter(Boolean).map((id) => (s.cast[id] || {}).name).filter(Boolean),
        elapsed: s.elapsed || 0, chars: (s.entries || []).reduce((a, e) => a + (e.text || '').length, 0),
      };
      if (!write(KEY.vol + s.id, s)) return false;
      const idx = read(KEY.idx, []).filter((x) => x.id !== s.id);
      idx.unshift(sum);
      return write(KEY.idx, idx);
    },
    delVolume(id) { try { localStorage.removeItem(KEY.vol + id); } catch (e) { /* 略過 */ } write(KEY.idx, read(KEY.idx, []).filter((x) => x.id !== id)); },
  };

  // ---------- 偏好 ----------
  const PREF_DEF = { music: true, vol: 0.42, track: 'auto', chime: true, tts: false, subs: true, motion: 'auto', textOnly: false, mute: false };
  DC.prefs = Object.assign({}, PREF_DEF, read(KEY.prefs, {}) || {});
  DC.setPref = function (k, v) { DC.prefs[k] = v; write(KEY.prefs, DC.prefs); DC.applyPrefs(); };
  const SYS_REDUCE = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { return null; } })();
  DC.reduced = () => DC.prefs.textOnly || DC.prefs.motion === 'reduce' || (DC.prefs.motion === 'auto' && !!(SYS_REDUCE && SYS_REDUCE.matches));
  DC.applyPrefs = function () {
    const r = $('#dc');
    if (r) {
      r.classList.toggle('dc-reduce', DC.reduced());
      r.classList.toggle('dc-text', !!DC.prefs.textOnly);
      r.classList.toggle('dc-nosubs', !DC.prefs.subs);
    }
    Snd.apply();
  };
  if (SYS_REDUCE && SYS_REDUCE.addEventListener) SYS_REDUCE.addEventListener('change', () => DC.applyPrefs());

  // ---------- 辯題 ----------
  const TP = () => window.DebateTopics || { categories: [], all: () => [], byCategory: () => [], get: () => null, daily: () => null, search: () => [] };
  function sidesOf(t) {
    const strip = (s) => String(s || '').replace(/^(正方|反方)\s*·\s*/, '').trim();
    const a = strip(t.affirmative && t.affirmative.label), n = strip(t.negative && t.negative.label);
    const split = !(a === '支持' && n === '反對') && !!a && !!n;
    const q = String(t.title || '').replace(/[？?]\s*$/, '');
    let aShort = split ? a : '支持', nShort = split ? n : '反對';
    if (split) {
      const k = n.slice(0, 2), i = a.lastIndexOf(k);
      if (k.length === 2 && i > 0) aShort = a.slice(i);
    }
    const cut = (s) => (s.length > 16 ? s.slice(0, 15) + '…' : s);
    return { aff: split ? a : '支持「' + q + '」', neg: split ? n : '反對「' + q + '」', affShort: cut(aShort), negShort: cut(nShort), split };
  }
  // 統一成畫面用的辯題物件
  function norm(t) {
    if (!t) return null;
    const cats = TP().categories || [];
    const c = cats.filter((x) => x.id === t.category)[0] || null;
    const sd = t.custom ? { aff: t.aff, neg: t.neg, affShort: t.affShort || t.aff, negShort: t.negShort || t.neg, split: true } : sidesOf(t);
    return {
      id: t.id, no: t.no || 0, title: t.title, category: t.category || 'custom', catZh: c ? c.zh : '自訂辯題', catEn: c ? c.en : 'CUSTOM MOTION', catNo: c ? c.no : '··',
      difficulty: t.difficulty || (c ? c.diff : 2), players: t.recommendedPlayers || (c ? c.players : [2, 4]), mins: t.estimatedMinutes || (c ? c.mins : 15),
      aff: sd.aff, neg: sd.neg, affShort: sd.affShort, negShort: sd.negShort, split: sd.split,
      custom: !!t.custom, scenario: t.scenario || '', roles: t.roles || [],
    };
  }
  DC.topics = {
    api: TP,
    cats: () => TP().categories || [],
    raw: (id) => TP().get(id) || DC.store.custom().filter((x) => x.id === id)[0] || null,
    get: (id) => norm(TP().get(id) || DC.store.custom().filter((x) => x.id === id)[0] || null),
    norm,
    byCat: (id) => (TP().byCategory(id) || []).map(norm),
    daily: (d) => norm(TP().daily(d)),
    search(q) {
      q = String(q || '').trim();
      if (!q) return [];
      const base = (TP().search(q) || []).map(norm);
      const cu = DC.store.custom().filter((x) => x.title.indexOf(q) >= 0).map(norm);
      return cu.concat(base);
    },
    count: () => (TP().all() || []).length,
    random(cats) { const pool = (TP().all() || []).filter((t) => !cats || cats.indexOf(t.category) >= 0); return norm(pool[Math.floor(Math.random() * pool.length)]); },
  };
  DC.diffDots = (n) => '<span class="dc-dots" aria-label="難度 ' + n + ' / 5">' + [1, 2, 3, 4, 5].map((i) => '<i' + (i <= n ? ' class="on"' : '') + '></i>').join('') + '</span>';

  // ---------- 角色 ----------
  const FALLBACK = [
    ['official_shenyan', '沈硯', 'shenyan', '建築師', '外冷內熱，話少、做事精準。', '句子很短，常用句號。', ['嗯。', '隨你。']],
    ['official_jiangyubai', '江逾白', 'jiangyubai', '大學生、樂團主唱', '陽光、直球的小狗系。', '愛用「！！」。', ['等等等等', '我跟你說！']],
    ['official_guwenzhou', '顧聞舟', 'guwenzhou', '急診科主治醫師', '溫柔、沉穩，說話慢條斯理。', '語氣溫和，句子完整。', ['慢慢來', '我在']],
    ['official_jiangyu', '江嶼', 'jiangyu', '廣告公司創意總監', '毒舌、機智、反應快，辯論很強。', '生活化的短句，冷幽默。', ['哈？', '嘖……行吧']],
    ['official_gen', '玄', 'gen', '白雪神社的守護神', '清冷、威嚴、淡然。', '帶淡淡古風，語速慢。', ['嗯……原來如此。', '哦？']],
    ['official_zero', '零號', 'zero', '仿生人・維修助理', '禮貌、冷靜、精準，對人類情感充滿好奇。', '禮貌、完整、精準。', ['原來如此……', '唔……']],
  ].map((r) => ({ id: r[0], name: r[1], avatar: '/avatars/' + r[2] + '.svg', data: { occupation: r[3], persona: r[4], speech: { notes: r[5], catchphrases: r[6] }, voice: {} } }));
  function snap(c) {
    const d = c.data || {}, sp = d.speech || {};
    return {
      id: c.id, name: String(c.name || '角色').slice(0, 16), avatar: typeof c.avatar === 'string' ? c.avatar : '', isChar: true,
      occupation: String(d.occupation || '').slice(0, 60), persona: String(d.persona || '').slice(0, 260), notes: String(sp.notes || '').slice(0, 200),
      catch: (Array.isArray(sp.catchphrases) ? sp.catchphrases : []).slice(0, 4).map(String), voice: d.voice || {}, tagline: String(d.tagline || '').slice(0, 60), gender: d.gender || '',
    };
  }
  DC.CLERK = { id: 'clerk', name: '書記官', avatar: '', isChar: false, sys: true, occupation: '議事廳的系統主持', persona: '中立、簡潔、守時。', notes: '', catch: [], voice: {} };
  DC.USER = { id: 'user', name: '你', avatar: '', isChar: false, user: true, occupation: '', persona: '', notes: '', catch: [], voice: {} };
  DC.cast = { list: [], byId: {}, fallback: false };
  DC.loadCast = async function () {
    let arr = null;
    if (DC.live) { try { arr = await W.api('/api/characters'); } catch (e) { arr = null; } }
    if (!Array.isArray(arr) || !arr.filter((c) => c && c.id).length) { arr = FALLBACK; DC.cast.fallback = true; }
    DC.cast.list = arr.filter((c) => c && c.id && c.name).map(snap);
    DC.cast.byId = {};
    DC.cast.list.forEach((c) => { DC.cast.byId[c.id] = c; });
    return DC.cast.list;
  };
  DC.person = (id) => (id === 'clerk' ? DC.CLERK : id === 'user' ? DC.USER : DC.cast.byId[id] || null);
  DC.face = function (p, size, extra) {
    const s = size || 44, nm = (p && p.name) || '?';
    const img = p && p.avatar ? '<img src="' + esc(p.avatar) + '" alt="" draggable="false" onerror="this.remove()">' : '';
    const cls = 'dc-face' + (p && p.sys ? ' sys' : '') + (p && p.user ? ' me' : '') + (extra ? ' ' + extra : '');
    return '<span class="' + cls + '" style="--fs:' + s + 'px" aria-hidden="true"><i>' + esc(p && p.sys ? '書' : nm.slice(0, 1)) + '</i>' + img + '</span>';
  };

  // ---------- AI ----------
  const AI = (DC.ai = { mode: 'unknown', offline: false, model: '', provider: '' });
  AI.detect = async function () {
    if (!DC.live) { AI.mode = 'demo'; AI.offline = true; return AI.mode; }
    try {
      const r = await W.api('/api/providers');
      const a = r && r.active;
      AI.provider = (a && a.provider) || '';
      AI.model = (a && a.model) || '';
      AI.mode = a && a.provider && a.provider !== 'mock' ? 'ai' : 'demo';
      AI.offline = false;
    } catch (e) { AI.mode = 'demo'; AI.offline = true; }
    return AI.mode;
  };
  AI.call = function (system, prompt, maxTokens) {
    if (!DC.live) return Promise.reject(new Error('沒有連上 WARMTH（請從 App 裡打開）'));
    const body = { system: String(system || '').slice(0, 8000), prompt: String(prompt || '').slice(0, 4000), maxTokens: clamp(Math.round(maxTokens || 900), 200, 2000) };
    let timer = 0;
    const to = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('等太久了（超過 90 秒）')), 90000); });
    return Promise.race([W.api('/api/ai/design', { body }), to]).then((r) => {
      clearTimeout(timer);
      const t = r && typeof r.text === 'string' ? r.text.trim() : '';
      if (!t) throw new Error('AI 沒有回覆內容');
      return t;
    }, (e) => { clearTimeout(timer); throw e; });
  };
  AI.json = function (text) {
    if (!text) return null;
    let s = String(text).replace(/^﻿/, '').trim();
    const f = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (f) s = f[1].trim();
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    s = s.slice(a, b + 1);
    try { return JSON.parse(s); } catch (e) { /* 再試一次 */ }
    try { return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')); } catch (e) { return null; }
  };

  // ---------- 聲音：Web Audio 合成配樂 ----------
  const TRACKS = [
    { id: 'art', name: 'The Art of Thought', zh: '思想的技藝', root: 62, sc: 'maj', bpm: 62, prog: [0, 5, 3, 4], feel: 'arp', pad: 0.5 },
    { id: 'opening', name: 'Opening Statement', zh: '開場陳詞', root: 60, sc: 'maj', bpm: 70, prog: [0, 3, 5, 4], feel: 'chords', pad: 0.55 },
    { id: 'library', name: 'Quiet Library', zh: '安靜的圖書館', root: 65, sc: 'maj', bpm: 56, prog: [0, 2, 3, 4], feel: 'sparse', pad: 0.45 },
    { id: 'ink', name: 'Paper & Ink', zh: '紙與墨', root: 64, sc: 'dor', bpm: 66, prog: [0, 3, 0, 4], feel: 'arp', pad: 0.4 },
    { id: 'cross', name: 'Cross Examination', zh: '交叉質詢', root: 57, sc: 'min', bpm: 72, prog: [0, 5, 2, 6], feel: 'pulse', pad: 0.5 },
    { id: 'burden', name: 'The Burden of Proof', zh: '舉證之責', root: 59, sc: 'min', bpm: 60, prog: [0, 3, 6, 4], feel: 'chords', pad: 0.6 },
    { id: 'counter', name: 'Counterpoint', zh: '對位', root: 62, sc: 'dor', bpm: 76, prog: [0, 4, 3, 6], feel: 'pulse', pad: 0.4 },
    { id: 'deliberation', name: 'Deliberation', zh: '合議', root: 55, sc: 'min', bpm: 54, prog: [0, 5, 3, 4], feel: 'sparse', pad: 0.65 },
    { id: 'closing', name: 'Closing Argument', zh: '結辯', root: 60, sc: 'maj', bpm: 64, prog: [5, 3, 0, 4], feel: 'chords', pad: 0.6 },
    { id: 'verdict', name: 'The Verdict', zh: '裁決', root: 58, sc: 'maj', bpm: 58, prog: [0, 4, 5, 3], feel: 'chords', pad: 0.7 },
    { id: 'after', name: 'After the Bell', zh: '鐘聲之後', root: 67, sc: 'maj', bpm: 60, prog: [0, 3, 1, 4], feel: 'arp', pad: 0.45 },
    { id: 'midnight', name: 'Midnight Philosophy', zh: '深夜哲學', root: 56, sc: 'min', bpm: 52, prog: [0, 5, 3, 6], feel: 'sparse', pad: 0.55 },
  ];
  const SCALES = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10] };
  const SCENE = { lobby: 'art', library: 'library', create: 'opening', prep: 'ink', open: 'opening', speech: 'burden', cx: 'cross', free: 'counter', close: 'closing', judge: 'deliberation', verdict: 'verdict', archives: 'after', profile: 'midnight' };
  const Snd = (DC.snd = { TRACKS, cur: null, scene: 'lobby' });
  let ctx = null, master = null, musicGain = null, sfxGain = null, verbIn = null, schedT = 0, nextBar = 0, bar = 0, track = null, playing = false, duck = 1, seed = 7, hidden = false;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { ctx = null; return null; }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    master = ctx.createGain(); master.gain.value = 1;
    musicGain = ctx.createGain(); musicGain.gain.value = 0;
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.9;
    // 小型殘響（生成的脈衝響應）
    const len = Math.floor(ctx.sampleRate * 2.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    verbIn = ctx.createGain(); verbIn.connect(conv); conv.connect(wet); wet.connect(master);
    musicGain.connect(master); sfxGain.connect(master); master.connect(comp); comp.connect(ctx.destination);
    return ctx;
  }
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function piano(t, m, vel, dur, out) {
    const f = hz(m), o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain(), lp = ctx.createBiquadFilter();
    o1.type = 'triangle'; o2.type = 'sine'; o1.frequency.value = f; o2.frequency.value = f * 2.001;
    g2.gain.value = 0.22;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(4200, f * 5), t); lp.frequency.exponentialRampToValueAtTime(Math.max(380, f * 1.4), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vel, t + 0.014); g.gain.exponentialRampToValueAtTime(vel * 0.32, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(out || musicGain); g.connect(verbIn);
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function strings(t, m, vel, dur) {
    const f = hz(m), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.6;
    [-7, 6].forEach((cents) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = cents;
      o.connect(lp); o.start(t); o.stop(t + dur + 1.8);
    });
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + Math.min(1.4, dur * 0.4)); g.gain.setValueAtTime(vel, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.6);
    lp.connect(g); g.connect(musicGain); g.connect(verbIn);
  }
  function chordNotes(tr, deg, base) {
    const sc = SCALES[tr.sc] || SCALES.maj, out = [];
    for (let k = 0; k < 4; k++) { const d = deg + k * 2; out.push(base + sc[d % 7] + 12 * Math.floor(d / 7)); }
    return out;
  }
  function scheduleBar(t0, n) {
    const tr = track, spb = 60 / tr.bpm, deg = tr.prog[n % tr.prog.length];
    const low = chordNotes(tr, deg, tr.root - 12), mid = chordNotes(tr, deg, tr.root);
    strings(t0, low[0] - 12, 0.035 * tr.pad, spb * 4);
    strings(t0, low[1], 0.026 * tr.pad, spb * 4);
    strings(t0, low[2], 0.024 * tr.pad, spb * 4);
    const v = 0.1;
    if (tr.feel === 'arp') {
      [0, 1, 2, 1.5, 3].forEach((b, i) => { if (i === 3 && rnd() < 0.5) return; piano(t0 + b * spb, mid[[0, 1, 2, 3, 2][i]], v * (i ? 0.7 : 1), spb * 2.6); });
    } else if (tr.feel === 'chords') {
      [0, 1, 2].forEach((i) => piano(t0 + i * 0.02, mid[i], v * 0.7, spb * 3.6));
      if (rnd() < 0.7) piano(t0 + spb * 2, mid[3] + 12, v * 0.55, spb * 2.4);
    } else if (tr.feel === 'pulse') {
      [0, 1, 2, 3].forEach((b) => piano(t0 + b * spb, low[b % 2 ? 2 : 0] + 12, v * (b ? 0.45 : 0.7), spb * 1.4));
      if (rnd() < 0.6) piano(t0 + spb * 2.5, mid[2] + 12, v * 0.5, spb * 2);
    } else {
      piano(t0, mid[0], v * 0.8, spb * 4);
      if (rnd() < 0.75) piano(t0 + spb * 2, mid[Math.floor(rnd() * 3) + 1] + 12, v * 0.5, spb * 3);
    }
  }
  function tick() {
    if (!playing || !ctx || !track) return;
    const len = (60 / track.bpm) * 4;
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.08;
    while (nextBar < ctx.currentTime + 1.4) { scheduleBar(nextBar, bar++); nextBar += len; }
  }
  function want() { return !!(DC.prefs.music && !DC.prefs.mute && !hidden); }
  function level() { return want() ? DC.prefs.vol * 0.9 * duck : 0; }
  function ramp(g, v, s) { if (!g || !ctx) return; const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t); g.gain.linearRampToValueAtTime(Math.max(0.0001, v), t + s); }
  function pickTrack() {
    const id = DC.prefs.track !== 'auto' && TRACKS.some((x) => x.id === DC.prefs.track) ? DC.prefs.track : (SCENE[Snd.scene] || 'art');
    return TRACKS.filter((x) => x.id === id)[0] || TRACKS[0];
  }
  Snd.apply = function () {
    if (!ctx) return;
    const next = pickTrack();
    if (want()) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (!playing) { playing = true; track = next; nextBar = ctx.currentTime + 0.1; bar = 0; schedT = setInterval(tick, 260); tick(); }
      else if (track !== next) { const old = track; ramp(musicGain, 0.0001, 0.9); setTimeout(() => { if (track === old) { track = next; bar = 0; } ramp(musicGain, level(), 1.4); }, 950); return; }
      ramp(musicGain, level(), 0.6);
    } else {
      ramp(musicGain, 0.0001, 0.6);
      if (playing) { playing = false; clearInterval(schedT); schedT = 0; }
    }
    Snd.cur = next;
    try { document.dispatchEvent(new CustomEvent('dc:sound')); } catch (e) { /* 略過 */ }
  };
  Snd.setScene = function (sc) { if (Snd.scene === sc) return; Snd.scene = sc; Snd.cur = pickTrack(); Snd.apply(); };
  Snd.now = () => pickTrack();
  Snd.duck = function (v) { duck = clamp(v, 0.05, 1); if (ctx && playing) ramp(musicGain, level(), 0.5); };
  Snd.unlock = function () { if (!ensure()) return; if (ctx.state === 'suspended') ctx.resume().catch(() => {}); Snd.apply(); };
  Snd.ready = () => !!ctx;
  // 柔和鐘聲（不是警報）
  Snd.chime = function (n) {
    if (!DC.prefs.chime || DC.prefs.mute || !ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const base = 880;
    for (let k = 0; k < (n || 1); k++) {
      const t = ctx.currentTime + 0.05 + k * 0.62;
      [[1, 0.11, 2.6], [2.0, 0.035, 1.6], [2.76, 0.03, 1.2], [4.07, 0.012, 0.8]].forEach((p) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = base * p[0] * (k ? 0.75 : 1);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p[1], t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
        o.connect(g); g.connect(sfxGain); g.connect(verbIn); o.start(t); o.stop(t + p[2] + 0.05);
      });
    }
  };
  Snd.tick = function () {   // 很輕的翻頁聲（按鈕回饋）
    if (DC.prefs.mute || !ctx || !DC.prefs.chime) return;
    const t = ctx.currentTime, len = Math.floor(ctx.sampleRate * 0.06), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = 2400; g.gain.value = 0.05;
    s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t);
  };
  // 外殼的 App 配樂：在辯論社裡讓開（辯論社自己有配樂）；畫面收起來就還給它
  function ost(on) { try { const O = window.top && window.top.WarmthOST; if (O && O.duck) O.duck('debate', !!on, 0); } catch (e) { /* 略過 */ } }
  DC.setHidden = function (h) {
    hidden = !!h;
    ost(!hidden);
    if (hidden) { TTS.stop(); }
    Snd.apply();
  };
  document.addEventListener('wos:hidden', () => DC.setHidden(true));
  document.addEventListener('wos:shown', () => DC.setHidden(false));
  document.addEventListener('visibilitychange', () => DC.setHidden(document.hidden));
  window.addEventListener('pagehide', () => { ost(false); });
  ost(true);

  // ---------- 朗讀 ----------
  const TTS = (DC.tts = { busy: false });
  let ttsTok = null, ttsAudio = null;
  TTS.stop = function () {
    if (ttsTok) ttsTok.stopped = true;
    ttsTok = null;
    try { if (ttsAudio) { ttsAudio.pause(); ttsAudio.src = ''; } } catch (e) { /* 略過 */ }
    ttsAudio = null;
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    TTS.busy = false;
  };
  function synth(text, voice, tok) {
    return new Promise((resolve) => {
      const S = window.speechSynthesis;
      const est = Math.min(45000, 1500 + (text.length / 4.2) * 1000 / ((voice && voice.rate) || 1));
      if (!S || typeof SpeechSynthesisUtterance === 'undefined') { setTimeout(resolve, est); return; }
      let done = false;
      const fin = () => { if (done) return; done = true; clearTimeout(guard); resolve(); };
      const guard = setTimeout(fin, est + 4000);
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = (voice && voice.language) || 'zh-TW';
        u.rate = clamp(Number(voice && voice.rate) || 1, 0.6, 1.6);
        u.pitch = clamp(Number(voice && voice.pitch) || 1, 0.5, 1.8);
        const vs = S.getVoices ? S.getVoices() : [];
        const pick = (voice && voice.browserVoice && vs.filter((v) => v.name === voice.browserVoice)[0]) || vs.filter((v) => /^zh(-|_)(TW|HK|Hant)/i.test(v.lang))[0] || vs.filter((v) => /^zh/i.test(v.lang))[0];
        if (pick) u.voice = pick;
        u.onend = fin; u.onerror = fin;
        if (tok.stopped) { fin(); return; }
        S.speak(u);
      } catch (e) { fin(); }
    });
  }
  // 唸一段：角色有雲端聲音就用 /api/tts（200＝音檔），204 或失敗改用瀏覽器朗讀
  TTS.say = async function (text, person) {
    TTS.stop();
    const tok = { stopped: false };
    ttsTok = tok;
    TTS.busy = true;
    text = String(text || '').slice(0, 600);
    try {
      if (person && person.isChar && DC.live && W.host && W.host.fetch && !DC.prefs.mute) {
        let res = null;
        try { res = await W.host.fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, characterId: person.id }) }); } catch (e) { res = null; }
        if (tok.stopped) return;
        if (res && res.status === 200) {
          const blob = await res.blob();
          if (tok.stopped) return;
          const url = URL.createObjectURL(blob), a = new Audio(url);
          ttsAudio = a;
          await new Promise((r) => { a.onended = r; a.onerror = r; a.play().catch(r); setTimeout(r, 60000); });
          URL.revokeObjectURL(url);
          return;
        }
      }
      if (tok.stopped || DC.prefs.mute) return;
      await synth(text, person && person.voice, tok);
    } finally { if (ttsTok === tok) { TTS.busy = false; ttsTok = null; } }
  };

  // 第一下點擊：解開聲音
  document.addEventListener('pointerdown', () => { if (!ctx || ctx.state === 'suspended') Snd.unlock(); }, { capture: true });
})();
