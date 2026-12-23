// 桌面上的芝芝：待在畫面底邊，走走停停；照你現在在做的事換姿勢，打字時安靜，不擋按鈕。每一種互動都能在「芝芝的房間」關掉。
import { html, useEffect, useLayoutEffect, useRef, useState, effect, untracked } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { route, go, bare } from '../../core/router.mjs';
import { greeting } from '../../core/time.mjs';
import { Icon, IconBtn, toast, cx, reduced, inField, useNow, loadCSS } from '../../core/ui.mjs';
import { hasLayer } from '../../core/ui/overlay.mjs';
import { settled } from '../../core/registry.mjs';
import { phone, aiOpen, askOn, showAI } from '../../shell/state.mjs';
import { openCapture } from '../../shell/capture.mjs';
import { alerts, setTeller, wayOf } from '../../core/remind.mjs';
import { Body } from './body.mjs';
import { Mover } from './mover.mjs';
import { useMood } from './mood.mjs';
import { nextIdle, sideAt, bestSpot } from './brain.mjs';
import { SIZES, isOn, tells, whenNow, touchNow, natureNow, sizeNow, bodyNow, acts, hidePet, showPet } from './pet.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export default () => (isOn() ? html`<${Watch} />` : null);
// 只選了「有事才出現」的人：沒事時不畫任何東西
// 能說提醒的時候才登記：對話框蓋著、手機鍵盤開著（牠會先躲起來）、說話的程式還沒載入時，提醒照樣出卡片
let talk = null;
function Watch() {
  const mood = useMood(), when = whenNow(), [has, setHas] = useState(!!talk), kb = useKeyboard(), can = has && tells(when) && !hasLayer() && !kb;
  useEffect(() => { if (talk) return; let live = true; settled.then(() => import('./tell.mjs')).then((m) => { talk = m; if (live) setHas(true); }, (e) => console.warn('桌寵說提醒的程式沒有載入，先用提醒卡', e)); return () => { live = false; }; }, []);
  useLayoutEffect(() => { if (!can) return; setTeller(talk.speaks); addEventListener('chizu:say', talk.hear); return () => { setTeller(null); removeEventListener('chizu:say', talk.hear); }; }, [can]);
  return when.always || mood.state ? html`<${Pet} mood=${mood} can=${can} />` : null;
}
function useKeyboard() {
  const [on, set] = useState(false), root = document.documentElement; useEffect(() => { const look = () => set(phone.peek() && root.hasAttribute('data-kb')), o = new MutationObserver(look); o.observe(root, { attributes: true, attributeFilter: ['data-kb'] }); look(); return () => o.disconnect(); }, []);
  return on;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), after = (ms, box) => new Promise((ok) => { box.t = setTimeout(ok, ms); box.ok = ok; });
const STAR = 'M0 -9C1 -3 3 -1 9 0C3 1 1 3 0 9C-1 3 -3 1 -9 0C-3 -1 -1 -3 0 -9Z', TINT = ['#ffd467', '#f2a9af', '#bcd29d', '#ffc95c', '#a9cde2', '#ffd467', '#c5b6e2'];
const Burst = () => html`<span class="mp-fx" aria-hidden="true">${TINT.map((c, i) => html`<svg key=${i} viewBox="-10 -10 20 20" style=${{ '--a': `${i * 51 - 153}deg`, '--d': `${(i % 3) * 60}ms` }}><path d=${STAR} fill=${c} /></svg>`)}</span>`;

