// 第二批互動：擲硬幣、隨機數、分組、賓果、刮刮卡、呼吸、節拍器
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { Icon, Btn, IconBtn, Slider, cx, reduced } from '../../core/ui.mjs';
import { view } from '../node.mjs';
import { Nothing, TONE_CYCLE, splitList, words } from './parts.mjs';

const rand = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }, shuffle = (l) => { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = rand(i + 1); [o[i], o[j]] = [o[j], o[i]]; } return o; };
const namesOf = (v) => (v.rows.entries.length ? v.rows.entries.map((e) => String(e.item?.title ?? e.item?.name ?? e.item)) : splitList(v.p.items)).filter(Boolean);

view('coin', (v) => {
  const { p, value, set, fire, design } = v, [turn, setTurn] = useState(0), [busy, setBusy] = useState(false), sides = [words(p.heads) || '正面', words(p.tails) || '反面'], t = useRef(); useEffect(() => () => clearTimeout(t.current), []);
  const flip = () => { if (busy || design) return; const back = rand(2), quick = reduced.peek(); setBusy(true); setTurn((n) => Math.ceil(n / 360) * 360 + 1440 + back * 180); t.current = setTimeout(() => { set(sides[back]); setBusy(false); fire('done', { value: sides[back] }); }, quick ? 60 : 900); };
  return html`<div class="gk-coin"><button type="button" aria-label="擲硬幣" onClick=${flip}><span style=${{ transform: `rotateY(${turn}deg)` }}><b>${sides[0]}</b><b>${sides[1]}</b></span></button><p role="status">${busy ? '　' : sides.includes(value) ? value : '點硬幣擲一次'}</p></div>`;
}, { named: true });

view('random', (v) => {
  const { p, value, set, fire, design } = v, lo = Math.round(+p.min || 0), hi = Math.max(lo, Math.round(p.max === '' || p.max === undefined ? 100 : +p.max)), n = Math.max(1, Math.min(20, +p.count || 1)), now = Array.isArray(value) ? value : typeof value === 'number' ? [value] : [];
  const go = () => { if (design) return; const pool = hi - lo + 1, out = []; while (out.length < Math.min(n, p.once === false ? n : pool)) { const x = lo + rand(pool); if (p.once === false || !out.includes(x)) out.push(x); } if (p.sort) out.sort((a, b) => a - b); set(n === 1 ? out[0] : out); fire('done', { value: n === 1 ? out[0] : out }); };
  return html`<div class="gk-rnd"><div role="status" class=${n > 1 ? 'is-many' : ''}>${now.length ? now.map((x, i) => html`<b class="num" key=${i + ':' + x}>${x}</b>`) : html`<span>${lo} 到 ${hi}${n > 1 ? `，抽 ${n} 個` : ''}</span>`}</div><${Btn} icon="shuffle" onClick=${go}>${words(p.text) || '抽一個'}</${Btn}></div>`;
}, { named: true });

view('teams', (v) => {
  const { p, value, set, fire, design } = v, l = namesOf(v), n = Math.max(2, Math.min(l.length || 2, +p.teams || 2)), now = Array.isArray(value) && Array.isArray(value[0]) ? value : null; if (l.length < 2) return html`<${Nothing} text="至少要兩個人才能分組" icon="users" design=${design} hint="寫下名字，或選一張有名字的表" />`;
  const go = () => { if (design) return; const s = shuffle(l), out = Array.from({ length: n }, () => []); s.forEach((x, i) => out[i % n].push(x)); set(out); fire('done', { value: out }); };
  return html`<div class="gk-teams">${now ? html`<div>${now.map((t, i) => html`<section key=${i} class=${'t-' + TONE_CYCLE[i % TONE_CYCLE.length]}><h4>第 ${i + 1} 組<small>${t.length} 人</small></h4><p>${t.map((x) => html`<span key=${x}>${x}</span>`)}</p></section>`)}</div>` : html`<p class="gk-dim">${l.length} 個人，分成 ${n} 組</p>`}<${Btn} icon="shuffle" onClick=${go}>${now ? '重新分' : words(p.text) || '分組'}</${Btn}></div>`;
}, { named: true });

