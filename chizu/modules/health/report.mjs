// 給醫生看的一頁：這次的症狀與問題、正在吃的藥、過敏病史、最近的紀錄。只列事實，不下判斷。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { addDays, diffDays, fmtDuration, today } from '../../core/time.mjs';
import { escapeText as esc } from '../../fmt/chars.mjs';
import { Btn, Field, Options, Seg, sheet } from '../../core/ui.mjs';
import { activeMeds, between, listOf, nextVisit, periods, prefs } from './data.mjs';
import { averages, clock } from './night.mjs';
import { gaps, nameOf, spans } from './cycle.mjs';
import { MEASURES, TYPES, faceOf, shown } from './measures.mjs';
import { say } from './parts.mjs';

const d = (s) => (s ? s.replace(/-/g, '/') : ''), li = (l) => `<ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul>`, table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`, sec = (title, body) => (body ? `<section><h2>${title}</h2>${body}</section>` : '');
const top = (l, n) => { const m = new Map(); for (const x of l) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, n); };
const PARTS = {
  visit: (v) => v && sec('這次想說的', (v.signs.length ? li(v.signs.map((s) => esc(s.text) + (s.since ? `<small>　${d(s.since)} 開始，${diffDays(s.since, today())} 天</small>` : ''))) : '') + (v.asks.some((x) => !x.done) ? `<h3>想問的問題</h3><ol>${v.asks.filter((x) => !x.done).map((x) => `<li>${esc(x.text)}</li>`).join('')}</ol>` : '')),
  meds: () => { const l = activeMeds(); return sec('正在吃的藥', l.length ? table(['藥名', '怎麼吃', '時間', '從'], l.map((m) => [esc(m.name), esc(m.dose || ''), m.times.join('、') || '需要時', d(m.from)])) : ''); },
  body: () => sec('過敏與病史', [...listOf('allergy').map((x) => ['過敏', x]), ...listOf('illness').map((x) => ['病史', x])].map(([k, x]) => `<p><b>${k}</b>　${esc(x.name)}${x.note ? `（${esc(x.note)}）` : ''}${x.date ? `<small>　${d(x.date)} 起</small>` : ''}</p>`).join('')),
  measures: (v, from) => { const l = TYPES.map((t) => [t, between(t, from, today())]).filter(([, x]) => x.length); return sec('量測', l.length ? table(['項目', '最近一次', '這段期間', '次數'], l.map(([t, x]) => { const m = MEASURES[t], f = (k) => { const n = x.map((o) => o[k]).filter(Number.isFinite), g = (z) => (m.scale ? faceOf(z).label : z.toLocaleString('en-US', { maximumFractionDigits: m.digits })); return `${g(Math.min(...n))}–${g(Math.max(...n))}`; }; return [`${m.name}${m.unit ? `<small>（${m.unit}）</small>` : ''}`, `${shown(t, x.at(-1))}<small>　${d(x.at(-1).date).slice(5)}</small>`, m.two ? `${f('value')} ／ ${f('value2')}` : f('value'), x.length]; })) : ''); },
  sleep: (v, from) => { const l = between('sleep', from, today()), a = averages(l), w = l.filter((r) => r.wakes).length; return sec('睡眠', a ? `<p>記了 ${a.n} 晚，平均 ${fmtDuration(a.sleep)}，多半 ${clock(a.start)} 睡、${clock(a.end)} 醒。${w ? `有 ${w} 晚中途醒來。` : ''}最短 ${fmtDuration(Math.min(...l.map((r) => r.value)))}（${d(l.reduce((m, r) => (r.value < m.value ? r : m)).date).slice(5)}），最長 ${fmtDuration(Math.max(...l.map((r) => r.value)))}。</p>` : ''); },
  cycle: (v, from) => { const s = spans(periods(), today()).slice(-6).reverse(), g = new Map(gaps(periods()).map((x) => [x.next, x.days])), days = between('cycle', from, today()), sy = top(days.flatMap((x) => x.symptoms || []), 5), pain = days.map((x) => x.pain).filter((n) => n != null); return sec('經期', s.length ? table(['開始', '結束', '天數', '離上一次'], s.map((x) => [d(x.start), x.open ? '還沒結束' : d(x.end) + (x.guess ? '（沒記）' : ''), x.days, g.has(x.start) ? g.get(x.start) + ' 天' : '']) ) + (sy.length || pain.length ? `<p>${sy.length ? '這段期間記過的症狀：' + sy.map(([k, n]) => `${esc(nameOf(k))} ${n} 天`).join('、') + '。' : ''}${pain.length ? `疼痛最高 ${Math.max(...pain)}／10。` : ''}</p>` : '') : ''); },
  shots: () => sec('疫苗', listOf('vaccine').length ? `<p>${[...listOf('vaccine')].reverse().slice(0, 8).map((x) => `${esc(x.name)}${x.date ? `（${d(x.date)}）` : ''}`).join('、')}</p>` : '')
};
// 大小都用 em：放不進一頁時只要改最外層的字級
const CSS = '<style>.hr{font-size:10.5pt;line-height:1.5}.hr h1{font-size:1.6em;margin:0 0 .1em}.hr .m{color:#555;margin:0 0 .9em;font-size:.9em}.hr section{break-inside:avoid;margin:0 0 .8em;padding-top:.65em;border-top:.6pt solid #bbb}.hr h2{font-size:1.1em;margin:0 0 .3em}.hr h3{font-size:1em;margin:.5em 0 .2em}.hr p,.hr ul,.hr ol{margin:0 0 .25em}.hr li{margin:0}.hr ul,.hr ol{padding-left:1.4em}.hr ul{list-style:disc}.hr ol{list-style:decimal}.hr li::marker{color:#555}.hr small{color:#555;font-size:.86em}.hr table{width:100%;border-collapse:collapse;font-size:.95em;margin:0}.hr th,.hr td{text-align:left;vertical-align:top;padding:.2em .8em .2em 0;border:0;border-bottom:.4pt solid #ddd;background:none}.hr th{color:#555;font-weight:400;font-size:.9em}</style>';
export function buildReport({ visit, parts, days = 30, size = FULL }) { const from = addDays(today(), 1 - days), body = parts.map((k) => PARTS[k]?.(visit, from) || '').join(''); return `${CSS}<div class="hr" style="font-size:${size}pt"><h1>${visit?.name ? esc(visit.name) + '看診' : '健康紀錄'}</h1><p class="m">${visit?.date ? `看診 ${d(visit.date)}${visit.time ? ' ' + visit.time : ''}　` : ''}整理於 ${d(today())}，紀錄期間 ${d(from)} 到 ${d(today())}。由本人自己記錄。</p>${body}</div>`; }
const FULL = 10.5, SIZES = [FULL, 10, 9.5, 9], PAGE = { paper: 'A4', footer: false, margin: [14, 15, 14, 15] }, TALL = (297 - 28) * 96 / 25.4 * 0.98;   // 留一點餘裕，每台裝置的字寬會差一些
/** 說好是一頁：先在看不見的框裡量，放不下就把字縮小一點 → 用幾 pt；縮到 9pt 還放不下回 0（再小會看不清楚，寧可多一頁） */
export async function fit(page) {
  const { printDocument } = await import('../../fmt/print.mjs'), f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;left:-9999px;top:0;width:180mm;height:9px;border:0;visibility:hidden'; f.srcdoc = printDocument(page, '', PAGE);
  try {
    await new Promise((ok) => { f.onload = ok; document.body.append(f); }); const doc = f.contentDocument, box = doc.querySelector('.hr'); await doc.fonts?.ready; box.style.cssText = 'position:absolute;left:0;top:0;width:180mm';
    return SIZES.find((n) => { box.style.fontSize = n + 'pt'; return box.offsetHeight <= TALL; }) || 0;
  } finally { f.remove(); }
}
export const NAMES = [{ v: 'visit', label: '這次的症狀與問題' }, { v: 'meds', label: '正在吃的藥' }, { v: 'body', label: '過敏與病史' }, { v: 'measures', label: '量測' }, { v: 'sleep', label: '睡眠' }, { v: 'cycle', label: '經期' }, { v: 'shots', label: '疫苗' }];
const has = (k, visit, from) => !!PARTS[k](visit, from);
export function openReport(visit = nextVisit()) { return sheet(({ close }) => html`<${Form} visit=${visit} close=${close} />`, { title: '給醫生看的一頁', size: 's' }); }
function Form({ visit, close }) {
  const [days, setDays] = useState(30), from = addDays(today(), 1 - days), can = NAMES.filter((n) => has(n.v, visit, from)), [skip, setSkip] = useState(() => (prefs().on.includes('cycle') ? [] : ['cycle'])), on = can.map((n) => n.v).filter((v) => !skip.includes(v)), page = buildReport({ visit, parts: on, days }), [size, setSize] = useState(FULL), work = useRef();
  useEffect(() => { let live = true; (work.current = fit(page).catch(() => FULL)).then((n) => live && setSize(n)); return () => { live = false; }; }, [page]);
  const go = async () => { try { const [{ printHTML }, n] = await Promise.all([import('../../fmt/print.mjs'), work.current]); await printHTML(buildReport({ visit, parts: on, days, size: n || FULL }), `健康紀錄-${today()}`, PAGE); close(true); } catch (e) { say(e); } };
  return html`<div class="cz-form">${can.length ? html`<${Field} label="放哪些"><${Options} multi row cols=${2} label="放哪些" value=${on} options=${can} onChange=${(v) => setSkip([...skip.filter((k) => !can.some((c) => c.v === k)), ...can.map((c) => c.v).filter((k) => !v.includes(k))])} /></${Field}><${Field} label="最近多久"><${Seg} block label="最近多久" value=${days} options=${[{ v: 30, label: '一個月' }, { v: 90, label: '三個月' }, { v: 180, label: '半年' }]} onChange=${setDays} /></${Field}>${!size && html`<p class="hl-say hl-top0">東西比較多，一頁放不下。</p>`}<${Btn} kind="primary" icon="printer" block disabled=${!on.length} onClick=${go}>列印或存成 PDF</${Btn}>` : html`<p class="hl-say hl-top0">還沒有可以放的紀錄。先寫下症狀、正在吃的藥，或記幾天睡眠。</p>`}</div>`;
}
