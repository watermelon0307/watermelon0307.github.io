// 抽的那一塊：結果先用亂數定好，動畫只是把它演出來，所以轉多快、停在哪都不影響公平。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Btn, reduced, cx } from '../../core/ui.mjs';
import { randInt, pickWeighted, sample, shuffle, roll } from './random.mjs';

const still = () => reduced.value || document.documentElement.dataset.motion === 'off', cut = (s, n) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s);
const TONES = ['cheese', 'sea', 'strawberry', 'matcha', 'taro', 'caramel'], toneOf = (i, n) => (i === n - 1 && n % TONES.length === 1 && n > 1 ? TONES[2] : TONES[i % TONES.length]);
const at = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r].map((v) => v.toFixed(3)).join(' ');
export function Wheel({ items, onDone, busy, setBusy }) {
  const l = items.filter((o) => o.name.trim()), total = l.reduce((s, o) => s + (o.w || 1), 0), [turn, setTurn] = useState(0), [win, setWin] = useState(null), t = useRef(), key = l.map((o) => o.id + (o.w || 1)).join(); useEffect(() => setWin(null), [key]); useEffect(() => () => clearTimeout(t.current), []);
  let a = 0; const parts = l.map((o, i) => { const size = ((o.w || 1) / total) * Math.PI * 2, from = a; a += size; return { o, i, from, size, mid: from + size / 2 }; });
  const spin = () => {
    if (busy || l.length < 2) return; const i = pickWeighted(l.map((o) => o.w || 1)), p = parts[i], deg = 180 / Math.PI, jitter = (randInt(1000) / 1000 - 0.5) * p.size * 0.7, stop = -(p.mid + jitter) * deg, now = turn % 360, next = turn - now + 360 * 6 + ((stop % 360) + 360) % 360; setBusy(true); setWin(null); setTurn(next); clearTimeout(t.current);
    t.current = setTimeout(() => { setWin(l[i].id); setBusy(false); onDone([l[i]]); }, still() ? 60 : 4300);
  };
  const fs = l.length > 24 ? 5 : l.length > 14 ? 6.4 : l.length > 8 ? 7.6 : 9;
  return html`<div class="dc-wheel"><button type="button" class=${cx('dc-disc', busy && 'is-spin')} aria-label="轉一下" disabled=${l.length < 2} onClick=${spin}><svg viewBox="-104 -104 208 208" aria-hidden="true"><g style=${{ transform: `rotate(${turn}deg)` }}>${l.length < 2 ? html`<circle r="100" class="is-empty" />` : parts.map(({ o, i, from, size, mid }) => html`<g key=${o.id} class=${cx(win && win !== o.id && 'is-out')}><path d=${size > 6.28 ? 'M0 -100A100 100 0 1 1 -.01 -100Z' : `M0 0L${at(from, 100)}A100 100 0 ${size > Math.PI ? 1 : 0} 1 ${at(from + size, 100)}Z`} style=${{ fill: `var(--${toneOf(i, l.length)}-soft)` }} /><text transform=${`rotate(${(mid * 180) / Math.PI}) translate(0 -92) rotate(90)`} style=${{ fontSize: fs + 'px' }} dy=".36em">${cut(o.name, l.length > 14 ? 6 : 8)}</text></g>`)}</g><circle r="17" class="dc-hub" /><path class="dc-pin" d="M0 -26L8 -13H-8Z" /></svg><span>轉</span></button></div>`;
}
export function Lots({ items, onDone, busy, setBusy, count = 1 }) {
  const l = items.filter((o) => o.name.trim()), [win, setWin] = useState([]), [phase, setPhase] = useState('show'), [order, setOrder] = useState(l), t = useRef([]), key = l.map((o) => o.id).join(), n = Math.min(count, l.length); useEffect(() => { setOrder(l); setPhase('show'); setWin([]); }, [key]); useEffect(() => () => t.current.forEach(clearTimeout), []);
  const draw = () => { if (busy || l.length < 1) return; const got = sample(l, n), later = (f, ms) => t.current.push(setTimeout(f, still() ? 0 : ms)); setBusy(true); setPhase('hide'); setWin([]); later(() => setOrder(shuffle(l)), 380); got.forEach((o, i) => later(() => { setPhase('open'); setWin((w) => [...w, o.id]); }, 1000 + i * 420)); later(() => { setBusy(false); onDone(got); }, 1100 + got.length * 420); };
  const show = order.filter((o) => l.some((x) => x.id === o.id)), few = show.length > 60 && phase === 'open' ? show.filter((o) => win.includes(o.id)) : show.slice(0, 60), text = (id) => l.find((x) => x.id === id)?.name;
  return html`<div class="dc-lots">${few.map((o) => html`<div key=${o.id} class=${cx('dc-lot', phase !== 'show' && !win.includes(o.id) && 'is-down', win.includes(o.id) && 'is-win')}><i /><span>${text(o.id)}${win.length > 1 && win.includes(o.id) ? html`<b>${win.indexOf(o.id) + 1}</b>` : ''}</span></div>`)}${show.length > 60 && phase !== 'open' && html`<p>還有 ${show.length - 60} 個</p>`}</div><${Btn} kind="primary" size="l" busy=${busy} disabled=${l.length < 2} onClick=${draw}>${n > 1 ? `抽 ${n} 個` : '抽一個'}</${Btn}>`;
}
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export function Dice({ onDone, busy, setBusy, count, sides }) {
  const [face, setFace] = useState(() => Array.from({ length: count }, () => sides)), t = useRef(); useEffect(() => { setFace(Array.from({ length: count }, () => sides)); }, [count, sides]); useEffect(() => () => clearInterval(t.current), []);
  const go = () => { if (busy) return; const end = roll(count, sides), stop = () => { clearInterval(t.current); setFace(end); setBusy(false); onDone([{ name: count > 1 ? `${end.reduce((a, b) => a + b, 0)}（${end.join('＋')}）` : String(end[0]) }]); }; setBusy(true); if (still()) return stop(); let n = 0; t.current = setInterval(() => { if (++n > 11) stop(); else setFace(roll(count, sides)); }, 80); };
  return html`<button type="button" class=${cx('dc-dice', busy && 'is-roll')} aria-label="擲骰子" onClick=${go}>${face.map((v, i) => html`<span key=${i} class="dc-die" style=${{ '--i': i }}>${sides === 6 ? Array.from({ length: 9 }, (_, k) => html`<i key=${k} class=${PIPS[v]?.includes(k) ? 'is-on' : ''} />`) : html`<b>${v}</b>`}</span>`)}</button><${Btn} kind="primary" size="l" busy=${busy} onClick=${go}>擲骰子</${Btn}>`;
}
export function Coin({ onDone, busy, setBusy, faces }) {
  const [turn, setTurn] = useState(0), t = useRef(), go = () => { if (busy) return; const side = randInt(2); setBusy(true); setTurn((x) => Math.ceil(x / 360) * 360 + 360 * 5 + side * 180); t.current = setTimeout(() => { setBusy(false); onDone([{ name: faces[side] }]); }, still() ? 60 : 1700); }; useEffect(() => () => clearTimeout(t.current), []);
  return html`<button type="button" class=${cx('dc-coin', busy && 'is-toss')} aria-label="丟硬幣" onClick=${go}><span style=${{ transform: `rotateX(${turn}deg)` }}><i>${cut(faces[0], 6)}</i><i>${cut(faces[1], 6)}</i></span></button><${Btn} kind="primary" size="l" busy=${busy} onClick=${go}>丟硬幣</${Btn}>`;
}
/** 二選一淘汰賽：每次只比兩個，一輪一輪留下來 */
export function Duel({ items, onDone }) {
  const l = items.filter((o) => o.name.trim()), first = () => { const q = shuffle(l); return { queue: q, next: [], out: [], round: 1 }; }, [s, set] = useState(first), past = useRef([]), key = l.map((o) => o.id).join(); useEffect(() => { past.current = []; set(first()); }, [key]);
  const settle = (x) => { while (x.queue.length < 2) { if (x.queue.length) x = { ...x, next: [...x.next, x.queue[0]], queue: [] }; if (x.next.length < 2) return x; x = { ...x, queue: x.next, next: [], round: x.round + 1 }; } return x; }, cur = settle(s), over = cur.queue.length < 2, [a, b] = cur.queue;
  const choose = (w, lost) => { past.current.push(s); const n = settle({ ...cur, queue: cur.queue.slice(2), next: [...cur.next, w], out: [lost, ...cur.out] }); set(n); if (n.queue.length < 2) onDone([n.next[0]], n.out); }, left = l.length - 1 - cur.out.length;
  if (l.length < 2) return html`<p class="dc-hint">至少要兩個選項才比得起來。</p>`; if (over) return html`<div class="dc-rank"><ol>${[cur.next[0], ...cur.out].slice(0, 5).map((o) => html`<li key=${o.id}>${o.name}</li>`)}</ol><${Btn} icon="rotate-ccw" onClick=${() => { past.current = []; set(first()); }}>再比一次</${Btn}></div>`;
  return html`<div class="dc-duel"><p class="dc-hint">比較想要哪一個？<small>再 ${left} 次就選好了</small></p><div><button type="button" key=${a.id + 'a'} onClick=${() => choose(a, b)}>${a.name}</button><button type="button" key=${b.id + 'b'} onClick=${() => choose(b, a)}>${b.name}</button></div>${past.current.length > 0 && html`<button type="button" class="cz-link" onClick=${() => set(past.current.pop())}>選錯了，回上一步</button>`}</div>`;
}
