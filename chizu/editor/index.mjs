// 區塊編輯器的總出口。共用約定見 EDITOR.md；編輯面在 surface.mjs，工具列、選單、把手各自一檔。
import { html, useRef, useLayoutEffect, useEffect, useMemo, useState } from '../core/lib.mjs';
import { loadCSS, isTouch, cx } from '../core/ui/hooks.mjs';
import { usePane } from '../core/router.mjs';
import './blocks-text.mjs';
import { defineBlock, blockType, blockGroups, createBlock, blocksSig } from './registry.mjs';
import { Surface } from './surface.mjs';
import { bindInput } from './input.mjs';
import { bindKeys } from './keys.mjs';
import { bindPointer } from './pointer.mjs';
import { outlineOf, statsOf } from './model.mjs';

export const ready = loadCSS(new URL('./editor.css', import.meta.url).href);
export { defineBlock, blockType, blockGroups, createBlock, outlineOf, statsOf };
export const HINT = '想到什麼就寫什麼，按 / 插入', HINT_TOUCH = '想到什麼就寫什麼';
void isTouch; void cx; void blocksSig; void useEffect; void useMemo; void useState;

export function BlockEditor({ blocks, onChange, readOnly, placeholder, autoFocus, noteId, apiRef }) {
  const root = useRef(), ref = useRef(null), pane = usePane(), seen = useRef(blocks);
  const opts = (ref.current?.opts) || {};
  Object.assign(opts, { onChange, readOnly, placeholder: placeholder ?? (isTouch.value ? HINT_TOUCH : HINT), noteId, pane, touch: isTouch.value, api: opts.api || {} });
  useLayoutEffect(() => {
    const s = ref.current = new Surface(root.current, blocks, opts), stops = [bindInput(s), bindKeys(s), bindPointer(s)];
    if (apiRef) apiRef.current = { surface: s };
    if (autoFocus) s.select({ anchor: { id: s.doc[0].id, off: 0 }, focus: { id: s.doc[0].id, off: 0 } });
    return () => { stops.forEach((f) => f()); s.destroy(); };
  }, []);
  useLayoutEffect(() => { if (blocks !== seen.current) { seen.current = blocks; ref.current.load(blocks); } }, [blocks]);
  return html`<div class="ed"><div class="ed-body" ref=${root} contenteditable=${readOnly ? 'false' : 'true'} role="textbox" aria-multiline="true" data-own-undo="" spellcheck="false" /></div>`;
}
