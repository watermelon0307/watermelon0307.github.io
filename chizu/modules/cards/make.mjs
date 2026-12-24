// 從筆記或文字出卡：貼上內容 → 列出候選 → 挑過再存。沒有按存，什麼都不會留下。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Page, Btn, Field, Area, Seg, Stepper, Check, Note, Empty, Chip, IconBtn, pickObject, sheet, toast, Spinner } from '../../core/ui.mjs';
import { makeSpecs, sourceText } from './make-logic.mjs';
import { createCards } from './data.mjs';
import { SpecFields, DeckSelect } from './edit.mjs';
import { checkSpec, typeOf, clozeSide, clozeNumbers } from './model.mjs';
import { RichLine } from './face.mjs';
import { picked } from './session.mjs';

export default function Make({ query = {} }) {
  const pane = usePane(), [note, setNote] = useState(query.note || null), [text, setText] = useState(picked.peek()?.text || ''), [kind, setKind] = useState('mix'), [count, setCount] = useState(12), [res, setRes] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(null), [off, setOff] = useState(new Set()), [deck, setDeck] = useState(query.deck || null), stop = useRef(null), src = note ? store.get(note) : null;
  useEffect(() => () => stop.current?.abort(), []);
  const run = async () => { const body = src ? sourceText(src) : text; setErr(null); if (body.trim().length < (src?.title ? 2 : 8)) return setErr('內容太少了，至少貼一兩句完整的話。'); setBusy(true); stop.current = new AbortController(); try { const r = await makeSpecs(body, { title: src?.title, count, kind, signal: stop.current.signal }); if (!r.specs.length) setErr('這段內容整理不出卡片。換一段有定義、數字或重點的文字，或自己做一張。'); else { setOff(new Set()); setRes(r); } } catch (e) { if (e.name !== 'AbortError') setErr(e.message); } setBusy(false); };
  const specs = res?.specs || [], chosen = specs.filter((_, i) => !off.has(i)), put = (i, s) => setRes({ ...res, specs: specs.map((x, k) => (k === i ? s : x)) });
  const save = () => { try { const r = createCards(chosen, { ...(deck ? { deckId: deck } : { deck: src ? titleOf(src) : '我的卡片' }), noteId: src?.id || null, skipSame: true, label: '從內容出卡' }); if (!r.added) return toast('這些卡片本來就有了'); toast(`存了 ${r.added} 張${r.skipped ? `，${r.skipped} 張本來就有` : ''}`, { undo: true }); pane.go('#/cards/' + r.deckId, { replace: true }); } catch (e) { setErr(e.message); } };
  const edit = (i) => sheet(({ close }) => { const [s, set] = useState({ options: ['', ''], answer: [], extra: '', hint: '', text: '', front: '', back: '', ...specs[i] }), bad = checkSpec(s); return html`<div class="ke"><${SpecFields} s=${s} set=${(p) => set({ ...s, ...p })} /><${Btn} kind="primary" size="l" block disabled=${!!bad} onClick=${() => { put(i, s); close(); }}>${bad || '好'}</${Btn}></div>`; }, { title: '改這張', size: 'm' });
  if (res) return html`<${Page} title=${`挑要留的`} back=${() => setRes(null)} class="kc km" foot=${html`<div class="km-foot"><div><${DeckSelect} value=${deck} onChange=${setDeck} none=${src ? `新的一副「${titleOf(src).slice(0, 12)}」` : '我的卡片'} /></div><${Btn} kind="primary" size="l" disabled=${!chosen.length} onClick=${save}>存 ${chosen.length} 張</${Btn}></div>`}>
    ${res.why && html`<${Note} tone="warn">${res.why}　先用本機的規則整理。</${Note}>`}${res.cut && html`<${Note}>內容很長，只看了前面一萬多字。</${Note}>`}
    <div class="km-list">${specs.map((s, i) => html`<div key=${i} class=${off.has(i) ? 'is-off' : ''}><${Check} on=${!off.has(i)} label="留這張" onChange=${() => setOff((o) => { const k = new Set(o); k.has(i) ? k.delete(i) : k.add(i); return k; })} /><button type="button" onClick=${() => edit(i)}><small>${typeOf(s).label}</small><b><${RichLine} text=${s.type === 'cloze' ? clozeSide(s.text, clozeNumbers(s.text)[0], 'a') : s.front} /></b>${s.type !== 'cloze' && html`<span><${RichLine} text=${s.type === 'choice' ? s.answer.map((k) => s.options[k]).join('、') : s.back} /></span>`}</button><${IconBtn} n="pencil" size="s" label="改這張" onClick=${() => edit(i)} /></div>`)}</div>
    ${res.by === 'local' && html`<p class="kc-quiet">這些是從原文直接挑出來的，沒有用到智能模型。</p>`}</${Page}>`;
  return html`<${Page} title="從內容出卡" back class="kc ke-page"><div class="ke">
    ${src ? html`<${Field} label="內容"><div class="km-src"><${Chip} icon="file-text" onRemove=${() => setNote(null)}>${titleOf(src)}</${Chip}></div></${Field}>` : html`<${Field} label="內容" end=${html`<${Btn} size="s" icon="file-text" onClick=${async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['note'], title: '選一則筆記' }); if (o) setNote(o.id); }}>選筆記</${Btn}>`}><${Area} value=${text} onInput=${setText} rows=${8} max=${420} auto placeholder="貼上課文、文章或自己的筆記" aria-label="內容" /></${Field}>`}
    <${Field} label="題型"><${Seg} block label="題型" value=${kind} onChange=${setKind} options=${[{ v: 'mix', label: '都要' }, { v: 'qa', label: '問答' }, { v: 'cloze', label: '填空' }]} /></${Field}><${Field} row label="最多幾張"><${Stepper} value=${count} min=${3} max=${40} step=${1} label="最多幾張" onChange=${setCount} /></${Field}>
    ${err && html`<${Note} tone="warn">${err}</${Note}>`}<${Btn} kind="primary" size="l" block busy=${busy} onClick=${run}>${busy ? '整理中' : '整理成卡片'}</${Btn}>${busy && html`<${Btn} kind="plain" onClick=${() => stop.current?.abort()}>不要了</${Btn}>`}</div></${Page}>`;
}
export { Empty, Spinner };