view('bingo', (v) => {
  const { p, fire, design } = v, n = Math.max(3, Math.min(5, +p.size || 5)), l = namesOf(v), pool = l.length ? l : Array.from({ length: n * n * 3 }, (_, i) => String(i + 1)), key = pool.join('|') + n, [seed, again] = useState(0), card = useMemo(() => shuffle(pool).slice(0, n * n), [key, seed]), [hit, setHit] = useState([]), was = useRef(0); useEffect(() => { setHit([]); was.current = 0; }, [key, seed]);
  if (card.length < n * n) return html`<${Nothing} text=${`${n} × ${n} 要 ${n * n} 個項目，現在有 ${pool.length} 個`} icon="grid-3x3" />`; const idx = Array.from({ length: n }, (_, i) => i), lines = [...idx.map((r) => idx.map((c) => r * n + c)), ...idx.map((c) => idx.map((r) => r * n + c)), idx.map((i) => i * n + i), idx.map((i) => i * n + n - 1 - i)], won = lines.filter((x) => x.every((i) => hit.includes(i))), lit = new Set(won.flat());
  const mark = (i) => { if (design) return; const next = hit.includes(i) ? hit.filter((x) => x !== i) : [...hit, i], c = lines.filter((x) => x.every((k) => next.includes(k))).length; setHit(next); if (c > was.current) fire('done', { value: c }); was.current = c; };
  return html`<div class="gk-bingo"><div style=${{ '--n': n }}>${card.map((t, i) => html`<button type="button" key=${i} aria-pressed=${hit.includes(i)} class=${cx(hit.includes(i) && 'is-on', lit.has(i) && 'is-line')} onClick=${() => mark(i)}><span>${t}</span></button>`)}</div><footer><p role="status">${won.length ? `${won.length} 條線` : '點到的會蓋起來'}</p><${Btn} icon="shuffle" onClick=${() => !design && again((x) => x + 1)}>換一張</${Btn}></footer></div>`;
}, { named: true });

