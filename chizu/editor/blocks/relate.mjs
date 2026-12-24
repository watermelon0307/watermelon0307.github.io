// 關聯：物件引用（卡片、一行、全文）與同步區塊（同一段出現在好幾個地方，改一處全部跟著變）。
import { html, createContext, useContext, useRef, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf, iconOf, routeOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, Btn } from '../../core/ui/base.mjs';
import { Search } from '../../core/ui/form.mjs';
import { sheet } from '../../core/ui/overlay.mjs';
import { pickObject } from '../../core/ui/pickers.mjs';
import { ObjChip, openObject, whenText } from '../../core/ui/object.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { blocksToText, childEnd, cloneBlocks } from '../../fmt/blocks.mjs';
import { defineBlock, blockName, blockText } from '../registry.mjs';
import { BlockEditor } from '../index.mjs';
import { BlockView } from '../view.mjs';
import { Box, Tool, More, Trouble } from './kit.mjs';
import { has } from '../../core/find.mjs';

// ── 引用 ──
const Depth = createContext(0);                                                // 兩篇互相引用全文時，只展開一層，不然沒完沒了
const alive = (id) => { const o = id && store.get(id); return o && !o.deletedAt ? o : null; };
const VIEWS = [['card', '卡片', 'square'], ['inline', '一行', 'minus'], ['full', '全文', 'file-text']];
const PickBtn = ({ text, icon, onPick, not, kinds: only, title }) => html`<${Btn} size="s" icon=${icon} data-enter="" onClick=${async (e) => { const o = await pickObject(e.currentTarget, { title, not, kinds: only }); if (o) onPick(o); }}>${text}</${Btn}>`;

// 給人看的內文：用搜尋的那份文字，拿掉開頭重複的標題
function bodyOf(o, max) {
  // 有區塊的（筆記、手冊）直接讀內文：搜尋用的那份文字後面還接著摘要，會把同一段唸兩次
  let t = ''; if (!o.secret && !o.sealed) try { t = String((o.blocks?.length ? blocksToText(max > 1000 ? o.blocks : o.blocks.slice(0, 30)) : kindInfo(o.kind).text(o)) || '').trim(); } catch { /* 這種內容沒有文字 */ }
  const title = titleOf(o); return (t.startsWith(title) ? t.slice(title.length) : t).trim().slice(0, max);
}
export function RefCard({ o, onOpen }) {
  const title = titleOf(o), body = bodyOf(o, 240).replace(/\s+/g, ' ');
  return html`<button type="button" class="eb-rc" onClick=${onOpen}><${Icon} n=${iconOf(o)} /><span><b>${title}</b>${body && html`<p>${body}</p>`}<small>${kindInfo(o.kind).name}${whenText(o) ? '・' + whenText(o) : o.updatedAt ? '・' + fmtAgo(o.updatedAt) : ''}</small></span></button>`;
}
function RefBlock({ block, update, api, readOnly, selected }) {
  const pane = usePane(), depth = useContext(Depth), o = alive(block.to), view = block.view || 'card', set = (x) => update({ to: x.id }, { label: '引用' });
  const open = (e) => { if (!routeOf(o)) return; if (e.metaKey || e.ctrlKey) openObject(o, 'split'); else pane.go(routeOf(o)); };
  if (!block.to) return readOnly ? null : html`<${Box} kind="ref" ...${{ selected, readOnly }}><div class="eb-fill"><div class="eb-fill-h"><${Icon} n="link-2" /><span><b>引用一筆內容</b></span><div class="eb-fill-a"><${PickBtn} text="選一個" title="引用哪一個" not=${[api.noteId]} onPick=${set} /></div></div></div></${Box}>`;
  if (!o) return html`<${Box} kind="ref" ...${{ selected, readOnly }}><${Trouble} icon="unlink" text="引用的內容刪掉了，或還沒同步到這台裝置">${!readOnly && html`<${PickBtn} text="換一個" title="引用哪一個" onPick=${set} />`}</${Trouble}></${Box}>`;
  const tools = html`${VIEWS.map(([v, label, n]) => html`<${Tool} key=${v} n=${n} label=${label} on=${v === view} onClick=${() => update({ view: v }, { label: '引用的樣子' })} />`)}<${More} items=${(el) => [{ label: '在旁邊打開', icon: 'panel-right-open', run: () => openObject(o, 'split') }, { label: '換一個', icon: 'replace', run: async () => { const x = await pickObject(el, { title: '引用哪一個', not: [api.noteId] }); if (x) set(x); } }]} />`;
  const full = view === 'full' && depth < 1 && o.id !== api.noteId;
  return html`<${Box} kind="ref" class=${'is-' + view} ...${{ selected, readOnly, tools }}>${view === 'inline' ? html`<${ObjChip} id=${o.id} />` : full ? html`<div class="eb-full"><button type="button" class="eb-full-h" onClick=${open}><${Icon} n=${iconOf(o)} /><b>${titleOf(o)}</b></button>
      <${Depth.Provider} value=${depth + 1}>${o.blocks ? html`<${BlockView} blocks=${o.blocks} noteId=${o.id} />` : html`<p class="eb-plain">${bodyOf(o, 4000) || '沒有內文'}</p>`}</${Depth.Provider}></div>` : html`<${RefCard} o=${o} onOpen=${open} />`}</${Box}>`;
}

