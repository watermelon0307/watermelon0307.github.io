// 換算：上面兩格是「這個＝那個」，兩格都能打；下面把同一類的單位一次列出來，點一個就換成它。
import { html, useState, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, IconBtn, Btn, Select, Chip, toast, copyText, confirm, cx } from '../../core/ui.mjs';
import { CURRENCIES, UNIT_KINDS, convert, parseUnit } from '../../calc/units.mjs';
import { rateBook, rateNote, rateOf, updateRates } from './rates.mjs';
import { editRates } from './rate-sheet.mjs';
import { Shell, toNumber } from './parts.mjs';
import Zones from './zones.mjs';
import Sizes from './sizes.mjs';

const ICONS = { length: 'ruler', weight: 'weight', temperature: 'thermometer', area: 'square', volume: 'cup-soda', speed: 'gauge', data: 'hard-drive', time: 'timer', bitrate: 'activity', energy: 'flame', power: 'zap', pressure: 'arrow-down-to-line', angle: 'triangle', fuel: 'fuel' };
const START = { length: ['cm', 'in'], weight: ['kg', 'lb'], temperature: ['c', 'f'], area: ['m2', 'ping'], volume: ['ml', 'cup'], speed: ['kmh', 'mph'], data: ['gb', 'mb'], time: ['h', 'min'], bitrate: ['mbps', 'mbs'], energy: ['kcal', 'kj'], power: ['w', 'hp'], pressure: ['kpa', 'psi'], angle: ['deg', 'rad'], fuel: ['kml', 'l100'], currency: ['USD', 'TWD'] };
const ORDER = ['length', 'weight', 'currency', 'zone', 'temperature', 'area', 'volume', 'size', 'speed', 'time', 'data', 'bitrate', 'energy', 'power', 'pressure', 'fuel', 'angle'];
const kindOf = (id) => (id === 'zone' ? { id, name: '時區', icon: 'globe' } : id === 'size' ? { id, name: '尺寸', icon: 'shirt' } : id === 'currency' ? { id, name: '幣別', icon: 'coins', units: CURRENCIES.map((c) => ({ id: c.code, name: c.name, symbol: c.code })), common: CURRENCIES.map((c) => c.code) } : { ...UNIT_KINDS.find((k) => k.id === id), icon: ICONS[id] });
export const KINDS = ORDER.map(kindOf);

/** 給人看的數：最多 8 位有效數字，太小或太大改成 10 的次方。 */
export function showAmount(n) {
  if (!Number.isFinite(n)) return '—';
  const size = Math.abs(n);
  if (size && (size >= 1e13 || size < 1e-6)) { const [m, e] = n.toExponential(5).split('e'); return `${Number(m)}×10^${Number(e)}`; }
  return Number(n.toPrecision(8)).toLocaleString('en-US', { maximumFractionDigits: 10 }).replace('-', '−');
}
const turn = (kind, n, from, to) => { if (kind === 'currency') { const r = rateOf(from, to); return r === null ? null : n * r; } try { return convert(n, from, to); } catch { return null; } };
const rounded = (n, kind) => (n === null ? null : kind === 'currency' ? Number(n.toFixed(n >= 1 ? 2 : 6)) : n);

