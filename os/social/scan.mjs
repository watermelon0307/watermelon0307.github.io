// 掃一掃：相機或照片裡的二維碼 → 名片、加好友、進群、自我介紹卡、坑單；外面的網址一定先把網域攤開給人看，不會自己打開。
//   認碼先用瀏覽器內建的 BarcodeDetector，沒有（iPhone、桌面瀏覽器）就用 vendor/jsqr，放在背景執行緒。
//   相機只在這一頁看得到的時候開著：關頁、切走、被別的 App 蓋住都會馬上放掉。
import { h, svg, icon, btn, copy, css } from './kit.mjs';
import { rpc, hidden, maybe } from './net.mjs';
import { pick } from './media.mjs';
import { myCode } from './add.mjs';
import { openPerson } from './person.mjs';
import { go } from './go.mjs';

/* ---------- 讀出來的字是什麼 ---------- */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, CODE = /^[2-9A-HJ-NP-Z]+$/;   // 伺服器的碼不用 0 1 I O
const cap = () => window.top?.Capacitor?.isNativePlatform?.();
const site = () => { try { return new URL(window.top.YOWEN_AUTH_CONFIG?.siteUrl || '').host; } catch { return ''; } };
const tidy = (v) => { try { v = decodeURIComponent(v || ''); } catch { v = ''; } return UUID.test(v) ? v.toLowerCase() : v.toUpperCase().replace(/[^0-9A-Z]/g, ''); };
/** 自己的網址裡的一段路徑（add=碼、u=編號…）→ 要開哪個畫面；不認得回 null。只認這幾種，其他一律不照做 */
function route(k, raw) {
  const v = tidy(raw), id = UUID.test(v), code = !id && CODE.test(v), n = v.length;
  if (k === 'add') return code && (n === 8 || n === 10) ? { type: 'person', by: n === 8 ? 'code' : 'invite', code: v } : null;
  if (k === 'join') return code && n === 10 ? { type: 'page', key: 'join', params: { code: v } } : null;
  if (k === 'card' || k === 'list') return id || (code && n >= 8 && n <= 16) ? { type: 'page', key: k, params: id ? { id: v } : { code: v } } : null;
  if (!id) return null;
  return k === 'u' || k === 'friend' ? { type: 'page', key: 'person', params: { id: v } } : k === 'home' ? { type: 'page', key: 'home', params: { user: v } } : k === 'workshop' ? { type: 'page', key: k, params: { id: v } } : k === 'm' ? { type: 'page', key: 'moment', params: { id: v } } : null;
}
/** 二維碼裡的字 → { type:'person'|'page'|'code'|'url'|'text', … } */
export function readCode(raw) {
  const text = String(raw || '').trim(), old = /^warmth:(friend|invite|join|card|list):([\w-]+)$/i.exec(text);
  if (old) { const r = route({ friend: 'add', invite: 'add' }[old[1].toLowerCase()] || old[1].toLowerCase(), old[2]); if (r) return r; }
  const bare = text.toUpperCase().replace(/[\s-]/g, ''); if (CODE.test(bare) && [8, 10, 12].includes(bare.length) && !/^[a-z]+$/.test(text)) return { type: 'code', code: bare, text };
  let u = null; try { u = new URL(text); } catch { /* 不是網址 */ }
  if (u && [location.host, site(), cap() && 'localhost'].filter(Boolean).includes(u.host)) {
    const q = u.searchParams, open = /^\/link\/(social|profile|room|moment)\/([\w=%-]+)$/.exec(q.get('yw_open') || ''), page = /\/os\/(Social|Profile|Moments)(?:\.dc)?\.html$/.exec(u.pathname)?.[1];
    const [k, v] = (open ? (open[1] === 'moment' ? 'm=' + open[2] : open[1] === 'room' ? '' : open[2]) : page ? u.hash.slice(1) : ['add', 'join', 'card', 'list'].filter((x) => q.has(x)).map((x) => x + '=' + q.get(x))[0] || '').split('=');
    const r = k && route((page === 'Profile' || open?.[1] === 'profile') && k === 'u' ? 'home' : k, v); if (r) return r;
  }
  return u && /^https?:$/.test(u.protocol) ? { type: 'url', url: u, text } : { type: 'text', text };
}

