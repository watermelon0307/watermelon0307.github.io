// 唯讀顯示一篇內容，不開編輯器。
//   <BlockView blocks noteId onLink />               完整的樣子：和編輯器裡一模一樣，圖表、公式這些捲到附近才載入
//   <BlockView blocks compact max={160} />           卡片預覽：特殊區塊換成很輕的縮影，一次畫幾十張也快。max 是最高幾像素，超過就淡掉；40 以下當成「最多幾塊」
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../core/lib.mjs';
import { loadCSS, cx } from '../core/ui/hooks.mjs';
import { Icon, Guard } from '../core/ui/base.mjs';
import { listNumbers, hiddenIds } from '../fmt/blocks.mjs';
import { fmtRelDay } from '../core/time.mjs';
import './blocks-text.mjs';
import { toneOf } from './blocks-text.mjs';
import { moreBlocks } from '../core/registry.mjs';
import { blockType, blocksSig } from './registry.mjs';
import { Inline } from './inline-view.mjs';
import { Mini } from './view-mini.mjs';

loadCSS(new URL('./editor.css', import.meta.url).href); loadCSS(new URL('./blocks.css', import.meta.url).href);
const TEXT = new Set(['paragraph', 'heading', 'quote', 'callout', 'checkbox', 'bullet', 'numbered', 'toggle']);
const MARKED = /[*_~`$[\]<>\\=#@(^|]|:\/\//;                                   // 沒有任何記號的句子直接放文字，清單裡幾百句時差很多
const CHECK = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.6l3.6 3.5 7.4-8" /></svg>`;

function Words({ b, noteId, onLink, compact }) {
  const text = b.content || '';
  return MARKED.test(text) ? html`<${Inline} content=${text} noteId=${noteId} onLink=${onLink} plain=${compact} cls="ed-txt" />` : html`<div class="ed-txt">${text}</div>`;
}
function Mark({ b, n, shut, onFold }) {
  if (b.type === 'bullet') return html`<span class="ed-mk" data-d=${(b.indent || 0) % 3} />`;
  if (b.type === 'numbered') return html`<span class="ed-mk" data-n=${(n ?? 1) + '.'} />`;
  if (b.type === 'checkbox') return html`<span class="ed-mk" role="img" aria-label=${b.checked ? '已完成' : '還沒完成'}>${CHECK}</span>`;
  if (b.type === 'toggle') return onFold ? html`<button type="button" class="ed-mk" aria-label=${shut ? '展開' : '收合'} aria-expanded=${!shut} onClick=${onFold}><${Icon} n="chevron-right" /></button>` : html`<span class="ed-mk"><${Icon} n="chevron-right" /></span>`;
  if (b.type === 'callout') return html`<span class="ed-mk">${b.icon && /[^\x00-\x7F]/.test(b.icon) ? b.icon : html`<${Icon} n=${b.icon || toneOf(b.tone).icon} />`}</span>`;
  return null;
}
const look = (b) => ({ '--in': b.indent || undefined, '--c': b.color ? `var(--${b.color}-ink)` : undefined, '--b': b.bg ? `var(--${b.bg}-soft)` : undefined });
const classOf = (b, shut) => cx('ed-b', 'is-' + b.type, b.type === 'heading' && 'is-h' + (b.level || 1), b.type === 'callout' && 't-' + toneOf(b.tone).tint, b.type === 'checkbox' && b.checked && 'is-done', b.type === 'toggle' && shut && 'is-shut', b.color && 'has-c', b.bg && 'has-bg', b.align && b.align !== 'left' && 'al-' + b.align);

// 完整顯示時，特殊區塊用登記的 View；先留好位置，捲到附近才掛上去
let extra = null;
const loadExtra = () => (extra ||= Promise.all([import('./blocks/index.mjs'), moreBlocks()]).catch((e) => { extra = null; throw e; }));
const HEAVY = new Set(['chart', 'mindmap', 'diagram', 'dataview', 'model3d', 'embed', 'table', 'synced', 'ai', 'columns']);
function Special({ b, api }) {
  const box = useRef(), [near, setNear] = useState(!HEAVY.has(b.type)), [, again] = useState(0);
  blocksSig.value;
  useEffect(() => {
    if (!blockType(b.type)) loadExtra().then(() => again(1), () => {});
    if (near) return undefined;
    const io = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '700px' });
    io.observe(box.current);
    return () => io.disconnect();
  }, []);
  const View = blockType(b.type)?.View;
  return html`<div ref=${box} class=${classOf(b) + ' is-x'} data-id=${b.id} style=${look(b)}><div class="ed-isl">${b.type === 'divider' ? html`<hr class="ed-hr" />` : View && near ? html`<${Guard} name="這一塊"><${View} block=${b} api=${api} update=${() => {}} readOnly selected=${false} /></${Guard}>` : html`<div class="eb-hold" />`}</div></div>`;
}
// 唯讀時各區塊會用到的那幾個動作
const quiet = (blocks, noteId) => { const no = () => {}; return { noteId, readOnly: true, blocks: () => blocks, block: (id) => blocks.find((b) => b.id === id) || null, update: no, insert: () => [], replace: no, remove: no, selectBlocks: no, focus: no, blur: no, leave: no, toggleFold: no, undo: no, redo: no, openLink: no, outline: () => [], stats: () => ({}), scrollTo: (id) => document.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }; };

