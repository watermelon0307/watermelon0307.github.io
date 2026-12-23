// 圖片、錄音、檔案：在這台裝置上先縮小再送出；拿過的圖存在 IndexedDB（warmth-social），下次打開不用重新下載。
import { h, icon, iconBtn, btn, paint, time } from './kit.mjs';
import { asContent } from './dom.mjs';
import { rpc, uuid, uid } from './net.mjs';

// ---------- IndexedDB ----------
let opening = null;
function open() {
  return (opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('warmth-social', 1);
    r.onupgradeneeded = () => { for (const s of ['blob', 'face', 'kv']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; ok(r.result); };
    r.onerror = () => { opening = null; no(r.error); }; r.onblocked = () => no(new Error('blocked'));
  }));
}
async function tx(store, mode, fn) { const db = await open(); return new Promise((ok, no) => { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); }); }
/** 小資料庫：vault.get('blob', id)、vault.set('kv', key, value)、vault.del(…)。壞掉或沒空間都當作沒有快取 */
export const vault = {
  get: (s, k) => tx(s, 'readonly', (o) => o.get(k)).then(asContent).catch(() => undefined),   // 存過一次，「這是資料」的記號會不見，拿出來要再標
  set: (s, k, v) => tx(s, 'readwrite', (o) => o.put(v, k)).catch(() => undefined),
  del: (s, k) => tx(s, 'readwrite', (o) => o.delete(k)).catch(() => undefined),
  wipe: (s) => tx(s, 'readwrite', (o) => o.clear()).catch(() => undefined),
  /** 開頭一樣的鍵 */
  keys: (s, start) => tx(s, 'readonly', (o) => o.getAllKeys(IDBKeyRange.bound(start, start + '\uffff'))).then((r) => r || [], () => []),
  /** 只留最近放進來的 n 個 */
  async trim(s, n) { try { const db = await open(); await new Promise((ok) => { const t = db.transaction(s, 'readwrite'), o = t.objectStore(s), q = o.count(); q.onsuccess = () => { let over = q.result - n; if (over <= 0) return; const all = []; o.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { all.push([c.key, c.value?.at || 0]); c.continue(); } else { all.sort((a, b) => a[1] - b[1]); for (const [k] of all.slice(0, over)) o.delete(k); } }; }; t.oncomplete = t.onerror = ok; }); } catch { /* 略過 */ } }
};

// ---------- 聊天室共享空間裡的檔案（warmth_mini_blobs） ----------
const memo = new Map();   // id → objectURL 的 promise；最多留 80 個
const toBlob = (data) => { const [head, body] = data.split(','), bin = atob(body), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: /^data:([^;,]+)/.exec(head)?.[1] || '' }); };
const remember = (id, p) => { memo.delete(id); memo.set(id, p); if (memo.size > 80) { const [k, old] = memo.entries().next().value; memo.delete(k); old.then((u) => setTimeout(() => URL.revokeObjectURL(u), 30000), () => {}); } return p; };
/** 檔案的網址（給 <img>、<audio> 用）。看得到的人才拿得到 */
export function blobURL(id) {
  if (!id) return Promise.reject(new Error('沒有檔案'));
  const hit = memo.get(id); if (hit) return remember(id, hit);
  const p = (async () => { const old = await vault.get('blob', id); if (old?.b) return URL.createObjectURL(old.b); const r = await rpc('mini_blob', { p_id: id }), b = toBlob(r.data); vault.set('blob', id, { b, at: Date.now() }).then(() => vault.trim('blob', 400)); return URL.createObjectURL(b); })();
  p.catch(() => memo.delete(id)); return remember(id, p);
}
/** 放一個檔案進這個聊天室：data 是 data URL。回傳 id */
export async function putBlob(room, data, name = '') {
  const id = uuid(); await rpc('mini_blob_put', { p_room: room, p_id: id, p_data: data, p_name: String(name).slice(0, 120) });
  const b = toBlob(data); vault.set('blob', id, { b, at: Date.now() }); remember(id, Promise.resolve(URL.createObjectURL(b))); return id;
}
export async function dropBlob(id) { await rpc('mini_blob_drop', { p_id: id }); memo.delete(id); vault.del('blob', id); }