/* ---------- 認碼 ---------- */
/** 一次認一張：see(畫布或影片, 要不要連反白的一起試) → [{ text, at:[[x,y]×4] }] */
export async function decoder() {
  let native = null, work = null, main = null, no = 0; const wait = new Map();
  try { if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code')) native = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch { /* 有些系統有名字沒功能 */ }
  const boot = () => {
    try {
      work = new Worker(new URL('../../vendor/jsqr/worker.mjs', import.meta.url), { type: 'module' });
      work.onmessage = ({ data }) => { wait.get(data.id)?.(data); wait.delete(data.id); };
      work.onerror = (e) => { e.preventDefault?.(); work = null; for (const [id, f] of wait) { wait.delete(id); f(null); } };   // 舊瀏覽器沒有 module worker：改在這裡算
    } catch { work = null; }
  };
  if (!native) boot();
  const slow = async (px, w, hh, both) => { main ||= (await import('../../vendor/jsqr/jsqr.mjs')).default; const r = main(px, w, hh, { inversionAttempts: both ? 'attemptBoth' : 'dontInvert' }), p = r?.location; return { text: r?.data || '', at: p ? [p.topLeftCorner, p.topRightCorner, p.bottomRightCorner, p.bottomLeftCorner].map((q) => [q.x, q.y]) : null }; };
  const js = async (canvas, both) => {
    const px = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data; let r = null;
    if (work) r = await new Promise((ok) => { const id = ++no, copyOf = px.slice(); wait.set(id, ok); work.postMessage({ id, px: copyOf.buffer, w: canvas.width, h: canvas.height, both }, [copyOf.buffer]); });
    r ||= await slow(px, canvas.width, canvas.height, both);
    return r.text ? [{ text: r.text, at: r.at }] : [];
  };
  return {
    kind: native ? 'native' : 'jsqr',
    async see(canvas, both) { if (native) { try { return (await native.detect(canvas)).map((x) => ({ text: x.rawValue, at: x.cornerPoints?.map((p) => [p.x, p.y]) || null })).filter((x) => x.text); } catch { native = null; boot(); } } return js(canvas, both); },
    /** 內建的認不出反白或很糊的碼：照片再用 jsQR 試一次 */
    deep(canvas) { if (!work) boot(); return js(canvas, true); },
    stop() { work?.terminate(); work = null; wait.clear(); }
  };
}
const picture = async (file) => { if (window.createImageBitmap && file instanceof Blob) { try { return await createImageBitmap(file); } catch { /* 換一種讀法 */ } } const url = file instanceof Blob ? URL.createObjectURL(file) : file, im = new Image(); im.src = url; try { await im.decode(); } catch { throw new Error('這張圖讀不出來，換一張試試。'); } finally { if (file instanceof Blob) setTimeout(() => URL.revokeObjectURL(url), 4000); } return im; };
/** 照片裡的二維碼（可能不只一個）：整張試幾種大小，再切成小塊放大找；找到的先塗掉，再找下一個 */
export async function decodeImage(file, eye) {
  const own = !eye; eye ||= await decoder();
  try {
    const im = await picture(file), W = im.width || im.naturalWidth, H = im.height || im.naturalHeight, found = new Map(), hide = [], end = Date.now() + 6000, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    const part = async (x, y, w, hh, side, deep) => {
      const k = Math.min(side / Math.max(w, hh), 4); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k));
      const draw = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, x, y, w, hh, 0, 0, c.width, c.height); g.fillStyle = '#888'; for (const at of hide) { g.beginPath(); at.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo']((a - x) * k, (b - y) * k)); g.fill(); } };
      for (let n = 0; n < 5 && Date.now() < end; n++) {
        draw(); const got = deep ? await eye.deep(c) : await eye.see(c, true); let more = false;
        for (const { text, at } of got) { const p = at?.map(([a, b]) => [a / k + x, b / k + y]); if (p) { const cx = p.reduce((s, q) => s + q[0], 0) / 4, cy = p.reduce((s, q) => s + q[1], 0) / 4; hide.push(p.map(([a, b]) => [cx + (a - cx) * 1.25, cy + (b - cy) * 1.25])); more = true; } if (!found.has(text)) found.set(text, { text, at: p }); }
        if (!more) break;
      }
    };
    for (const deep of eye.kind === 'native' ? [false, true] : [false]) {
      for (const side of [900, 1600, 480]) { await part(0, 0, W, H, side, deep); if (found.size) return [...found.values()]; }
      for (const n of [2, 3]) for (let i = 0; i < n * n && Date.now() < end; i++) { const w = W / n * 1.3, hh = H / n * 1.3; await part(Math.max(0, Math.min(W - w, (i % n) * W / n - w * .12)), Math.max(0, Math.min(H - hh, Math.floor(i / n) * H / n - hh * .12)), Math.min(w, W), Math.min(hh, H), 900, deep); if (n === 2 && i === 3 && found.size) break; }
      if (found.size) break;
    }
    im.close?.(); return [...found.values()];
  } finally { if (own) eye.stop(); }
}

