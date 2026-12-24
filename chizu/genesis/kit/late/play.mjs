// 玩的：二選一對戰、淘汰賽、集點卡、小鋼琴
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { Icon, Btn, cx, loadCSS, useSize } from '../../../core/ui.mjs';
import { play } from '../../../core/sound.mjs';
import { valueOf } from '../../node.mjs';
import { Nothing, Pic, splitList, srcOf, words } from '../parts.mjs';
import { lim, shuffle } from './chance.mjs';

export const css = loadCSS(new URL('./play.css', import.meta.url).href);
/** 選手：資料表的每一筆，或自己寫的名單 */
const playersOf = (v) => (v.rows.source ? v.rows.entries.map((e, i) => { const o = v.one(i); return { id: String(e.key), name: words(o.p.title) || '沒有名稱', src: srcOf(o.p.image), o }; }) : splitList(v.p.names).map((name, i) => ({ id: `${i}-${name}`, name })));

// ---------- 二選一對戰 ----------
/** 一次比兩個就排出全部：新的那個從中間開始比，比的次數最少。sorted 由好到差 */
export const duelStart = (ids) => ({ sorted: ids.slice(0, 1), rest: ids.slice(1), lo: 0, hi: Math.min(1, ids.length), n: 0 });
export const duelPair = (s) => (s.rest.length ? [s.rest[0], s.sorted[(s.lo + s.hi) >> 1]] : null);
export function duelNext(s, newWins) { const mid = (s.lo + s.hi) >> 1, lo = newWins ? s.lo : mid + 1, hi = newWins ? mid : s.hi, n = s.n + 1; if (lo < hi) return { ...s, lo, hi, n }; const sorted = [...s.sorted.slice(0, lo), s.rest[0], ...s.sorted.slice(lo)]; return { sorted, rest: s.rest.slice(1), lo: 0, hi: sorted.length, n }; }
export const duelLeft = (s) => (s.rest.length ? Math.max(1, Math.ceil(Math.log2(s.hi - s.lo + 1))) + s.rest.slice(1).reduce((a, _, i) => a + Math.ceil(Math.log2(s.sorted.length + i + 2)), 0) : 0);
function Duel(v) {
  const { p, fire, set, design } = v, all = playersOf(v), key = all.map((x) => x.id).join('|'), fresh = () => duelStart(shuffle(all.map((x) => x.id))), [s, setS] = useState(fresh), [past, setPast] = useState([]); useEffect(() => { setS(fresh()); setPast([]); }, [key]);
  if (all.length < 2) return html`<${Nothing} text="至少要兩個才能比" icon="swords" design=${design} hint="選一張表，或寫下名單" />`; const by = new Map(all.map((x) => [x.id, x])), pair = duelPair(s), turn = pair && s.n % 2 ? [pair[1], pair[0]] : pair;
  const pick = (id) => { if (design) return; const next = duelNext(s, id === pair[0]); setPast([...past, s]); setS(next); if (!duelPair(next)) { const names = next.sorted.map((x) => by.get(x)?.name); play('done'); set(names); fire('done', { value: names[0], order: names, count: next.n }); } }, back = () => { setS(past.at(-1)); setPast(past.slice(0, -1)); };
  if (!pair) return html`<div class="gk-duel is-end"><ol>${s.sorted.map((id, i) => { const x = by.get(id); return x && html`<li key=${id}><b class="num">${i + 1}</b>${x.src && html`<${Pic} src=${x.src} alt="" />`}<span>${x.name}</span>${!i && html`<${Icon} n="crown" />`}</li>`; })}</ol><footer>${past.length > 0 && html`<button type="button" class="gk-quiet" onClick=${back}>改上一題</button>`}<${Btn} icon="rotate-ccw" onClick=${() => { setS(fresh()); setPast([]); }}>重新比</${Btn}></footer></div>`;
  return html`<div class="gk-duel"><h3>${words(p.ask) || '選一個你比較喜歡的'}</h3><div>${turn.map((id) => { const x = by.get(id); return html`<button type="button" key=${id} class=${x.src ? 'has-pic' : ''} onClick=${() => pick(id)}>${x.src && html`<${Pic} src=${x.src} alt="" />`}<b>${x.name}</b></button>`; })}</div><footer><span>第 ${s.n + 1} 題，大約還有 ${Math.max(0, duelLeft(s) - 1)} 題</span>${past.length > 0 && html`<button type="button" class="gk-quiet" onClick=${back}>改上一題</button>`}</footer></div>`;
}

