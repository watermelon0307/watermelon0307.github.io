// 結論：寫下答案，看每一句站不站得住，一鍵排成有引用的報告。
import { html, useState, useMemo, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Area, Note, Empty, Spinner, toast, copyText, useAsync, useDebounced, loadCSS } from '../../core/ui.mjs';
import { sourcesOf, evidenceOf, jot, style, zhEmph } from './data.mjs';
import { buildReport } from './report.mjs';
import { makeCiter, asText } from './cite/cite.mjs';
import { StyleSelect } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const reportOf = (room, st) => buildReport({ room, sources: sourcesOf(room.id), evidence: evidenceOf(room.id), style: st || style(), zhEmph: zhEmph() });
/** 報告草稿 → 筆記。引用連回來源，沒有來源的句子畫了螢光 */
export async function reportToNote(room, st) {
  const r = reportOf(room, st), [{ createNote }, { newBlock }] = await Promise.all([import('../notes/data.mjs'), import('../../fmt/blocks.mjs')]), blocks = r.blocks.map(({ type, content, ...x }) => newBlock(type, { content, ...x }));
  const n = await createNote({ title: room.title, blocks, tags: room.tags || [], links: [{ to: room.id, rel: '研究題目' }, ...r.used.map((to) => ({ to, rel: '引用' }))] }, { label: '排成報告' }); jot(room.id, 'report', `排成報告（${r.used.length} 個來源${r.bare ? `，${r.bare} 句還沒有來源` : ''}）`, n.id); return { note: n, ...r };
}
export function Result({ room }) {
  const pane = usePane(), [busy, setBusy] = useState(false), [slow, setSlow] = useState(room.conclusion || ''), later = useDebounced(setSlow, 400), src = sourcesOf(room.id), ev = evidenceOf(room.id), st = settings.get('research.style', 'apa'), r = useMemo(() => reportOf({ ...room, conclusion: slow }), [slow, room.claims, room.table, room.why, src.length, ev, st, zhEmph()]), [m] = useAsync(() => Promise.all([import('../../editor/index.mjs'), import('../../fmt/blocks.mjs')]), []);
  useEffect(() => later(room.conclusion || ''), [room.conclusion]);
  const blocks = useMemo(() => (m ? r.blocks.map(({ type, content, ...x }) => m[1].newBlock(type, { content, ...x })) : []), [r, m]), make = async () => { setBusy(true); try { const { note } = await reportToNote(room); pane.go('#/notes/' + note.id); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  const refs = async () => { const c = makeCiter(r.used.map((id) => src.find((s) => s.id === id)), { style: st }); if (await copyText(c.list().map((x) => asText(x.parts)).join('\n'))) toast('參考書目複製好了', { icon: 'check' }); };
  return html`<div class="rs-res"><section class="rs-sec"><h3>答案是什麼</h3><${Area} class="rs-ans" rows=${4} max=${600} value=${room.conclusion} aria-label="結論" placeholder="用自己的話回答一開始的問題" onInput=${(v) => store.update(room.id, { conclusion: v }, { label: '寫結論', merge: 'end-' + room.id })} /></section>
    <section class="rs-sec"><h3>報告<span class="sp" /><${StyleSelect} size="s" /></h3>${!r.blocks.length ? html`<${Empty} small icon="file-text" title="還排不出報告" text="先寫幾個主張，掛上證據。" />` : html`${r.bare > 0 && html`<${Note} tone="warn">有 ${r.bare} 句還沒有來源，下面用螢光標起來了。</${Note}>`}<div class="rs-paper">${m ? html`<${m[0].BlockView} blocks=${blocks} />` : html`<${Spinner} />`}</div>
      <div class="rs-res-f"><${Btn} kind="primary" icon="notebook-text" busy=${busy} onClick=${make}>變成筆記</${Btn}>${r.refs.length > 0 && html`<${Btn} icon="copy" onClick=${refs}>複製參考書目</${Btn}>`}</div>`}</section></div>`;
}
