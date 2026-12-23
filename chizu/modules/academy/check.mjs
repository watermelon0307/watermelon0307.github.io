// 檢討考卷：拍照、匯入或貼上，切成一題一題，勾出錯的，放進錯題本。有模型時先幫忙對答案、寫講解。
import { html, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { Area, Btn, Field, Input, Note, Seg, Spinner, pickFiles, toast, useMore } from './kit.mjs';
import { Sub } from './bits.mjs';
import { CoursePick } from './forms.mjs';
import { ACCEPT, readAny } from './files-in.mjs';
import { checkItems, checkPrompt, splitPaper } from './paper-read.mjs';
import { say } from './quiz.mjs';
import { finishPaper, startPaper, uid } from './data.mjs';

export default function Check() {
  const pane = usePane(), [text, setText] = useState(''), [title, setTitle] = useState(''), [courseId, setCourse] = useState(null), [rows, setRows] = useState(null), [busy, setBusy] = useState(''), [err, setErr] = useState(null), [byAI, setBy] = useState(false), ctl = useRef(null), ai = aiReady('extract');
  const load = async (opt) => { const fs = await pickFiles(opt); if (!fs?.length) return; ctl.current = new AbortController(); setErr(null); setBusy('正在讀考卷'); try { const got = []; for (const f of fs) got.push(await readAny(f, { keep: false, signal: ctl.current.signal })); setText(got.map((g) => g.text).join('\n\n')); if (!title) setTitle(got[0].title); } catch (e) { if (e.name !== 'AbortError') setErr(e); } setBusy(''); };
  const split = async () => {
    setErr(null); let list = []; if (ai) { ctl.current = new AbortController(); setBusy('正在一題一題對答案'); try { list = checkItems(await complete({ use: 'extract', json: true, prompt: checkPrompt(text.slice(0, 16000)), signal: ctl.current.signal }), text); setBy(!!list.length); } catch (e) { if (e.name === 'AbortError') return setBusy(''); toast(`${say(e)}先幫你切成一題一題，對錯自己勾`, { tone: 'warn' }); } setBusy(''); }
    if (!list.length) list = splitPaper(text).map((q) => ({ ...q, given: '', answer: '', right: null, why: '', topic: '' })); if (!list.length) return setErr({ message: '找不到題號。每一題開頭要有「1.」或「(1)」這種編號，在上面改一下再試。' });
    setRows(list.map((r) => ({ ...r, id: uid() })));
  };
  const put = (id, p) => setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r))), left = rows?.filter((r) => r.right == null).length || 0, wrong = rows?.filter((r) => r.right === false).length || 0;
  const save = () => {
    const done = rows.filter((r) => r.right != null), questions = done.map((r) => ({ id: 'c' + r.id, type: 'short', skill: r.topic || 'note', no: r.no, q: r.text, answer: r.answer || '還沒寫上正確答案', explain: r.why, from: byAI ? 'ai' : 'mine' })), answers = Object.fromEntries(done.map((r) => ['c' + r.id, { text: r.given || (r.right ? '答對' : '答錯'), ok: r.right }]));
    const p = startPaper({ title: title.trim() || '考卷檢討', questions, answers, courseId, source: 'scan' }); finishPaper(p.id); toast(wrong ? `${wrong} 題放進錯題本` : '都答對了'); pane.go('#/academy/paper/' + p.id);
  };
  if (busy) return html`<${Sub} title="檢討考卷"><div class="ac-wait"><${Spinner} /><p>${busy}…</p><${Btn} onClick=${() => { ctl.current?.abort(); setBusy(''); }}>停止</${Btn}></div></${Sub}>`;
  if (rows) return html`<${Rows} rows=${rows} put=${put} byAI=${byAI} left=${left} wrong=${wrong} save=${save} back=${() => setRows(null)} title=${title} />`;
  return html`<${Sub} title="檢討考卷" sub="切成一題一題，錯的放進錯題本" foot=${html`<${Btn} kind="primary" size="l" block disabled=${text.trim().length < 10} onClick=${split}>切成一題一題</${Btn}>`}><div class="cz-form">
    <div class="cz-form-2"><${Btn} size="l" block icon="camera" onClick=${() => load({ accept: 'image/*', multiple: true })}>拍考卷</${Btn}><${Btn} size="l" block icon="file-up" onClick=${() => load({ accept: ACCEPT })}>選 PDF 或檔案</${Btn}></div>
    ${err && html`<${Note} tone="warn" action=${err.setup && html`<${Btn} size="s" onClick=${() => pane.go('#/agents/models')}>接上模型</${Btn}>`}>${err.message}</${Note}>`}
    <${Field} label="考卷的文字" hint=${ai ? '寫的答案和批改也一起貼上，會幫你對答案、寫講解' : '還沒接上模型，對錯要自己勾'}><${Area} rows=${9} max=${360} value=${text} onInput=${setText} placeholder=${'1. 下列何者正確？ (A) … (B) …\n2. 試求 …'} /></${Field}>
    <div class="cz-form-2"><${Field} label="名稱"><${Input} value=${title} onInput=${setTitle} placeholder="例如：第一次段考" /></${Field}><${Field} label="科目"><${CoursePick} value=${courseId} onChange=${setCourse} /></${Field}></div></div></${Sub}>`;
}
function Rows({ rows, put, byAI, left, wrong, save, back, title }) {
  const [n, mark] = useMore(rows.length, 30);
  return html`<${Sub} title=${title || '檢討考卷'} back=${back} sub=${left ? `還有 ${left} 題沒勾對錯` : `錯了 ${wrong} 題`} foot=${html`<${Btn} kind="primary" size="l" block disabled=${left === rows.length} onClick=${save}>${wrong ? `把錯的 ${wrong} 題放進錯題本` : '存起來'}</${Btn}>`}>${byAI && html`<${Note}>答案和講解是模型寫的，可能有錯。放進錯題本之前先看一眼。</${Note}>`}
    <div class="ac-res">${rows.slice(0, n).map((r) => html`<article class="ac-re" key=${r.id}><header><b>第 ${r.no} 題</b>${r.topic && html`<span>${r.topic}</span>`}<span class="sp" /><${Seg} size="s" label=${`第 ${r.no} 題對錯`} value=${r.right} options=${[{ v: true, label: '對' }, { v: false, label: '錯' }]} onChange=${(right) => put(r.id, { right })} /></header><p class="ac-qt">${r.text}</p>
      ${r.right === false && html`<div class="cz-form-2"><${Field} label="你寫的"><${Input} value=${r.given} onInput=${(given) => put(r.id, { given })} /></${Field}><${Field} label="正確答案"><${Input} value=${r.answer} onInput=${(answer) => put(r.id, { answer })} /></${Field}></div><${Field} label="為什麼"><${Area} rows=${2} value=${r.why} onInput=${(why) => put(r.id, { why })} placeholder="錯在哪裡，下次怎麼想" /></${Field}>`}</article>`)}${n < rows.length && html`<div ref=${mark}></div>`}</div></${Sub}>`;
}
