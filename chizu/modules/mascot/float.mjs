// 在畫面下面走的芝芝。只有走路時才動；頁面藏起來、關掉動態時就坐著。不擋操作：只有牠自己的身體點得到。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { cx, loadCSS, menu } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { callAI } from '../../shell/state.mjs';
import { mood, say } from './life.mjs';

export default function Float() { return settings.get('pet.on', false) && settings.get('mascot.show', true) ? html`<${Walker} />` : null; }
function Walker() {
  loadCSS(new URL('./style.css', import.meta.url).href);
  const el = useRef(), S = settings.get('pet.size', 72), stay = settings.get('pet.stay', false), [x, setX] = useState(() => settings.peek('pet.x', 0.86)), [way, setWay] = useState(null), [act, setAct] = useState(null), [talk, setTalk] = useState(null), drag = useRef(null), timers = useRef([]), xr = useRef(x); xr.current = x;
  const still = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches, later = (fn, ms) => { const t = setTimeout(fn, ms); timers.current.push(t); return t; };
  const play = (a, ms) => { setAct(a); later(() => setAct((b) => (b === a ? null : b)), ms); };
  useEffect(() => { let t; const next = () => { t = setTimeout(() => { if (!stay && !drag.current && !document.hidden && !still() && mood().pose === 'sit') { const to = Math.min(0.96, Math.max(0.04, xr.current + (Math.random() * 0.36 + 0.06) * (Math.random() < 0.5 ? -1 : 1))), ms = Math.abs(to - xr.current) * innerWidth * 22; if (ms > 300) { setWay({ ms, flip: to < xr.current }); setX(to); later(() => { setWay(null); settings.set('pet.x', to); }, ms); } } next(); }, 22000 + Math.random() * 30000); }; next(); return () => { clearTimeout(t); timers.current.forEach(clearTimeout); }; }, [stay]);
  useEffect(() => store.on((e) => { if (e.type !== 'change' || !settings.peek('pet.scenes', true) || e.source === 'undo') return; const c = (e.changes || []).find((k) => k.after?.kind === 'task' && k.after.status === 'done' && k.before && k.before.status !== 'done'); if (c) { play({ pose: 'cheer', mood: 'happy' }, 3200); setTalk({ text: `「${titleOf(c.after)}」做完了。` }); later(() => setTalk(null), 3600); } }), []);
  // 流程、外掛請牠說話
  useEffect(() => { const h = (e) => { setTalk({ text: e.detail.text, go: e.detail.open || '#/today', ask: true }); play({ pose: 'wave', mood: 'happy' }, 2400); }; addEventListener('chizu-pet', h); return () => removeEventListener('chizu-pet', h); }, []);
  const down = (e) => { if (e.button) return; el.current.setPointerCapture(e.pointerId); drag.current = { x0: e.clientX, from: el.current.getBoundingClientRect().left + S / 2, moved: false }; setWay(null); };
  const move = (e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x0; if (!d.moved && Math.abs(dx) < 6) return; d.moved = true; setTalk(null); setX(Math.min(0.97, Math.max(0.03, (d.from + dx) / innerWidth))); setAct({ pose: 'cheer', mood: 'wow' }); };
  const upp = () => { const d = drag.current; drag.current = null; if (d?.moved) { settings.set('pet.x', xr.current); setAct(null); el.current.dataset.skip = '1'; setTimeout(() => { if (el.current) delete el.current.dataset.skip; }, 60); } };
  const tap = () => { if (el.current.dataset.skip) return; if (talk?.ask) { setTalk(null); return; } const s = say(); setTalk({ ...s, ask: true }); play({ pose: 'wave', mood: 'happy' }, 1800); }, opt = (e) => { e.preventDefault(); menu(el.current, [{ label: '去牠的房間', icon: 'door-open', run: () => go('#/mascot') }, { label: stay ? '可以到處走' : '待在原地', icon: 'footprints', run: () => settings.set('pet.stay', !stay || undefined) }, { label: '回去休息', icon: 'moon', run: () => settings.set('pet.on', undefined) }], { title: '芝芝' }); };
  const m = act || (way ? { pose: 'walk', mood: 'happy' } : mood());
  return html`<div class="mt-pet" style=${{ '--s': S + 'px', left: `clamp(0px, calc(${x * 100}% - ${S / 2}px), calc(100% - ${S}px))`, transition: way ? `left ${way.ms}ms linear` : 'none' }}>
    ${talk && html`<div class=${cx('mt-bub', x > 0.7 && 'is-r', x < 0.3 && 'is-l')} role="status"><p>${talk.text}</p>${talk.ask && html`<div><button type="button" onClick=${() => { setTalk(null); go(talk.go); }}>去看看</button><button type="button" onClick=${() => { setTalk(null); callAI(); }}>聊聊</button><button type="button" onClick=${() => settings.set('pet.on', undefined)}>回去休息</button></div>`}</div>`}
    <button type="button" ref=${el} aria-label="芝芝，按一下說話" onPointerDown=${down} onPointerMove=${move} onPointerUp=${upp} onPointerCancel=${upp} onClick=${tap} onContextMenu=${opt} onKeyDown=${(e) => { const d = { ArrowLeft: -0.04, ArrowRight: 0.04 }[e.key]; if (d) { e.preventDefault(); const n = Math.min(0.97, Math.max(0.03, x + d)); setX(n); settings.set('pet.x', n); } }}><${Chizu} pose=${m.pose} mood=${m.mood} flip=${way?.flip} size=${S} /></button></div>`;
}