// ---------- 個人媒體（名片、主頁、朋友圈）：warmth_link_media ----------
// 跟聊天室的共享空間分開：東西屬於放的人，存內容的時候伺服器會記下「這份內容用到哪些檔案」，沒人用的兩天後清掉。
const PART = 540000;   // 一段幾個位元組
/** 放一個檔案。input：data URL 或 Blob／File；info：{ name, w, h, secs }；onpart(0–1) 進度。回傳 id */
export async function putMedia(input, info = {}, onpart) {
  const b = typeof input === 'string' ? toBlob(input) : input, id = uuid(), mime = (b.type || 'application/octet-stream').split(';')[0], of = Math.max(1, Math.ceil(b.size / PART));
  for (let i = 0; i < of; i++) {
    const data = 'data:' + mime + ';base64,' + (await readData(b.slice(i * PART, (i + 1) * PART))).split(',')[1];
    for (let n = 0; ; n++) { try { await rpc('media_put', { p_id: id, p_data: data, p_info: { ...info, name: String(info.name || '').slice(0, 120), part: i, of } }); break; } catch (e) { if (e.code !== 'NET' || n >= 2) throw e; await new Promise((r) => setTimeout(r, 900 * (n + 1))); } }
    onpart?.((i + 1) / of);
  }
  vault.set('blob', id, { b, at: Date.now() }); remember(id, Promise.resolve(URL.createObjectURL(b))); return id;
}
/** 個人媒體的網址（給 <img>、<audio>、<video>） */
export function mediaURL(id) {
  if (!id) return Promise.reject(new Error('沒有檔案'));
  const hit = memo.get(id); if (hit) return remember(id, hit);
  const p = (async () => {
    const old = await vault.get('blob', id); if (old?.b) return URL.createObjectURL(old.b);
    const r = await rpc('media', { p_id: id }), bits = [toBlob(r.data)];
    for (let i = 1; i < r.parts; i++) bits.push(toBlob((await rpc('media', { p_id: id, p_part: i })).data));
    const b = new Blob(bits, { type: r.mime }); vault.set('blob', id, { b, at: Date.now() }).then(() => vault.trim('blob', 400)); return URL.createObjectURL(b);
  })();
  p.catch(() => memo.delete(id)); return remember(id, p);
}
export async function dropMedia(ids) { await rpc('media_drop', { p_ids: ids }); for (const id of ids) { memo.delete(id); vault.del('blob', id); } }

// ---------- 頭像：伺服器只給沒看過的那幾張 ----------
/** fill(people)：缺照片的從這台裝置補上；有新照片的存起來。known() 給 contacts(p_known) 用 */
export const faces = {
  async known() { const j = await vault.get('kv', 'faces:' + uid()); return j || {}; },
  async fill(people) {
    const map = (await vault.get('kv', 'faces:' + uid())) || {}; let dirty = false;
    await Promise.all(people.map(async (p) => {
      if (p.avatar) { if (p.face && map[p.id] !== p.face) { map[p.id] = p.face; dirty = true; await vault.set('face', p.id, { u: p.avatar, at: Date.now() }); } } else if (p.face) { const old = await vault.get('face', p.id); if (map[p.id] === p.face && old?.u) p.avatar = old.u; else if (map[p.id]) { delete map[p.id]; dirty = true; } }
    }));
    if (dirty) await vault.set('kv', 'faces:' + uid(), map);
    return people;
  }
};