/* ---------- 沒有相機的時候 ---------- */
const IOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), DROID = () => /Android/i.test(navigator.userAgent), ALONE = () => window.top.matchMedia('(display-mode: standalone)').matches || window.top.navigator.standalone === true;
const howto = () => (cap() ? '到系統設定找到 WARMTH，打開相機。' : IOS() ? (ALONE() ? '把 WARMTH 從多工畫面滑掉再打開，iPhone 會重新問一次。沒有問的話，到「設定」依序點 App、Safari、相機，選「允許」。' : '點網址列旁邊的頁面選單，打開「網站設定」，把相機改成「允許」。') : DROID() ? (ALONE() ? '長按桌面上的 WARMTH，打開「應用程式資訊」，在權限裡允許相機。' : '點網址左邊的圖示，打開「權限」，允許相機。') : '點網址左邊的圖示，允許這個網站使用相機。');
const TROUBLE = { denied: ['相機沒有開放', howto], none: ['找不到相機', () => '可以從相簿選一張有二維碼的照片。'], busy: ['相機正在忙', () => '先關掉其他用到相機的畫面，再試一次。'] };

/* ---------- 畫面 ---------- */
export async function openScan(stage) {
  await css(import.meta.url, './reach.css');
  return stage.push((v) => {
    let eye = null, stream = null, track = null, video = null, timer = 0, state = 'wait', torch = null, lock = false, busy = false, turn = 0, seq = 0, last = '', lastAt = 0;
    const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    v.title('掃一掃'); v.el.classList.add('re-scan'); v.inner.remove();
    const frame = h('div.re-frame', { 'aria-hidden': 'true' }, svg('svg', { viewBox: '0 0 100 100', 'data-so': '' }, svg('path', { d: 'M2 22V11a9 9 0 0 1 9-9h11M78 2h11a9 9 0 0 1 9 9v11M98 78v11a9 9 0 0 1-9 9H78M22 98H11a9 9 0 0 1-9-9V78' }))), say = h('p.re-tell', { role: 'status' }), pane = h('div.re-cam'), bar = h('div.re-tools');
    video = h('video', { muted: true, playsinline: '', autoplay: '', 'aria-hidden': 'true' }); pane.append(video, frame, say); v.el.insertBefore(pane, v.head); v.body.remove(); v.el.append(bar);

    // ---- 開關相機 ----
    const seen = () => v.alive && stage.top === v && !hidden();
    const stop = () => { seq++; clearTimeout(timer); timer = 0; track = null; torch = null; if (stream) { const s = stream; stream = null; for (const t of s.getTracks()) { t.stop(); t.dispatchEvent(new Event('ended')); } } video.srcObject = null; };   // 自己 stop() 不會有 ended，補發一次，最上面的相機燈才會馬上熄
    const start = async () => {
      if (stream || !seen()) return; const me = ++seq; state = 'wait'; paint();
      const md = navigator.mediaDevices; if (!md?.getUserMedia) { state = 'none'; paint(); return; }
      try {
        const s = await md.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } } });
        if (me !== seq || !seen()) { for (const t of s.getTracks()) t.stop(); return; }
        stream = s; track = s.getVideoTracks()[0]; track.addEventListener('ended', () => { if (stream === s) { stop(); state = 'busy'; paint(); } });
        video.srcObject = s; await video.play().catch(() => {}); if (me !== seq) return;
        torch = track.getCapabilities?.().torch ? false : null; state = 'live'; paint(); eye ||= await decoder(); if (me === seq) beat();
      } catch (e) { if (me !== seq) return; stop(); state = /NotAllowed|Security/.test(e.name) ? 'denied' : /NotFound|Overconstrained/.test(e.name) ? 'none' : 'busy'; paint(); }
    };
    // ---- 一秒看八次：輪流看中間那一塊（遠的小碼）和整個畫面（貼很近的大碼） ----
    const beat = async () => {
      clearTimeout(timer); const me = seq, t0 = performance.now(); if (!stream || !seen()) return;
      if (!lock && !busy && !stage.layers.length && video.videoWidth) {
        const W = video.videoWidth, H = video.videoHeight, whole = turn++ % 3 === 2, box = pane.getBoundingClientRect(), k = Math.max(box.width / W, box.height / H), want = Math.min(W, H, frame.offsetWidth * (box.width / pane.offsetWidth) / k * 1.35), w = whole ? W : want, hh = whole ? H : want, x = (W - w) / 2, y = whole ? 0 : Math.max(0, Math.min(H - hh, H / 2 + ((frame.offsetTop + frame.offsetHeight / 2) / pane.offsetHeight - .5) * box.height / k - hh / 2)), z = Math.min(1, (whole ? 720 : 520) / Math.max(w, hh));
        c.width = Math.round(w * z); c.height = Math.round(hh * z); g.drawImage(video, x, y, w, hh, 0, 0, c.width, c.height);
        try { const [hit] = await eye.see(c, turn % 4 === 0); if (me !== seq || !v.alive) return; if (hit) { const same = hit.text === last && Date.now() - lastAt < 1600; lastAt = Date.now(); if (!same) { await caught(hit, hit.at?.map(([a, b]) => [a / z + x, b / z + y])); return; } } } catch { /* 這一格算不出來，看下一格 */ }
      }
      if (me === seq) timer = setTimeout(beat, Math.max(16, (stage.layers.length ? 400 : 125) - (performance.now() - t0)));
    };
    // ---- 認到了：框靠過去咬住它，再打開 ----
    const caught = async (hit, at) => {
      lock = true; last = hit.text; tellIn(''); try { navigator.vibrate?.(12); } catch { /* 沒有震動 */ } video.pause();
      if (at) {
        const W = pane.offsetWidth, H = pane.offsetHeight, k = Math.max(W / video.videoWidth, H / video.videoHeight), p = at.map(([a, b]) => [(a - video.videoWidth / 2) * k + W / 2, (b - video.videoHeight / 2) * k + H / 2]);
        const cx = p.reduce((s, q) => s + q[0], 0) / 4, cy = p.reduce((s, q) => s + q[1], 0) / 4, side = Math.max(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1])), turnBy = Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]);
        const z = Math.max(.2, side / frame.offsetWidth * 1.28); frame.style.setProperty('--s', z.toFixed(3));
        frame.style.transform = `translate(${(cx - frame.offsetLeft - frame.offsetWidth / 2).toFixed(1)}px,${(cy - frame.offsetTop - frame.offsetHeight / 2).toFixed(1)}px) rotate(${(turnBy - Math.round(turnBy / (Math.PI / 2)) * Math.PI / 2).toFixed(3)}rad) scale(${z.toFixed(3)})`;
      }
      await new Promise((r) => setTimeout(r, 300)); if (v.alive) await handle(hit.text); again();
    };
    /** 回到正在找的樣子；已經打開別頁就先不動，框留在碼上 */
    const again = () => { if (!v.alive || stage.top !== v) return; frame.style.transform = ''; frame.style.removeProperty('--s'); lastAt = Date.now(); lock = false; if (stream) { video.play().catch(() => {}); beat(); } };
    const tellIn = (t, ms = 0) => { clearTimeout(tellIn.t); if (ms) tellIn.t = setTimeout(() => { say.textContent = t; }, ms); else say.textContent = t; };
    /** 換到打開的那一頁，掃一掃自己從返回的路上拿掉，退回去就是原本的地方 */
    const leave = (page) => { if (page && page !== v) setTimeout(() => { if (v.alive && stage.top !== v) v.close(); }, 360); };
    const DEAD = { gone: '這個邀請已經失效，請對方重新分享。', closed: '對方沒有開放用這個碼加好友。' };
    const meetBy = async (by, code) => { const r = await rpc('lookup', { p_by: by, p_key: code }); if (r.found && v.alive) leave(await openPerson(stage, { person: r.person, invite: r.invite })); return r; };
    const handle = async (text) => {
      const r = readCode(text), code = r.code; tellIn(''); if (r.type !== 'url' && r.type !== 'text') tellIn('打開中…', 500);
      try {
        if (r.type === 'page') { leave(await go(stage, r.key, r.params)); tellIn(''); return; }
        if (r.type === 'person') { const x = await meetBy(r.by, code); tellIn(x.found ? '' : DEAD[x.why] || '找不到這個人，碼可能換過了。'); return; }
        if (r.type === 'code') {   // 只有一串碼，看不出是誰的：照長度一種一種問
          const tries = code.length === 8 ? [] : code.length === 10 ? [['join_look', 'join'], ['list', 'list']] : [['card', 'card']];
          if (code.length < 12 && (await meetBy(code.length === 8 ? 'code' : 'invite', code)).found) { tellIn(''); return; }
          for (const [fn, key] of tries) if (await maybe(rpc(fn, { p_code: code }), null).catch(() => null)) { leave(await go(stage, key, { code })); tellIn(''); return; }
        }
      } catch (e) { tellIn(''); stage.fail(e); return; }
      tellIn(''); if (v.alive) await tell(stage, r).done;
    };
    // ---- 相簿、手電筒、我的二維碼 ----
    const album = (camera) => async () => {
      const [f] = await pick(camera ? { camera: 'environment' } : {}); if (!f || !v.alive) { start(); return; }
      busy = true; tellIn('找二維碼…');
      try {
        eye ||= await decoder(); const got = await decodeImage(f, eye); if (!v.alive) return; tellIn(got.length ? '' : '這張照片裡找不到二維碼。');
        if (got.length) { const id = got.length > 1 ? await stage.choose({ title: '要打開哪一個', items: got.map((x, i) => ({ id: String(i), title: what(x.text) })) }) : '0'; if (id != null) await handle(got[+id].text); }
      } catch (e) { tellIn(''); stage.fail(e); } finally { busy = false; again(); start(); }
    };
    const light = stage.run(async () => { const on = !torch; await track.applyConstraints({ advanced: [{ torch: on }] }); torch = on; paint(); });
    const tool = (glyph, label, fn, o = {}) => h('button.re-tool', { key: glyph, onclick: fn, 'aria-pressed': o.on, class: o.on && 'on' }, h('span', icon(glyph, 24)), label);
    const paint = () => {
      if (!v.alive) return; const bad = TROUBLE[state]; v.el.classList.toggle('blind', !!bad); video.classList.toggle('on', state === 'live');
      bar.replaceChildren(tool('image', '相簿', album()), ...(torch != null ? [tool('zap', '手電筒', light, { on: torch })] : []), tool('qr', '我的二維碼', () => myCode(stage)));
      pane.querySelector('.re-blind')?.remove(); if (bad) pane.append(h('div.re-blind', { role: 'alert' }, h('h2', bad[0]), h('p', bad[1]()), state !== 'none' && h('div', btn('再試一次', () => start(), { kind: 'main' }), matchMedia('(pointer:coarse)').matches && btn('拍一張', album(true)))));
    };
    const vis = () => { if (seen()) { if (!stream && state !== 'denied') start(); } else stop(); };
    for (const e of ['visibilitychange', 'wos:covered', 'wos:uncovered', 'wos:shown', 'wos:hidden']) { document.addEventListener(e, vis); v.on(() => document.removeEventListener(e, vis)); }
    addEventListener('pagehide', stop); v.on(() => { removeEventListener('pagehide', stop); stop(); eye?.stop(); });
    v.onHide(() => setTimeout(() => { if (stage.top !== v) stop(); }, 320)); v.onShow(() => { again(); start(); });
    navigator.permissions?.query?.({ name: 'camera' }).then((p) => { const f = () => { if (p.state === 'granted' && !stream) start(); }; p.addEventListener('change', f); v.on(() => p.removeEventListener('change', f)); }, () => { /* Safari 沒有這一項 */ });
    paint(); requestAnimationFrame(start);
  });
}
/** 選單上的一行字：認得的說是什麼，不認得的給原文 */
const what = (text) => { const r = readCode(text); return r.type === 'person' || r.type === 'code' ? '好友' : r.type === 'page' ? { join: '群聊', card: '自我介紹卡', list: '坑單', person: '名片', home: '個人主頁', workshop: '主題', moment: '動態' }[r.key] : r.type === 'url' ? r.url.host : text.slice(0, 40); };
/** 不是 WARMTH 的內容：原文攤開，要不要去由人決定 */
function tell(stage, r) {
  const link = r.type === 'url', s = stage.sheet({ title: link ? '外部連結' : '二維碼的內容', body: link ? [h('p.re-host', { 'data-no-hans': '' }, r.url.host), h('p.re-raw', { 'data-no-hans': '' }, r.text)] : h('p.re-raw.big', { 'data-no-hans': '' }, r.text || '（空白）'),
    foot: [btn('複製', stage.run(async () => stage.toast(await copy(r.text) ? '已複製' : '複製不了，請長按選取')), { kind: link ? undefined : 'main' }), link && btn('打開連結', () => { window.open(r.url.href, '_blank', 'noopener,noreferrer'); s.close(); }, { kind: 'main' })] });
  return s;
}
