// 掃一掃：相機對準二維碼，或從相簿選一張。
//   openScan(stage)          全螢幕取景
//   readCode(text)           把掃到的字分成：好友、邀請、自我介紹卡、群邀請、其他
//   openCode(stage, 分好的)  打開那個人、那張名片、那個群；不是這三種回 false
//   decodeImage(file)        從圖片讀二維碼；沒有回 null
// 瀏覽器有 BarcodeDetector 就用它，沒有就用 vendor/jsqr（用到才載入）。畫面只在這台裝置上辨識，不上傳、不存檔。
// 一定要成立的事：離開、被蓋住、掃到就關鏡頭；不是自己網站的網址只顯示文字，不打開。
import { h, svg, icon, btn, empty, copy, css } from './kit.mjs';
import { openPerson } from './person.mjs';
import { go } from './go.mjs';
await css(import.meta.url, './scan.css');

// ---------- 認得哪些內容 ----------
const site = () => { try { return new URL(window.top.YOWEN_AUTH_CONFIG?.siteUrl || location.origin).host; } catch { return location.host; } };
const CODE = /^[2-9A-HJ-NP-Z]{8}$|^[2-9A-HJ-NP-Z]{10}$/i;
/** { kind:'person'|'card'|'group'|'text', … } */
export function readCode(text) {
  const s = String(text || '').trim(), old = /^warmth:friend:([\w-]{6,20})$/i.exec(s);
  if (old) return { kind: 'person', by: 'qr', key: old[1] };
  if (CODE.test(s)) return { kind: 'person', by: s.length === 8 ? 'qr' : 'invite', key: s };
  let u = null; try { u = new URL(s); } catch { u = null; }
  if (u && /^https?:$/.test(u.protocol) && [location.host, site(), 'watermelon0307.github.io'].includes(u.host)) {
    const q = u.searchParams, add = q.get('add'), card = q.get('card'), group = q.get('group');
    if (add && CODE.test(add)) return { kind: 'person', by: add.length === 8 ? 'qr' : 'invite', key: add };
    if (card && /^[\w-]{6,40}$/.test(card)) return { kind: 'card', code: card };
    if (group && /^[\w-]{6,40}$/.test(group)) return { kind: 'group', code: group };
  }
  return { kind: 'text', text: s, link: !!u && /^https?:$/.test(u.protocol) };
}
export function openCode(stage, r) {
  if (r.kind === 'person') openPerson(stage, { by: r.by, key: r.key });
  else if (r.kind === 'card') go(stage, 'card', { code: r.code });
  else if (r.kind === 'group') go(stage, 'joingroup', { code: r.code });
  else return false;
  return true;
}

// ---------- 辨識 ----------
let native = null, lib = null;
async function detector() {
  if (native !== null) return native;
  native = false;
  try { if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code')) native = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch { native = false; }
  return native;
}
const jsqr = () => window.jsQR ? Promise.resolve(window.jsQR) : lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../vendor/jsqr/jsQR.js', import.meta.url).href; s.onload = () => ok(window.jsQR); s.onerror = () => { lib = null; no(new Error('掃描功能沒有載入，檢查網路後再試一次。')); }; document.head.append(s); });
const canvas = document.createElement('canvas');
/** 讀一格畫面。src 可以是 video、圖片；{ sx, sy, sw, sh } 是要看的範圍，side 是縮到多大。回傳 { text, box:[x,y,w,h]（0–1，相對於範圍） } 或 null */
async function look(src, { sx, sy, sw, sh }, side, both) {
  const k = Math.min(1, side / Math.max(sw, sh)), w = Math.max(1, Math.round(sw * k)), hh = Math.max(1, Math.round(sh * k));
  canvas.width = w; canvas.height = hh; const g = canvas.getContext('2d', { willReadFrequently: true }); g.drawImage(src, sx, sy, sw, sh, 0, 0, w, hh);
  const box = (ps) => { const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys); return [x / w, y / hh, (Math.max(...xs) - x) / w, (Math.max(...ys) - y) / hh]; };
  const d = await detector();
  if (d) { try { const r = (await d.detect(canvas)).find((x) => x.rawValue); if (r) return { text: r.rawValue, box: box(r.cornerPoints) }; if (!both) return null; } catch { native = false; } }
  const r = (await jsqr())(g.getImageData(0, 0, w, hh).data, w, hh, { inversionAttempts: both ? 'attemptBoth' : 'dontInvert' });
  return r?.data ? { text: r.data, box: box([r.location.topLeftCorner, r.location.topRightCorner, r.location.bottomLeftCorner, r.location.bottomRightCorner]) } : null;
}
export async function decodeImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('這張圖讀不出來，換一張試試。')); i.src = url; });
    const all = { sx: 0, sy: 0, sw: im.naturalWidth, sh: im.naturalHeight };
    // 截圖裡的碼通常很大，照片裡的可能很小：從小張看到大張，找到就停
    for (const side of [720, 1200, 480, 2000]) { const r = await look(im, all, side, true); if (r) return r.text; if (Math.max(all.sw, all.sh) <= side && side >= 1200) break; }
    return null;
  } finally { URL.revokeObjectURL(url); }
}

