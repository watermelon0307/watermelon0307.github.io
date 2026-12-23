// 思考軌跡：用留下來的版本，把這則筆記怎麼長出來的放一遍。新寫的字用底色標出來。
import { html, useState, useEffect, useMemo } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { versionsOf } from '../../../core/versions.mjs';
import { fmtDate, timeOf, fmtAgo } from '../../../core/time.mjs';
import { diffBlocks } from '../../../text/index.mjs';
import { sheet, IconBtn, Empty, Btn, Spinner, useAsync, cx } from '../../../core/ui.mjs';
import { plain, wordsIn, nameOf } from '../data.mjs';
import { joined } from './logic.mjs';

const say = (b) => wordsIn(b).map(plain).join(' ') || { image: '圖片', audio: '錄音', video: '影片', divider: '' }[b.type] || '';
function Trail({ id, close }) {
  const note = store.get(id), [vers] = useAsync(() => versionsOf(id), [id]), [at, setAt] = useState(null), [play, setPlay] = useState(false);
  const steps = useMemo(() => { if (!vers) return null; const list = [...vers].reverse().filter((v) => v.data?.blocks).map((v) => ({ at: v.at, blocks: v.data.blocks, title: v.data.title, why: v.label || v.reason })), out = []; for (const s of [...list, { at: note.updatedAt, blocks: note.blocks || [], title: note.title, why: '現在' }]) { s.size = joined(s.blocks).text.replace(/\s/g, '').length; if (!out.length || JSON.stringify(out.at(-1).blocks) !== JSON.stringify(s.blocks)) out.push(s); } return out; }, [vers, note]);
  const last = (steps?.length || 1) - 1, i = at ?? last;
  useEffect(() => { if (!play) return; if (i >= last) { setPlay(false); return; } const t = setTimeout(() => setAt(i + 1), 1400); return () => clearTimeout(t); }, [play, i, last]);
  if (!steps) return html`<p class="ntai-busy"><${Spinner} /></p>`;
  if (steps.length < 2) return html`<${Empty} small icon="footprints" title="還看不出軌跡" text="這則筆記只有一個版本。寫一陣子之後，會自動留下每個階段。" action=${html`<${Btn} onClick=${close}>知道了</${Btn}>`} />`;
  const now = steps[i], was = steps[i - 1], diff = diffBlocks(was?.blocks || [], now.blocks), top = Math.max(...steps.map((s) => s.size), 1), grow = now.size - (was?.size || 0);
  return html`<div class="ntai-trail"><div class="ntai-bars" role="group" aria-label="每個版本的字數">${steps.map((s, k) => html`<button type="button" key=${k} class=${cx(k === i && 'is-on', k < i && 'is-past')} aria-label=${`${fmtAgo(s.at)}，${s.size} 字`} style=${{ '--h': Math.max(4, s.size / top * 100) + '%' }} onClick=${() => { setPlay(false); setAt(k); }}><i /></button>`)}</div>
    <div class="ntai-ctl"><${IconBtn} n=${play ? 'pause' : 'play'} kind="soft" label=${play ? '暫停' : '從頭放一遍'} onClick=${() => { if (!play && i >= last) setAt(0); setPlay(!play); }} /><div><b>${fmtDate(now.at, { week: false })} ${timeOf(now.at)}</b><small>${now.size} 字${was ? `・${grow >= 0 ? '多了' : '少了'} ${Math.abs(grow)} 字` : '・第一版'}${now.why && now.why !== '自動' ? '・' + now.why : ''}</small></div><${IconBtn} n="chevron-left" label="上一版" disabled=${i <= 0} onClick=${() => setAt(i - 1)} /><${IconBtn} n="chevron-right" label="下一版" disabled=${i >= last} onClick=${() => setAt(i + 1)} /></div>
    <article class="ntai-page"><h2>${now.title || nameOf(note)}</h2>${diff.filter((d) => d.b || d.op === 'del').map((d, k) => { const b = d.b || d.a, H = b.type === 'heading' ? 'h3' : 'p'; if (!say(b)) return null; return html`<${H} key=${k} class=${cx(d.op === 'add' && 'is-new', d.op === 'del' && 'is-gone', ['bullet', 'numbered', 'checkbox'].includes(b.type) && 'is-li')}>${d.words?.length ? d.words.filter((w) => w.op !== 'del').map((w, j) => (w.op === 'add' ? html`<mark key=${j}>${w.text}</mark>` : w.text)) : say(b)}</${H}>`; })}</article></div>`;
}
export const openTrail = (id) => sheet(({ close }) => html`<${Trail} id=${id} close=${close} />`, { title: '怎麼寫成的', sub: nameOf(store.peek(id)), size: 'm' }).done;
