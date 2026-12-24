// 語音訊息：在原地播、看得到長短和大小聲、可以變成文字。錄音的畫面在 mic.mjs。
// 轉文字先用外殼已經接好的那一套（yw-stt.js，使用者自己在設定裡連的辨識服務）；沒有的話，看這個瀏覽器能不能在裝置上辨識，聲音不會出去。
// 兩個都沒有，「轉文字」就不出現。轉出來的字只留在這台裝置；錄的人自己附的字幕是訊息的內文，大家都看得到。
import { h, icon, copy, paint, time } from '../../social/kit.mjs';
import { uid } from '../../social/net.mjs';
import { vault, save } from '../../social/media.mjs';

const LV = '0123456789abcdefghijklmnopqrstuvwxyz', NOTE = '語音訊息', KEEP = 12;
const HUSH = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';   // 沒有聲音的一小段：配樂認得它，不會因此變小聲
export const stt = () => { try { return window.top.YWSTT || null; } catch { return null; } };
export const isVoice = (m) => m.kind === 'asset' && /^audio\//.test(m.meta?.mime || '');
/** 這段語音現在看得到的字：錄的人附的字幕，或我在這台裝置轉的（正打開著） */
export const words = (C, m) => { const c = C.riVo?.cap.get(m.id); return m.body || (c?.on ? c.t : ''); };

// ---------- 波形：四十個字，一個字是一小段的大小聲 ----------
/** 剛好 n 條：多的取那一段最大聲的，少的照比例補 */
function fit(list, n) {
  const len = list.length; if (!len) return Array(n).fill(0);
  return Array.from({ length: n }, (_, i) => { if (len >= n) { const a = Math.floor(i * len / n); return Math.max(...list.slice(a, Math.max(a + 1, Math.floor((i + 1) * len / n)))); } const x = i * (len - 1) / Math.max(1, n - 1), a = Math.floor(x); return list[a] + ((list[a + 1] ?? list[a]) - list[a]) * (x - a); });
}
/** 錄到的音量 → 字串。小聲講的也撐開來看得清楚；整段沒聲音就是平的 */
export const pack = (list) => { const top = Math.max(.12, ...list); return fit(list, 40).map((v) => LV[Math.round(Math.min(1, v / top) ** .8 * 35)]).join(''); };
const unpack = (s) => (typeof s === 'string' && /^[0-9a-z]{8,64}$/.test(s) ? [...s].map((c) => LV.indexOf(c) / 35) : null);
export const bars = (list, n) => h('span.ri-wv', { style: { '--n': n }, 'aria-hidden': 'true' }, fit(list || [], n).map((v, i) => h('i', { style: { '--k': i, '--v': v.toFixed(2) } })));

// ---------- 聲音檔：點了才拿，拿過的留十二段 ----------
const files = new Map(), known = new Map();   // 鍵 → { url, blob, name }；鍵 → { secs, wave }（舊的訊息沒帶，打開之後才知道）
const keyOf = (m) => (m.cid && files.has('c' + m.cid) ? 'c' + m.cid : m.id ? 'm' + m.id : 'c' + m.cid);
function put(k, p) {
  files.delete(k); files.set(k, p); p.catch(() => files.delete(k));
  for (const [old, x] of files) { if (files.size <= KEEP) break; if (old === deck.k || old === k) continue; files.delete(old); x.then((f) => URL.revokeObjectURL(f.url), () => {}); }
  return p;
}
/** 自己剛錄的先放著，送出之後不用再下載一次 */
export const hold = (cid, blob) => put('c' + cid, Promise.resolve({ url: URL.createObjectURL(blob), blob, name: NOTE }));
const bin = (b64, type) => new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type });
const file = (X, m, k) => put(k, files.get(k) || (m.meta.data ? (async () => { const blob = bin(m.meta.data, m.meta.mime); return { url: URL.createObjectURL(blob), blob, name: m.meta.name }; })()
  : X.media.asset(m.id).then(async (a) => ({ url: a.url, name: a.name, blob: await (await fetch(a.url)).blob() }))));
