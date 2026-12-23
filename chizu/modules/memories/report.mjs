// 年度報告：學習、創作、生活，各一個大數字和一句話；再一排十二個月的照片、一年裡有動靜的每一天。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf } from '../../core/registry.mjs';
import { link, usePane } from '../../core/router.mjs';
import { dateOf, today } from '../../core/time.mjs';
import { Btn, Empty, IconBtn, Page, download, loadCSS, toast } from '../../core/ui.mjs';
import { Heatmap } from '../../charts/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Thumb } from '../album/thumb.mjs';
import { shownOf } from '../album/data.mjs';
import { everything } from '../collection/data.mjs';
import { canShareFile, shareFile, toBlob } from '../countdown/photo.mjs';
import { imageOf } from '../keepsake/face.mjs';
import { pen } from '../keepsake/paint.mjs';
import { attempt } from '../home/life/kit.mjs';
import { company, lifeTrips, pics, written } from './gather.mjs';
import { yearReport } from './year.mjs';

loadCSS(new URL('../album/style.css', import.meta.url).href);
const MAKES = ['canvas', 'chapter', 'story', 'slides', 'site', 'sketch', 'article', 'exhibition'], letters = (s) => (String(s || '').match(/[\u3400-\u9fff]|[A-Za-z0-9]+/g) || []).length, wordsIn = (bs) => (Array.isArray(bs) ? bs : []).reduce((n, b) => n + letters(typeof b?.content === 'string' ? b.content : '') + wordsIn(b?.children), 0);
export function rawYear() {
  const day = (o) => dateOf(o.createdAt), list = (k) => store.all(k).filter((o) => !o.sample || true);
  return { notes: list('note').filter((n) => !n.journal).map((n) => ({ date: day(n), words: wordsIn(n.blocks) })), journal: written().map((p) => ({ date: p.date, words: letters(p.text) })), photos: pics(), sessions: list('session').filter((s) => s.startAt && (s.type || 'focus') === 'focus').map((s) => ({ date: dateOf(s.startAt), minutes: s.minutes || 0 })), tasks: list('task').filter((t) => t.doneAt).map((t) => ({ date: dateOf(t.doneAt) })), items: everything(), trips: lifeTrips(), cards: list('card').map((c) => ({ date: day(c) })), makes: MAKES.flatMap((k) => list(k).map((o) => ({ date: day(o), name: kindInfo(k).name, title: titleOf(o) }))) };
}
const Part = ({ name, list, tone }) => list.length > 0 && html`<section class=${'mm-part t-' + tone}><h2>${name}</h2><p class="mm-num"><b>${list[0].n}</b><span>${list[0].unit}</span></p><p class="mm-say">${list[0].text}</p>${list.length > 1 && html`<ul>${list.slice(1).map((x) => html`<li key=${x.unit}><b>${x.n}</b> ${x.unit}<small>${x.text}</small></li>`)}</ul>`}</section>`;
export default function Report({ year, tabs }) {
  const pane = usePane(), raw = rawYear(), now = +today().slice(0, 4), years = useMemo(() => { const s = new Set([now]); for (const p of raw.photos) s.add(+p.date.slice(0, 4)); for (const p of raw.journal) s.add(+p.date.slice(0, 4)); for (const x of raw.items) if (x.doneAt) s.add(+x.doneAt.slice(0, 4)); return [...s].filter((y) => y > 1970 && y <= now).sort((a, b) => b - a); }, [raw.photos, raw.journal, raw.items]), y = +year || now, r = yearReport(raw, y), i = years.indexOf(y), who = company(), [busy, set] = useState(false), to = (k) => pane.go('#/memories/report/' + k, { replace: true });
  usePlace({ title: `${y} 年度報告`, text: ['study', 'make', 'life'].map((k) => r[k].map((x) => `${x.n} ${x.unit}（${x.text}）`).join('、')).filter(Boolean).join('；') });
  const save = async () => { set(true); await attempt(async () => { const f = new File([await toBlob(await drawYear(r), 'image/jpeg', 0.92)], `${y} 年度報告.jpg`, { type: 'image/jpeg' }); if (canShareFile(f)) await shareFile(f); else { download(f, f.name, 'image/jpeg'); toast('存好了'); } return true; }, null); set(false); };
  return html`<${Page} title="回憶館" tabs=${tabs('report')}><div class="mm-rep"><header><${IconBtn} n="chevron-left" label="前一年" disabled=${i < 0 || i >= years.length - 1} onClick=${() => to(years[i + 1])} /><h1>${y}</h1><${IconBtn} n="chevron-right" label="後一年" disabled=${i <= 0} onClick=${() => to(years[i - 1])} /></header>
    ${r.empty ? html`<${Empty} icon="calendar-days" title=${`${y} 年還沒有東西可以算`} text="寫筆記、放照片、看完一本書，都會算進來。" />` : html`<div class="mm-year">${r.months.map((m) => html`<a key=${m.month} href=${m.photo ? link('memories', ['month', m.key]) : null} class=${m.photo ? '' : 'is-none'}><span>${m.photo && html`<${Thumb} o=${m.photo.o} />`}</span><small>${m.month}</small></a>`)}</div>
    <div class="mm-parts"><${Part} name="學習" list=${r.study} tone="sea" /><${Part} name="創作" list=${r.make} tone="caramel" /><${Part} name="生活" list=${r.life} tone="strawberry" /></div>
    <section class="mm-days"><h2>有動靜的 ${r.active} 天</h2><${Heatmap} data=${[...r.days].map(([date, value]) => ({ date, value }))} from=${`${y}-01-01`} to=${`${y}-12-31`} unit="件" title="" /><p>${r.bestRun > 1 ? `最長連續 ${r.bestRun} 天，` : ''}${r.busiest.month} 月最熱鬧。</p></section>
    ${r.who.length > 0 && html`<section><h2>常常一起的人</h2><div class="mm-who">${r.who.map(([k, n]) => { const p = who.find((x) => x.key === k); return p && html`<a key=${k} href=${link('memories', ['with', k])}><span><${Thumb} o=${p.face?.photo || p.list[0]} style=${p.face?.x ? { transform: 'scale(2.6)', transformOrigin: `${p.face.x * 100}% ${p.face.y * 100}%` } : null} /></span><b>${p.name}</b><small>${n} 張</small></a>`; })}</div></section>`}
    <div class="mm-two"><${Btn} size="l" icon="image-down" busy=${busy} onClick=${save}>存成一張圖</${Btn}><${Btn} size="l" icon="frame" href=${`#/gallery/new?year=${y}`}>辦成年度展</${Btn}></div>`}</div></${Page}>`;
}
/** 一張直的年度圖，照片重新畫過，不帶拍攝地點 */
export async function drawYear(r) {
  const W = 1080, H = 1920, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'), pics2 = r.months.filter((m) => m.photo).slice(-6), imgs = await Promise.all(pics2.map((m) => imageOf(shownOf(m.photo.o), 900))); await document.fonts.ready; const p = pen(g, W, H, { title: String(r.year), tone: '#e9b23c' }), { w } = p; p.box(0, 0, p.w, p.h, '#fbf5e9'); p.text(String(r.year), 6, 32, { size: 34, wt: 700, f: 'title', c: '#3b3029' }); p.text('這一年', w - 6, 32, { size: 5, a: 'right', c: '#8b7b6b' });
  const n = imgs.length, cols = n > 4 ? 3 : n > 1 ? 2 : 1, rows = Math.ceil(n / cols), top = 42, tall = n ? 66 : 0, cw = (w - 12 - (cols - 1) * 2) / cols, ch = (tall - (rows - 1) * 2) / Math.max(1, rows); imgs.forEach((im, i) => { const last = Math.floor(i / cols) === rows - 1, inRow = last ? n - cols * (rows - 1) : cols, ww = (w - 12 - (inRow - 1) * 2) / inRow; p.pic(6 + (i % cols) * (ww + 2), top + Math.floor(i / cols) * (ch + 2), last ? ww : cw, ch, 1, 0, im); });
  let y = top + tall + 14; for (const [name, list] of [['學習', r.study], ['創作', r.make], ['生活', r.life]]) { if (!list.length) continue; p.text(name, 6, y, { size: 3.6, c: '#8b7b6b' }); const k = p.fit(list[0].n, 34, 12, 600, 'title'); p.text(list[0].n, 6, y + 12, { size: k, wt: 600, f: 'title', c: '#3b3029' }); p.text(list[0].unit, 7.4 + p.wide(list[0].n, k, 600, 'title'), y + 12, { size: 3.6, c: '#3b3029' }); p.text(list[0].text, 48, y + 4, { size: 3.4, c: '#5d5046', max: w - 54, lines: 2 }); p.text(list.slice(1, 3).map((x) => `${x.n} ${x.unit}`).join('　'), 48, y + 14, { size: 3.4, c: '#8b7b6b', max: w - 54 }); p.line(6, y + 17.5, w - 6, y + 17.5, '#e2d6c0', 0.2); y += 25; } return c;
}
