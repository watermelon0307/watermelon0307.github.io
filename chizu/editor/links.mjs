// 行內的連結指到哪裡、長什麼樣子：筆記名稱、區塊、人物、日期、公式。編輯器與唯讀顯示共用。
import { store } from '../core/store.mjs';
import { titleOf, iconOf, routeOf } from '../core/registry.mjs';
import { blobs } from '../core/blobs.mjs';
import { texToMathML } from '../fmt/tex-out.mjs';
import { inlineText, walk } from '../fmt/blocks.mjs';
import { untracked } from '../core/lib.mjs';
import { make, iconEl } from './dom.mjs';
import { okHref } from './inline.mjs';

// 名稱 → 物件、區塊 → 在哪一篇：用到時才整理，資料一變就作廢
let titles = null, places = null;
const watchers = new Set(), drawn = new Set();            // drawn：畫面上引用過的區塊，那一塊的字改了要跟著重畫
const partOf = (o, id) => { let hit = null; walk(o?.blocks || [], (b) => { if (b.id === id) hit = b; }); return hit; };
const quoted = (c) => drawn.size > 0 && c.after?.kind === 'note' && c.before && c.before.blocks !== c.after.blocks && [...drawn].some((id) => { const a = partOf(c.after, id), b = partOf(c.before, id); return a !== b && (a?.content !== b?.content); });
store.on((e) => {
  places = null;
  const named = e.type !== 'change' || e.changes.some((c) => c.before?.title !== c.after?.title || c.before?.icon !== c.after?.icon || c.before?.deletedAt !== c.after?.deletedAt);
  if (!named && !e.changes.some(quoted)) return;
  if (named) titles = null;
  for (const f of [...watchers]) f();
});
export const onNames = (fn) => { watchers.add(fn); return () => watchers.delete(fn); };       // 有東西改名、新增、刪除時通知

const norm = (s) => String(s || '').trim().toLowerCase();
export function findByTitle(name) {
  if (!titles) {
    titles = new Map();
    for (const o of untracked(() => store.everything())) { const k = norm(o.title), had = titles.get(k); if (k && (!had || rank(o) > rank(had))) titles.set(k, o); }
  }
  return titles.get(norm(name)) || null;
}
const rank = (o) => (o.kind === 'note' ? '1' : '0') + (o.updatedAt || '');          // 同名時先找筆記，再看誰比較新
export function findBlock(id) {
  if (!places) {
    places = new Map();
    for (const n of untracked(() => store.all('note'))) walk(n.blocks, (b) => { places.set(b.id, { note: n, block: b }); });
  }
  return places.get(id) || null;
}

// 一顆連結現在該顯示什麼
export function atomInfo(atom, doc) {
  switch (atom.t) {
    case 'wiki': case 'embed': {
      const o = atom.target ? findByTitle(atom.target) : null, text = atom.alias || (atom.target ? atom.target + (atom.heading ? ' › ' + atom.heading : '') : atom.heading) || atom.text;
      return { text, icon: o ? iconOf(o) : atom.target ? 'file-plus-2' : 'heading', object: o, missing: !!atom.target && !o };
    }
    case 'blockref': {
      const own = doc?.find((b) => b.id === atom.target), hit = own ? { block: own } : findBlock(atom.target), text = hit && inlineText(hit.block.content || '').trim();
      return { text: hit ? text || '（空白的一塊）' : '找不到這一塊', icon: 'text-quote', object: hit?.note || null, missing: !hit };
    }
    case 'mention': return { text: atom.text, icon: null, date: /^#\/calendar\//.test(atom.href) };
    default: return { text: atom.text || '' };
  }
}
const LOOK = { wiki: 'ed-wl', embed: 'ed-wl', blockref: 'ed-rf', mention: 'ed-at', math: 'ed-mth', image: 'ed-im', footnote: 'ed-fn', comment: 'ed-cm' };
export function drawAtom(el, atom, doc) {
  el.className = 'ed-atom ' + (LOOK[atom.t] || '');
  if (atom.t === 'math') return drawMath(el, atom);
  if (atom.t === 'image') {
    const own = /^chizu:blob\/(.+)$/.exec(atom.src || '')?.[1], img = make('img', '', { src: own ? null : okHref(atom.src) || atom.src, alt: atom.text || '圖片', width: atom.w, title: atom.title });
    if (own) blobs.url(own).then((u) => { if (u) img.src = u; });                       // 存在這台裝置上的圖：瀏覽器不認得 chizu: 開頭的網址，要先換掉
    return el.replaceChildren(img);
  }
  if (atom.t === 'footnote') { el.title = atom.inline ? atom.text : '註腳 ' + atom.target; return el.replaceChildren(atom.inline ? '註' : atom.target); }
  if (atom.t === 'comment') { el.title = '註解：' + (atom.raw || '').replace(/^(%%|<!--)|(%%|-->)$/g, '').trim(); return el.replaceChildren(iconEl('message-square-text')); }
  if (atom.t === 'blockref') drawn.add(atom.target);
  const info = atomInfo(atom, doc);
  el.classList.toggle('is-none', !!info.missing);
  el.classList.toggle('is-date', !!info.date);
  el.setAttribute('role', 'link');
  if (info.missing && atom.t !== 'blockref') el.title = '還沒有這一篇，點一下可以建立'; else el.removeAttribute('title');
  el.replaceChildren(...(info.icon ? [iconEl(/[^\x00-\x7F]/.test(info.icon) ? 'file-text' : info.icon)] : []), make('span')); 
  el.lastChild.textContent = info.text;
}
function drawMath(el, atom) {
  el.title = atom.text;
  try { el.innerHTML = texToMathML(atom.text, { display: !!atom.display }); } catch { el.textContent = atom.text; el.classList.add('is-raw'); }
}
// 去哪一頁；沒有地方可去就回 null
export function routeOfAtom(atom, { noteId } = {}) {
  if (atom.t === 'mention') return atom.href;
  const info = atomInfo(atom), o = info.object;
  if (o) return routeOf(o) + (atom.t === 'blockref' ? '?b=' + atom.target : atom.block ? '?b=b_' + atom.block.replace(/^b_/, '') : atom.heading ? '?h=' + encodeURIComponent(atom.heading) : '');
  return noteId && !atom.target ? `#/notes/${noteId}?h=${encodeURIComponent(atom.heading || '')}` : null;
}
export { titleOf };
