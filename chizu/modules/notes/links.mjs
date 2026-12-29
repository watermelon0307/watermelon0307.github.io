// 筆記最下面：誰連到這裡、誰提到但還沒連、關聯的待辦和專案、內容相近的幾篇。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf, routeOf, canSearchLocally } from '../../core/registry.mjs';
import { similar } from '../../core/search.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, Btn, toast, Relations, addLink } from '../../core/ui.mjs';
import { Inline } from '../../editor/inline-view.mjs';
import { backlinks, mentions, linkMention, nameOf } from './data.mjs';

const Head = ({ n, children, act }) => html`<header><h3>${children}</h3>${n > 0 && html`<small>${n}</small>`}<span class="sp" />${act}</header>`;
export function Links({ id }) {
  const o = store.get(id), pane = usePane(), back = backlinks(id), notes = store.all('note');
  const [found, setFound] = useState(null), [all, setAll] = useState(false);
  const visible = item => store.get(item.id) === item && canSearchLocally(item) && !item.locked && !item.archived;
  const go = (x, b) => { if (store.peek(x.id) === x && canSearchLocally(x)) pane.go(routeOf(x) + (b ? '?b=' + encodeURIComponent(b) : '')); };
  // 等編輯暫停再比對。切換筆記、跨分頁同步或上鎖時，舊的段落和建議不會留在畫面上。
  useEffect(() => {
    if (!o || o.secret || o.deletedAt) return;
    let on = true;
    const t = setTimeout(async () => {
      if (!on || store.peek(id) !== o) return;
      const said = mentions(id);
      setFound({ note: o, said, near: [] });
      if ((o.excerpt || '').length < 12) return;
      try {
        const rows = await similar(id, 8);
        if (on && store.peek(id) === o) setFound({ note: o, said, near: rows.filter(x =>
          routeOf(x.object) && (x.object.kind !== 'note' || (x.object.excerpt || '').length > 7) &&
          x.score >= (x.object.kind === 'note' ? 0.25 : 0.5)).slice(0, 4) });
      } catch { /* 仍可用上方的反向連結 */ }
    }, 500);
    return () => { on = false; clearTimeout(t); };
  }, [id, o, notes, back.length]);
  if (!o || o.secret || o.deletedAt) return null;
  const linked = new Set([...back.map(x => x.o.id), ...store.linksOf(id).map(l => l.id)]);
  const said = found?.note === o ? found.said.filter(m => visible(m.o)) : [];
  const close = found?.note === o ? found.near.filter(x => !linked.has(x.id) && visible(x.object)) : [];
  return html`<div class="nt-end">
    ${back.length > 0 && html`<section><${Head} n=${back.length}>連到這裡的</${Head}><ul>${back.slice(0, all ? 200 : 8).map(({ o: x, hits }) => html`<li key=${x.id}><button type="button" onClick=${() => go(x, hits[0].block)}><b><${Icon} n=${iconOf(x)} />${x.kind === 'note' ? nameOf(x) : titleOf(x)}</b>${hits.slice(0, 2).map((h, i) => h.content && html`<p key=${i}><${Inline} content=${h.content} /></p>`)}</button></li>`)}</ul>${back.length > 8 && !all && html`<${Btn} size="s" kind="plain" onClick=${() => setAll(true)}>還有 ${back.length - 8} 篇</${Btn}>`}</section>`}
    ${said.length > 0 && html`<section><${Head} n=${said.length} act=${said.length > 1 && html`<${Btn} size="s" kind="plain" onClick=${() => { const n = store.tx(`連起 ${said.length} 篇`, () => said.filter((m) => linkMention(m, id)).length); if (n) toast(`連起 ${n} 篇`, { undo: true }); }}>全部連起來</${Btn}>`}>提到但還沒連的</${Head}><ul>${said.slice(0, 6).map((m) => html`<li key=${m.o.id} class="is-act"><button type="button" onClick=${() => go(m.o, m.block)}><b><${Icon} n="note" />${nameOf(m.o)}</b><p>${m.from > 30 ? '…' : ''}${m.text.slice(Math.max(0, m.from - 30), m.from)}<mark>${m.text.slice(m.from, m.to)}</mark>${m.text.slice(m.to, m.to + 60)}</p></button><${Btn} size="s" icon="link" onClick=${() => { if (linkMention(m, id)) { toast(`「${nameOf(m.o)}」連起來了`, { undo: true }); } }}>連起來</${Btn}></li>`)}</ul></section>`}
    ${store.linksOf(id).length ? html`<${Relations} id=${id} title="連到的其他內容" />` : html`<button type="button" class="nt-more" onClick=${() => addLink(id)}><${Icon} n="link" />連到待辦、日程或其他內容</button>`}
    ${close.length > 0 && html`<section class="nt-near"><${Head}>內容相近的</${Head}><div>${close.map(({ object: x }) => html`<button type="button" key=${x.id} onClick=${() => go(x)}><${Icon} n=${iconOf(x)} /><span>${x.kind === 'note' ? nameOf(x) : titleOf(x)}</span></button>`)}</div></section>`}</div>`;
}
