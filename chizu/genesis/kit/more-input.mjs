// 第二批輸入：範圍、日期時間、月份、星期幾、可以打字的選單、電話、地址、驗證碼、心情、題組、時段、座位
import { html, useRef, useState } from '../../core/lib.mjs';
import { Icon, IconBtn, Input, Select, DateField, TimeField, cx, popover } from '../../core/ui.mjs';
import { today, dateOf, timeOf } from '../../core/time.mjs';
import { view } from '../node.mjs';
import { list } from '../spec.mjs';
import { fieldOf, textOf } from '../scope.mjs';
import { bare, name, optionsOf } from './input.mjs';
import { num, splitList, words } from './parts.mjs';

const input = (type, fn) => view(type, fn, { named: true });

input('rangeslider', (v) => {
  const lo = +v.p.min || 0, hi = v.p.max === undefined || v.p.max === '' ? 100 : +v.p.max, x = v.value, now = Array.isArray(x) && x.length > 1 ? x.map(Number) : [lo, hi], [t, setT] = useState(null), [a, b] = t || now, at = (n) => `${((n - lo) / (hi - lo || 1)) * 100}%`, put = (i, n) => setT(i ? [a, Math.max(n, a)] : [Math.min(n, b), b]), done = () => { if (t) v.set(t); setT(null); };
  const one = (i, label) => html`<input type="range" min=${lo} max=${hi} step=${+v.p.step || 1} value=${i ? b : a} style=${!i && a > (lo + hi) / 2 ? { zIndex: 2 } : undefined} aria-label=${`${name(v)}${label}`} onInput=${(e) => put(i, +e.target.value)} onChange=${done} />`;
  return bare(v, html`<div class="gk-range" style=${{ '--a': at(a), '--b': at(b) }}><div>${one(0, '最小')}${one(1, '最大')}</div><output class="num">${num(a)} 到 ${num(b)}${words(v.p.unit)}</output></div>`);
});

input('datetime', (v) => { const s = String(v.value || ''), d = s ? dateOf(s) : null, t = s.length > 10 ? timeOf(s) : null; return bare(v, html`<div class="gk-two"><${DateField} value=${d} label=${name(v)} onChange=${(x) => v.set(x ? (t ? `${x}T${t}` : x) : null)} /><${TimeField} value=${t} label="幾點" onChange=${(x) => v.set(x ? `${d || today()}T${x}` : d)} /></div>`); });

const Months = ({ value, onPick }) => { const [y, setY] = useState(+(value || today()).slice(0, 4)); return html`<div class="gk-mon"><header><${IconBtn} n="chevron-left" label="前一年" onClick=${() => setY(y - 1)} /><b class="num">${y} 年</b><${IconBtn} n="chevron-right" label="後一年" onClick=${() => setY(y + 1)} /></header><div>${Array.from({ length: 12 }, (_, i) => { const m = `${y}-${String(i + 1).padStart(2, '0')}`; return html`<button type="button" key=${m} class=${cx(m === value && 'is-on', m === today().slice(0, 7) && 'is-now')} aria-pressed=${m === value} onClick=${() => onPick(m)}>${i + 1} 月</button>`; })}</div></div>`; };
input('month', (v) => { const m = /^\d{4}-\d{2}/.test(v.value || '') ? v.value.slice(0, 7) : ''; return bare(v, html`<button type="button" class=${cx('cz-sel', !m && 'is-empty')} aria-label=${name(v)} onClick=${(e) => !v.design && popover(e.currentTarget, ({ close }) => html`<${Months} value=${m} onPick=${(x) => { v.set(x); close(); }} />`, { width: 288 })}><${Icon} n="calendar" /><span>${m ? `${+m.slice(0, 4)} 年 ${+m.slice(5)} 月` : words(v.p.placeholder) || '選月份'}</span></button>`); });

const WEEK = [...'一二三四五六日'];
input('weekdays', (v) => { const now = splitList(v.value).map((x) => x.replace(/^(?:星期|週|周)/, '')), put = (l) => v.set(WEEK.filter((d) => l.includes(d))); return bare(v, html`<div class="gk-week" role="group" aria-label=${name(v)}>${WEEK.map((d) => html`<button type="button" key=${d} aria-pressed=${now.includes(d)} aria-label=${`星期${d}`} class=${now.includes(d) ? 'is-on' : ''} onClick=${() => put(now.includes(d) ? now.filter((x) => x !== d) : [...now, d])}>${d}</button>`)}</div>`); });

