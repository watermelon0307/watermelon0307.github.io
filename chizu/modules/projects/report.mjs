// 進度報告：照資料整理成幾段短文字。有接模型時可以請芝芝改寫得更順，內容以這裡的事實為準。
import { html, useState } from '../../core/lib.mjs';
import { Btn, Md, Seg, sheet, toast, copyText, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { isTaskOpen } from '../../core/agenda.mjs';
import { complete } from '../../ai/agent.mjs';
import { today, addDays, fmtDate, fmtDuration, fmtShort, ymd, toDate } from '../../core/time.mjs';
import { tasksOf, statsOf, healthOf, needsLook, leftText, doneDay, hoursOf, paceOf } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const SPANS = [{ v: 7, label: '這七天' }, { v: 30, label: '這三十天' }, { v: 0, label: '從頭到現在' }];
export function reportOf(p, { days = 7, T = today() } = {}) {
  const list = tasksOf(p.id), s = statsOf(p, list, T), h = healthOf(p, s), from = days ? addDays(T, -days + 1) : '0000', done = list.filter((t) => doneDay(t) && doneDay(t) >= from).sort((a, b) => (doneDay(a) < doneDay(b) ? 1 : -1)), pace = paceOf(p, list, T), time = hoursOf(p, list), spent = Math.round(time.sessions.filter((x) => ymd(toDate(x.startAt)) >= from).reduce((n, x) => n + (x.minutes || 0), 0));
  const next = list.filter((t) => isTaskOpen(t) && t.due && t.due >= T).sort((a, b) => (a.due < b.due ? -1 : 1)).slice(0, 6), doing = list.filter((t) => t.status === 'doing' && !next.includes(t)).slice(0, 5), day = (t) => (t.due ? `（${fmtShort(t.due)}）` : ''), li = (l, f) => l.map((x) => `- ${f(x)}`).join('\n'), warn = [...s.late.map((t) => `「${titleOf(t)}」過期了，原本是 ${fmtShort(t.due)}`), ...s.stuck.map((x) => `「${titleOf(x.task)}」${x.why}`), ...(pace.late > 0 ? [`照最近的速度會做到 ${fmtShort(pace.date)}，比期限晚 ${pace.late} 天`] : [])];
  const parts = [`${s.total ? `完成 ${s.done}/${s.total} 件（${Math.round(s.percent * 100)}%）` : '還沒有任務'}${p.due ? `，期限 ${fmtDate(p.due, { week: false })}，${leftText(s.left)}` : ''}。${needsLook(h) ? `需要注意：${h.text}。` : ''}${spent ? `花了 ${fmtDuration(spent)}。` : ''}`];
  if (done.length) parts.push(`## 做完的\n${li(done.slice(0, 12), titleOf)}${done.length > 12 ? `\n- 還有 ${done.length - 12} 件` : ''}`); if (doing.length || next.length) parts.push(`## 接下來\n${li([...doing, ...next], (t) => titleOf(t) + day(t))}`); if (warn.length) parts.push(`## 要注意的\n${li(warn.slice(0, 8), (x) => x)}`);
  return { title: `${titleOf(p)} 進度（${fmtShort(T)}）`, markdown: parts.join('\n\n'), facts: { 完成: s.done, 全部: s.total, 期限: p.due, 過期: s.late.length, 卡住: s.stuck.length, 狀況: h.text } };
}
export async function polish(text) { return (await complete({ use: 'write', system: '你在幫使用者整理專案進度報告。只用提供的事實，不要加進沒有的數字、日期或人名。用繁體中文，語氣自然簡潔，保留 Markdown 標題與清單。只回報告本文。', prompt: text })).trim(); }
export function saveReport(p, r) { return store.tx('存成筆記', () => { const n = store.create('note', { title: r.title, markdown: r.markdown, tags: ['進度報告'] }); store.link(n.id, p.id, '屬於'); return n; }); }

export const openReport = (p) => sheet(({ close }) => html`<${Report} id=${p.id} close=${close} />`, { title: '進度報告', size: 'm', center: true, cls: 'pj-form-s' });
function Report({ id, close }) {
  const p = store.get(id), [days, setDays] = useState(7), [better, setBetter] = useState(null), [busy, setBusy] = useState(false), base = reportOf(p, { days }), text = better || base.markdown;
  const write = async () => { setBusy(true); try { setBetter(await polish(base.markdown)); } catch (e) { toast(e.code === 'none' ? '還沒有連上模型，先用這一份就可以' : `沒有改寫成功：${e.message}`, { tone: 'warn' }); } setBusy(false); };
  return html`<div class="pj-form"><${Seg} block size="s" value=${days} options=${SPANS} label="看多久" onChange=${(v) => { setDays(v); setBetter(null); }} /><div class="pj-rep"><${Md} text=${text} /></div>
    <div class="pj-foot is-row"><${Btn} icon=${better ? 'arrow-counter-clockwise' : 'sparkle'} busy=${busy} onClick=${better ? () => setBetter(null) : write}>${better ? '原本的' : '改寫'}</${Btn}><${Btn} icon="copy-simple" onClick=${async () => { await copyText(`# ${base.title}\n\n${text}`); toast('已複製'); }}>複製</${Btn}><${Btn} kind="primary" onClick=${() => { const n = saveReport(p, { ...base, markdown: text }); close(); toast('存成筆記了', { action: { label: '打開', run: () => go('#/notes/' + n.id) } }); }}>存成筆記</${Btn}></div></div>`;
}
