// 名片的附加：粒子、音樂、二維碼、Live2D。用到才載入；縮圖與存圖不會有粒子、不載聲音。
//   extras(card, p, st) → { over 粒子層, music 音樂列, qr 二維碼 }     fx(canvas, { k, c, n }) → 停止函式
//   qrPlate(code, 寬) 　musicDisc(st, music, live, 顏色)　 figure(st, live)
// 粒子：整張卡只有一張畫布，最多 30 顆、每秒 30 格，看不到就停；減少動態、省電模式不播。看的人可以按一下關掉，這台裝置之後都不播。
// 音樂：只在按下去之後才下載與播放；離開這一頁就停。
import { h, svg, icon, css, qr, time, stageOf, btn } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';
import { qrReady } from '../social/add.mjs';
await css(import.meta.url, './free.css');

// ---------- 粒子 ----------
export const FX = { snow: ['雪', '#ffffff'], petal: ['花瓣', '#f3c6d2'], leaf: ['落葉', '#b98a5a'], rain: ['細雨', '#c5d6ea'], bubble: ['泡泡', '#d6e6f5'], star: ['星光', '#ffffff'], firefly: ['螢火', '#e9dc9a'], dust: ['微塵', '#e8e4da'], feather: ['羽毛', '#ffffff'] };
const KEY = 'warmth.cardfx', calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const isOff = () => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } }, setOff = (x) => { try { x ? localStorage.setItem(KEY, 'off') : localStorage.removeItem(KEY); } catch {} };
const rnd = (a, b) => a + Math.random() * (b - a);
const HOW = {
  snow: { n: 14, make: () => ({ s: rnd(1, 2.6), vx: rnd(-4, 4), vy: rnd(9, 20), a: rnd(.45, .95) }), draw: (g, o) => { g.beginPath(); g.arc(0, 0, o.s, 0, 7); g.fill(); } },
  petal: { n: 9, spin: 1, make: () => ({ s: rnd(4, 7), vx: rnd(-10, -2), vy: rnd(13, 24), a: rnd(.6, .95) }), draw: (g, o) => { g.scale(1, .55 + .45 * Math.sin(o.t * .9 + o.p)); g.beginPath(); g.moveTo(0, -o.s); g.bezierCurveTo(o.s, -o.s * .6, o.s * .8, o.s * .7, o.s * .15, o.s); g.lineTo(0, o.s * .75); g.lineTo(-o.s * .15, o.s); g.bezierCurveTo(-o.s * .8, o.s * .7, -o.s, -o.s * .6, 0, -o.s); g.fill(); } },
  leaf: { n: 7, spin: 1, make: () => ({ s: rnd(5, 8), vx: rnd(-12, 3), vy: rnd(13, 22), a: rnd(.6, .9) }), draw: (g, o) => { g.scale(.5 + .5 * Math.sin(o.t * .7 + o.p), 1); g.beginPath(); g.moveTo(0, -o.s); g.quadraticCurveTo(o.s * .9, 0, 0, o.s); g.quadraticCurveTo(-o.s * .9, 0, 0, -o.s); g.fill(); g.beginPath(); g.moveTo(0, o.s); g.lineTo(0, o.s * 1.4); g.lineWidth = .8; g.stroke(); } },
  rain: { n: 16, make: () => ({ s: rnd(8, 15), vx: -9, vy: rnd(120, 170), a: rnd(.2, .5) }), draw: (g, o) => { g.lineWidth = .8; g.beginPath(); g.moveTo(0, 0); g.lineTo(o.s * .07, -o.s); g.stroke(); } },
  bubble: { n: 8, make: () => ({ s: rnd(3, 10), vx: rnd(-3, 3), vy: rnd(-17, -8), a: rnd(.35, .75) }), draw: (g, o) => { g.lineWidth = .9; g.beginPath(); g.arc(0, 0, o.s, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, o.s * .68, 3.6, 4.5); g.stroke(); } },
  star: { n: 13, still: 1, make: () => ({ s: rnd(2, 5.5), vx: 0, vy: 0, a: 1 }), draw: (g, o) => { g.globalAlpha = Math.max(0, Math.sin(o.t * .8 + o.p)) ** 2 * .95; const s = o.s, q = s * .12; g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(q, -q, s, 0); g.quadraticCurveTo(q, q, 0, s); g.quadraticCurveTo(-q, q, -s, 0); g.quadraticCurveTo(-q, -q, 0, -s); g.fill(); } },
  firefly: { n: 9, make: () => ({ s: rnd(1.1, 2), vx: rnd(-5, 5), vy: rnd(-5, 5), a: 1 }), draw: (g, o) => { const f = Math.max(0, Math.sin(o.t * .7 + o.p)); g.globalAlpha = f * .9; g.beginPath(); g.arc(0, 0, o.s, 0, 7); g.fill(); g.globalAlpha = f * .16; g.beginPath(); g.arc(0, 0, o.s * 3.6, 0, 7); g.fill(); } },
  dust: { n: 16, make: () => ({ s: rnd(.6, 1.5), vx: rnd(-3, 3), vy: rnd(-6, -2), a: rnd(.3, .8) }), draw: (g, o) => { g.beginPath(); g.arc(0, 0, o.s, 0, 7); g.fill(); } },
  feather: { n: 5, spin: .5, make: () => ({ s: rnd(9, 14), vx: rnd(-7, 7), vy: rnd(8, 14), a: rnd(.55, .9) }), draw: (g, o) => { const s = o.s; g.rotate(Math.sin(o.t * .6 + o.p) * .8); g.beginPath(); g.moveTo(0, s); g.quadraticCurveTo(s * .62, 0, s * .1, -s); g.quadraticCurveTo(-s * .5, -s * .1, 0, s); g.fill(); g.globalAlpha *= .8; g.lineWidth = .7; g.beginPath(); g.moveTo(0, s * 1.3); g.quadraticCurveTo(s * .12, 0, s * .1, -s); g.stroke(); } }
};
export function fx(cv, o) {
  const H = HOW[o?.k]; if (!H || calm()) return () => {}; const c = /^#[0-9a-f]{6}/i.test(o.c || '') ? o.c.slice(0, 7) : FX[o.k][1], g = cv.getContext('2d'), L = Array.from({ length: Math.round(H.n * [.6, 1, 1.7][Math.max(1, Math.min(3, o.n || 2)) - 1]) }, () => ({ ...H.make(), x: rnd(0, 360), y: rnd(0, 480), r: H.spin ? rnd(0, 6) : 0, vr: H.spin ? rnd(-.5, .5) * H.spin : 0, p: rnd(0, 6.28), t: 0 }));
  let on = true, seen = true, last = 0, raf = 0; const io = 'IntersectionObserver' in window ? new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; if (seen) kick(); }) : null; io?.observe(cv);
  const tick = (t) => {
    raf = 0; if (!on) return; if (!cv.isConnected && last) return stop(); if (!seen) return; raf = requestAnimationFrame(tick); if (t - last < 32) return; const dt = Math.min(.1, last ? (t - last) / 1000 : .03); last = t;
    const w = Math.round((cv.clientWidth || 360) * Math.min(2, devicePixelRatio || 1)); if (cv.width !== w) { cv.width = w; cv.height = Math.round(w * (cv.clientHeight || 480) / (cv.clientWidth || 360)); } const k = w / 360, hh = cv.height / k;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
    for (const q of L) { q.t += dt; q.x += (q.vx + (H.still ? 0 : Math.sin(q.t * .8 + q.p) * 5)) * dt; q.y += q.vy * dt; q.r += q.vr * dt; if (q.y > hh + 20) { q.y = -16; q.x = rnd(0, 380); } if (q.y < -20) { q.y = hh + 16; q.x = rnd(0, 360); } if (q.x < -20) q.x = 376; if (q.x > 380) q.x = -16; g.setTransform(k, 0, 0, k, q.x * k, q.y * k); g.rotate(q.r); g.globalAlpha = q.a; g.fillStyle = g.strokeStyle = c; H.draw(g, q); }
  };
  const kick = () => { if (on && !raf) raf = requestAnimationFrame(tick); }, stop = () => { on = false; cancelAnimationFrame(raf); io?.disconnect(); };
  kick(); return stop;
}
export const fxLayer = (o, key = '') => h('canvas.pc-fx', { key: 'fx' + key + JSON.stringify(o), keep: true, 'aria-hidden': 'true', 'data-snap': 'off', ref: (el) => { if (el.dataset.on) return; el.dataset.on = 1; fx(el, o); } });

