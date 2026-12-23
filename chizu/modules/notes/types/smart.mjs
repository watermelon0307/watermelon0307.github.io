// AI 智能筆記：上面一格一直幫你整理好——這則在說什麼、接下來做什麼、和哪些筆記有關。沒有模型時用這台裝置上的方法，會寫明。
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { Btn, Icon, IconBtn, Chip, loadCSS } from '../../../core/ui.mjs';
import { summarize, extractTasks, suggestTags } from '../../../text/index.mjs';
import { blocksToText } from '../../../fmt/blocks.mjs';
import { ready, askModel } from '../ai/engine.mjs';
import { openJob } from '../ai/index.mjs';
import { sigOf } from './convert.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const REST = 12000, ENOUGH = 60;
const local = (text) => ({ by: 'local', text: summarize(text, { mode: 'short' }).text, next: extractTasks(text).slice(0, 3).map((t) => t.title).filter(Boolean) });
async function digest(note, text) {
  if (!ready(note)) return local(text);
  const r = await askModel(note, '用繁體中文整理這則筆記，只寫裡面有的。只回 JSON：{"text":"一兩句說這則在講什麼","next":["接下來可以做的事，最多 3 件，沒有就空的"]}', { json: true, use: 'extract' }); return { by: 'model', text: String(r?.text || ''), next: (r?.next || []).map(String).slice(0, 3) };
}
export default function Smart({ note, save, api }) {
  const text = blocksToText(note.blocks || []), sig = sigOf(note.blocks), got = note.info?.smart, [busy, setBusy] = useState(false), timer = useRef(0), live = useRef(true), latest = useRef(note); latest.current = note; const enough = text.trim().length >= ENOUGH, stale = enough && got?.sig !== sig;
  const run = async () => { const n = latest.current, t = blocksToText(n.blocks || []); setBusy(true); try { const d = await digest(n, t); if (live.current) save({ info: { ...(latest.current.info || {}), smart: { ...d, sig: sigOf(n.blocks) } } }, { undo: false }); } catch { if (live.current && !latest.current.info?.smart) save({ info: { ...(latest.current.info || {}), smart: { ...local(t), sig: sigOf(n.blocks) } } }, { undo: false }); } if (live.current) setBusy(false); };
  // 停筆一陣子才整理，不會每打一個字就送一次
  useEffect(() => { clearTimeout(timer.current); if (stale) timer.current = setTimeout(run, got ? REST : 1500); return () => clearTimeout(timer.current); }, [sig]);
  useEffect(() => () => { live.current = false; }, []);
  if (!enough && !got) return html`<p class="ntty-smart is-empty"><${Icon} n="sparkles" />寫幾句之後，芝芝會在這裡整理好重點。</p>`;
  const tags = suggestTags(text, { top: 5 }).map((t) => t.tag).filter((t) => !(note.tags || []).includes(t)).slice(0, 3);
  return html`<section class="ntty-smart" aria-label="芝芝整理的重點"><header><${Icon} n="sparkles" /><b>重點</b><small>${busy || !got ? '整理中' : got?.by === 'local' ? '在這台裝置上整理的' : stale ? '內容改過了' : ''}</small><${IconBtn} n="refresh-cw" label="重新整理" size="s" onClick=${run} disabled=${busy} /></header>
    ${got && html`<p>${got.text || '內容還太少，整理不出重點。'}</p>${got.next?.length > 0 && html`<ul>${got.next.map((x) => html`<li key=${x}>${x}</li>`)}</ul>`}`}
    <footer>${got?.next?.length > 0 && html`<${Btn} size="s" kind="plain" icon="list-checks" onClick=${() => openJob(note.id, 'tasks', api)}>變成待辦</${Btn}>`}${tags.map((t) => html`<${Chip} key=${t} icon="plus" onClick=${() => save({ tags: [...(note.tags || []), t] }, { label: '加標籤' })}>${t}</${Chip}>`)}<${Btn} size="s" kind="plain" icon="link" onClick=${() => openJob(note.id, 'related', api)}>相關的筆記</${Btn}></footer></section>`;
}
