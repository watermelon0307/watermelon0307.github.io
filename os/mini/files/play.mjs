// 聽的和看的。聲音是一條記錄紙，針走到哪裡就畫到哪裡，按住可以拖；影片按下去才下載。
import { h, icon, paint, pic, progress, time } from '../../social/kit.mjs';
import { urlOf, thumbOf } from './take.mjs';

/** 只在真的放上畫面的時候做一次，之後重畫都不動它（播到一半的聲音、影片才不會停） */
export const mount = (fn, props) => ({ ...props, keep: true, ref: (el) => queueMicrotask(() => { if (el.isConnected && !el.__on) { el.__on = true; fn(el); } }) });
let now = null;   // 一次只放一個
const RATES = [1, 1.5, 2, .75];

/** 聲音。v 是檔案的那一版，w 是它在的那一頁：那一頁關掉就停 */
export function tape(app, v, w) {
  return h('div.files-tape', mount((el) => {
    const bars = v.data.v?.length ? v.data.v : null, a = new Audio(); let ready = null, secs = v.data.d || 0, rate = 0, drag = null, wait = ''; a.preload = 'auto';
    const at = () => (drag ?? (secs ? a.currentTime / secs : 0)), wave = h('div.files-wave', { role: 'slider', tabindex: '0', 'aria-label': '播到哪裡', 'aria-valuemin': 0, 'aria-valuemax': 100, class: !bars && 'plain' }, (bars || Array(48).fill(.12)).map((x) => h('i', { style: { height: Math.max(4, x * 100) + '%' } })), h('b'));
    const from = h('time'), to = h('time'), big = h('button.files-play', { onclick: app.run(toggle) }), pace = h('button.files-rate', { 'aria-label': '播放速度', onclick: () => { rate = (rate + 1) % RATES.length; a.playbackRate = RATES[rate]; show(); } }), say = h('div.files-wait');
    const jump = (s) => { if (!ready) return; a.currentTime = Math.max(0, Math.min(secs, a.currentTime + s)); show(); };
    const show = () => { const p = Math.min(1, at()), n = wave.children.length - 1; [...wave.children].forEach((x, i) => { if (i < n) x.classList.toggle('past', (i + .5) / n <= p); }); wave.lastChild.style.left = p * 100 + '%'; wave.setAttribute('aria-valuenow', String(Math.round(p * 100))); wave.setAttribute('aria-valuetext', time.track(p * secs)); paint(from, time.track(p * secs)); paint(to, secs ? time.track(secs) : ''); paint(big, icon(a.paused ? 'play' : 'pause', 26)); big.setAttribute('aria-label', a.paused ? '播放' : '暫停'); paint(pace, RATES[rate] + '×'); paint(say, wait || null); };
    async function load() { ready ||= urlOf(v, (n, of) => { wait = of > 1 ? progress(n, of, { label: '正在拿檔案' }) : ''; show(); }).then((u) => new Promise((ok, no) => { a.onloadedmetadata = () => { if (Number.isFinite(a.duration)) secs = a.duration; ok(); }; a.onerror = () => no(new Error('這個聲音在這裡播不出來，下載之後再聽。')); a.src = u; a.load(); })).finally(() => { wait = ''; show(); }); ready.catch(() => { ready = null; }); return ready; }
    async function toggle() { if (!a.paused) { a.pause(); return; } await load(); if (now && now !== a) now.pause(); now = a; a.playbackRate = RATES[rate]; try { await a.play(); } catch (e) { if (e.name !== 'NotAllowedError') throw e; } }   // 下載太久，iPhone 會要再點一次
    const to_ = (e) => { const r = wave.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
    wave.addEventListener('pointerdown', (e) => { drag = to_(e); try { wave.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } show(); }); wave.addEventListener('pointermove', (e) => { if (drag != null) { drag = to_(e); show(); } });
    const end = async (e) => { if (drag == null) return; const p = e.type === 'pointercancel' ? null : drag; if (p != null) try { await load(); a.currentTime = p * secs; } catch (x) { app.stage.fail(x); } drag = null; show(); }; wave.addEventListener('pointerup', end); wave.addEventListener('pointercancel', end);
    wave.addEventListener('keydown', (e) => { const s = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (s) { e.preventDefault(); load().then(() => jump(s), (x) => app.stage.fail(x)); } });
    for (const e of ['play', 'pause', 'timeupdate', 'seeked']) a.addEventListener(e, show); a.addEventListener('ended', () => { a.currentTime = 0; show(); }); el.__stop = () => { a.pause(); a.removeAttribute('src'); a.load(); }; w.on(el.__stop);
    paint(el, h('div.paper', wave, h('div.time', from, to)), h('div.keys', pace, h('button.files-hop', { 'aria-label': '往回 15 秒', onclick: () => jump(-15) }, icon('undo', 20), h('i', '15')), big, h('button.files-hop', { 'aria-label': '往前 15 秒', onclick: () => jump(15) }, icon('redo', 20), h('i', '15')), h('span')), say); show();
  }, { key: 'tape' + v.id, gone: (el) => el.__stop?.() }));
}

/** 影片：先給封面，按了才下載，下載好就播 */
export function screen(app, v, w) {
  const d = v.data, r = d.w ? Math.max(.62, d.w / d.h) : 16 / 9;
  return h('div.files-film', mount((el) => {
    let busy = false; const face = (n, of) => paint(el, d.t ? pic(thumbOf({ v }), { key: 'p' }) : null, h('button', { 'aria-label': '播放影片', onclick: go }, busy ? h('span.wait', progress(n || 0, of || 1, { label: '正在拿影片' })) : icon('play', 30)));
    async function go() { if (busy) return; busy = true; face(); try { const u = await urlOf(v, (n, of) => { if (el.isConnected) face(n, of); }); if (!el.isConnected) return; const film = h('video', { controls: true, playsinline: true, preload: 'auto' }); film.addEventListener('play', () => { if (now && now !== film) now.pause(); now = film; }); film.addEventListener('error', () => { busy = false; face(); app.toast('這個影片在這裡播不出來，下載之後再看。'); }); film.src = u; el.replaceChildren(film); el.__stop = () => { film.pause(); film.removeAttribute('src'); film.load(); }; film.play().catch(() => {}); } catch (e) { busy = false; face(); app.stage.fail(e); } }
    face(); w.on(() => el.__stop?.());
  }, { key: 'film' + v.id, style: { aspectRatio: String(r) }, gone: (el) => el.__stop?.() }));
}