// ---------- 音樂 ----------
function tune(st, m) {
  if (st.tune?.id === m.snd) return st.tune; st.tune?.stop(); const t = { id: m.snd, on: false, busy: false, bad: false, at: 0, len: m.secs || 0, au: null, subs: new Set() }, tell = () => { for (const f of [...t.subs]) if (f() === false) t.subs.delete(f); };
  t.stop = () => { t.au?.pause(); t.on = false; };
  t.flip = async () => {
    if (t.busy) return; if (t.on) { t.stop(); tell(); return; } t.bad = false;
    if (!t.au) { t.busy = true; tell(); try { const a = new Audio(await mediaURL(m.snd)); a.volume = .75; a.ontimeupdate = () => { t.at = a.currentTime; if (Number.isFinite(a.duration)) t.len = a.duration; if (!t.subs.size) t.stop(); tell(); }; a.onended = () => { t.on = false; t.at = 0; tell(); }; a.onpause = () => { if (t.on && !a.ended) { t.on = false; tell(); } }; t.au = a; } catch { t.bad = true; } t.busy = false; }
    if (t.au) try { await t.au.play(); t.on = true; } catch { t.bad = true; } tell();
  };
  return (st.tune = t);
}
/** 綁在節點上：節點還在畫面上才更新；全部不在了，下一次更新時會自己停 */
const bind = (t, put) => (el) => { if (el.__tune === t) return; el.__tune = t; const f = () => { if (!el.isConnected || el.__tune !== t) return false; put(el); return true; }; t.subs.add(f); put(el); };
const face = (t) => (t.busy ? 'hourglass' : t.on ? 'pause' : 'play'), label = (t, m) => (t.on ? '暫停' : '播放') + (m.t || '音樂');
const swap = (el, t) => { const f = face(t); if (el.dataset.f !== f) { el.dataset.f = f; el.replaceChildren(icon(f, 20)); } };
export function songBar(st, m, live) {
  const t = tune(st, m), put = (el) => { const b = el.firstChild; swap(b, t); b.setAttribute('aria-label', label(t, m)); el.querySelector('.bar > i').style.transform = 'scaleX(' + (t.len ? Math.min(1, t.at / t.len) : 0) + ')'; el.querySelector('time').textContent = t.bad ? '無法播放' : time.track(t.on || t.at ? t.at : t.len); };
  return h('div.pc-song', { key: 'song' + m.snd + m.t + m.by, keep: true, 'data-snap': 'off', ref: bind(t, put) }, h('button', { type: 'button', onclick: () => live && t.flip() }), h('div', h('b', m.t || '背景音樂'), m.by && h('small', m.by), h('span.bar', h('i'))), h('time'));
}
export function musicDisc(st, m, live, c) {
  const t = tune(st, m), kids = [h('span.ic'), h('span.tt', h('b', m.t || '音樂'), m.by && h('small', m.by))], put = (el) => { swap(el.firstChild, t); if (live) el.setAttribute('aria-label', label(t, m)); };
  return live ? h('button.fr-disc', { key: 'd' + m.snd + m.t + m.by, keep: true, style: { color: c }, ref: bind(t, put), onclick: () => t.flip() }, kids) : h('span.fr-disc', { key: 'd' + m.snd + m.t + m.by + c, keep: true, style: { color: c }, ref: bind(t, put) }, kids);
}