const facts = (m, k) => ({ secs: Number(m.meta?.secs) || known.get(k)?.secs || 0, wave: unpack(m.meta?.wave) || known.get(k)?.wave || null });
/** 舊的訊息沒寫多長、沒有波形：整段讀進來算一次 */
async function measure(m, k, f) {
  if (facts(m, k).wave || f.blob.size > 1500000) return; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const ac = new AC();
  try { const b = await ac.decodeAudioData(await f.blob.arrayBuffer()), d = b.getChannelData(0), n = 160, step = Math.max(1, Math.floor(d.length / n)), out = []; for (let i = 0; i < n; i++) { let p = 0; for (let j = i * step; j < (i + 1) * step && j < d.length; j += 8) p = Math.max(p, Math.abs(d[j])); out.push(p); } known.set(k, { secs: Math.max(1, Math.round(b.duration)), wave: unpack(pack(out)) }); } catch { /* 解不開：照樣能播，只是沒有波形 */ } finally { ac.close().catch(() => {}); }
}

// ---------- 播放：全部的語音共用一個播放器，所以一次只會有一段在響 ----------
const deck = { a: null, k: '', on: '', real: false, secs: 0, rate: 1, raf: 0, then: null }, UI = new WeakMap();   // on：''｜load｜play｜pause；UI：畫面上的節點 → 怎麼更新它
let seen = { k: '', list: [] };
const shown = () => { if (seen.k !== deck.k || !seen.list.length || seen.list.some((n) => !n.isConnected)) seen = { k: deck.k, list: [...document.querySelectorAll('[data-vo="' + CSS.escape(deck.k) + '"]')] }; return seen.list; };
const now = () => { const d = deck.a?.duration, all = deck.secs || (Number.isFinite(d) ? d : 0), at = deck.real ? deck.a.currentTime : 0; return { on: deck.on, at, all, p: all ? Math.min(1, at / all) : 0 }; };
const tell = () => { const s = now(); for (const n of shown()) UI.get(n)?.(s); };
const loop = () => { cancelAnimationFrame(deck.raf); tell(); if (deck.on === 'play') deck.raf = requestAnimationFrame(loop); };
function player() {
  const a = new Audio(); a.preload = 'auto';
  a.addEventListener('play', () => { if (deck.real) { deck.on = 'play'; loop(); } }); a.addEventListener('pause', () => { if (deck.real && !a.ended) { deck.on = 'pause'; loop(); } });
  a.addEventListener('ended', () => { if (!deck.real) return; const next = deck.then; halt(); next?.(); }); return a;
}
/** 全部停下來，回到開頭 */
export function halt() { const a = deck.a; if (!a || !deck.k) return; deck.real = false; a.pause(); deck.on = ''; cancelAnimationFrame(deck.raf); tell(); deck.k = ''; deck.then = null; }
/** 播、停、接著播。then：播完要做什麼。真的開始播了回傳 true */
async function play(X, m, k, then) {
  const a = (deck.a ||= player());
  if (deck.k === k && deck.on) { if (deck.on === 'play') a.pause(); else if (deck.on === 'pause') a.play().catch(() => {}); else halt(); return false; }
  halt(); Object.assign(deck, { k, on: 'load', real: false, secs: facts(m, k).secs, then }); tell();
  a.src = HUSH; a.play().catch(() => {});   // 趁這次點擊先出一聲空的：檔案要下載，等拿到才播的話 iPhone 會擋
  try {
    const f = await file(X, m, k); await measure(m, k, f); if (deck.k !== k || deck.on !== 'load') return false;
    deck.secs = facts(m, k).secs; a.src = f.url; deck.real = true; a.playbackRate = deck.rate; await a.play(); return true;
  } catch (e) { if (deck.k !== k) return false; halt(); if (e?.name === 'NotAllowedError') X.toast('再點一次就會播'); else X.toast(e?.name === 'NotSupportedError' ? '這個瀏覽器播不了這種聲音檔，可以下載下來聽' : e?.message || '聲音沒有載入，等一下再試'); return false; }
}
function seek(p) { if (!deck.real) return; const { all } = now(); if (all) { deck.a.currentTime = Math.min(all - .05, p * all); tell(); } }

