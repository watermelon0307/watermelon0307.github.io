// 學習檔案：一週讀了什麼、花了多久、完成了哪些。可以印成一頁或存成筆記。不排名、不算連續天數。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { addDays, dateOf, fmtDate, fmtDuration, fmtShort, startOfWeek, today } from '../../core/time.mjs';
import { BarChart } from '../../charts/index.mjs';
import { Btn, Empty, IconBtn, List, Row, Section, copyText, toast } from './kit.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Sub } from './bits.mjs';
import { weekReport } from './data.mjs';
import { weekLabel } from './terms.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const range = (r) => `${fmtDate(r.from, { week: false })} – ${fmtDate(r.to, { week: false })}`, esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** 同一份內容給列印、筆記、複製三個地方用：[{ title, lines }] */
export function reportParts(r) {
  return [
    { title: '讀書時間', lines: r.time.total ? [`一共 ${fmtDuration(r.time.total)}`, ...r.time.list.map((x) => `${x.name}：${fmtDuration(x.minutes)}`)] : [] },
    { title: '交出去的作業', lines: r.work.map((t) => t.title) },
    { title: '做完的題目', lines: r.papers.map((p) => `${p.title}：${p.result?.right ?? 0}/${p.result?.total ?? 0}`) },
    { title: '考試', lines: r.exams.map((e) => `${fmtShort(e.startAt)} ${e.title}${e.exam?.score != null ? `：${e.exam.score} 分` : ''}`) },
    { title: '讀過的教材', lines: r.read.map(({ b, n }) => `${b.title}：${n} 段`) },
    { title: '口語與寫作', lines: r.talks.map((t) => t.title) },
    { title: '錯題', lines: r.cleared ? [`有 ${r.cleared} 題記熟了`] : [] }
  ].filter((x) => x.lines.length);
}
async function print(r) {
  const { printHTML } = await import('../../fmt/print.mjs'), max = Math.max(1, ...r.days.map((d) => d.minutes));
  const bars = r.days.map((d, i) => `<tr><td style="width:3em">週${'一二三四五六日'[i]}</td><td><div style="height:9px;border-radius:5px;background:#c9a227;width:${Math.round((d.minutes / max) * 100)}%"></div></td><td style="width:6em;text-align:right">${d.minutes ? fmtDuration(d.minutes) : ''}</td></tr>`).join('');
  await printHTML(`<h1>學習檔案</h1><p>${range(r)}${weekLabel(r.from) ? '　' + weekLabel(r.from) : ''}</p>${r.time.total ? `<table style="width:100%">${bars}</table>` : ''}${reportParts(r).map((p) => `<h2>${esc(p.title)}</h2><ul>${p.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`).join('')}`, `學習檔案 ${r.from}`, { paper: 'A4' });
}
export default function Report({ query }) {
  const pane = usePane(), [day, setDay] = useState(query.d || today()), r = weekReport(day), parts = reportParts(r), now = startOfWeek(today(), 1) === r.from, top = r.time.list[0]?.minutes || 1;
  const text = () => `學習檔案 ${range(r)}\n\n` + parts.map((p) => `${p.title}\n${p.lines.map((l) => '- ' + l).join('\n')}`).join('\n\n');
  const note = () => { const n = store.create('note', { title: `學習檔案 ${range(r)}`, tags: ['學習'], markdown: parts.map((p) => `## ${p.title}\n\n${p.lines.map((l) => '- ' + l).join('\n')}`).join('\n\n') }); pane.go('#/notes/' + n.id); };
  const more = [{ label: '存成筆記', icon: 'notebook-text', disabled: !parts.length, run: note }, { label: '複製文字', icon: 'copy', disabled: !parts.length, run: () => copyText(text()).then(() => toast('已複製')) }];
  return html`<${Sub} title="學習檔案" more=${more} actions=${parts.length > 0 && html`<${Btn} icon="printer" aria-label="列印" onClick=${() => print(r).catch((e) => toast(e.message, { tone: 'bad' }))}>${pane.size === 'narrow' ? '' : '列印'}</${Btn}>`}>
    <div class="ac-week"><${IconBtn} n="caret-left" label="上一週" onClick=${() => setDay(addDays(r.from, -7))} /><b class="num">${range(r)}</b><${IconBtn} n="caret-right" label="下一週" disabled=${now} onClick=${() => setDay(addDays(r.from, 7))} />${weekLabel(r.from) && html`<span class="cz-side">${weekLabel(r.from)}</span>`}</div>
    ${!parts.length ? html`<${Empty} art=${html`<${Chizu} state="rest" size=${120} label="" />`} title=${now ? '這週還沒有紀錄' : '那一週沒有紀錄'} text="讀教材、做題目、開專注計時，時間和成果都會自動記在這裡。" />` : html`
    ${r.time.total > 0 && html`<${Section} title=${`讀了 ${fmtDuration(r.time.total)}`}><${BarChart} bare data=${r.days.map((d, i) => ({ name: '週' + '一二三四五六日'[i], 分鐘: d.minutes }))} x="name" unit="分" height=${190} label="每天讀書的時間" />
      ${(r.time.list.length > 1 || r.time.list[0].id) && html`<div class="ac-rate is-wide">${r.time.list.map((x) => html`<div key=${x.id}><span>${x.name}</span><i><u style=${{ width: (x.minutes / top) * 100 + '%', background: x.course?.color }}></u></i><em>${fmtDuration(x.minutes)}</em></div>`)}</div>`}</${Section}>`}
    ${r.work.length > 0 && html`<${Section} title="交出去的作業"><${List}>${r.work.map((t) => html`<${Row} key=${t.id} icon="file-check" title=${t.title} meta=${fmtShort(t.doneAt)} href=${'#/academy/work/' + t.id} />`)}</${List}></${Section}>`}
    ${r.papers.length > 0 && html`<${Section} title="做完的題目"><${List}>${r.papers.map((p) => html`<${Row} key=${p.id} icon="list-checks" title=${p.title} meta=${html`<span class="num">${p.result?.right}/${p.result?.total}</span>`} href=${'#/academy/paper/' + p.id} />`)}</${List}>${r.cleared > 0 && html`<p class="ac-none">有 ${r.cleared} 題錯題記熟了。</p>`}</${Section}>`}
    ${r.exams.length > 0 && html`<${Section} title="考試"><${List}>${r.exams.map((e) => html`<${Row} key=${e.id} icon="calendar-check" title=${e.title} sub=${fmtDate(dateOf(e.startAt))} meta=${e.exam?.score != null ? html`<b class="num">${e.exam.score}</b>` : ''} href=${'#/academy/exam/' + e.id} />`)}</${List}></${Section}>`}
    ${r.read.length > 0 && html`<${Section} title="讀過的教材"><${List}>${r.read.map(({ b, n }) => html`<${Row} key=${b.id} icon="book-open" title=${b.title} meta=${`${n} 段`} href=${'#/academy/read/' + b.id} />`)}</${List}></${Section}>`}
    ${r.talks.length > 0 && html`<${Section} title="口語與寫作"><${List}>${r.talks.map((t) => html`<${Row} key=${t.id} icon="messages-square" title=${t.title} meta=${fmtShort(t.createdAt)} href=${'#/academy/talk/' + t.id} />`)}</${List}></${Section}>`}`}</${Sub}>`;
}