function Pair({ kind }) {
  const [saved, save] = settings.use('calc.conv.' + kind.id, null), s = { a: '1', b: null, from: START[kind.id][0], to: START[kind.id][1], ...saved }, put = (patch) => save({ ...s, ...patch });
  const reverse = s.b !== null, typed = toNumber(reverse ? s.b : s.a), other = typed === null ? null : rounded(reverse ? turn(kind.id, typed, s.to, s.from) : turn(kind.id, typed, s.from, s.to), kind.id);
  const base = reverse ? other : typed, options = kind.units.map((u) => ({ v: u.id, label: u.name, sub: u.symbol === u.name ? undefined : u.symbol })), nameOf = (id) => kind.units.find((u) => u.id === id)?.name || id;
  // 貼上「5 呎 8 吋」「3 公斤」這種寫法，直接認出單位
  const type = (side) => (text) => {
    const found = toNumber(text) === null && /\d/.test(text) ? parseUnit(text) : null, same = found?.from && !found.error && (found.kind === kind.id);
    if (same && side === 'a') return put({ a: String(found.value), b: null, from: found.from.id, to: found.to?.id || (found.from.id === s.to ? s.from : s.to) });
    put(side === 'a' ? { a: text, b: null } : { b: text });
  };
  const swap = () => put({ from: s.to, to: s.from, a: reverse ? s.b : s.a, b: null });
  const Side = ({ side }) => { const mine = side === 'a' ? !reverse : reverse, value = mine ? (side === 'a' ? s.a : s.b) : other === null ? '' : showAmount(other), unit = side === 'a' ? 'from' : 'to', len = String(value).length;
    return html`<div class="calc-side"><input class=${cx('calc-amount', !mine && 'is-made', mine && value.trim() && typed === null && 'is-bad')} style=${{ '--n': Math.max(7, len) }} inputmode="decimal" autocomplete="off" aria-label=${side === 'a' ? '要換的數' : '換出來的數'} placeholder=${other === null && !mine ? '—' : '0'} value=${value} onFocus=${(e) => e.target.select()} onInput=${(e) => type(side)(e.target.value)} /><${Select} label="單位" value=${s[unit]} options=${options} onChange=${(v) => put(v === s[unit === 'from' ? 'to' : 'from'] ? { from: s.to, to: s.from } : { [unit]: v })} /></div>`; };
  const list = kind.units.filter((u) => u.id !== s.from).map((u) => ({ ...u, value: base === null ? null : rounded(turn(kind.id, base, s.from, u.id), kind.id) })), known = kind.id === 'currency' && Object.keys(rateBook().values || {}).length > 0, common = list.filter((u) => kind.common.includes(u.id) && (!known || rateOf(s.from, u.id) !== null)), rest = list.filter((u) => !kind.common.includes(u.id)), [all, setAll] = useState(false), book = kind.id === 'currency' && rateBook(), [busy, setBusy] = useState(false);
  const update = async () => { setBusy(true); try { await updateRates({ confirm, toast }); } finally { setBusy(false); } };
  const row = (u) => html`<li key=${u.id} class=${u.id === s.to ? 'is-on' : ''}><button type="button" disabled=${kind.id === 'currency' && u.value === null} onClick=${() => put({ to: u.id, ...(reverse && base !== null ? { a: String(Number(base.toPrecision(12))), b: null } : {}) })}><span>${u.name}</span><b>${u.value === null ? '—' : showAmount(u.value)}</b></button>${u.value !== null && html`<${IconBtn} n="copy" size="s" label=${'複製' + u.name} onClick=${async () => { if (await copyText(String(Number(u.value.toPrecision(12))))) toast('複製好了', { ms: 1400 }); }} />`}</li>`;
  return html`<div class="calc-pair">${Side({ side: 'a' })}<button type="button" class="calc-swap" aria-label="兩邊對調" title="對調" onClick=${swap}><${Icon} n="arrow-up-down" /></button>${Side({ side: 'b' })}</div>
    ${book ? html`<div class="calc-ratebar"><span>${book.at ? rateNote(book) : '先填匯率，或從網路抓今天的。'}</span><${Btn} size="s" kind="plain" onClick=${editRates}>自己填</${Btn}><${Btn} size="s" icon="rotate-cw" busy=${busy} onClick=${update}>更新</${Btn}></div>` : typed !== null && other !== null && html`<p class="calc-by">1 ${nameOf(s.from)} ＝ ${kind.id === 'temperature' ? '—' : showAmount(turn(kind.id, 1, s.from, s.to))} ${nameOf(s.to)}</p>`}
    <section class="calc-units"><h2>${kind.id === 'currency' ? '其他幣別' : '其他單位'}</h2><ul>${common.map(row)}${all && rest.map(row)}</ul>${rest.length > 0 && html`<${Btn} size="s" kind="plain" icon=${all ? 'chevron-up' : 'chevron-down'} onClick=${() => setAll(!all)}>${all ? '收起來' : `還有 ${rest.length} 種`}</${Btn}>`}</section>`;
}

export default function ConvertTab({ rest }) {
  const pane = usePane(), wide = pane.size !== 'narrow', [last, setLast] = settings.use('calc.conv', 'length'), id = KINDS.some((k) => k.id === rest[0]) ? rest[0] : last, kind = KINDS.find((k) => k.id === id), bar = useRef();
  const pick = (v) => { setLast(v); if (rest[0]) pane.go('#/calc/convert', { replace: true }); };
  const body = id === 'zone' ? html`<${Zones} />` : id === 'size' ? html`<${Sizes} />` : html`<${Pair} key=${id} kind=${kind} />`;
  return html`<${Shell} tab="convert" class="calc"><div class=${cx('calc-conv', wide && 'is-wide')}>
    <nav class="calc-kinds" aria-label="換什麼" ref=${bar}>${KINDS.map((k) => (wide ? html`<button type="button" key=${k.id} class=${k.id === id ? 'is-on' : ''} aria-current=${k.id === id ? 'true' : undefined} onClick=${() => pick(k.id)}><${Icon} n=${k.icon} />${k.name}</button>` : html`<${Chip} key=${k.id} on=${k.id === id} onClick=${() => pick(k.id)}>${k.name}</${Chip}>`))}</nav>
    <div class="calc-conv-b">${body}</div></div></${Shell}>`;
}