// ---------- 畫 ----------
const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round((n || 0) / 1024)) + ' KB');
const titled = (X, m) => { const n = X.media.label(m.meta); return n === NOTE ? '' : n; };
/** 播放鈕＋波形＋長度（傳上來的音檔換成檔名）。聊天氣泡、錄完先聽一次、長截圖都是這一條。o：n 幾條、go 點波形打開播放器、still 不能按、then 播完之後 */
export function strip(X, m, k = keyOf(m), o = {}) {
  const f = facts(m, k), name = titled(X, m), n = o.n || (m.body ? 32 : Math.round(16 + Math.min(1, (f.secs || 12) / 45) * 14)), long = f.secs ? time.track(f.secs) : '';   // 有字幕的泡泡比較寬
  const t = h('span.ri-vt', name ? long || size(m.meta.size) : long || '–:––'), wv = name ? h('span.ri-vn', h('b', name), h('i')) : bars(f.wave, n);
  if (o.still) return h('div.ri-v.still', h('span.ri-vb', icon('play')), h('span.ri-vw', wv), t);
  const b = h('button.ri-vb', { 'aria-label': '播放' + (name || NOTE) + (f.secs ? '，' + time.span(f.secs * 1000) : ''), onclick: async () => { if (await play(X, m, k, o.then)) o.played?.(); } }, icon('play'));
  const el = h('div.ri-v', { 'data-vo': k }, b, o.go ? h('button.ri-vw', { 'data-a': m.id ? 'asset' : 'noop', 'data-id': m.id, 'aria-label': '打開播放器' }, wv) : h('span.ri-vw', wv), t); let was = '';
  UI.set(el, (s) => {
    el.style.setProperty('--p', s.p.toFixed(4)); if (s.on || s.at) paint(t, time.track(s.on === 'load' ? 0 : s.at)); else { const d = facts(m, k); paint(t, d.secs ? time.track(d.secs) : t.textContent); if (!f.wave && d.wave && !name) { f.wave = d.wave; wv.replaceWith(bars(d.wave, n)); } }
    if (s.on !== was) { was = s.on; el.classList.toggle('load', s.on === 'load'); paint(b, icon(s.on === 'play' ? 'pause' : 'play')); b.setAttribute('aria-label', s.on === 'play' ? '暫停' : '播放'); }
  });
  if (deck.k === k) UI.get(el)(now()); return el;
}

// ---------- 轉文字 ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let local = '';   // 瀏覽器自己的辨識：available 裝好了、downloadable 第一次要下載語音包
const cloud = () => { const T = stt(); return !!T && T.configured && T.mode !== 'browser'; };
const lang = () => { try { return localStorage.getItem('yw_asr_lang') || 'zh-TW'; /* lint-ok 辨識語言是整個 App 的設定 */ } catch { return 'zh-TW'; } };
export const able = () => cloud() || !!local;
// 只問電腦版的 Chrome：語音包是它附的。別家用同一套核心、卻沒有接這個服務的瀏覽器，光是問一句整頁就會當掉
const chrome = () => { const d = navigator.userAgentData; return !!d && !d.mobile && d.brands.some((b) => b.brand === 'Google Chrome'); };
export async function probe() {
  await stt()?.check?.(); if (cloud() || !chrome() || !SR?.available || !('processLocally' in SR.prototype)) return;   // 舊的版本會改聽麥克風，不能用
  try { const s = await SR.available({ langs: [lang()], processLocally: true }); local = /^(available|download)/.test(s) ? s : ''; } catch { local = ''; }
}
/** 一段聲音 → 字；沒有人說話是空字串 */
export async function hear(blob, secs) {
  const T = stt(); if (cloud()) return T.cleanFinal(await T.transcribe(blob, { secs, pri: 1 }), secs * 1000).trim();
  if (local !== 'available') { if (!(await SR.install({ langs: [lang()], processLocally: true }))) throw new Error('語音包沒有下載成功，等一下再試'); local = 'available'; }
  const ac = new (window.AudioContext || window.webkitAudioContext)(), out = ac.createMediaStreamDestination(), src = ac.createBufferSource(); src.buffer = await ac.decodeAudioData(await blob.arrayBuffer()); src.connect(out);
  return new Promise((ok, no) => {
    const r = new SR(), got = [], end = (fn, v) => { clearTimeout(late); ac.close().catch(() => {}); fn(v); }, late = setTimeout(() => { r.onend = null; r.abort(); end(no, new Error('這段沒有轉成功，等一下再試')); }, (secs + 20) * 1000);
    Object.assign(r, { lang: lang(), continuous: true, interimResults: false, processLocally: true, onstart: () => src.start(), onresult: (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) got.push(e.results[i][0].transcript.trim()); },
      onerror: (e) => { if (e.error !== 'no-speech') { r.onend = null; end(no, new Error('這段沒有轉成功，等一下再試')); } }, onend: () => { const t = got.join('，'); end(ok, T?.toTW ? T.toTW(t) : t); } });
    src.onended = () => setTimeout(() => r.stop(), 800); r.start(out.stream.getAudioTracks()[0]);
  });
}
export const why = (e) => { const s = e?.status, k = s === 401 || s === 403 ? 'cloud-key' : s === 402 || s === 429 ? 'cloud-quota' : ''; return (k && stt()?.hint?.(k).title) || (/[\u4e00-\u9fff]/.test(e?.message || '') ? e.message : '這段沒有轉成功，等一下再試'); };