// ---------- 挑檔案、縮圖 ----------
/** 叫出系統的檔案選擇：pick({ accept:'image/*', multi:true, camera:'environment' }) → File[]（取消＝[]） */
export function pick({ accept = 'image/*', multi = false, camera } = {}) {
  return new Promise((ok) => {
    const i = h('input', { type: 'file', accept, multiple: multi, capture: camera, style: { position: 'fixed', left: '-99px', opacity: 0 } }); let done = false;
    const end = (list) => { if (done) return; done = true; i.remove(); ok(list); };
    i.onchange = () => end([...i.files]); i.addEventListener('cancel', () => end([]));
    document.body.append(i); i.click();
    window.addEventListener('focus', () => setTimeout(() => { if (!i.files?.length) end([]); }, 1200), { once: true });   // 舊瀏覽器沒有 cancel 事件
  });
}
const loadImg = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => (im.naturalWidth ? ok(im) : no(new Error('這張圖讀不出來'))); im.onerror = () => no(new Error('這張圖讀不出來，換一張試試')); im.src = src; });
/** 縮圖：{ side 最長邊, bytes data URL 上限, square 裁成方形, alpha 保留透明 } → { data, w, h } */
export async function shrink(file, { side = 1280, bytes = 560000, square = false, alpha = false } = {}) {
  const url = typeof file === 'string' ? file : URL.createObjectURL(file);
  try {
    const im = await loadImg(url), nw = im.naturalWidth, nh = im.naturalHeight;
    for (let s = side, round = 0; round < 7; round++, s = Math.round(s * .78)) {
      const m = Math.min(nw, nh), k = Math.min(1, s / (square ? m : Math.max(nw, nh))), w = Math.max(1, Math.round((square ? m : nw) * k)), hh = Math.max(1, Math.round((square ? m : nh) * k));
      const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; if (!alpha) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, hh); }
      if (square) g.drawImage(im, (nw - m) / 2, (nh - m) / 2, m, m, 0, 0, w, hh); else g.drawImage(im, 0, 0, w, hh);
      if (alpha) { const d = c.toDataURL('image/png'); if (d.length <= bytes) return { data: d, w, h: hh }; const p = c.toDataURL('image/webp', .86); if (p.startsWith('data:image/webp') && p.length <= bytes) return { data: p, w, h: hh }; } else for (let q = .86; q >= .5; q -= .12) { const d = c.toDataURL('image/jpeg', q); if (d.length <= bytes) return { data: d, w, h: hh }; }
    }
    throw new Error('這張圖太大了，縮不下來');
  } finally { if (typeof file !== 'string') URL.revokeObjectURL(url); }
}
/** 挑圖＋縮圖一次做完 → [{ data, w, h, name }] */
export async function pickPhotos({ multi = true, max = 9, camera, ...o } = {}) { const fs = (await pick({ multi, camera })).slice(0, max), out = []; for (const f of fs) out.push({ ...(await shrink(f, o)), name: f.name }); return out; }
export const readData = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('檔案讀不出來')); r.readAsDataURL(file); });
export const readText = (file) => file.text();

/** 存檔或分享出去：手機優先叫系統分享面板，電腦直接下載 */
export async function save(content, filename, type = 'application/octet-stream') {
  const b = content instanceof Blob ? content : typeof content === 'string' && content.startsWith('data:') ? toBlob(content) : new Blob([content], { type }), f = new File([b], filename, { type: b.type || type });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e?.name === 'AbortError') return false; } }
  const u = URL.createObjectURL(f), a = h('a', { href: u, download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true;
}

// ---------- 錄音 ----------
/** 開一個錄音面板，回傳 { data, secs, wave:[0-1…] } 或 null。聽過、確認了才算數。onstart(聲音串流, 面板)＝真的開始錄了；below('rec'|'done')＝下面多放的東西（字幕） */
export async function record(stage, { max = 60, title = '錄一段語音', onstart, below } = {}) {
  let media;
  try { media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { stage.toast(e?.name === 'NotFoundError' ? '找不到麥克風。' : '沒有麥克風權限。到系統設定允許之後再試一次。'); return null; }
  const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg'].find((t) => window.MediaRecorder?.isTypeSupported(t)) || '', rec = new MediaRecorder(media, { mimeType: type || undefined, audioBitsPerSecond: 32000 });
  const AC = window.AudioContext || window.webkitAudioContext, ac = AC ? new AC() : null, an = ac?.createAnalyser(), chunks = [], wave = []; let mode = 'rec', t0 = Date.now(), secs = 0, tick = 0, out = null, data = '';
  if (an) { an.fftSize = 512; ac.createMediaStreamSource(media).connect(an); }
  const buf = an && new Uint8Array(an.fftSize), stop = () => { clearInterval(tick); media.getTracks().forEach((t) => t.stop()); ac?.close?.().catch(() => {}); if (rec.state !== 'inactive') rec.stop(); };
  const bars = (list, on) => h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '3px', height: '72px' }, 'aria-hidden': 'true' }, list.map((x) => h('i', { style: { width: '4px', borderRadius: '2px', height: 6 + x * 62 + 'px', background: on ? 'var(--acc)' : 'var(--ink3)' } })));
  const s = stage.sheet({ title, onClose: () => { document.removeEventListener('visibilitychange', gone); stop(); }, body: () => h('div', { style: { textAlign: 'center', padding: '8px 0 4px' } }, mode === 'rec' ? bars([...Array(Math.max(0, 36 - wave.length)).fill(0), ...wave.slice(-36)], true) : bars(sample(wave, 36), false), h('p.so-num', { style: { font: '500 30px/1.4 var(--latin)' } }, time.track(secs)), h('p', { style: { fontSize: '13px', color: 'var(--ink2)' } }, mode === 'rec' ? '最長 ' + max + ' 秒' : '聽過沒問題再用'), below?.(mode), mode === 'done' && h('div', { style: { marginTop: '16px' } }, voice(data, secs, { wave }))) });
  const feet = () => s.foot(mode === 'rec' ? [btn('停止', () => finish(), { kind: 'main', icon: 'square' })] : [btn('重錄', () => { s.close('again'); }), btn('使用', () => s.close('ok'), { kind: 'main' })]);
  const finish = () => { if (mode !== 'rec') return; clearInterval(tick); secs = Math.max(1, Math.round((Date.now() - t0) / 1000)); rec.stop(); };
  const gone = () => { if (document.hidden) finish(); };
  document.addEventListener('visibilitychange', gone);
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = async () => { media.getTracks().forEach((t) => t.stop()); if (!s.open) return; const b = new Blob(chunks, { type: (rec.mimeType || 'audio/webm').split(';')[0] }); data = await readData(b); out = { data, secs, wave: sample(wave, 40).map((x) => Math.round(x * 100) / 100) }; mode = 'done'; s.redraw.now(); feet(); };
  rec.start(500); onstart?.(media, s); feet();
  tick = setInterval(() => { secs = (Date.now() - t0) / 1000; if (an) { an.getByteTimeDomainData(buf); let p = 0; for (const x of buf) p = Math.max(p, Math.abs(x - 128)); wave.push(Math.min(1, p / 90)); } else wave.push(.3); if (secs >= max) finish(); else s.redraw(); }, 100);
  const r = await s.done; return r === 'ok' ? out : r === 'again' ? record(stage, { max, title, onstart, below }) : null;
}
const sample = (list, n) => { if (!list.length) return Array(n).fill(.1); const o = []; for (let i = 0; i < n; i++) { const a = Math.floor(i * list.length / n), b = Math.max(a + 1, Math.floor((i + 1) * list.length / n)); o.push(Math.max(...list.slice(a, b))); } return o; };

