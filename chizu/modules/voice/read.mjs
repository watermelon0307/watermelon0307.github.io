// 朗讀：貼文字、挑筆記、給網址，一句一句唸給你聽，唸到哪亮到哪。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { canSpeak } from '../../core/speech.mjs';
import { Area, Btn, Chip, Icon, IconBtn, Note, cx, menu, pickObject, reduced, toast, useHotkey, useNow } from '../../core/ui.mjs';
import { spanText } from '../media/logic.mjs';
import { Shell } from './shell.mjs';
import { jump, leftSecs, read, reading, setRate, setVoice, skip, sleepIn, sourceOf, stop, toggle, voiceName, voicesFor } from './reader.mjs';

const RATES = [0.7, 0.85, 1, 1.15, 1.3, 1.5, 1.75, 2];
function Player({ r }) {
  useNow(r.sleep ? 10000 : 60000); const rate = settings.get('voice.rate', 1), on = r.state === 'on', left = r.sleep ? Math.max(1, Math.ceil((r.sleep.until - Date.now()) / 60000)) : 0;
  const who = async (e) => { const at = e.currentTarget, l = await voicesFor(r.text); if (!l.length) return toast('這台裝置沒有這個語言的聲音，可以到系統的語音設定下載。', { tone: 'warn' }); const mine = r.voice || settings.peek('voice.pick', {})[l[0].lang.slice(0, 2).toLowerCase()]; menu(at, l.map((v) => ({ label: voiceName(v), hint: v.localService ? '' : '要連網', checked: v.voiceURI === mine, run: () => setVoice(v) })), { title: '用誰的聲音' }); };
  useHotkey('space', toggle); useHotkey('arrowleft', () => skip(-1)); useHotkey('arrowright', () => skip(1));
  return html`<div class="vc-player"><i class="vc-line" style=${{ '--k': r.parts.length > 1 ? r.i / (r.parts.length - 1) : 0 }} /><div><${IconBtn} n="skip-back" label="上一句" onClick=${() => skip(-1)} /><button type="button" class="vc-key" aria-label=${on ? '暫停' : '接著唸'} onClick=${toggle}><${Icon} n=${on ? 'pause' : 'play'} fill /></button><${IconBtn} n="skip-forward" label="下一句" onClick=${() => skip(1)} /></div><p><${Chip} onClick=${(e) => menu(e.currentTarget, RATES.map((v) => ({ label: `${v} 倍`, checked: Math.abs(v - rate) < 0.01, run: () => setRate(v) })))}>${rate} 倍</${Chip}><${Chip} onClick=${who}>聲音</${Chip}><${Chip} on=${!!r.sleep} icon="moon" onClick=${(e) => menu(e.currentTarget, [...[10, 20, 30, 45, 60].map((m) => ({ label: `${m} 分鐘後停`, run: () => { sleepIn(m); toast(`${m} 分鐘後，唸完那一句就停`); } })), ...(r.sleep ? ['-', { label: '不要定時', run: () => sleepIn(null) }] : [])], { title: '睡前定時' })}>${r.sleep ? `${left} 分鐘` : '定時'}</${Chip}><span>${r.over ? '唸完了' : `還有約 ${spanText(leftSecs(r, rate))}`}</span></p></div>`;
}
/** 全文，照句子切開。點哪一句就從那裡唸 */
function Text({ r }) {
  const box = useRef(), lines = []; let end = 0; r.parts.forEach((p, i) => { if (p.at > end) lines.push(r.text.slice(end, p.at)); lines.push([i, r.text.slice(p.at, p.at + p.len)]); end = p.at + p.len; }); lines.push(r.text.slice(end));
  useEffect(() => { const el = box.current?.querySelector('.is-now'); if (!el) return; const a = el.getBoundingClientRect(), s = el.closest('.cz-pb')?.getBoundingClientRect(); if (s && (a.top < s.top + 40 || a.bottom > s.bottom - 80)) el.scrollIntoView({ block: 'center', behavior: reduced.peek() ? 'auto' : 'smooth' }); }, [r.i]);
  return html`<div class="vc-read" ref=${box}>${lines.map((x, k) => (typeof x === 'string' ? x : html`<span key=${k} class=${cx(x[0] === r.i && 'is-now', x[0] < r.i && 'is-past', r.titled && x[0] === 0 && 'is-h')} onClick=${() => { if (!String(getSelection())) jump(x[0]); }}>${x[1]}</span>`))}</div>`;
}
export default function Read() {
  const r = reading.value, [text, setText] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), ok = canSpeak(), link = /^\s*https?:\/\/\S+\s*$/.test(text);
  const go = async (what) => { setBusy(true); setBad(''); try { await read(await sourceOf(what)); } catch (e) { setBad(e.message); } setBusy(false); }, note = async (e) => { const o = await pickObject(e, { kinds: ['note'], title: '唸哪一則筆記' }); if (o) go({ noteId: o.id }); };
  if (r) return html`<${Shell} tab="read" class="is-reading" actions=${html`<${Btn} size="s" kind="plain" onClick=${() => { setText(r.noteId ? '' : r.text); stop(); }}>換一段</${Btn}>`} foot=${html`<${Player} r=${r} />`}><${Text} r=${r} /></${Shell}>`;
  return html`<${Shell} tab="read" foot=${ok && html`<div class="vc-go"><${Btn} kind="primary" size="l" icon="volume-2" busy=${busy} disabled=${!text.trim()} onClick=${() => go({ text })}>${link ? '打開網頁來唸' : '開始唸'}</${Btn}><${Btn} size="l" icon="file-text" disabled=${busy} onClick=${note}>挑筆記</${Btn}></div>`}>${!ok && html`<${Note} tone="warn">這個瀏覽器不能朗讀。可以用系統內建的：選取文字後按「朗讀」。</${Note}>`}${bad && html`<${Note} tone="warn">${bad}</${Note}>`}<${Area} class="vc-paper" value=${text} onInput=${setText} rows=${6} max=${1e6} placeholder="貼上想聽的文字，或一個網址" aria-label="要唸的文字" /></${Shell}>`;
}