function Pet({ mood, can }) {
  const root = useRef(), el = useRef(), mv = useRef(null), drag = useRef(null), timer = useRef(0), T = touchNow(), nature = natureNow(), size = Math.round(SIZES[sizeNow()] * (phone.value ? 0.86 : 1)), body = bodyNow(), hour = useNow(60000).getHours(), still = reduced.value || document.documentElement.dataset.motion === 'off';
  const [pose, setPose] = useState('idle'), [flip, setFlip] = useState(false), [held, setHeld] = useState(false), [open, setOpen] = useState(false), [hello, setHello] = useState(false), [side, setSide] = useState(null), [quiet, setQuiet] = useState(false), [act, setAct] = useState(null), [up, setUp] = useState(false), [poke, setPoke] = useState(0), [seen, setSeen] = useState(!document.hidden);
  // 說提醒：一次說一則，先來的先說。換下一則要等這一則按掉，手指下面的按鈕才不會突然變成別件事
  const [folded, setFolded] = useState({}), [asked, setAsked] = useState(''), [turn, setTurn] = useState(0), told = can ? alerts.value.filter((a) => wayOf(a) === 'pet') : [], cur = told.find((a) => !folded[a.key]) || told[0], telling = !!cur && up && seen && !held && !open, edge = side || (phone.value ? 'r' : null);
  const fold = (on = true) => { if (!cur) return; setFolded({ ...folded, [cur.key]: on }); setAsked(on ? '' : cur.key); if (!on) setQuiet(false); };
  const now = useRef({}); now.current = { side, held, open, quiet, T, still, cur, fold };
  const tucks = () => phone.peek() && now.current.T.tuck;                           // 手機上平常縮在邊邊

  const tuck = (s, y = settings.peek('mascot.at', {}).y ?? 0.62) => { const m = mv.current, r = m.room(); setSide(s); setPose('idle'); setOpen(false); m.floor = null; const x = s === 'l' ? r.left - m.size * 0.03 : r.right - m.size * 0.97, at = bestSpot({ from: 56, to: Math.max(56 + m.size, r.bottom) }, m.size, y * r.H, (v) => m.covers(x, v)); m.put(x, at.x, 260, 'ease-out'); };
  const come = async () => { const m = mv.current, r = m.room(); setSide(null); await m.put(clamp(m.x, r.left + 14, r.right - m.size - 14), m.y, 200, 'ease-out'); await m.settle(); };
  const keepAt = (s) => { const m = mv.current, r = m.room(); settings.set('mascot.at', { f: (m.x - r.left) / Math.max(1, r.right - r.left - m.size), side: s || null, y: m.y / r.H }); };

  // 第一次出現：從上面一點落下來；手機預設縮在右邊
  useLayoutEffect(() => {
    const m = mv.current = new Mover(root.current, el.current, { flip: setFlip, pose: setPose, land: (h) => h > 40 && setPoke((n) => n + 1) }); m.size = size; m.still = still;
    const r = m.room(), at = settings.peek('mascot.at', {}); if (at.side || (tucks() && !at.f)) { m.put(at.side === 'l' ? -size : r.W, r.H * 0.6); tuck(at.side || 'r', at.y); }
    else { m.put(r.left + clamp(at.f ?? 0.9, 0, 1) * (r.right - r.left - size), r.bottom - size * 1.9); m.settle().then(() => m.giveWay()); }
    setUp(true); return () => m.stop();
  }, []);
  useEffect(() => { const m = mv.current; m.still = still; if (m.size !== size) { m.stop(); m.y += (m.size - size) * 0.95; m.size = size; side ? tuck(side) : m.settle(); } }, [size, still]);
  // 換頁、開關面板、轉方向：地形變了就重新站好，擋到按鈕就讓開
  useEffect(() => {
    let t = 0, t2 = 0, last = 0; const again = () => { const s = now.current, m = mv.current; if (!s.held && !s.side && !s.open && !s.quiet && !s.cur && !m.done) m.giveWay(); }, fit = async () => { const m = mv.current, s = now.current; if (s.held) return; if (s.cur) { m.floor = null; return setTurn((n) => n + 1); } if (s.side) return tuck(s.side); m.stop(); await m.settle(); if (!now.current.quiet) await m.giveWay(); }, later = (ms) => { clearTimeout(t); t = setTimeout(fit, ms); };
    const ro = new ResizeObserver(() => later(180)); ro.observe(root.current);
    const off = effect(() => { route.value; aiOpen.value; askOn.value; bare.value; untracked(() => { setOpen(false); later(520); clearTimeout(t2); t2 = setTimeout(again, 2400); }); });
    const scroll = () => { if (Date.now() - last > 9000 && !now.current.side && !now.current.cur) { last = Date.now(); later(1100); } }; document.addEventListener('scroll', scroll, true);
    const vis = () => setSeen(!document.hidden); document.addEventListener('visibilitychange', vis);
    return () => { clearTimeout(t); clearTimeout(t2); ro.disconnect(); off(); document.removeEventListener('scroll', scroll, true); document.removeEventListener('visibilitychange', vis); };
  }, []);
  // 你在打字：停下來、不說話；正好站在輸入框上就走開
  useEffect(() => {
    let t = 0; const key = (e) => { if (!inField(e.target) || root.current?.contains(e.target) || (e.type === 'keydown' && e.key?.length > 1 && !['Backspace', 'Enter', 'Process', 'Unidentified'].includes(e.key))) return; clearTimeout(t); t = setTimeout(() => setQuiet(false), 6000); if (now.current.quiet) return; setQuiet(true); setOpen(false); if (now.current.cur) return now.current.fold(); const m = mv.current, a = e.target.getBoundingClientRect(), b = el.current.getBoundingClientRect(); if (!now.current.side && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) { m.stop(); m.giveWay(); } };
    document.addEventListener('keydown', key, true); document.addEventListener('input', key, true); return () => { clearTimeout(t); document.removeEventListener('keydown', key, true); document.removeEventListener('input', key, true); };
  }, []);
  // 眼睛跟著游標：只改兩個變數，不重畫
  useEffect(() => {
    if (!T.look || still) return; let raf = 0; const see = (e) => { raf ||= requestAnimationFrame(() => { raf = 0; const n = el.current, b = n?.getBoundingClientRect(); if (!b) return; const x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height * 0.55, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 150); n.style.setProperty('--gx', (x / d * k).toFixed(2)); n.style.setProperty('--gy', (y / d * k).toFixed(2)); }); };
    addEventListener('pointermove', see, { passive: true }); return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', see); };
  }, [T.look, still]);
  // 閒著的時候照個性過日子；有事、被拎著、縮在邊邊、你在打字、分頁在背景時都停下來
  useEffect(() => {
    if (!up || held || open || side || quiet || !seen || mood.state || act || cur) return; const box = {}, m = mv.current; let live = true;
    (async () => { let first = true; while (live) { await m.giveWay(); if (!live) return; const n = nextIdle({ nature, hour, canWalk: T.walk && !still && !bare.peek(), acts: acts().filter((a) => a.auto && a.steps?.length) }); if (!first && n.act) { setAct(n.act); return; } if (!first && n.walk) await m.stroll(); if (!live) return; setPose(n.state); first = false; await after(n.ms, box); } })();
    return () => { live = false; clearTimeout(box.t); box.ok?.(); m.stop(); setPose((p) => (p === 'walk' ? 'idle' : p)); };
  }, [up, held, open, side, quiet, seen, mood.state, nature, hour, act, T.walk, still, !cur]);
  // 自訂動作：一步一步演完
  const [step, setStep] = useState(0); useEffect(() => { if (!act) return; if (held || side || quiet || mood.state || cur || step >= act.steps.length) { setAct(null); setStep(0); return; } const t = setTimeout(() => setStep(step + 1), clamp(act.steps[step].sec || 2, 0.5, 60) * 1000); return () => clearTimeout(t); }, [act, step, held, side, quiet, mood.state, !cur]);
  // 探出來之後要縮回哪一邊：記著，等選單關了、事情也做完了才回去
  const back = useRef(null), goBack = (s, ms) => { back.current = s; clearTimeout(timer.current); timer.current = setTimeout(() => { if (now.current.open || now.current.held) return; back.current = null; tuck(s); }, ms); };
  useEffect(() => { const s = side || back.current; if (!s || !mood.state || mood.why === 'music' || mood.why === 'focus' || mood.why === 'remind' || cur) return; clearTimeout(timer.current); if (side) { back.current = side; come(); } return () => { if (back.current && tucks()) goBack(back.current, 1200); }; }, [mood.state, mood.at]);
  useEffect(() => () => clearTimeout(timer.current), []);
  // 在邊邊說：手機一律這樣，桌面看你把牠放在哪裡。說完縮回原本的高度；本來站在外面的走出來
  const out = useRef(false), sit = (y) => { const m = mv.current, r = m.room(); if (!now.current.side) out.current = true; setSide(edge); setPose('idle'); m.floor = null; m.put(edge === 'l' ? r.left - m.size * 0.03 : r.right - m.size * 0.97, y, 260, 'ease-out'); };
  useEffect(() => { if (cur || held) return; setFolded({}); if (out.current) { out.current = false; come(); } else if (side) tuck(side); }, [!cur]);

  const down = (e) => { if (e.button) return; const m = mv.current; clearTimeout(timer.current); m.stop(); drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: m.here(), moved: false }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 合成事件沒有指標可以抓 */ } };
  const move = (e) => { const d = drag.current; if (!d || e.pointerId !== d.id || d.over) return; const x = e.clientX - d.x, y = e.clientY - d.y; if (!d.moved) { if (Math.hypot(x, y) < 6 || !T.drag) return; d.moved = true; back.current = null; setHeld(true); setOpen(false); setSide(null); } const R = root.current.getBoundingClientRect(); mv.current.put(clamp(d.at.x + x, -size * 0.4, R.width - size * 0.6), clamp(d.at.y + y, -size * 0.2, R.height - size * 0.7)); };
  const drop = async () => { const d = drag.current; if (!d || d.over) return; d.over = true; if (!d.moved) return; const m = mv.current, r = m.room(), s = sideAt(m.x, size, r); setHeld(false); if (s) { tuck(s, m.y / r.H); keepAt(s); return; } await m.settle(); keepAt(null); m.giveWay(); };
  const tap = async () => { if (drag.current?.moved) { drag.current = null; return; } drag.current = null; if (!T.tap) return; if (cur) return fold(!quiet && !folded[cur.key]); if (open) return close(); const s = side; if (s) await come(); mv.current.stop(); setAct(null); setHello(true); setPoke((n) => n + 1); setOpen(s || back.current || true); };
  const close = () => { const from = open; setOpen(false); if (typeof from === 'string' && tucks()) goBack(from, 1600); };
  useEffect(() => { if (!open) return; const t = setTimeout(() => setHello(false), 2600), out = (e) => !root.current?.contains(e.target) && close(), esc = (e) => { if (e.key !== 'Escape') return; close(); root.current?.querySelector('.mp-hit')?.focus({ preventScroll: true }); }; addEventListener('pointerdown', out, true); addEventListener('keydown', esc); return () => { clearTimeout(t); setHello(false); removeEventListener('pointerdown', out, true); removeEventListener('keydown', esc); }; }, [open]);
  const keys = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], m = mv.current; if (!d || side || !m.floor || !T.drag) return; e.preventDefault(); setOpen(false); m.stop(); m.walkTo(clamp(m.x + d * size * 0.7, m.floor.from, m.floor.to - size)).then((ok) => ok && keepAt(null)); };

  const state = held ? 'hang' : side ? 'peek' : hello ? 'wave' : pose === 'walk' ? 'walk' : mood.state || act?.steps[step]?.state || pose, words = T.talk && !quiet && !open && !held && !cur ? mood.say || (act && !step ? act.say : '') : '';
  return html`<div class="mp-root" ref=${root} data-state=${state} data-why=${mood.why || ''}>
    <div class=${cx('mp', up && 'is-up', side && 'is-' + side, held && 'is-held', body?.form === 'live2d' && 'is-tall')} ref=${el} style=${{ '--s': size + 'px', '--dir': flip && state === 'walk' ? -1 : 1 }}>
      <div class="mp-in"><${Body} state=${state} size=${size} body=${body} flip=${flip && state === 'walk'} still=${still} poke=${poke} key=${body?.id || 'chizu'} /></div>
      ${mood.burst && T.fx && !still && !side && html`<${Burst} key=${mood.at} />`}
      ${(T.tap || T.drag) && html`<button type="button" class="mp-hit" aria-label="芝芝" aria-haspopup=${T.tap ? 'dialog' : undefined} aria-expanded=${T.tap ? !!open : undefined} onPointerDown=${down} onPointerMove=${move} onPointerUp=${drop} onPointerCancel=${drop} onClick=${tap} onKeyDown=${keys} />`}
    </div>
    <p class="sr" aria-live="assertive">${cur ? [cur.title, !cur.veiled && cur.body].filter(Boolean).join('。') : ''}</p>
    ${telling ? html`<${talk.Tell} key=${`${cur.key} ${quiet || !!folded[cur.key]} ${turn}`} mv=${mv.current} a=${cur} more=${told.length - 1} edge=${edge} small=${quiet || !!folded[cur.key]} asked=${asked === cur.key} roam=${T.walk && !still && !bare.value} sit=${sit} fold=${() => fold()} unfold=${() => fold(false)} />` : open ? html`<${Bubble} mv=${mv.current} mood=${mood} close=${close} play=${(a) => { setOpen(false); setStep(0); setAct(a); }} />` : up && words && !side ? html`<${Words} key=${words} mv=${mv.current} text=${words} state=${state} />` : null}
  </div>`;
}