// ── 同步區塊 ──
// 來源那一塊連同它底下縮排的內容；同一篇筆記要拿編輯器裡最新的，不能等存檔
function sliceOf(blocks, id) { const i = (blocks || []).findIndex((b) => b.id === id); if (i < 0) return null; const list = blocks.slice(i, Math.max(i + 1, childEnd(blocks, i))), base = list[0].indent || 0; return { list, base, shown: base ? list.map((b) => ({ ...b, indent: Math.max(0, (b.indent || 0) - base) })) : list }; }
const sameList = (a, b) => a === b || (!!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]));

function PickPart({ o, blocks, close }) {
  const [q, setQ] = useState(''), rows = blocks.filter((b) => !['synced', 'columns', 'divider'].includes(b.type)).map((b) => ({ b, t: blockText(b).replace(/\s+/g, ' ').trim() })).filter((x) => (x.t || x.b.type !== 'paragraph') && (!q || has(x.t, q)));
  return html`<div class="eb-part">${blocks.length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="找一段" />`}${rows.length ? html`<ul>${rows.slice(0, 300).map(({ b, t }) => html`<li key=${b.id}><button type="button" onClick=${() => close(b.id)}><small>${blockName(b)}</small><span>${t.slice(0, 160) || '（沒有文字）'}</span></button></li>`)}</ul>` : html`<p class="eb-tip">${q ? '沒有找到' : `「${titleOf(o)}」還沒有內容`}</p>`}</div>`;
}
async function pickSource(anchor, api) {
  const o = await pickObject(anchor, { title: '從哪一篇', kinds: [...new Set(store.all('note').length ? ['note', 'journal', 'manual'] : ['note'])] });
  if (!o) return null;
  const blocks = o.id === api.noteId ? api.blocks() : o.blocks || [], id = await sheet(({ close }) => html`<${PickPart} o=${o} blocks=${blocks} close=${close} />`, { title: '同步哪一段', size: 'm', center: true }).done;
  return id ? { to: o.id, blockId: id } : null;
}
function SyncedBlock({ block, update, api, readOnly, selected }) {
  const box = useRef(), pane = usePane(), [, tick] = useState(0), here = !!block.to && block.to === api.noteId, o = here ? store.get(block.to) : alive(block.to), last = useRef(null);
  const part = block.blockId ? sliceOf(here ? api.blocks() : o?.blocks, block.blockId) : null, inside = !!part?.list.some((b) => b.id === block.id);
  if (part && !sameList(last.current?.list, part.list)) last.current = part;
  // 來源在同一篇：那一塊改了，這裡要自己跟著重畫
  useEffect(() => { const s = here && box.current?.parentElement?.closest('.ed-body')?._surface; return s ? s.tick.subscribe(() => { if (!sameList(last.current?.list, sliceOf(s.doc, block.blockId)?.list)) tick((n) => n + 1); }) : undefined; }, [here, block.blockId]);
  const choose = async (e) => { const got = await pickSource(e?.currentTarget || e, api); if (got) update(got, { label: '同步區塊' }); };
  const write = (next, info) => {
    const from = last.current, list = from.base ? next.map((b) => ({ ...b, indent: (b.indent || 0) + from.base })) : next, one = next.length === from.list.length && list.filter((b, i) => b !== from.list[i] && JSON.stringify(b) !== JSON.stringify(from.list[i])), opts = { label: info?.label || '打字', merge: info?.merge ? 'sync' + info.merge : undefined, focus: false };
    if (!here) return void store.update(o.id, (cur) => { const now = sliceOf(cur.blocks, block.blockId); if (!now) return {}; const i = cur.blocks.indexOf(now.list[0]); return { blocks: [...cur.blocks.slice(0, i), ...list, ...cur.blocks.slice(i + now.list.length)] }; }, opts);
    if (one && one.length === 1) { const { id, ...patch } = one[0]; return api.update(id, patch, opts); }
    return api.replace(from.list.map((b) => b.id), list, opts);
  };
  if (!block.blockId) return readOnly ? null : html`<${Box} kind="synced" ...${{ selected, readOnly }}><div class="eb-fill"><div class="eb-fill-h"><${Icon} n="refresh-cw" /><span><b>同步一段內容</b><small>兩邊是同一份，改一處就都改了</small></span><div class="eb-fill-a"><${Btn} size="s" data-enter="" onClick=${choose}>選一段</${Btn}></div></div></div></${Box}>`;
  if (!part || inside) return html`<${Box} kind="synced" ...${{ selected, readOnly }}><${Trouble} icon="unlink" text=${inside ? '不能同步包含自己的那一段' : o ? `「${titleOf(o)}」裡那一段已經刪掉了` : '來源刪掉了，或還沒同步到這台裝置'}>${!readOnly && html`<${Btn} size="s" onClick=${choose}>換一段</${Btn}>`}</${Trouble}></${Box}>`;
  const more = (el) => [
    { label: here ? '看原本那一段' : `打開「${titleOf(o)}」`, icon: 'arrow-up-right', run: () => (here ? api.scrollTo(block.blockId) : pane.go(`${routeOf(o)}?b=${block.blockId}`)) },
    { label: '換一段', icon: 'replace', run: () => choose(el) }, { label: '不再同步，留下內容', icon: 'unlink', run: () => api.replace([block.id], cloneBlocks(part.shown).map((b) => ({ ...b, indent: (b.indent || 0) + (block.indent || 0) })), { label: '取消同步' }) }
  ];
  return html`<${Box} kind="synced" ...${{ selected, readOnly }} tools=${html`<span class="eb-tl-n"><${Icon} n="refresh-cw" />${here ? '同步這一篇的內容' : titleOf(o)}</span><${More} items=${more} />`}><div ref=${box}>
    <${BlockEditor} key=${block.blockId} blocks=${last.current.shown} readOnly=${readOnly} noteId=${block.to} tail=${0} toolbar=${readOnly ? 'none' : 'float'} label="同步的內容" onChange=${write} onLeave=${(dir) => { api.leave(block.id, dir); return true; }} /></div></${Box}>`;
}

const nameOf = (id) => { const o = store.peek(id); return o && !o.secret ? titleOf(o) : ''; };
defineBlock({ type: 'ref', name: '引用', group: 'relate', icon: 'link-2', keywords: 'reference embed note 物件 筆記 任務 引用全文 卡片', View: RefBlock, toText: (b) => nameOf(b.to) });
defineBlock({ type: 'synced', name: '同步區塊', group: 'relate', icon: 'refresh-cw', keywords: 'sync synced mirror 同步 共用', View: SyncedBlock, toText: (b) => { const o = store.peek(b.to), part = o && !o.deletedAt && !o.secret && sliceOf(o.blocks, b.blockId); return part ? blocksToText(part.shown.filter((x) => x.type !== 'synced')) : ''; } });