view('scratch', (v) => {
  const { p, fire, design } = v, cv = useRef(), [open, setOpen] = useState(false), drag = useRef(null), seen = useRef(0); const paint = () => { const c = cv.current; if (!c) return; const b = c.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), s = getComputedStyle(c); c.width = b.width * k; c.height = b.height * k; const g = c.getContext('2d'); g.scale(k, k); for (const x of [getComputedStyle(document.body).backgroundColor, getComputedStyle(c.parentElement).backgroundColor, s.outlineColor]) { g.fillStyle = x; g.fillRect(0, 0, b.width, b.height); } g.fillStyle = s.color; g.font = `500 15px ${s.fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(words(p.cover) || '刮開看看', b.width / 2, b.height / 2); }; useEffect(() => { if (!open) paint(); }, [open, p.cover]);
  const end = () => { if (open) return; setOpen(true); fire('done', { value: words(p.text) }); }, rub = (e) => { if (!drag.current || design) return; const c = cv.current, b = c.getBoundingClientRect(), g = c.getContext('2d'), x = e.clientX - b.left, y = e.clientY - b.top; g.globalCompositeOperation = 'destination-out'; g.lineWidth = 34; g.lineCap = 'round'; g.beginPath(); g.moveTo(...drag.current); g.lineTo(x, y); g.stroke(); drag.current = [x, y]; if (++seen.current % 12 === 0) { const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0, all = 0; for (let i = 3; i < d.length; i += 4 * 41) { all++; if (!d[i]) n++; } if (n / all > 0.5) end(); } };
  return html`<div class="gk-scr"><div><p aria-hidden=${!open}>${words(p.sub) && html`<small>${words(p.sub)}</small>`}<b>${words(p.text)}</b></p>${!open && html`<canvas ref=${cv} aria-hidden="true" onPointerDown=${(e) => { e.currentTarget.setPointerCapture(e.pointerId); const b = e.currentTarget.getBoundingClientRect(); drag.current = [e.clientX - b.left, e.clientY - b.top]; }} onPointerMove=${rub} onPointerUp=${() => { drag.current = null; }} />`}</div>${!design && html`<button type="button" class="gk-quiet" onClick=${open ? () => { seen.current = 0; setOpen(false); } : end}>${open ? '再蓋起來' : '直接打開'}</button>`}</div>`;
}, { named: true });

// ---------- 呼吸 ----------
view('breath', (v) => {
  const { p, fire, design } = v, steps = [['吸氣', Math.max(1, +p.in || 4), 1], ['停住', Math.max(0, p.hold === '' ? 0 : +p.hold), 1], ['吐氣', Math.max(1, +p.out || 6), 0.62]].filter((s) => s[1] > 0), rounds = Math.max(1, +p.rounds || 5), total = steps.reduce((a, s) => a + s[1], 0), [t0, setT0] = useState(0), [, tick] = useState(0), gone = t0 ? (Date.now() - t0) / 1000 : 0, round = Math.floor(gone / total); let left = gone % total, i = 0; while (i < steps.length - 1 && left >= steps[i][1]) { left -= steps[i][1]; i++; }
  useEffect(() => { if (!t0) return; const t = setInterval(() => { if ((Date.now() - t0) / 1000 >= total * rounds) { setT0(0); fire('done', { value: rounds }); } else tick((n) => n + 1); }, 200); return () => clearInterval(t); }, [t0, total, rounds]); const [say, len, size] = steps[i], still = reduced.value;
  return html`<div class="gk-breath"><div><i style=${{ transform: `scale(${t0 && !still ? size : 0.62})`, transitionDuration: `${t0 && !still ? len : 0.4}s` }} /><span role="timer"><b>${t0 ? say : '準備好了嗎'}</b>${t0 > 0 && html`<small class="num">${Math.max(1, Math.ceil(len - left))}</small>`}</span></div><p class="gk-dim">${t0 ? `第 ${round + 1} 次，共 ${rounds} 次` : `${steps.map(([n, s]) => `${n} ${s} 秒`).join('，')}，做 ${rounds} 次`}</p><${Btn} icon=${t0 ? 'square' : 'play'} onClick=${() => { if (design) return; if (!t0) fire('start'); setT0(t0 ? 0 : Date.now()); }}>${t0 ? '停下來' : '開始'}</${Btn}></div>`;
}, { named: true });

// ---------- 節拍器 ----------
// 聲音先排進時間表再響，畫面忙的時候也不會忽快忽慢
view('metronome', (v) => {
  const { p, fire, design } = v, [bpm, setBpm] = useState(Math.max(30, Math.min(240, +p.bpm || 90))), beats = Math.max(1, Math.min(12, +p.beats || 4)), [on, setOn] = useState(false), [at, setAt] = useState(-1), live = useRef({}); live.current.bpm = bpm;
  useEffect(() => { if (!on) return; const A = globalThis.AudioContext || globalThis.webkitAudioContext, ac = new A(); let next = ac.currentTime + 0.08, n = 0; const shown = [], timer = setInterval(() => { while (next < ac.currentTime + 0.2) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = n % beats ? 880 : 1320; g.gain.setValueAtTime(0.0001, next); g.gain.exponentialRampToValueAtTime(0.3, next + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, next + 0.05); o.connect(g).connect(ac.destination); o.start(next); o.stop(next + 0.06); shown.push([next, n % beats]); next += 60 / live.current.bpm; n++; } while (shown.length && shown[0][0] <= ac.currentTime) setAt(shown.shift()[1]); }, 25); ac.resume?.(); return () => { clearInterval(timer); ac.close(); setAt(-1); }; }, [on, beats]);
  return html`<div class="gk-metro"><p class="num"><b>${bpm}</b><small>拍／分</small></p><div class="dots" aria-hidden="true">${Array.from({ length: beats }, (_, i) => html`<i key=${i} class=${cx(i === at && 'is-on', !i && 'is-first')} />`)}</div><div class="row"><${IconBtn} n="minus" label="慢一點" onClick=${() => setBpm(Math.max(30, bpm - 1))} /><${Slider} value=${bpm} min=${30} max=${240} label="速度" onChange=${setBpm} /><${IconBtn} n="plus" label="快一點" onClick=${() => setBpm(Math.min(240, bpm + 1))} /></div><${Btn} icon=${on ? 'square' : 'play'} onClick=${() => { if (design) return; if (!on) fire('start', { value: bpm }); setOn(!on); }}>${on ? '停' : '開始'}</${Btn}></div>`;
}, { named: true });