// 泡泡掛在頭上：不超出畫面，小尾巴指著牠。位置用「要去的地方」算，落到一半也不會對不準
function useAnchor(mv, { w, lift = 0.05 } = {}) {
  const ref = useRef(), [p, set] = useState(null);
  useLayoutEffect(() => {
    const fit = () => { if (!ref.current) return; const r = mv.room(), c = mv.x + mv.size / 2, W = Math.min(w || ref.current.offsetWidth, r.W - 20), left = clamp(c - W / 2, 10, r.W - W - 10); set({ left: left + 'px', bottom: Math.max(8, r.H - mv.y + mv.size * lift) + 'px', '--tip': clamp(c - left, 18, W - 18) + 'px', ...(w && { width: W + 'px' }) }); };
    fit(); mv.watch = fit; return () => { if (mv.watch === fit) mv.watch = null; };
  }, [lift]);
  return [ref, p || { opacity: 0 }];
}
// 開心時會跳起來，泡泡要再高一點才不會壓到帽子
function Words({ mv, text, state }) { const [ref, style] = useAnchor(mv, { lift: state === 'happy' ? 0.17 : 0.05 }); return html`<p class="mp-say" ref=${ref} style=${style} aria-hidden="true">${text}</p>`; }

const hi = (mood) => (mood.why === 'focus' ? '專注中，我會小聲一點' : alerts.peek()[0]?.title ? `別忘了：${alerts.peek()[0].title}` : `${greeting()}，要做什麼？`);
function Bubble({ mv, mood, close, play }) {
  const [ref, style] = useAnchor(mv, { w: 232 }), shows = acts().filter((a) => a.steps?.length).slice(0, 3), run = (fn) => () => { close(); fn(); };
  useEffect(() => { if (document.activeElement?.closest?.('.mp') && !phone.peek()) ref.current?.querySelector('.mp-go')?.focus({ preventScroll: true }); }, []);
  const leave = () => { hidePet(); toast('芝芝回房間了', { icon: 'house', action: { label: '叫牠回來', run: () => showPet() } }); };
  const list = [['message-circle', '問芝芝', () => showAI(true)], ['square-pen', '記一筆', () => openCapture()], ['timer', mood.why === 'focus' ? '看這次的專注' : '開始專注', () => go(mood.why === 'focus' ? '#/focus' : '#/focus?start=' + settings.peek('focus.minutes', 25))], ['house', '讓牠回房間', leave]];
  return html`<section class="mp-menu" ref=${ref} style=${style} role="dialog" aria-label="芝芝的小選單"><header><p>${hi(mood)}</p><${IconBtn} n="shirt" size="s" label="換裝與設定" onClick=${run(() => go('#/mascot'))} /></header>
    ${list.map(([ic, label, fn]) => html`<button type="button" class="mp-go" key=${label} onClick=${run(fn)}><${Icon} n=${ic} /><span>${label}</span></button>`)}
    ${!!shows.length && html`<footer>${shows.map((a) => html`<button type="button" key=${a.id} onClick=${() => play(a)}>${a.title}</button>`)}</footer>`}</section>`;
}
