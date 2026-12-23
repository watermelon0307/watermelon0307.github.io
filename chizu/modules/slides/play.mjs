// 播放。鍵盤、簡報筆、滑鼠、手指都能換頁。畫面上只有投影片，動一下滑鼠（或點一下）才出現工具列。
import { html, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { IconBtn, Btn, menu, sheet, toast, cx, reduced, useLatest } from '../../core/ui.mjs';
import { go, useBare } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { deckOf } from './deck.mjs';
import { sceneOf } from './scene.mjs';
import { nameOf } from './model.mjs';
import { patch, Thumb, urlNow, drawStamp } from './page.mjs';
import { swapLayers, showStep, settle } from './motion.mjs';
import { Ink, PENS } from './ink.mjs';
import { openLink, endState, remotes } from './link.mjs';
import { clock, Result } from './practice.mjs';

const LINKS = { links: true }, scan = (deck, i, d) => { for (let k = i + d; k >= 0 && k < deck.slides.length; k += d) if (!deck.slides[k].skip) return k; return -1; };
/** 投影的那一塊。換張時疊一層新的上去，動畫做完再拿掉舊的 */
export function Screen({ deck, at, children, dim }) {
  const box = useRef(), layers = useRef(), cur = useRef(null), [size, set] = useState([0, 0]), scene = sceneOf(deck, at.i), stamp = drawStamp(), k = Math.min(size[0] / scene.W, size[1] / scene.H) || 0;
  useLayoutEffect(() => { const el = box.current, on = () => set([el.clientWidth, el.clientHeight]); on(); const ro = new ResizeObserver(on); ro.observe(el); return () => ro.disconnect(); }, []);
  useLayoutEffect(() => {
    if (!k) return; const host = layers.current, was = cur.current, sid = scene.slide.id;
    if (was && was.sid === sid && was.turn === at.turn) { patch(was.paper, scene, LINKS); show(was.paper, at.step, reduced.peek() || at.dir < 0); return; }
    settle(host, was?.el); const el = Object.assign(document.createElement('div'), { className: 'sl-layer', innerHTML: '<div class="sl-paper"></div>' }), paper = el.firstElementChild; Object.assign(paper.style, { width: scene.W + 'px', height: scene.H + 'px' });
    host.append(el); patch(paper, scene, LINKS); show(paper, at.step, true); cur.current = { sid, el, paper, turn: at.turn, trans: scene.slide.trans || deck.trans || 'fade' };
    if (was) swapLayers(was.el, el, reduced.peek() || dim ? 'none' : at.dir < 0 ? was.trans : cur.current.trans, at.dir);
  }, [scene, k > 0, stamp, at.step, at.turn]);
  // 演講者自己看：還沒出現的先淡淡地給看到
  const show = (paper, n, still) => { if (!dim) return showStep(paper, n, still); for (const el of paper.querySelectorAll('[data-b]')) el.style.opacity = +el.dataset.b <= n ? '' : '.22'; };
  return html`<div class="sl-screen" ref=${box}><div class="sl-show" style=${{ width: scene.W * k + 'px', height: scene.H * k + 'px', '--k': k }}><div class="sl-layers" ref=${layers} />${children}</div></div>`;
}
/** 先把下一張的圖和圖表準備好，按下去才不會閃一下 */
const warm = (deck, i) => { if (i < 0) return; const s = sceneOf(deck, i); s.els.forEach((e) => e.k === 'img' && urlNow(e.src)); const t = document.createElement('div'); patch(t, s, LINKS); };

export function Play({ id, query = {} }) {
  useBare(true); const deck = deckOf(id), n = deck.slides.length, practice = query.practice === '1', first = Math.max(0, scan(deck, -1, 1)), [at, setAt] = useState(() => ({ i: query.at ? Math.max(0, Math.min(n - 1, +query.at - 1 || 0)) : first, step: 0, dir: 1, turn: 0, end: false }));
  const [black, setBlack] = useState(''), [tool, setTool] = useState(''), [pen, setPen] = useState(PENS[0][0]), [ink, setInk] = useState({}), [bar, setBar] = useState(true), [over, setOver] = useState(null), [typed, setTyped] = useState(''), [run, setRun] = useState(!!deck.auto?.on), [result, setResult] = useState(null), [now, tick] = useState(Date.now());
  const root = useRef(), dot = useRef(), hide = useRef(), touch = useRef(null), began = useRef(Date.now()), times = useRef({ per: {}, sid: null, from: Date.now() }), link = useRef(null), full = useRef(false), i = Math.min(at.i, n - 1), slide = deck.slides[i], scene = sceneOf(deck, i), auto = deck.auto?.on;
  // ── 換張 ──
  const move = (d) => setAt((s) => {
    const steps = sceneOf(deck, s.i).steps; if (d > 0) { if (s.end) return s; if (s.step < steps) return { ...s, step: s.step + 1, dir: 1 }; const k = scan(deck, s.i, 1); return k >= 0 ? { i: k, step: 0, dir: 1, turn: s.turn + 1 } : auto && deck.auto.loop ? { i: first, step: 0, dir: 1, turn: s.turn + 1 } : { ...s, end: true }; }
    if (s.end) return { ...s, end: false }; if (s.step > 0) return { ...s, step: s.step - 1, dir: -1 }; const k = scan(deck, s.i, -1); return k < 0 ? s : { i: k, step: sceneOf(deck, k).steps, dir: -1, turn: s.turn + 1 };
  });
  const jump = (k) => { setOver(null); setBlack(''); setAt((s) => ({ i: Math.max(0, Math.min(n - 1, k)), step: 0, dir: k >= s.i ? 1 : -1, turn: s.turn + 1 })); }, next = () => { if (black) return setBlack(''); if (at.end) return leave(); move(1); }, prev = () => (black ? setBlack('') : move(-1));
  const count = () => { const t = times.current, x = Date.now(); if (t.sid) t.per[t.sid] = (t.per[t.sid] || 0) + x - t.from; t.from = x; }, restart = () => { began.current = Date.now(); times.current = { per: {}, sid: slide.id, from: Date.now() }; tick(Date.now()); say(); };
  const leave = () => { if (practice && !result) { count(); const all = times.current.per, total = Object.values(all).reduce((a, b) => a + b, 0); if (total > 3000) return setResult({ at: new Date().toISOString(), total, per: { ...all } }); } if (document.fullscreenElement) { full.current = false; document.exitFullscreen().catch(() => {}); } go(`#/slides/${id}?at=${i + 1}`, { replace: true }); };
  const toggleFull = () => { if (document.fullscreenElement) { full.current = false; document.exitFullscreen(); } else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast('這個瀏覽器不讓網頁全螢幕', { tone: 'warn' })); else toast('這個瀏覽器不讓網頁全螢幕。加到主畫面再打開就會是滿版', { tone: 'warn' }); };
  // ── 和演講者視窗、手機同步 ──
  const nx = scan(deck, i, 1), say = () => link.current?.send({ t: 'state', i, step: at.step, steps: scene.steps, n, end: !!at.end, black, began: began.current, title: titleOf(deck), name: nameOf(slide, i), notes: slide.notes || '', next: nx < 0 ? '' : nameOf(deck.slides[nx], nx) });
  const heard = useLatest((m) => { if (m.t === 'hello') say(); else if (m.t === 'ink') setInk((x) => ({ ...x, [m.sid]: m.list })); else if (m.t === 'laser') point(m.x == null ? null : [m.x, m.y]); else if (m.t === 'cmd') ({ next, prev, black: () => setBlack(black ? '' : 'b'), go: () => jump(m.i), leave, restart })[m.do]?.(); });
  useEffect(() => { link.current = openLink(id, (m) => heard.current(m)); say(); return () => { link.current.send({ t: 'bye' }); endState(); link.current.close(); }; }, []);
  useEffect(say, [i, at.step, at.end, black, deck.slides]);
  useEffect(() => { count(); times.current.sid = slide.id; const t = setTimeout(() => { warm(deck, scan(deck, i, 1)); }, 500); return () => clearTimeout(t); }, [slide.id]);
  // ── 自動播放 ──
  useEffect(() => { if (!auto || !run || at.end || black || over !== null || tool === 'pen') return; const t = setTimeout(() => move(1), Math.max(1000, ((deck.auto.sec || 8) * 1000) / (scene.steps + 1))); return () => clearTimeout(t); }, [auto, run, at, black, over, tool, deck.auto?.sec]);
  useEffect(() => { if (!practice || result) return; const t = setInterval(() => tick(Date.now()), 1000); return () => clearInterval(t); }, [practice, result]);
  // ── 工具列、雷射點 ──
  const wake = () => { setBar(true); clearTimeout(hide.current); hide.current = setTimeout(() => setBar(false), 2600); }, point = (p) => { const el = dot.current; if (!el) return; el.style.display = p ? 'block' : 'none'; if (p) { el.style.left = p[0] * 100 + '%'; el.style.top = p[1] * 100 + '%'; } };
  useEffect(() => { wake(); root.current.focus({ preventScroll: true }); full.current = !!document.fullscreenElement; const h = () => { if (document.fullscreenElement) { full.current = true; return; } wake(); if (full.current && matchMedia('(pointer: fine)').matches) { full.current = false; leaveNow.current(); } }; document.addEventListener('fullscreenchange', h); return () => { clearTimeout(hide.current); document.removeEventListener('fullscreenchange', h); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }; }, []);
  // 播放時不要讓螢幕自己睡著
  useEffect(() => { let lock, on = true; const get = () => { if (on && document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { if (on) lock = l; else l.release(); }).catch(() => {}); }; get(); document.addEventListener('visibilitychange', get); return () => { on = false; lock?.release().catch(() => {}); document.removeEventListener('visibilitychange', get); }; }, []);
  const leaveNow = useLatest(leave), pick = (t) => { setTool((x) => (x === t ? '' : t)); if (t !== 'laser') point(null); setOver(null); }, clear = () => { setInk({ ...ink, [slide.id]: [] }); }, undo = () => setInk({ ...ink, [slide.id]: (ink[slide.id] || []).slice(0, -1) });
  const keys = useLatest((e) => {
    if (result || e.altKey || document.querySelector('.cz-sheet-w, .cz-pop-w') || !root.current?.isConnected) return; const k = e.key.toLowerCase(), cmd = e.metaKey || e.ctrlKey, done = () => { e.preventDefault(); e.stopPropagation(); };
    if (cmd) { if (k === 'z') { done(); undo(); } return; }
    if (over !== null) { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[e.key]; if (d) { done(); setOver(Math.max(0, Math.min(n - 1, over + d))); } else if (e.key === 'Enter' || e.key === ' ') { done(); jump(over); } else if (e.key === 'Escape' || k === 'g' || k === 'o') { done(); setOver(null); } return; }
    if (/^\d$/.test(e.key)) { done(); setTyped((typed + e.key).slice(-3)); return; } if (e.key === 'Enter' && typed) { done(); setTyped(''); return jump(+typed - 1); } if (typed) setTyped('');
    if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return;
    const act = { ArrowRight: next, ArrowDown: next, PageDown: next, ' ': next, Enter: next, n: next, ArrowLeft: prev, ArrowUp: prev, PageUp: prev, Backspace: prev, p: prev, Home: () => jump(first), End: () => jump(n - 1), b: () => setBlack(black === 'b' ? '' : 'b'), '.': () => setBlack(black === 'b' ? '' : 'b'), w: () => setBlack(black === 'w' ? '' : 'w'), ',': () => setBlack(black === 'w' ? '' : 'w'), g: () => setOver(i), o: () => setOver(i), l: () => pick('laser'), d: () => pick('pen'), e: clear, f: toggleFull, s: () => import('./speaker.mjs').then((m) => m.openSpeaker(id, i)), '?': help, Escape: () => (tool ? pick('') : black ? setBlack('') : leave()) }[e.key.length === 1 ? k : e.key];
    if (act) { done(); act(); }
  });
  useEffect(() => { const h = (e) => keys.current(e); addEventListener('keydown', h, true); return () => removeEventListener('keydown', h, true); }, []);
  // ── 滑鼠和手指 ──
  const frac = (e) => { const b = root.current.querySelector('.sl-show').getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  const onDown = (e) => { touch.current = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY, moved: false }; if (tool === 'laser' && touch.current) point(frac(e)); }, onMove = (e) => { if (e.pointerType === 'mouse') wake(); if (tool === 'laser') point(frac(e)); }, onUp = (e) => { const t = touch.current; if (!t || tool) { if (tool === 'laser' && t) point(null); return; } const dx = e.clientX - t.x, dy = e.clientY - t.y; if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { t.moved = true; if (dx < 0) next(); else prev(); } };
  const onClick = (e) => { if (e.target.closest('a, .sl-pb, .sl-over')) return; if (touch.current) { if (!touch.current.moved && !tool) { if (at.end) leave(); else if (bar) setBar(false); else wake(); } return; } if (!tool) next(); };
  const help = () => sheet(() => html`<${Keys} />`, { title: '播放時的按鍵', size: 's' }), more = (e) => menu(e.currentTarget, [
    { label: '演講者視窗', icon: 'presentation-chart', hint: 'S', run: () => import('./speaker.mjs').then((m) => m.openSpeaker(id, i)) }, { label: remotes.value.length ? '手機遙控器已連上' : '手機當遙控器', icon: 'device-mobile', run: () => import('./remote.mjs').then((m) => m.hostRemote()) }, { label: '全螢幕', icon: 'frame-corners', hint: 'F', run: toggleFull }, { label: '黑幕', icon: 'moon', hint: 'B', run: () => setBlack('b') }, { label: '按鍵', icon: 'keyboard', run: help }
  ]);
  if (result) return html`<${Result} deck=${deck} run=${result} onAgain=${() => { setResult(null); times.current = { per: {}, sid: deck.slides[first].id, from: Date.now() }; began.current = Date.now(); tick(Date.now()); setAt((s) => ({ i: first, step: 0, dir: 1, turn: s.turn + 1 })); }} onClose=${(save) => { if (save) store.update(id, { runs: [...(deck.runs || []), result].slice(-10) }, { undo: false, label: '練習紀錄' }); go(`#/slides/${id}?at=1`, { replace: true }); if (document.fullscreenElement) { full.current = false; document.exitFullscreen().catch(() => {}); } }} />`;
  const list = ink[slide.id] || [], gone = now - began.current;
  return html`<div class=${cx('sl-play', bar && 'is-bar', tool && 'is-' + tool)} ref=${root} tabindex="-1" onPointerDown=${onDown} onPointerMove=${onMove} onPointerUp=${onUp} onClick=${onClick} onContextMenu=${(e) => { e.preventDefault(); prev(); }} aria-roledescription="投影片" aria-label=${`第 ${i + 1} 張，共 ${n} 張`}>
    <${Screen} deck=${deck} at=${{ ...at, i }}><${Ink} W=${scene.W} H=${scene.H} list=${list} pen=${tool === 'pen' && pen} onChange=${(l) => setInk({ ...ink, [slide.id]: l })} /><i class="sl-laser" ref=${dot} /></${Screen}>
    ${black && html`<div class=${'sl-black is-' + black} />`}${at.end && html`<div class="sl-black is-b"><p>播完了，再按一下就離開</p></div>`}${typed && html`<div class="sl-typed">第 ${typed} 張，按 Enter</div>`}
    ${practice && html`<div class="sl-hud"><b>${clock(gone)}</b><span>這張 ${clock((times.current.per[slide.id] || 0) + now - times.current.from)}</span></div>`}
    ${over !== null && html`<${Grid} deck=${deck} at=${over} onPick=${jump} />`}
    <nav class="sl-pb" aria-label="播放工具"><${IconBtn} n="caret-left" label="上一張" onClick=${prev} /><span class="sl-pb-x"><button type="button" class="sl-pn" aria-label="跳到別張" onClick=${() => setOver(over === null ? i : null)}>${i + 1} / ${n}</button></span><${IconBtn} n="caret-right" label="下一張" onClick=${next} /><i /><span class="sl-pb-x">${auto && html`<${IconBtn} n=${run ? 'pause' : 'play'} label=${run ? '暫停自動播放' : '繼續自動播放'} onClick=${() => setRun(!run)} />`}<${IconBtn} n="cursor-click" label="雷射點" on=${tool === 'laser'} onClick=${() => pick('laser')} /></span><${IconBtn} n="pen" label="畫筆" on=${tool === 'pen'} onClick=${() => pick('pen')} />${tool === 'pen' && html`${PENS.map(([c, name]) => html`<button type="button" key=${c} class=${cx('sl-sw', pen === c && 'is-on')} style=${{ '--sw': c }} aria-label=${name + '色'} onClick=${() => setPen(c)} />`)}<${IconBtn} n="eraser" label="清掉這一張的線" disabled=${!list.length} onClick=${clear} />`}<span class="sl-pb-x"><${IconBtn} n="ellipsis" label="更多" onClick=${more} /><${Btn} onClick=${leave}>結束</${Btn}></span></nav></div>`;
}
function Grid({ deck, at, onPick }) { const ref = useRef(); useEffect(() => { ref.current.querySelector('.is-on')?.scrollIntoView({ block: 'nearest' }); }, [at]); return html`<div class="sl-over" ref=${ref}>${deck.slides.map((s, k) => html`<button type="button" key=${s.id} class=${cx(k === at && 'is-on', s.skip && 'is-skip')} onClick=${(e) => { e.stopPropagation(); onPick(k); }} aria-label=${`第 ${k + 1} 張：${nameOf(s, k)}`}><${Thumb} deck=${deck} i=${k} /><span>${k + 1}</span></button>`)}</div>`; }
const KEYS = [['→　空白鍵　Page Down', '下一步'], ['←　Page Up', '上一步'], ['數字＋Enter', '跳到那一張'], ['G', '總覽'], ['B　W', '黑幕、白幕'], ['L', '雷射點'], ['D', '畫筆，E 清掉'], ['S', '演講者視窗'], ['F', '全螢幕'], ['Esc', '結束']];
const Keys = () => html`<dl class="sl-keys">${KEYS.map(([k, t]) => html`<div key=${k}><dt>${k}</dt><dd>${t}</dd></div>`)}</dl>`;