// ---------- 播放一段語音 ----------
let playing = null;
/** voice(網址或回傳網址的函式, 秒數, { wave, ontime(秒, 正在播) })：一次只會播一個 */
export function voice(src, secs, { wave, key, ontime } = {}) {
  const a = new Audio(); let ready = false; a.preload = 'none';
  const bars = h('span', { style: { flex: 1, display: 'flex', alignItems: 'center', gap: '2px', height: '26px', minWidth: 0, overflow: 'hidden' }, 'aria-hidden': 'true' }, sample(wave || [], 28).map((x) => h('i', { style: { flex: '1 1 2px', maxWidth: '3px', borderRadius: '2px', height: 4 + x * 20 + 'px', background: 'currentColor', opacity: .35 } })));
  const clock = h('span.so-num', { style: { fontSize: '13px', color: 'var(--ink2)', minWidth: '34px', textAlign: 'right' } }, time.track(secs)), b = iconBtn('play', '播放', async () => {
    if (!a.paused) { a.pause(); return; }
    if (playing && playing !== a) playing.pause(); playing = a;
    try { if (!ready) { a.src = typeof src === 'function' ? await src() : src; ready = true; } await a.play(); } catch { paint(clock, '播不出來'); }
  });
  const show = () => { const on = !a.paused, p = secs ? a.currentTime / secs : 0; paint(b, icon(on ? 'pause' : 'play')); b.setAttribute('aria-label', on ? '暫停' : '播放'); [...bars.children].forEach((x, i, l) => { x.style.opacity = i / l.length < p ? .95 : .35; }); paint(clock, time.track(on || a.currentTime ? a.currentTime : secs)); ontime?.(a.currentTime, on); };
  for (const e of ['play', 'pause', 'timeupdate']) a.addEventListener(e, show);
  a.addEventListener('ended', () => { a.currentTime = 0; show(); });
  return h('div', { key, keep: true, gone: () => a.pause(), style: { display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 14px 4px 4px', borderRadius: '22px', background: 'var(--surface2)', color: 'var(--acc)', maxWidth: '280px' } }, b, bars, clock);
}