input('combobox', (v) => {
  const text = words(v.value), [open, setOpen] = useState(false), [at, setAt] = useState(-1), s = v.p.table ? v.rt.table(v.p.table) : null, all = s ? [...new Set(s.items.map((o) => o.title).filter(Boolean))].map((x) => ({ v: x, label: x })) : optionsOf(v.p, v.field), hit = all.filter((o) => !text || (o.label.toLowerCase().includes(text.toLowerCase()) && o.label !== text)).slice(0, 8), pick = (o) => { v.set(o.v); setOpen(false); setAt(-1); }, show = open && hit.length > 0;
  const keys = (e) => { if (!show || e.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + hit.length) % hit.length); } else if (e.key === 'Enter' && hit[at]) { e.preventDefault(); e.stopPropagation(); pick(hit[at]); } else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
  return bare(v, html`<div class="gk-combo" onKeyDownCapture=${keys} onFocusOut=${(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}><${Input} value=${text} placeholder=${words(v.p.placeholder) || '打字或挑一個'} role="combobox" aria-expanded=${show} aria-label=${name(v)} autocomplete="off" onFocus=${() => setOpen(true)} onInput=${(x) => { v.set(x); setOpen(true); setAt(-1); }} />${show && html`<ul role="listbox" aria-label="建議">${hit.map((o, i) => html`<li key=${o.v} role="option" aria-selected=${i === at} class=${i === at ? 'is-at' : ''} onMouseDown=${(e) => e.preventDefault()} onClick=${() => pick(o)}>${o.label}</li>`)}</ul>`}</div>`);
});

