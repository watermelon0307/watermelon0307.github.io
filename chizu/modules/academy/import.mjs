// 匯入課表：貼文字或表格、拍照、.ics。先列出讀到的課讓使用者改，按了才排進去。
import { html, useState } from '../../core/lib.mjs';
import { Area, Btn, Field, IconBtn, Input, Note, Select, Spinner, pickFiles, sheet, toast } from './kit.mjs';
import { usePane } from '../../core/router.mjs';
import { calTz } from '../../core/agenda.mjs';
import { importSlots } from './data.mjs';
import { PARITY, periods, periodText, term } from './terms.mjs';
import { fromICS, readBoxes, readTimetable } from './timetable-read.mjs';
import { readAny, readImage } from './files-in.mjs';
import { boxesOf } from '../../ocr/boxes.mjs';
import { termForm } from './forms.mjs';

const DAYS = [1, 2, 3, 4, 5, 6, 7].map((v) => ({ v, label: '週' + '一二三四五六日'[v - 1] }));
export function importForm() { return sheet(({ close }) => html`<${Form} close=${close} />`, { title: '匯入課表', size: 'l' }).done; }

function Form({ close }) {
  const pane = usePane(), [text, setText] = useState(''), [got, setGot] = useState(null), [busy, setBusy] = useState(''), [err, setErr] = useState(null), [t, setT] = useState(term());
  const show = (r) => { if (!r.slots.length) setErr({ message: r.by === 'ics' ? '這個檔案裡沒有每週固定的課。單次的活動可以到日曆匯入。' : '讀不出課的時間。每一行要有星期和第幾節（或幾點），例如「週一 3-4 日文會話 E301」。' }); else { setErr(null); setGot(r); } };
  const image = async () => { const [f] = (await pickFiles({ accept: 'image/*' })) || []; if (!f) return; setBusy('正在讀照片裡的字'); setErr(null); try { const r = await readImage(f, { langs: ['chi_tra', 'eng'] }); setText(r.text); const box = r.lines?.length ? readBoxes(boxesOf(r.lines), periods()) : null; show(box?.slots.length ? box : readTimetable(r.text, periods())); } catch (e) { setErr(e); } setBusy(''); };
  const file = async () => { const [f] = (await pickFiles({ accept: '.ics,.pdf,.docx,.txt,.csv,.html,text/calendar' })) || []; if (!f) return; setBusy('正在讀檔案'); setErr(null); try { if (/\.ics$/i.test(f.name) || f.type === 'text/calendar') { const { parseICS } = await import('../../cal/index.mjs'); show(fromICS(parseICS(await f.text(), { tz: calTz() }))); } else { const r = await readAny(f, { keep: false }), body = /\.csv$/i.test(f.name) ? r.text.replace(/,/g, '\t') : r.text; setText(body); show(readTimetable(body, periods())); } } catch (e) { setErr(e); } setBusy(''); };
  if (busy) return html`<div class="ac-wait"><${Spinner} /><p>${busy}…</p></div>`;
  if (got) return html`<${Review} got=${got} t=${t} setTerm=${async () => { await termForm(); setT(term()); }} back=${() => setGot(null)} save=${(list) => { const r = importSlots(list); close(r); toast([`排進 ${r.added} 堂課`, r.fresh && `新增 ${r.fresh} 個科目`, r.same && `${r.same} 堂已經有了`].filter(Boolean).join('，'), { undo: true }); }} />`;
  return html`<div class="cz-form"><${Field} label="貼上課表" hint="可以從學校網頁或試算表整個複製過來，也可以一行寫一堂課"><${Area} rows=${8} value=${text} onInput=${setText} placeholder=${'週一 3-4 日文會話 E301\n週二 09:10-12:00 統計學 C205\n週五 第7節 體育（單週）'} /></${Field}>
    ${err && html`<${Note} tone="warn" action=${err.setup && html`<${Btn} size="s" onClick=${() => { close(); pane.go('#/agents/models'); }}>接上模型</${Btn}>`}>${err.message}</${Note}>`}
    <${Btn} kind="primary" size="l" block disabled=${!text.trim()} onClick=${() => show(readTimetable(text, periods()))}>讀出課表</${Btn}>
    <div class="cz-form-2"><${Btn} size="l" block icon="camera" onClick=${image}>拍照或選圖片</${Btn}><${Btn} size="l" block icon="file-up" onClick=${file}>選檔案或 .ics</${Btn}></div></div>`;
}
function Review({ got, save, back, t, setTerm }) {
  const [l, set] = useState(got.slots.map((s, i) => ({ ...s, id: i }))), ps = periods(), put = (id, p) => set(l.map((x) => (x.id === id ? { ...x, ...p } : x))), times = ps.map((p) => ({ v: p.from, label: p.from })), ends = ps.map((p) => ({ v: p.to, label: p.to })), odd = l.some((s) => s.parity !== 'every');
  const has = (o, v) => (o.some((x) => x.v === v) ? o : [...o, { v, label: v }].sort((a, b) => (a.v < b.v ? -1 : 1))), bad = l.find((s) => s.from >= s.to || !s.title.trim());
  return html`<div class="cz-form"><p class="cz-dim">讀到 ${l.length} 堂課，有錯就直接改。${got.by === 'photo' ? '照片認字容易看錯，教室和老師要多看一眼。' : ''}</p>
    <div class="ac-rev">${l.map((s) => html`<div key=${s.id}><div><${Input} value=${s.title} onInput=${(title) => put(s.id, { title })} aria-label="課名" /><${IconBtn} n="x" label="不要這一堂" onClick=${() => set(l.filter((x) => x.id !== s.id))} /></div><div><${Select} size="s" label="星期" value=${s.day} options=${DAYS} onChange=${(v) => put(s.id, { day: +v })} /><${Select} size="s" label="開始" value=${s.from} options=${has(times, s.from)} onChange=${(from) => put(s.id, { from })} /><${Select} size="s" label="結束" value=${s.to} options=${has(ends, s.to)} onChange=${(to) => put(s.id, { to })} /><${Select} size="s" label="單雙週" value=${s.parity} options=${PARITY} onChange=${(parity) => put(s.id, { parity })} /><${Input} value=${s.room} onInput=${(room) => put(s.id, { room })} placeholder="教室" aria-label="教室" /></div>${s.from >= s.to ? html`<small class="ac-bad">結束要比開始晚</small>` : html`<small>${periodText(s.from, s.to, ps)}</small>`}</div>`)}</div>
    ${got.left?.length > 0 && html`<${Note}>有 ${got.left.length} 行沒有讀懂：${got.left.slice(0, 3).join('、')}${got.left.length > 3 ? '…' : ''}</${Note}>`}
    ${(odd && !t) || !t ? html`<${Note} tone=${odd ? 'warn' : 'info'} action=${html`<${Btn} size="s" onClick=${setTerm}>設定學期</${Btn}>`}>${odd ? '有單雙週的課，要先知道哪一天開學' : '還沒設定學期，課會一直排下去'}</${Note}>` : null}
    <${Btn} kind="primary" size="l" block disabled=${!l.length || !!bad || (odd && !t)} onClick=${() => save(l)}>把 ${l.length} 堂課排進課表</${Btn}><${Btn} kind="plain" block onClick=${back}>重新讀一次</${Btn}></div>`;
}