// ---------- 淘汰賽 ----------
/** 抽好的順序 → 每一輪的對戰；人數不是 2 的次方時，前幾位第一輪輪空 */
export function bracketOf(order, wins = {}) {
  const n = order.length, size = 2 ** Math.ceil(Math.log2(Math.max(2, n))), byes = size - n, first = []; let k = 0; for (let i = 0; i < size / 2; i++) first.push(i < byes ? [order[k++], null] : [order[k++], order[k++]]);
  const rounds = [first.map((q) => ({ pair: q, win: q[1] === null ? 0 : null }))]; for (let r = 0; ; r++) { const now = rounds[r]; now.forEach((m, i) => { const w = wins[`${r}-${i}`]; if (m.win === null && m.pair[0] != null && m.pair[1] != null && (w === 0 || w === 1)) m.win = w; }); if (now.length === 1) break; rounds.push(Array.from({ length: now.length / 2 }, (_, i) => ({ pair: [0, 1].map((s) => { const m = now[i * 2 + s]; return m.win === null ? undefined : m.pair[m.win]; }), win: null }))); }
  return rounds;
}
const ROUNDS = ['冠軍賽', '四強', '八強', '十六強', '三十二強'];
function Bracket(v) {
  const { fire, design, value, set } = v, all = playersOf(v).slice(0, 32), by = new Map(all.map((x) => [x.id, x])), saved = value && typeof value === 'object' && !Array.isArray(value) ? value : {}, order = saved.order?.length === all.length && saved.order.every((id) => by.has(id)) ? saved.order : all.map((x) => x.id), wins = saved.order === order ? saved.wins || {} : {}, rounds = bracketOf(order, wins), last = rounds.at(-1)[0], champ = last.win === null ? null : by.get(last.pair[last.win]);
  if (all.length < 3) return html`<${Nothing} text="至少要三位才能排賽程" icon="trophy" design=${design} hint="選一張表，或寫下名單" />`;
  const hit = (r, i, s) => { if (design) return; const next = { ...wins }, was = wins[`${r}-${i}`]; for (let k = r, j = i; k < rounds.length; k++, j >>= 1) delete next[`${k}-${j}`]; if (was !== s) next[`${r}-${i}`] = s; set({ order, wins: next }); if (r === rounds.length - 1 && was !== s) { const who = by.get(rounds[r][i].pair[s]); play('done'); fire('done', { value: who.name }); } };
  return html`<div class="gk-brk"><div class="gk-brk-b" role="group" aria-label=${v.label || '賽程'} tabindex="0">${rounds.map((l, r) => html`<section key=${r}><h4>${ROUNDS[rounds.length - 1 - r]}</h4><div>${l.map((m, i) => html`<div key=${i} class=${cx('m', r && 'has-in', r < rounds.length - 1 && 'has-out', i % 2 && 'is-low')}><div>${m.pair.map((id, s) => { const x = by.get(id); return id === null ? html`<span key=${s} class="is-bye">輪空</span>` : html`<button type="button" key=${s} disabled=${!x || m.pair.some((y) => y == null)} aria-pressed=${m.win === s && m.pair[1] !== null} class=${cx(m.win === s && 'is-win', m.win !== null && m.win !== s && 'is-out')} onClick=${() => hit(r, i, s)}>${x ? x.name : ''}</button>`; })}</div></div>`)}</div></section>`)}</div><footer>${champ ? html`<b role="status"><${Icon} n="trophy" />冠軍是${champ.name}</b>` : html`<span>點贏的那一位，就會往下一輪</span>`}<${Btn} size="s" icon="shuffle" onClick=${() => !design && set({ order: shuffle(order), wins: {} })}>重新抽籤</${Btn}></footer></div>`;
}

// ---------- 集點卡 ----------
function StampCard(v) {
  const { p, n, rt, ctx, fire, design, value, set } = v, max = lim(Math.round(+p.total || 10), 2, 30), auto = !!(n.data?.table || n.data?.list || words(p.value)), got = lim(Math.floor(Number(auto ? valueOf(rt, n, ctx, p.value) : value) || 0), 0, 1e6), now = auto && got > max ? got % max || max : Math.min(got, max), full = now >= max, row = max % 5 === 0 ? 5 : max % 4 === 0 ? 4 : 5;
  const stamp = () => { if (design || full) return; set(now + 1); play('check'); fire('change', { value: now + 1 }); if (now + 1 === max) fire('done', { value: max }); }, redeem = () => { if (design) return; set(0); fire('redeem', { value: words(p.gift) }); };
  return html`<div class=${cx('gk-stp', 't-' + (p.tone || 'strawberry'), full && 'is-full')}><header><span><b>${words(p.title) || '集點卡'}</b>${words(p.gift) && html`<small>集滿 ${max} 點換${words(p.gift)}</small>`}</span><em class="num">${now}<i>／${max}</i></em></header><div role="img" aria-label=${`集了 ${now} 點，一共 ${max} 點`} style=${{ '--n': row }}>${Array.from({ length: max }, (_, i) => html`<span key=${i} class=${i < now ? 'is-on' : ''}>${i < now ? html`<${Icon} n=${p.icon || 'star'} size=${22} />` : html`<small class="num">${i + 1}</small>`}</span>`)}</div>${!auto && html`<${Btn} full kind=${full ? 'primary' : 'soft'} icon=${full ? 'gift' : 'stamp'} onClick=${full ? redeem : stamp}>${full ? `換${words(p.gift) || '獎勵'}，重新開始` : words(p.action) || '蓋一格'}</${Btn}>`}</div>`;
}

