// 整理紀要：先放在這張紙上讓人改，按了存才會進會議。整理出來的決定和待辦一條一條可以不要。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, Area, Field, Input, Check, Note, Spinner, sheet, toast } from './kit.mjs';
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { nowISO, fmtRelDay } from '../../core/time.mjs';
import { actionsOf, heardIn } from './data.mjs';
import { entriesOf, ofType, plainRecap, same, sourceText } from './logic.mjs';

export const openRecap = (id) => sheet(({ close }) => html`<${Recap} id=${id} close=${close} />`, { title: '整理紀要', size: 'm' });
/** 整理一次 → { by, text, picks }。已經記下的不會再列一次 */
export async function draftOf(m, { signal } = {}) {
  const heard = heardIn(m), { digest, byRules } = await import('../voice/digest.mjs'), { nlContext } = await import('../../ai/rules.mjs');
  // 設成不給 AI 看的會議，只用規則整理
  let d = canShareWithAI(m) ? await digest({ text: sourceText(m, heard) }, { title: titleOf(m), signal }) : null, text = d?.summary || '';
  // 規則只拿來看隨手寫的和聽寫的；已經記成決定、要做的事的，照原句排進去就好
  if (d?.by !== 'ai') { d = await byRules({ text: sourceText(m, heard, false), at: () => undefined }, nlContext()); text = [d.summary || d.points.slice(0, 5).map((p) => p.text).join('\n'), plainRecap(m, actionsOf(m))].filter(Boolean).join('\n'); }
  const had = [...ofType(m, 'decision').map((e) => e.text), ...actionsOf(m).map((a) => a.text)], fresh = (t) => t && !had.some((x) => same(x, t));
  return { by: d.by, heard: heard.length > 0, text: text || d.points.map((p) => p.text).join('\n'), picks: [...d.decisions.filter((x) => fresh(x.text)).map((x) => ({ type: 'decision', text: x.text })), ...d.tasks.filter((x) => fresh(x.title)).map((x) => ({ type: 'action', text: x.title, who: x.who || '', due: x.due || null }))].map((x) => ({ id: shortId(), on: true, ...x })) };
}
function Recap({ id, close }) {
  const m = store.get(id), [d, set] = useState(null), [bad, setBad] = useState(''), ctl = useRef(null), pick = (k, p) => set((x) => ({ ...x, picks: x.picks.map((y) => (y.id === k ? { ...y, ...p } : y)) }));
  const run = async () => { ctl.current?.abort(); const c = (ctl.current = new AbortController()); setBad(''); set(null); try { const r = await draftOf(m, { signal: c.signal }); if (!c.signal.aborted) set(r); } catch (e) { if (c.signal.aborted) return; setBad(e.message); set({ by: 'me', text: m.minutes?.text || '', picks: [] }); } };
  useEffect(() => { run(); return () => ctl.current?.abort(); }, []); if (!m) return null; if (!d) return html`<div class="mt-wait"><${Spinner} /><p>正在看過這場會議</p></div>`;
  const save = () => { const picks = d.picks.filter((p) => p.on && p.text.trim()); store.tx('存紀要', () => store.update(id, (x) => ({ minutes: d.text.trim() ? { text: d.text.trim(), by: d.by, at: nowISO() } : null, entries: [...entriesOf(x), ...picks.map(({ type, text, who, due }) => ({ id: shortId(), type, text: text.trim(), at: nowISO(), item: null, ...(type === 'action' && { who, due }) }))] }))); close(); toast('存好了', { undo: true }); };
  const group = (type, name) => { const l = d.picks.filter((p) => p.type === type); return l.length > 0 && html`<${Field} label=${name}><div class="mt-picks-l">${l.map((p) => html`<div key=${p.id} class=${p.on ? '' : 'is-skip'}><${Check} on=${p.on} label=${p.text} onChange=${(on) => pick(p.id, { on })} /><span><${Input} value=${p.text} onInput=${(text) => pick(p.id, { text })} aria-label=${name} />${(p.who || p.due) && html`<small>${[p.who && `交給${p.who}`, p.due && `${fmtRelDay(p.due)}前`].filter(Boolean).join('・')}</small>`}</span></div>`)}</div></${Field}>`; };
  return html`<div class="cz-form mt-recap">${bad ? html`<${Note} tone="warn">${bad}自己寫幾句也可以。</${Note}>` : html`<p class=${d.by === 'ai' ? 'mt-by is-ai' : 'mt-by'}>${d.by === 'ai' ? '芝芝整理的，存之前看一下。' : `沒有接 AI，先照記下的排成幾句${d.heard ? '；聽寫的部分照關鍵字挑，可能會漏' : ''}。`}</p>`}
    <${Field} label="重點"><${Area} value=${d.text} onInput=${(text) => set({ ...d, text })} rows=${5} max=${420} placeholder="這場會議談了什麼、最後怎麼樣" aria-label="重點" /></${Field}>${group('decision', '好像還有這些決定')}${group('action', '好像還有這些要做的事')}
    <${Btn} kind="primary" size="l" block disabled=${!d.text.trim() && !d.picks.some((p) => p.on)} onClick=${save}>存進紀要</${Btn}></div>`;
}
