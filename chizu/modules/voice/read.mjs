// 朗讀：貼文字、挑筆記、給網址、開檔案，一句一句唸給你聽，唸到哪亮到哪。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { canSpeak } from '../../core/speech.mjs';
import { Area, Btn, Chip, Icon, IconBtn, Note, Row, cx, isTouch, menu, pickFiles, pickObject, reduced, toast, useAsync, useFileDrop, useHotkey, useNow } from '../../core/ui.mjs';
import { spanText } from '../media/logic.mjs';
import { Shell } from './shell.mjs';
import { chapter, forgetLast, jump, lastRead, leftSecs, read, reading, setLit, setRate, setVoice, skip, sleepIn, stayLit, stop, toggle, voiceName, voicesFor, warmUp } from './reader.mjs';
import { FILES, isLink, sourceOf } from './source.mjs';

const RATES = [0.7, 0.85, 1, 1.15, 1.3, 1.5, 1.75, 2];
async function pickVoice(at, r) {
  const l = await voicesFor(r.text); if (!l.length) return toast('這台裝置沒有這個語言的聲音，可以到系統的語音設定下載。', { tone: 'warn' });
  const mine = r.voice || settings.peek('voice.pick', {})[l[0].lang.slice(0, 2).toLowerCase()]; menu(at, l.map((v) => ({ label: voiceName(v), hint: v.localService ? '' : '要連網', checked: v.voiceURI === mine, run: () => setVoice(v) })), { title: '用誰的聲音' });
}
const pickRate = (at, rate) => menu(at, RATES.map((v) => ({ label: `${v} 倍`, checked: Math.abs(v - rate) < 0.01, run: () => setRate(v) })), { title: '唸多快' });
function pickSleep(at, r) {
  const list = [10, 20, 30, 45, 60].map((m) => ({ label: `${m} 分鐘後停`, run: () => { sleepIn(m); toast(`${m} 分鐘後，唸完那一句就停`); } }));
  menu(at, [r.book && { label: '唸完這一章就停', checked: !!r.sleep?.end, run: () => sleepIn('end') }, ...list, r.sleep && '-', r.sleep && { label: '不要定時', run: () => sleepIn(null) }].filter(Boolean), { title: '睡前定時' });
}
const sleepText = (s) => (!s ? '定時' : s.end ? '這一章' : `${Math.max(1, Math.ceil((s.until - Date.now()) / 60000))} 分鐘`);

function Player({ r }) {
  useNow(r.sleep ? 10000 : 60000); const rate = settings.get('voice.rate', 1), on = r.state === 'on', b = r.book;
  useHotkey('space', toggle); useHotkey('arrowleft', () => skip(-1)); useHotkey('arrowright', () => skip(1));
  return html`<div class="vc-player"><i class="vc-line" style=${{ '--k': r.parts.length > 1 ? r.i / (r.parts.length - 1) : 0 }} />
    <div><${IconBtn} n="skip-back" label="上一句" onClick=${() => skip(-1)} /><button type="button" class="vc-key" aria-label=${on ? '暫停' : '接著唸'} onClick=${toggle}><${Icon} n=${on ? 'pause' : 'play'} fill /></button><${IconBtn} n="skip-forward" label="下一句" onClick=${() => skip(1)} /></div>
    <p>${b && html`<${Chip} icon="list" onClick=${(e) => menu(e.currentTarget, b.chapters.map((c, i) => ({ label: c.title, checked: i === b.n, run: () => chapter(i) })), { title: '章節' })}>${b.n + 1}／${b.chapters.length}</${Chip}>`}<${Chip} onClick=${(e) => pickRate(e.currentTarget, rate)}>${rate} 倍</${Chip}><${Chip} onClick=${(e) => pickVoice(e.currentTarget, r)}>聲音</${Chip}><${Chip} on=${!!r.sleep} icon="moon" onClick=${(e) => pickSleep(e.currentTarget, r)}>${sleepText(r.sleep)}</${Chip}><span>${r.over ? '唸完了' : `還有約 ${spanText(leftSecs(r, rate))}`}</span></p></div>`;
}