// ---------- 二維碼 ----------
export const linkOf = (code) => new URL('index.html?card=' + encodeURIComponent(code), new URL('..', new URL('.', document.baseURI))).href;
/** 白底、四周留白超過四格、深色方塊、不透明：放在哪一種底上都掃得到 */
export function qrPlate(code) { return h('div.fr-qr', { key: 'qr' + code, keep: true, ref: (el) => { if (el.dataset.on) return; el.dataset.on = 1; el.__q = qrReady().then(() => el.replaceChildren(qr(linkOf(code), { label: '名片二維碼', level: 'M' })), () => { el.dataset.on = ''; }); } }); }

// ---------- Live2D（只有隨 App 附上、可以再散布的這一個） ----------
const OS = new URL('../', import.meta.url), HOME = new URL('../assets/live2d/dafeiyu/', OS).href;
let l2d = null; const engine = () => (l2d ||= (async () => { const k = document.createElement('link'); k.rel = 'stylesheet'; k.href = new URL('l2d.css', OS).href; document.head.append(k); if (!window.YWLive2D) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('l2d.js', OS).href; s.onload = ok; s.onerror = () => no(new Error('角色沒有載入，請檢查網路。')); document.head.append(s); }); return window.YWLive2D; })().catch((e) => { l2d = null; throw e; }));
/** 在名片上播放。同意載入官方程式、下載進度、失敗原因都由這裡說：引擎自己的面板是給整頁用的，塞進卡片上這一小塊會擠壞 */
export function figure(st, live) {
  const start = async (e) => {
    const el = e.currentTarget, stage = stageOf(el); if (el.dataset.on || !stage) return; el.dataset.on = 1; const tag = el.querySelector('.go'), img = el.querySelector('img'); let hd = null;
    const say = (t) => { tag.hidden = !t; tag.textContent = t; }, off = (why) => { hd?.destroy?.(); el.querySelector('.host')?.remove(); delete el.dataset.on; el.__end = null; img.style.visibility = ''; say('點一下播放'); if (why) stage.toast(why); };
    try {
      say('準備中'); const L = await engine(); if (!L.supported()) return off('這台裝置無法播放 Live2D');
      if (!L.consent.given()) {
        const T = L.consent.terms, s = stage.sheet({ title: '播放 Live2D', body: [h('p.so-lead', '角色由 Live2D 公司的程式驅動，同意後從官方網站載入。首次下載約 12 MB，播放時較耗電。'), h('p.fr-terms', h('a', { href: T.zh, target: '_blank', rel: 'noopener noreferrer' }, '授權條款'), h('a', { href: T.en, target: '_blank', rel: 'noopener noreferrer' }, '英文版條款'))], foot: (l) => [btn('取消', () => l.close()), btn('同意並播放', () => l.close('ok'), { kind: 'main' })] });
        if ((await s.done) !== 'ok') return off(); L.consent.grant();
      }
      if (!el.isConnected) return; const host = h('span.host'); el.append(host); say('載入中');
      hd = L.mount(host, { characterId: 'dafeiyu', stage: { type: 'live2d', model: HOME + 'dafeiyu.model3.json', profile: HOME + 'profile.json', poster: HOME + 'poster.webp' }, framing: 'full', ui: false,
        onProgress: (p) => say(p.building || !p.total ? '載入中' : '載入中 ' + Math.round(p.loaded / p.total * 100) + '%'),
        onState: (x) => { if (x.state === 'ready') { img.style.visibility = 'hidden'; say(''); } else if (x.state === 'error' || x.state === 'lost') setTimeout(() => off({ core: '連不上 Live2D 官方網站，請稍後再試', offline: '網路中斷，角色沒有載入完成' }[x.reason] || '角色沒有載入，請稍後再試')); } });
      el.__end = () => hd?.destroy?.();
    } catch (x) { off(); stage.fail(x); }
  };
  const kids = [h('img', { src: HOME + 'poster.webp', alt: '大肥魚', loading: live ? 'lazy' : null }), live && h('span.go', '點一下播放')];
  return live ? h('div.fr-l2d', { key: 'l2d', keep: true, role: 'button', tabindex: '0', 'aria-label': '播放 Live2D', gone: (n) => n.__end?.(), onclick: start, onkeydown: (e) => { if (e.key === 'Enter') start(e); } }, kids) : h('div.fr-l2d', { key: 'l2ds', keep: true }, kids);
}

export function extras(c, p, st) {
  const L = c.look || {}, can = st.live && !calm(), run = L.fx?.k && HOW[L.fx.k] && can, off = isOff(), free = Array.isArray(L.layout);
  return {
    over: run ? [!off && fxLayer(L.fx), h('button.pc-fxb', { key: 'fxb', 'data-snap': 'off', 'aria-label': off ? '開啟動態' : '關閉動態', title: off ? '開啟動態' : '關閉動態', onclick: () => { setOff(!off); st.draw(); } }, icon(off ? 'sparkles' : 'pause', 18))] : null,
    music: L.music?.snd && !(free && L.layout.some((x) => x.t === 'music')) ? songBar(st, L.music, p.live) : null,
    qr: L.opt?.qr && c.code ? h('div.pc-qrs', { key: 'qrs' }, qrPlate(c.code), h('span', '掃描查看名片')) : null
  };
}
/** 存圖之前：二維碼畫好了沒 */
export const settle = (el) => Promise.all([...el.querySelectorAll('.fr-qr')].map((x) => x.__q));
export { svg };