/** 0912345678 → 0912-345-678；市話照區碼分；外國號碼照原樣 */
export function tidyPhone(s) { const t = String(s || '').normalize('NFKC').trim(), d = t.replace(/[^\d+]/g, ''); if (/^09\d{8}$/.test(d)) return d.replace(/(\d{4})(\d{3})(\d{3})/, '$1-$2-$3'); if (/^0(?:2|4)\d{8}$/.test(d)) return d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3'); if (/^0[3-8]\d{7}$/.test(d)) return d.replace(/(\d{2})(\d{3})(\d{4})/, '($1) $2-$3'); return t; }
input('tel', (v) => { const text = words(v.value), n = text.replace(/\D/g, '').length, [left, setLeft] = useState(false), short = left && n > 0 && n < 7; return bare({ ...v, error: v.error || (short ? '看起來少了幾個數字' : null) }, html`<${Input} type="tel" inputmode="tel" autocomplete="tel" value=${text} icon="phone" placeholder=${words(v.p.placeholder) || '0912-345-678'} aria-label=${name(v)} aria-invalid=${short || !!v.error} onInput=${(x) => { setLeft(false); v.set(x); }} onBlur=${() => { setLeft(true); const t = tidyPhone(text); if (t !== text) v.set(t); }} end=${n > 6 && !v.design && html`<a class="gk-call" href=${'tel:' + text.replace(/[^\d+]/g, '')} aria-label="打電話"><${Icon} n="phone-call" /></a>`} />`); });

const CITIES = '臺北市 新北市 桃園市 臺中市 臺南市 高雄市 基隆市 新竹市 嘉義市 新竹縣 苗栗縣 彰化縣 南投縣 雲林縣 嘉義縣 屏東縣 宜蘭縣 花蓮縣 臺東縣 澎湖縣 金門縣 連江縣'.split(' ');
export function cutAddress(s) { const t = String(s || '').trim(), zip = t.match(/^\d{3,6}(?=\D)/)?.[0] || '', body = t.slice(zip.length).trim(), std = body.replace(/^台/, '臺'), city = CITIES.find((c) => std.startsWith(c)) || ''; return { zip, city, rest: city ? std.slice(city.length) : body }; }
input('address', (v) => { const { zip, city, rest } = cutAddress(words(v.value)), put = (c, r) => v.set(c || r ? `${zip}${c}${r}` : ''); return bare(v, html`<div class="gk-addr"><${Select} value=${city} label="縣市" placeholder="縣市" options=${[{ v: '', label: '其他地區' }, ...CITIES.map((c) => ({ v: c, label: c }))]} onChange=${(c) => put(c, rest)} /><${Input} value=${rest} autocomplete="street-address" placeholder=${words(v.p.placeholder) || '區、路名、門牌'} aria-label=${name(v)} onInput=${(r) => put(city, r)} /></div>`); });

input('otp', (v) => {
  const n = Math.max(3, Math.min(8, +v.p.length || 6)), text = String(v.value ?? '').slice(0, n), [on, setOn] = useState(false), put = (e) => { const s = e.target.value.replace(v.p.letters ? /[^a-z0-9]/gi : /\D/g, '').toUpperCase().slice(0, n); e.target.value = s; v.set(s); if (s.length === n && text.length < n) v.fire('done', { value: s }); };
  return bare(v, html`<div class=${cx('gk-otp', on && 'is-in', v.error && 'is-bad')} style=${{ '--n': n }}><input value=${text} maxlength=${n} inputmode=${v.p.letters ? 'text' : 'numeric'} autocomplete="one-time-code" aria-label=${`${name(v)}，${n} 個字`} onInput=${put} onFocus=${() => setOn(true)} onBlur=${() => setOn(false)} />${Array.from({ length: n }, (_, i) => html`<span key=${i} aria-hidden="true" class=${i === Math.min(text.length, n - 1) ? 'is-at' : ''}>${text[i] || ''}</span>`)}</div>`);
});

const FACES = ['angry', 'frown', 'meh', 'smile', 'laugh'];
input('mood', (v) => { const l = splitList(v.p.labels); return bare(v, html`<div class="gk-mood" role="radiogroup" aria-label=${name(v)}>${FACES.map((icon, i) => { const on = +v.value === i + 1, label = l[i] || ['很差', '不太好', '普通', '不錯', '很好'][i]; return html`<button type="button" key=${icon} role="radio" aria-checked=${on} class=${on ? 'is-on' : ''} onClick=${() => v.set(on ? null : i + 1)}><${Icon} n=${icon} /><small>${label}</small></button>`; })}</div>`); });

input('likert', (v) => {
  const qs = String(words(v.p.questions)).split(/\n+/).map((x) => x.trim()).filter(Boolean), scale = splitList(v.p.scale), now = v.value && typeof v.value === 'object' && !Array.isArray(v.value) ? v.value : {}, left = qs.length - qs.filter((q) => now[q]).length, sum = qs.reduce((a, q) => a + (+now[q] || 0), 0);
  const put = (q, n) => { const next = { ...now, [q]: n }; v.set(next); if (left === 1 && !now[q]) v.fire('done', { value: qs.reduce((a, x) => a + (+next[x] || 0), 0), answers: next }); };
  return bare(v, html`<div class="gk-lik">${qs.map((q, i) => html`<fieldset key=${q}><legend>${i + 1}. ${q}</legend><div role="radiogroup" aria-label=${q}>${scale.map((s, k) => html`<button type="button" key=${s} role="radio" aria-checked=${now[q] === k + 1} class=${now[q] === k + 1 ? 'is-on' : ''} onClick=${() => put(q, k + 1)}>${s}</button>`)}</div></fieldset>`)}<p class="gk-dim" role="status">${left ? `還有 ${left} 題` : v.p.total === false ? '都答完了' : `答完了，總共 ${sum} 分`}</p></div>`);
});

// ---------- 時段、座位 ----------
const mins = (s) => { const m = String(s || '').match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; }, clock = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
/** 已經被別人用掉的：從選的那張表讀那一欄 */
const takenIn = (v) => { const { source, entries, sample } = v.rows, f = source && !sample && fieldOf(source, v.p.field); return f ? entries.map((e) => textOf(source, e.item, f.id)).filter(Boolean) : []; };
input('slots', (v) => {
  const a = mins(v.p.from) ?? 540, b = mins(v.p.to) ?? 1080, step = Math.max(5, +v.p.step || 30), day = words(v.p.date).slice(0, 10), gone = new Set(takenIn(v).filter((t) => !day || !/^\d{4}-/.test(t) || t.startsWith(day)).map((t) => { const m = mins(t); return m === null ? '' : clock(m); })), now = new Date().getHours() * 60 + new Date().getMinutes(), all = []; for (let t = a; t + step <= b && all.length < 200; t += step) all.push(t);
  const part = [['上午', (t) => t < 720], ['下午', (t) => t >= 720 && t < 1080], ['晚上', (t) => t >= 1080]].map(([n, f]) => [n, all.filter(f)]).filter(([, l]) => l.length); return bare(v, html`<div class="gk-slots">${part.map(([n, l]) => html`<section key=${n}><h5>${n}</h5><div role="radiogroup" aria-label=${`${name(v)}${n}`}>${l.map((t) => { const s = clock(t), full = gone.has(s), late = day === today() && t <= now; return html`<button type="button" key=${s} role="radio" class=${cx('num', v.value === s && 'is-on')} aria-checked=${v.value === s} disabled=${full || late} aria-label=${full ? `${s}，已經有人` : s} onClick=${() => v.set(v.value === s ? null : s)}>${s}</button>`; })}</div></section>`)}</div>`);
});
input('seats', (v) => {
  const rows = Math.max(1, Math.min(26, +v.p.rows || 5)), cols = Math.max(1, Math.min(16, +v.p.cols || 8)), aisle = +v.p.aisle || 0, max = +v.p.max || 0, gone = new Set(takenIn(v).flatMap((t) => splitList(t)).map((t) => t.toUpperCase())), now = list(v.value).map(String), flip = (s) => { const has = now.includes(s), next = has ? now.filter((x) => x !== s) : max === 1 ? [s] : [...now, s]; if (!has && max > 1 && now.length >= max) return; v.set(next.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))); };
  return bare(v, html`<div class="gk-seats"><p class="front">${words(v.p.front) || '前面'}</p><div style=${{ gridTemplateColumns: `repeat(${cols + (aisle && aisle < cols ? 1 : 0)}, minmax(0, 1fr))` }}>${Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => { const s = String.fromCharCode(65 + r) + (c + 1), full = gone.has(s), on = now.includes(s); return html`${aisle && c === aisle && aisle < cols ? html`<i />` : null}<button type="button" key=${s} aria-pressed=${on} disabled=${full} class=${on ? 'is-on' : ''} aria-label=${full ? `${s}，已經有人` : s} onClick=${() => flip(s)}>${s}</button>`; }))}</div><p class="gk-dim" role="status">${now.length ? `選了 ${now.join('、')}` : max ? `最多選 ${max} 個` : '點座位來選'}</p></div>`);
});