const corners = () => svg('svg', { viewBox: '0 0 252 252', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M2 44V32A30 30 0 0 1 32 2h12M208 2h12a30 30 0 0 1 30 30v12M250 208v12a30 30 0 0 1-30 30h-12M44 250H32A30 30 0 0 1 2 220v-12' }));

export function openScan(stage) {
  let media = null, track = null, timer = 0, state = 'wait', torch = false, canTorch = false, turn = 0;
  return stage.push((v) => {
    const video = h('video', { playsinline: true, muted: true, autoplay: true, 'aria-label': '相機畫面' }), still = h('canvas', { hidden: true }), frame = h('div.sn-frame', corners(), h('i')), tip = h('p.sn-tip', { role: 'status' }, '對準二維碼');
    const cam = h('div.sn-cam', video, still, frame, tip); video.setAttribute('muted', ''); v.title('掃一掃'); v.el.prepend(cam);

    const stop = () => { turn++; clearTimeout(timer); media?.getTracks().forEach((t) => t.stop()); media = track = null; torch = canTorch = false; video.srcObject = null; video.classList.remove('on'); };
    const set = (s) => { state = s; const dark = s === 'wait' || s === 'live' || s === 'hit'; v.el.classList.toggle('sn', dark); cam.hidden = !dark; v.redraw(); };
    /** 看得到的那一塊（object-fit: cover 會切掉一部分） */
    const seen = () => { const vw = video.videoWidth, vh = video.videoHeight, W = cam.clientWidth, H = cam.clientHeight, k = Math.max(W / vw, H / vh), w = W / k, hh = H / k; return { sx: (vw - w) / 2, sy: (vh - hh) / 2, sw: w, sh: hh }; };
    const found = async (r) => {
      clearTimeout(timer); const z = seen(); still.width = Math.round(z.sw); still.height = Math.round(z.sh); still.getContext('2d').drawImage(video, z.sx, z.sy, z.sw, z.sh, 0, 0, still.width, still.height); still.hidden = false; stop();
      try { navigator.vibrate?.(35); } catch { /* 沒有震動 */ }
      const [x, y, w, hh] = r.box, W = cam.clientWidth, H = cam.clientHeight, side = Math.max(w * W, hh * H) + 28;
      frame.classList.add('hit'); frame.style.transform = `translate3d(${(x + w / 2) * W - W / 2}px, ${(y + hh / 2) * H - H * .43}px, 0) scale(${(side / 252).toFixed(3)})`; tip.hidden = true;
      set('hit'); await new Promise((ok) => setTimeout(ok, 320)); if (v.alive) use(r.text);
    };
    const tick = async (me) => {
      if (me !== turn || !v.alive) return;
      try { if (video.readyState >= 2 && video.videoWidth) { const r = await look(video, seen(), 800, false); if (me !== turn || !v.alive) return; if (r) { found(r); return; } } } catch (e) { if (me === turn) { stop(); stage.fail(e); set('off'); } return; }
      timer = setTimeout(tick, 150, me);
    };
    const start = async () => {
      if (media || !v.alive) return; stop(); const me = turn; still.hidden = true; tip.hidden = false; frame.classList.remove('hit'); frame.style.transform = ''; set('wait');
      if (!navigator.mediaDevices?.getUserMedia) { set('none'); return; }
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } } });
        if (me !== turn || !v.alive) { s.getTracks().forEach((t) => t.stop()); return; }
        media = s; track = s.getVideoTracks()[0]; video.srcObject = s; await video.play().catch(() => {}); video.classList.add('on');
        try { canTorch = !!track.getCapabilities?.().torch; } catch { canTorch = false; }
        set('live'); tick(me);
      } catch (e) { if (me === turn && v.alive) set(e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'denied' : 'none'); }
    };
    /** 掃到的內容要去哪裡 */
    const use = (text) => {
      const r = readCode(text);
      if (!openCode(stage, r)) { const s = stage.sheet({ title: '掃描結果', body: [h('p.sn-text', { 'data-no-hans': '' }, r.text), r.link && h('p.so-note', '外部網址不會自動打開，請確認來源')], foot: btn('複製', async () => { stage.toast((await copy(r.text)) ? '已複製' : '複製不了，請長按選取'); s.close(); }, { icon: 'copy', block: true }), onClose: () => { if (state !== 'live') start(); } }); }
    };
    const album = stage.run(async () => {
      const { pick } = await import('./media.mjs'), [f] = await pick({ accept: 'image/*' }); if (!f) return;
      const text = await decodeImage(f); if (!v.alive) return;
      if (!text) { stage.toast('這張圖沒有二維碼'); return; }
      stop(); use(text);
    });
    const light = stage.run(async () => { torch = !torch; try { await track.applyConstraints({ advanced: [{ torch }] }); } catch { torch = false; canTorch = false; stage.toast('手電筒打不開'); } v.redraw(); });
    const mine = stage.run(async () => (await import('./add.mjs')).myCode(stage));
    const tool = (glyph, label, fn, on) => h('button', { key: glyph, onclick: fn, 'aria-pressed': on }, h('span', icon(glyph)), h('span', label));

    v.draw(() => {
      const dark = state === 'wait' || state === 'live' || state === 'hit';
      if (dark) return h('div.sn-tools', { key: 'tools' }, tool('image', '相簿', album), canTorch && tool('flashlight', '手電筒', light, torch), tool('qr', '我的二維碼', mine));
      const no = state === 'denied';
      return h('div', { key: 'no', style: { paddingTop: '72px' } }, empty({ icon: 'camera', title: no ? '沒有相機權限' : state === 'off' ? '掃描已停止' : '無法使用相機', text: no ? '可從相簿選圖，或到系統設定允許相機。' : '可從相簿選擇有二維碼的圖片。', action: { label: '從相簿選', icon: 'image', onclick: album } }),
        h('div', { style: { textAlign: 'center' } }, btn('再試一次', start, { kind: 'text' })));
    });
    // 離開、被別的畫面蓋住就關鏡頭，回來再打開
    const pause = () => { if (media) { stop(); set('wait'); } }, back = () => { if (stage.top === v && !stage.layers.length && !document.hidden && state === 'wait') start(); };
    const evs = [['visibilitychange', () => (document.hidden ? pause() : back())], ['wos:hidden', pause], ['wos:covered', pause], ['wos:shown', back], ['wos:uncovered', back]];
    evs.forEach(([e, f]) => document.addEventListener(e, f)); v.on(() => { evs.forEach(([e, f]) => document.removeEventListener(e, f)); stop(); });
    v.onHide(pause); v.onShow(() => { if (state !== 'denied' && state !== 'none') start(); });
    start();
  });
}
