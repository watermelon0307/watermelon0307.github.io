// 在編輯器外面顯示一段行內 Markdown：粗體、顏色、連結、公式的樣子和編輯器裡一樣。<Inline content />
import { html, useRef, useLayoutEffect } from '../core/lib.mjs';
import { usePane } from '../core/router.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { parseInline } from './inline.mjs';
import { drawRuns } from './dom.mjs';
import { drawAtom, onNames } from './links.mjs';
import { openAtom, openHref } from './open.mjs';

export function Inline({ content = '', cls, onLink, noteId, plain }) {
  const el = useRef(), pane = usePane();
  useLayoutEffect(() => {
    const draw = () => drawRuns(el.current, parseInline(content), { atom: (box, atom) => drawAtom(box, atom) });
    draw();
    return /\[\[|\(\(/.test(content) ? onNames(draw) : undefined;
  }, [content]);
  // plain：外面整張卡片可以點時，裡面的連結就不要搶
  const click = plain ? undefined : (e) => {
    const atom = e.target.closest('[data-tok]'), link = e.target.closest('a.ed-a'), like = { readOnly: true, opts: { onLink, noteId, pane }, rows: new Map(), doc: [] };
    if (!atom && !link) return;
    e.preventDefault(); e.stopPropagation();
    if (atom) openAtom(like, atom, e); else openHref(like, link.dataset.href || link.getAttribute('href'), e);
  };
  return html`<span ref=${el} class=${cx('ed-txt ed-in', cls)} onClick=${click} />`;
}