/** 照段落分好的句子 → [[{ i 第幾句, text }]]。一段一段畫，換句時只重畫那一段，整本書也不會卡 */
function blocksOf(r) {
  const out = [[]]; let end = 0; const plain = (s) => { const [a, ...rest] = s.split('\n'); if (a) out.at(-1).push({ text: a }); for (const x of rest) out.push(x ? [{ text: x }] : []); };
  r.parts.forEach((p, i) => { const raw = r.text.slice(p.at, p.at + p.len), text = raw.replace(/\n+$/, ''); plain(r.text.slice(end, p.at)); out.at(-1).push({ i, text }); if (raw.length > text.length) out.push([]); end = p.at + p.len; });
  plain(r.text.slice(end)); return out.filter((b) => b.length);
}
function Para({ b, now, head }) {
  const tap = (i) => { if (!String(getSelection())) jump(i); };
  return useMemo(() => html`<p class=${head ? 'is-h' : undefined}>${b.map((s, k) => (s.i === undefined ? s.text : html`<span key=${k} class=${cx(s.i === now && 'is-now', s.i < now && 'is-past')} onClick=${() => tap(s.i)}>${s.text}</span>`))}</p>`, [b, now, head]);
}
/** 全文。點哪一句就從那裡唸 */
function Text({ r }) {
  const box = useRef(), list = useMemo(() => blocksOf(r), [r.text]), range = (b) => { const ids = b.filter((s) => s.i !== undefined).map((s) => s.i); return ids.length ? Math.max(ids[0] - 1, Math.min(r.i, ids.at(-1) + 1)) : 0; };
  useEffect(() => {
    const el = box.current?.querySelector('.is-now'), s = el?.closest('.cz-pb')?.getBoundingClientRect(); if (!s) return;
    const a = el.getBoundingClientRect(); if (a.top < s.top + 40 || a.bottom > s.bottom - 80) el.scrollIntoView({ block: 'center', behavior: reduced.peek() ? 'auto' : 'smooth' });
  }, [r.i, r.text]);
  return html`<div class="vc-read" ref=${box}>${list.map((b, k) => html`<${Para} key=${k} b=${b} now=${range(b)} head=${r.titled && k === 0} />`)}</div>`;
}

function Reading({ r, onBack }) {
  const more = [isTouch && { label: '唸的時候螢幕亮著', checked: stayLit(), run: () => setLit(!stayLit()) }, r.noteId && { label: '打開這則筆記', icon: 'file-text', href: '#/notes/' + r.noteId, run: () => import('../../core/router.mjs').then((m) => m.go('#/notes/' + r.noteId)) }].filter(Boolean);
  return html`<${Shell} tab="read" class="is-reading" more=${more.length ? more : undefined} actions=${html`<${Btn} size="s" kind="plain" onClick=${onBack}>換一段</${Btn}>`} foot=${html`<${Player} r=${r} />`}>${r.book && html`<p class="vc-book">${r.book.title}</p><h2 class="vc-chap">${r.title}</h2>`}<${Text} r=${r} /></${Shell}>`;
}
function Idle({ text, setText }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState(''), [last, , look] = useAsync(lastRead, []), ok = canSpeak(), box = useRef();
  const start = async (make) => { warmUp(); setBusy(true); setBad(''); try { await make(); } catch (e) { stop(); setBad(e.message); } setBusy(false); }, go = (what) => start(async () => read(await sourceOf(what)));
  const note = async (e) => { const o = await pickObject(e, { kinds: ['note'], title: '唸哪一則筆記' }); if (o) go({ noteId: o.id }); }, file = async () => { const [f] = await pickFiles({ accept: FILES }); if (f) go({ file: f }); };
  useFileDrop(box, ({ files, text: t }) => { if (files.length) go({ file: files[0] }); else if (t) setText(t); });
  const foot = text.trim() ? html`<div class="vc-go"><${Btn} kind="primary" size="l" icon="volume-2" busy=${busy} onClick=${() => go({ text })}>${isLink(text) ? '唸這個網頁' : '開始唸'}</${Btn}></div>`
    : html`<div class="vc-go is-from"><${Btn} size="l" icon="notebook-text" disabled=${busy} onClick=${note}>挑一則筆記</${Btn}><${Btn} size="l" icon="folder-open" busy=${busy} onClick=${file}>打開檔案</${Btn}></div>`;
  return html`<${Shell} tab="read" foot=${ok && foot}><div class="vc-idle" ref=${box}>${!ok && html`<${Note} tone="warn">這個瀏覽器不能朗讀。可以用系統內建的：選取文字後按「朗讀」。</${Note}>`}${bad && html`<${Note} tone="warn">${bad}</${Note}>`}
    ${ok && last && !text && html`<${Row} class="vc-last" icon="history" title=${last.title} sub=${last.part < 0.01 ? '接著唸' : `唸到 ${Math.round(last.part * 100)}%，接著唸`} onClick=${() => start(last.go)} end=${html`<${IconBtn} n="x" size="s" label="不用接了" onClick=${() => forgetLast().then(look)} />`} />`}
    <${Area} class="vc-paper" value=${text} onInput=${setText} rows=${6} max=${1e6} placeholder="貼上想聽的文字，或一個網址" aria-label="要唸的文字" /></div></${Shell}>`;
}
export default function Read() {
  const r = reading.value, [text, setText] = useState(''); if (!r) return html`<${Idle} text=${text} setText=${setText} />`;
  return html`<${Reading} r=${r} onBack=${() => { setText(r.noteId || r.book ? '' : r.text); stop(); }} />`;
}