// ---------- 小鋼琴 ----------
const TONES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], SING = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' }, KEYS = 'awsedftgyhujkolp;';
let sound = null;
/** 敲一個音：幾個弦波疊起來，越高越快消失 */
function strike(note, look) {
  const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return; sound ||= new C(); if (sound.state === 'suspended') sound.resume(); const f = 440 * 2 ** ((note - 69) / 12), t = sound.currentTime, long = look === 'box' ? 1.6 : 1.9 * 2 ** ((60 - note) / 24), out = sound.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.32, t + 0.008); out.gain.exponentialRampToValueAtTime(0.0001, t + long); out.connect(sound.destination);
  for (const [k, g, wave] of look === 'box' ? [[1, 1, 'sine'], [3, 0.22, 'sine'], [6.2, 0.06, 'sine']] : look === 'game' ? [[1, 0.35, 'square']] : [[1, 0.8, 'triangle'], [2, 0.26, 'sine'], [3, 0.1, 'sine'], [4, 0.05, 'sine']]) { const o = sound.createOscillator(), a = sound.createGain(); o.type = wave; o.frequency.value = f * k; a.gain.value = g; o.connect(a).connect(out); o.start(t); o.stop(t + long); }
}
function Piano(v) {
  const { p, on, fire, design } = v, box = useRef(), w = useSize(box)?.w || 340, many = p.wide === 'two' || (p.wide !== 'one' && w > 560) ? 2 : 1, base = 60, notes = Array.from({ length: many * 12 + 1 }, (_, i) => ({ n: base + i, name: TONES[i % 12], dark: TONES[i % 12].length > 1 })), whites = notes.filter((x) => !x.dark), [down, setDown] = useState([]), held = useRef(new Map());
  const hit = (n, who) => { if (design || held.current.get(who) === n) return; held.current.set(who, n); strike(n, p.look); setDown([...held.current.values()]); if (on('note')) fire('note', { value: TONES[n % 12] + (Math.floor(n / 12) - 1) }); }, lift = (who) => { held.current.delete(who); setDown([...held.current.values()]); }, at = (e) => { const k = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-note]'); if (k && box.current.contains(k)) hit(+k.dataset.note, e.pointerId); };
  const key = (e) => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; const i = KEYS.indexOf(e.key.toLowerCase()); if (i >= 0 && notes[i]) { e.preventDefault(); hit(notes[i].n, 'k' + e.key.toLowerCase()); } }, say = (x) => (p.names === 'none' ? '' : p.names === 'letter' ? x.name : SING[x.name]), size = 100 / whites.length;
  return html`<div class="gk-pno" ref=${box} role="group" aria-label=${v.label || '鋼琴'} tabindex="0" onKeyDown=${key} onKeyUp=${(e) => lift('k' + e.key.toLowerCase())} onBlur=${() => { held.current.clear(); setDown([]); }} onPointerDown=${(e) => { if (e.button) return; e.target.releasePointerCapture?.(e.pointerId); at(e); }} onPointerMove=${(e) => held.current.has(e.pointerId) && at(e)} onPointerUp=${(e) => lift(e.pointerId)} onPointerCancel=${(e) => lift(e.pointerId)} onPointerLeave=${(e) => lift(e.pointerId)}>${whites.map((x) => html`<button type="button" tabindex="-1" key=${x.n} data-note=${x.n} class=${down.includes(x.n) ? 'is-on' : ''} aria-label=${`${SING[x.name]}`}><small>${say(x)}</small></button>`)}${notes.filter((x) => x.dark).map((x) => { const i = whites.findIndex((y) => y.n > x.n); return html`<button type="button" tabindex="-1" key=${x.n} data-note=${x.n} class=${cx('is-dark', down.includes(x.n) && 'is-on')} style=${{ left: `${i * size}%`, width: `${size * 0.62}%` }} aria-label=${`升 ${SING[x.name[0]]}`} />`; })}</div>`;
}
export default { duel: Duel, bracket: Bracket, stampcard: StampCard, piano: Piano };