const NONE = [];
export function BlockView({ blocks = NONE, compact = false, max, noteId, onLink, class: cls, cls: more }) {
  const list = blocks || NONE, [folds, setFolds] = useState(null), box = useRef(), [cut, setCut] = useState(false), px = max > 40 ? max : 0;
  const seen = useMemo(() => (folds ? list.map((b) => (b.id in folds ? { ...b, open: folds[b.id] } : b)) : list), [list, folds]);
  const { rows, nums, rest } = useMemo(() => {
    const shown = seen.some((b) => b.open === false) ? ((h) => seen.filter((b) => !h.has(b.id)))(hiddenIds(seen)) : seen, some = !max ? shown : px ? fit(compact ? shown.filter((b) => b.type !== 'paragraph' || b.content) : shown, px) : shown.slice(0, max);
    return { rows: some, nums: some.some((b) => b.type === 'numbered') ? listNumbers(seen) : null, rest: some.length < shown.length };
  }, [seen, max, compact]);
  const api = useMemo(() => quiet(list, noteId), [list, noteId]);
  useLayoutEffect(() => (px ? measure(box.current, setCut) : undefined), [rows, px]);
  return html`<div class=${cx('ed is-read bv', compact && 'is-compact', px && (cut || rest) && 'is-cut', cls || more)} ref=${box} style=${px ? { maxHeight: px + 'px' } : undefined}><div class="ed-body">${rows.map((b) => (TEXT.has(b.type)
    ? html`<div key=${b.id} class=${classOf(b, b.open === false)} style=${look(b)} data-id=${b.id}><${Mark} b=${b} n=${nums?.get(b.id)} shut=${b.open === false} onFold=${compact || b.type !== 'toggle' ? null : () => setFolds((f) => ({ ...f, [b.id]: b.open === false }))} /><${Words} b=${b} noteId=${noteId} onLink=${onLink} compact=${compact} />${b.due && !compact && html`<span class="ed-due">${fmtRelDay(b.due)}</span>`}</div>`
    : compact ? html`<div key=${b.id} class=${classOf(b) + ' is-x'} style=${look(b)}><${Mini} b=${b} /></div>` : html`<${Special} key=${b.id} b=${b} api=${api} />`))}</div></div>`;
}
// 照大概的高度先挑出放得下的那幾塊，後面的不用畫
const TALL = { heading: 30, image: 150, gallery: 90, table: 84, code: 78, terminal: 70, json: 78, ink: 110, model3d: 120, callout: 46, divider: 14, columns: 90 };
function fit(list, px) { let h = 0; const out = []; for (const b of list) { if (h > px * 1.15) break; out.push(b); h += TALL[b.type] || 24 * Math.max(1, Math.ceil((b.content || '').length / 26)); } return out; }
// 很多張一起量：先全部讀完再一起寫，瀏覽器只需要排版一次
let queue = null;
function measure(el, set) {
  let live = true;
  if (!queue) { const jobs = (queue = []); requestAnimationFrame(() => { queue = null; const got = jobs.map((j) => [j, j.live() && j.el.scrollHeight > j.el.clientHeight + 3]); for (const [j, v] of got) if (j.live()) j.set(v); }); }
  queue.push({ el, set, live: () => live });
  return () => { live = false; };
}