export function voice(X) {
  const { S } = X, name = (C) => 'ri:voice:' + uid() + ':' + C.id;
  /** 這個聊天室在這台裝置上記得的：cap 轉過的字、heard 聽過的、from 第一次打開時最後一則（更早的都不算沒聽過） */
  const st = (C) => (C.riVo ||= { cap: new Map(), busy: new Set(), heard: new Set(), from: Infinity });
  const keep = (C) => { const x = st(C); vault.set('kv', name(C), { cap: [...x.cap].slice(-200), heard: [...x.heard].slice(-300), from: x.from }); };
  const fresh = (C, m) => !X.isMine(m) && m.id > st(C).from && !st(C).heard.has(m.id);
  X.on('open', async (C) => {
    const x = st(C), r = await vault.get('kv', name(C)); if (r) { x.cap = new Map(r.cap); x.heard = new Set(r.heard); x.from = r.from; } else { x.from = C.msgs.at(-1)?.id || 0; keep(C); }
    if (S.chat === C && C.msgs.some(isVoice)) { X.paintList(); probe(); }
  });
  X.on('close', () => halt()); document.addEventListener('wos:hidden', () => halt());
  // 撤回的：轉過的字和聲音檔也一起丟掉
  X.on('added', (list) => { const C = S.chat; for (const m of list) { const id = m.meta?.recall; if (!id) { if (isVoice(m)) probe(); continue; } if (deck.k === 'm' + id) halt(); files.get('m' + id)?.then((f) => URL.revokeObjectURL(f.url), () => {}); files.delete('m' + id); if (C && st(C).cap.delete(id)) keep(C); } });

  const heard = (C, m) => { if (!fresh(C, m)) return; st(C).heard.add(m.id); keep(C); C.dom?.list.querySelector('.lk-msg[data-id="' + m.id + '"] .ri-new')?.remove(); };
  /** 對方連著錄好幾段：聽完一段，下一段沒聽過的自己接上 */
  const next = (C, m) => () => { const n = C.msgs[C.msgs.indexOf(m) + 1]; if (S.chat === C && n && isVoice(n) && n.sender === m.sender && fresh(C, n)) { heard(C, n); play(X, n, keyOf(n), next(C, n)); } };
  X.salt((m, C) => { if (!isVoice(m)) return ''; const c = st(C).cap.get(m.id); return (st(C).busy.has(m.id) ? 'b' : '') + (c?.on ? 't' + c.t.length : '') + (fresh(C, m) ? 'n' : ''); });
  X.look((node, m, C) => {
    if (!isVoice(m)) return; const old = node.querySelector('.lk-invite'); if (!old) return;
    const secs = facts(m, keyOf(m)).secs, c = st(C).cap.get(m.id), busy = st(C).busy.has(m.id);
    old.replaceWith(h('div.lk-bub.ri-vo', { class: [titled(X, m) && 'file', m.body && 'cap'], tabindex: '0', 'data-menu': '1', style: { '--w': Math.round(156 + Math.min(1, (secs || 12) / 45) * 84) + 'px' } },
      strip(X, m, keyOf(m), { go: true, then: next(C, m), played: () => heard(C, m) }), m.body && h('p.ri-vc', m.body), fresh(C, m) && h('i.ri-new', { role: 'img', 'aria-label': '還沒聽過' })),
    ...(busy || c?.on ? [h('div.lk-vtext', { 'data-menu': '1', tabindex: '0', role: 'status', class: busy && 'ri-busy' }, busy ? '轉文字中…' : c.t)] : []));
  });
  /** 轉過的收起來、再打開不用重來 */
  async function turn(C, m) {
    const x = st(C), c = x.cap.get(m.id); if (x.busy.has(m.id)) return c?.t || ''; if (c) { c.on = !c.on; keep(C); X.paintList(); return c.t; }
    if (!cloud() && local && local !== 'available') X.toast('第一次要先下載語音包，等一下就好');
    x.busy.add(m.id); X.paintList(); let t = '';
    try { const k = keyOf(m), f = await file(X, m, k); await measure(m, k, f); t = await hear(f.blob, facts(m, k).secs || 10); if (t) { x.cap.set(m.id, { t, on: true }); keep(C); } else X.toast('這段沒有聽到說話的聲音'); } catch (e) { X.toast(why(e)); }
    x.busy.delete(m.id); if (S.chat === C) X.paintList(); return t;
  }
  const copied = async (t) => X.toast((await copy(t)) ? '複製好了' : '這個瀏覽器不讓複製');
  X.menu(({ C, m, items, valid, resolveTarget }) => {
    if (!isVoice(m) || !m.id) return; const c = st(C).cap.get(m.id), t = m.body || c?.t, add = (label, glyph, fn) => items.push({ label, icon: glyph, valid, resolveTarget, run: () => Promise.resolve().then(fn).catch(X.fail) });
    if (c) add(c.on ? '收起文字' : '看文字', 'captions', () => turn(C, m)); else if (!m.body && able() && !st(C).busy.has(m.id)) add('轉文字', 'captions', () => turn(C, m));
    if (t) add('複製文字', 'copy', () => copied(t));
  });

  // ---------- 播放器：拖著聽、變速、看文字、下載 ----------
  X.act('asset', (b) => { const C = S.chat, m = C?.msgs.find((x) => x.id === +b.dataset.id); return m && isVoice(m) && !b.closest('.lk-sheet') ? open(C, m) : X.media.view(b).catch(X.fail); });
  function open(C, m) {
    const k = keyOf(m), f = facts(m, k), who = X.isMine(m) ? '我' : X.memName(m.sender), at = h('span'), all = h('span'), text = h('div.ri-px'), a = (deck.a ||= player());
    const big = h('button.ri-pb', { 'aria-label': '播放', onclick: () => play(X, m, k) }, icon('play')), drag = h('input', { type: 'range', min: '0', max: '1000', value: '0', 'aria-label': '播放位置', oninput: (e) => seek(e.currentTarget.value / 1000) });
    const fast = h('button.ri-ps', { onclick: () => { deck.rate = { 1: 1.5, 1.5: 2 }[deck.rate] || 1; a.playbackRate = deck.rate; rate(); } }), rate = () => { paint(fast, deck.rate + '×'); fast.setAttribute('aria-label', '播放速度 ' + deck.rate + ' 倍'); };
    const wv = h('div.ri-pw', bars(f.wave, 48), drag), box = h('div.ri-p', { 'data-vo': k }, wv, h('div.ri-pt', at, all), h('div.ri-pc', fast, big, h('button.ri-ps', { 'aria-label': '下載', onclick: () => file(X, m, k).then((x) => save(x.blob, X.media.label(m.meta).replace(/\.[^.]*$/, '') + (/\.[^.]*$/.exec(x.name)?.[0] || '.' + ({ 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg' }[m.meta.mime] || 'webm')), m.meta.mime)).catch(X.fail) }, icon('download'))), text);
    let was = null, busy = false;
    UI.set(box, (s) => { box.style.setProperty('--p', s.p.toFixed(4)); paint(at, time.track(s.at)); paint(all, s.all ? time.track(s.all) : '–:––'); if (document.activeElement !== drag || s.on === 'play') drag.value = String(Math.round(s.p * 1000)); if (s.on !== was) { was = s.on; paint(big, icon(s.on === 'play' ? 'pause' : 'play')); big.setAttribute('aria-label', s.on === 'play' ? '暫停' : '播放'); } if (!f.wave && facts(m, k).wave) { f.wave = facts(m, k).wave; wv.firstChild.replaceWith(bars(f.wave, 48)); } });
    const say = () => { const t = m.body || st(C).cap.get(m.id)?.t; paint(text, t ? [h('p', t), h('button.ri-pk', { onclick: () => copied(t) }, icon('copy'), '複製文字')] : able() || busy ? h('button.ri-pk', { disabled: busy, onclick: async () => { busy = true; say(); await turn(C, m); busy = false; if (box.isConnected) say(); } }, icon('captions'), busy ? '轉文字中…' : '轉文字') : null); };
    rate(); say(); seen.list = []; UI.get(box)(deck.k === k ? now() : { on: '', at: 0, all: f.secs, p: 0 });
    X.openSheet(titled(X, m) || who + '的語音', box, { cls: 'ri-sh', onClose: () => { halt(); a.remove(); } }); seen.list = [];
    // 已經在響就接著；放進面板的播放器一離開畫面就會停，所以關掉的時候整個停下來
    (deck.k === k && deck.real ? Promise.resolve(deck.on === 'play' || a.play().catch(() => {})) : play(X, m, k)).then(() => { if (box.isConnected && deck.k === k) { box.append(a); heard(C, m); } }); probe().then(() => box.isConnected && say());
  }
  X.act('record', () => import('./mic.mjs').then(({ openMic }) => openMic(X)).catch(X.fail));
}
