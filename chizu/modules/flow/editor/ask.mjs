// 用說的改流程：先給你看會改哪些、改完長什麼樣，按了才套用。
import { html, useState, useRef, useEffect } from '../../../core/lib.mjs';
import { Btn, Icon, Area, Note, sheet } from '../../../core/ui.mjs';
import { editFlow } from '../../../flow/index.mjs';
import { Mini } from '../mini.mjs';

const TRY = ['最後通知我', '改成每天晚上八點', '失敗的時候重試三次'];
function Ask({ doc, close }) {
  const [text, set] = useState(''), [got, setGot] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), stop = useRef(null); useEffect(() => () => stop.current?.abort(), []);
  const run = async (t = text) => { if (!t.trim() || busy) return; stop.current?.abort(); const c = (stop.current = new AbortController()); setBusy(true); setErr(''); setGot(null); try { const r = await editFlow(doc.f, t.trim(), { signal: c.signal }); if (!c.signal.aborted) setGot(r); } catch (e) { if (!c.signal.aborted) setErr(e.message); } setBusy(false); };
  const use = () => { const old = new Set(doc.f.nodes.map((n) => n.id)); doc.set(doc.free ? got.flow : doc.tidy(got.flow), { fresh: got.flow.nodes.filter((n) => !old.has(n.id)).map((n) => n.id) }); close(true); };
  return html`<div class="fe-ask"><form onSubmit=${(e) => { e.preventDefault(); run(); }}><${Area} rows=${2} auto value=${text} aria-label="想怎麼改" placeholder="想怎麼改，例如：最後通知我" onInput=${set} onEnter=${() => run()} /><footer>${!got && html`<span class="fe-try">${TRY.map((t) => html`<button type="button" class="cz-chip" key=${t} onClick=${() => { set(t); run(t); }}>${t}</button>`)}</span>`}<span class="sp" /><${Btn} type="submit" kind=${got ? undefined : 'primary'} icon="sparkles" busy=${busy} disabled=${!text.trim()}>${got ? '再想一次' : '看看怎麼改'}</${Btn}></footer></form>
    ${err && html`<${Note} tone="bad">${err}</${Note}>`}
    ${got && (got.changes.length ? html`<section><h3>會改這些</h3><ul>${got.changes.map((c, i) => html`<li key=${i} class=${'is-' + c.what}><${Icon} n=${c.what === 'add' ? 'plus' : c.what === 'remove' ? 'minus' : 'pencil'} />${c.text}</li>`)}</ul></section>${got.left?.length > 0 && html`<${Note} tone="warn">「${got.left.join('、')}」沒有看懂，換個說法再試一次。</${Note}>`}<div class="fs-stage"><${Mini} flow=${got.flow} reveal /></div><footer class="fs-f"><${Btn} onClick=${() => close()}>不要改</${Btn}><${Btn} kind="primary" onClick=${use}>套用修改</${Btn}></footer>` : html`<${Note} tone="warn">沒有看懂要改什麼。說清楚一點，例如「把時間改成晚上八點」「最後寄信給我」。</${Note}>`)}</div>`;
}
export const askEdit = (doc) => sheet(({ close }) => html`<${Ask} doc=${doc} close=${close} />`, { title: '跟芝芝說要怎麼改', size: 'm', center: true }).done;
