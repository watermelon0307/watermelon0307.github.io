// 筆記清單：一欄好掃的標題，旁邊有開頭幾個字和縮圖。也可以換成卡片牆或表格。
import { html, useState, useEffect, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { search } from '../../core/search.mjs';
import { fmtRelDay, today, ymd, toDate, hm } from '../../core/time.mjs';
import { Page, IconBtn, Btn, Icon, Img, Search, Empty, Skeleton, Swipe, MonthCal, cx, useMore, useDrag, usePress, useSettled, useLatest, menu, toast, prompt, objectMenu, inField, hasLayer } from '../../core/ui.mjs';
import { BlockView } from '../../editor/view.mjs';
import { nameOf, excerptOf, imageOf, progressOf, groupByDay, dailies, daily, mergeNotes, tagsOf, isUnder } from './data.mjs';
import { typeInfo } from './types.mjs';
import { QuickMemo } from './memo-view.mjs';
import { openExport } from './files.mjs';
import { moveTo, folderItems } from './folders.mjs';

export const SORTS = [['updatedAt', '最近改過的在前'], ['createdAt', '最近建立的在前'], ['title', '照標題']], LOOKS = [{ v: 'list', label: '清單', icon: 'list' }, { v: 'cards', label: '卡片', icon: 'layout-grid' }, { v: 'table', label: '表格', icon: 'table' }];
const byTitle = (a, b) => nameOf(a).localeCompare(nameOf(b), 'zh-Hant', { numeric: true });
/** 目前這一類要顯示哪些筆記 */
export function notesIn(key, sort = 'updatedAt') {
  const all = store.all('note', key === 'archived' ? {} : { archived: false }), f = key.startsWith('f:') && key.slice(2), t = key.startsWith('t:') && key.slice(2);
  const list = all.filter(key === 'memo' ? n => n.quickMemo : key === 'archived' ? (n) => n.archived : key === 'daily' ? (n) => n.type === 'journal' && n.date : key === 'pinned' ? (n) => n.pinned : key === 'loose' ? (n) => !n.folderId && n.type !== 'journal' : key === 'secret' ? (n) => n.secret : f ? (n) => n.folderId === f || (n.folderId && isUnder(n.folderId, f)) : t ? (n) => n.tags?.includes(t) : () => true);
  if (key === 'daily') return list.sort((a, b) => b.date.localeCompare(a.date)); return sort === 'title' ? list.sort(byTitle) : list.sort((a, b) => b[sort].localeCompare(a[sort]));
}
const clock = (iso) => { const d = toDate(iso); return ymd(d) === today() ? hm(d) : fmtRelDay(ymd(d)); };

// ── 對筆記做的事 ──
export { moveTo, folderItems };
export const trash = (ids) => { const one = ids.length === 1 && store.peek(ids[0]); store.remove(ids, { label: one ? `刪除「${nameOf(one)}」` : `刪除 ${ids.length} 篇筆記` }); toast(one ? `「${nameOf(one)}」移到垃圾桶` : `${ids.length} 篇移到垃圾桶`, { undo: true }); };
export const noteMenu = (o, extra = []) => objectMenu(o, { hide: ['rename'], extra: [...extra, { label: '放進資料夾', icon: 'folder-input', sub: folderItems([o.id], o.folderId || null) }, { label: '匯出', icon: 'download', run: () => openExport([o.id]) }] });

// ── 一列 ──
function Hit({ text, q }) { const l = text.toLowerCase(), i = q ? l.indexOf(q.toLowerCase()) : -1; return i < 0 ? text : html`${text.slice(0, i)}<mark>${text.slice(i, i + q.length)}</mark>${text.slice(i + q.length)}`; }
const Marks = ({ o, plain }) => { const t = typeInfo(o); return html`${o.pinned && html`<${Icon} n="pin" />`}${o.secret && html`<${Icon} n="lock" />`}${!o.secret && t.id === 'sticky' ? html`<i class="cz-dot" style=${{ background: o.color || '#F2B84B' }} />` : !o.secret && !['normal', 'list', 'markdown', plain && 'journal'].includes(t.id) && html`<${Icon} n=${t.icon} />`}`; };
function Row({ o, on, open, sel, choose, sort, q, hit, showFolder, plain }) {
  const r = useRef(), img = !o.secret && imageOf(o), p = progressOf(o), at = sort === 'createdAt' ? o.createdAt : o.updatedAt, f = showFolder && o.folderId && store.peek(o.folderId), picked = sel?.has(o.id), name = nameOf(o), text = o.secret ? '打開要輸入密碼' : hit || (o.title?.trim() ? o.excerpt : excerptOf(o.blocks).slice(name.length).replace(/^[。！？!?，、\s]+/, '')) || '';
  const press = usePress((e) => menu(e, [...noteMenu(o), '-', { label: '選取多篇', icon: 'square-check', run: () => choose(o.id) }], { title: name }), (e) => (sel || e.metaKey || e.ctrlKey || e.shiftKey ? choose(o.id, e.shiftKey) : open(o)));
  useDrag(r, () => ({ type: 'object', ids: picked ? [...sel] : [o.id], title: picked && sel.size > 1 ? `${sel.size} 篇筆記` : name, icon: 'note' }), {});
  return html`<${Swipe} disabled=${!!sel} right=${{ icon: 'pin', label: o.pinned ? '取消釘選' : '釘選', tone: 'cheese', run: () => store.update(o.id, { pinned: !o.pinned }, { label: '釘選', keepTime: true }) }} left=${[{ icon: 'archive', label: o.archived ? '取消封存' : '封存', tone: 'taro', run: () => { store.update(o.id, { archived: !o.archived }, { label: o.archived ? '取消封存' : '封存', keepTime: true }); toast(o.archived ? '已取消封存' : '已封存', { undo: true }); } }, { icon: 'trash', label: '刪除', tone: 'bad', run: () => trash([o.id]) }]}>
    <div ref=${r} class=${cx('nt-row', on && 'is-on', picked && 'is-sel')} role="button" tabindex="0" data-nid=${o.id} aria-current=${on || undefined} aria-pressed=${sel ? !!picked : undefined} ...${press} onKeyDown=${(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); open(o); } }}>
      ${sel && html`<i class=${cx('nt-tick', picked && 'is-on')}>${picked && html`<${Icon} n="check" />`}</i>`}<div class="nt-tx"><b><${Marks} o=${o} plain=${plain} /><span><${Hit} text=${o.type === 'journal' && o.date ? fmtRelDay(o.date) : name} q=${q} /></span></b><p><time>${clock(at)}</time>${p && html`<i>${p.done}/${p.total}</i>`}<${Hit} text=${text} q=${q} /></p>${f && html`<small><${Icon} n="folder" />${titleOf(f)}</small>`}</div>${img && html`<span class="nt-th">${img.id ? html`<${Img} id=${img.id} alt="" />` : html`<img src=${img.url} alt="" loading="lazy" />`}</span>`}</div></${Swipe}>`;
}

// ── 卡片牆：高的矮的錯開排，內容直接看得到 ──
const weigh = (o) => (imageOf(o) ? 9 : 0) + 3 + Math.min(10, (o.blocks || []).slice(0, 7).reduce((s, b) => s + 1 + Math.min(3, (b.content || '').length / 24), 0));
function Card({ o, open, sel, choose }) {
  const img = !o.secret && imageOf(o), picked = sel?.has(o.id), press = usePress((e) => menu(e, [...noteMenu(o), '-', { label: '選取多篇', icon: 'square-check', run: () => choose(o.id) }], { title: nameOf(o) }), (e) => (sel || e.metaKey || e.ctrlKey ? choose(o.id) : open(o))), r = useRef(); useDrag(r, () => ({ type: 'object', ids: [o.id], title: nameOf(o), icon: 'note' }), {});
  const list = useMemo(() => (o.blocks || []).filter((b) => !(b.type === 'image' && img) && !(b.type === 'paragraph' && !b.content?.trim())), [o.blocks]);
  return html`<div ref=${r} class=${cx('nt-card', o.type === 'sticky' && 'is-sticky', picked && 'is-sel', !o.secret && (list.length > 7 || weigh(o) > 14) && 'is-cut')} style=${o.type === 'sticky' && o.color ? { '--k': o.color } : undefined} role="button" tabindex="0" data-nid=${o.id} ...${press} onKeyDown=${(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(o); }}>${img && html`<div class="nt-card-i">${img.id ? html`<${Img} id=${img.id} alt="" />` : html`<img src=${img.url} alt="" loading="lazy" />`}</div>`}${(o.title?.trim() || o.secret) && html`<b><${Marks} o=${o} /><span>${nameOf(o)}</span></b>`}${o.secret ? html`<p class="cz-dim">打開要輸入密碼</p>` : html`<${BlockView} blocks=${list} compact max=${7} />`}<small>${clock(o.updatedAt)}${o.tags?.length > 0 && html`<span>${o.tags.slice(0, 3).map((t) => '#' + t).join(' ')}</span>`}</small></div>`;
}
function Cards({ list, open, sel, choose }) {
  const r = useRef(), [cols, set] = useState(3), [n, mark] = useMore(list.length, 40);
  useEffect(() => {
    const el = r.current;
    const count = () => Math.max(2, Math.min(6, Math.floor((el.clientWidth + 14) / 246)));
    let last = count(), frame = 0;
    set(last);
    // 分欄會改變容器高度，等尺寸穩定再更新，避免在觀察回呼內重排卡片。
    const ro = new ResizeObserver(() => {
      if (frame || count() === last) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const next = count();
        if (last !== next) { last = next; set(next); }
      });
    });
    ro.observe(el);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, []);
  const out = Array.from({ length: cols }, () => ({ h: 0, l: [] })); for (const o of list.slice(0, n)) { const c = out.reduce((a, b) => (b.h < a.h - 0.5 ? b : a)); c.l.push(o); c.h += weigh(o); }
  return html`<div class="nt-cards" ref=${r}>${out.map((c, i) => html`<div key=${i}>${c.l.map((o) => html`<${Card} key=${o.id} o=${o} open=${open} sel=${sel} choose=${choose} />`)}</div>`)}</div>${mark}`;
}

// ── 表格等其他看法 ──
function Views({ list, open }) {
  const [V, set] = useState(null); useEffect(() => { let on = true; import('../../views/index.mjs').then((m) => on && set(m)); return () => { on = false; }; }, []); const ids = useMemo(() => new Set(list.map((n) => n.id)), [list]); if (!V) return html`<${Skeleton} lines=${6} />`;
  const source = V.kindSource('note', { filter: (n) => ids.has(n.id) }), views = settings.get('notes.views') || [{ ...V.defaultView(source, 'table'), id: 'table', name: '表格' }, { ...V.defaultView(source, 'calendar'), id: 'calendar', name: '月曆' }], active = settings.get('notes.view.on', views[0].id);
  return html`<${V.ViewHost} source=${source} views=${views} activeId=${active} onViews=${(l) => settings.set('notes.views', l)} onActive=${(i) => settings.set('notes.view.on', i)} onOpen=${open} />`;
}

// ── 選了好幾篇 ──
async function suggest(notes, open, done) {
  try { (await import('./related.mjs')).openRelated(notes, open, done); }
  catch { toast('無法載入筆記比對，請稍後再試', { tone: 'bad' }); }
}
function Bulk({ sel, done, related, list }) {
  const ids = [...sel], n = ids.length, act = (fn) => { fn(); done(); };
  const merge = async () => {
    const chosen = list.filter(o => sel.has(o.id));
    if (chosen.length !== n || chosen.some(o => o.secret || o.locked || o.deletedAt))
      return toast('請先移除上鎖、唯讀或已刪除的筆記');
    const title = await prompt({ title:`把 ${n} 篇合成一篇`, text:'照清單的順序接起來，原稿會移到垃圾桶。', value:nameOf(chosen[0]), ok:'合成一篇' });
    if (title == null) return;
    if (chosen.some(o => store.peek(o.id) !== o)) return toast('筆記已變動，請重新確認');
    const merged = mergeNotes(chosen.map(o => o.id), title.trim());
    if (!merged) return toast('無法合併這批筆記，原稿已保留');
    done();
    toast(`合成「${nameOf(merged)}」`, { undo:true });
  };
  const tag = (e) => menu(e.currentTarget, [...tagsOf.peek().slice(0, 14).map(([t]) => ({ label: t, icon: 'hash', run: () => act(() => { store.tx(`加上 #${t}`, () => ids.forEach((i) => store.update(i, { tags: [...new Set([...(store.peek(i).tags || []), t])] }, { keepTime: true }))); toast(`加上 #${t}`, { undo: true }); }) })), '-', { label: '新的標籤', icon: 'plus', run: async () => { const t = (await prompt({ title: '新的標籤', placeholder: '不用打 #' }))?.trim().replace(/^#/, ''); if (t) act(() => store.tx(`加上 #${t}`, () => ids.forEach((i) => store.update(i, { tags: [...new Set([...(store.peek(i).tags || []), t])] }, { keepTime: true })))); } }]);
  return html`<div class="nt-bulk"><b>${n ? `選了 ${n} 篇` : '點要選的筆記'}</b><span class="sp" /><${IconBtn} n="folder-input" label="放進資料夾" disabled=${!n} onClick=${(e) => menu(e.currentTarget, folderItems(ids, undefined).map((x) => (x.run ? { ...x, run: () => { x.run(); done(); } } : x)))} /><${IconBtn} n="tag" label="加標籤" disabled=${!n} onClick=${tag} /><${IconBtn} n="network" label="找出相關筆記" disabled=${n < 2} onClick=${related} /><${IconBtn} n="combine" label="合成一篇" disabled=${n < 2} onClick=${merge} /><${IconBtn} n="download" label="匯出" disabled=${!n} onClick=${() => openExport(ids, '筆記')} /><${IconBtn} n="trash" label="刪除" disabled=${!n} onClick=${() => act(() => trash(ids))} /><${Btn} size="s" kind="plain" onClick=${done}>結束選取</${Btn}></div>`;
}

// 上下鍵走動、Enter 打開、N 新的一篇、X 選取、Delete 刪除
function useKeys({ root, ...rest }) {
  const o = useLatest(rest);
  useEffect(() => {
    const at = () => document.activeElement?.closest?.('[data-nid]')?.dataset.nid, el = (id) => root.current?.querySelector(`[data-nid="${id}"]`), live = () => root.current?.offsetParent && !hasLayer();
    const h = (e) => {
      if (e.defaultPrevented || e.isComposing || inField(e.target) || !live() || e.metaKey || e.ctrlKey || e.altKey) return; const { ids, id, choose, sel, setSel, add, find } = o.current, k = e.key, cur = at(), who = sel?.size ? [...sel] : cur ? [cur] : [], stop = () => e.preventDefault(), step = (n) => { const i = ids.indexOf(cur || id), x = ids[i < 0 ? 0 : Math.max(0, Math.min(ids.length - 1, i + n))]; el(x)?.focus(); el(x)?.scrollIntoView({ block: 'nearest' }); };
      if (k === 'ArrowDown' || k === 'j') { stop(); step(1); } else if (k === 'ArrowUp' || k === 'k') { stop(); step(-1); } else if (k === 'n') { stop(); add(); } else if (k === '/') { stop(); find(); } else if (k === 'Escape' && sel) { stop(); setSel(null); } else if (!who.length) return; else if (k === 'x') { stop(); choose(cur, e.shiftKey); } else if (k === 'Delete' || k === 'Backspace') { stop(); trash(who); setSel(null); }
    };
    document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h);
  }, []);
}

/** 清單這一欄。scope：這一類是什麼（key、名稱、選單） */
export function ListPage({ scope, id, open, add, addMenu, tabs, end, side }) {
  const pane = usePane(), key = scope.key, sort = settings.get('notes.sort', 'updatedAt'), look = settings.get('notes.look', 'list'), [q, setQ] = useState(''), dq = useSettled(q.trim(), 160), [result, setResult] = useState(null), [sel, setSel] = useState(null), root = useRef(), field = useRef(), last = useRef(null);
  useEffect(() => { setSel(null); setQ(''); }, [key]);
  // store.all 在該類別變動前共用陣列。編輯、上鎖或交換資料夾，筆數不一定會變。
  const notes = store.all('note'), folders = key.startsWith('f:') ? store.all('folder') : null;
  const base = useMemo(() => notesIn(key, sort), [key, sort, notes, folders]);
  const found = result?.base === base && result.q === dq ? result.items : null;
  useEffect(() => {
    if (!dq) { setResult(null); return; }
    let live = true;
    const ids = new Set(base.map(n => n.id));
    search(dq, { kinds: ['note'], limit: 80, filter: n => ids.has(n.id) }).then(rows => {
      if (!live) return;
      const hit = new Set(rows.map(r => r.id)), term = dq.toLowerCase();
      const more = base.filter(n => !hit.has(n.id) && nameOf(n).toLowerCase().includes(term));
      const items = [...more.map(o => ({ o })), ...rows.map(r => ({ o: r.object, text: r.hits?.find(h => h.field !== 'title')?.snippet }))];
      setResult({ base, q: dq, items });
    });
    return () => { live = false; };
  }, [dq, base]);
  const list = found ? found.map((x) => store.peek(x.o.id)).filter((o) => o && !o.deletedAt) : base, hits = found && new Map(found.map((x) => [x.o.id, x.text])), pins = !found && !['pinned', 'daily', 'archived'].includes(key) ? list.filter((n) => n.pinned) : [], rest = pins.length ? list.filter((n) => !n.pinned) : list, [n, mark] = useMore(rest.length, 80), shown = rest.slice(0, n), ids = [...pins, ...shown].map((o) => o.id);
  const choose = (x, range) => setSel((s) => { const m = new Set(s || []); if (range && last.current) { const a = ids.indexOf(last.current), b = ids.indexOf(x); if (a >= 0 && b >= 0) for (const k of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) m.add(k); } else if (m.has(x)) m.delete(x); else m.add(x); last.current = x; return m.size ? m : null; });
  useKeys({ root, ids, id, choose, sel, setSel, add, find: () => field.current?.focus() });
  const groups = found || sort === 'title' || key === 'daily' ? [{ items: shown }] : groupByDay(shown, sort), row = (o) => html`<${Row} key=${o.id} o=${o} on=${o.id === id} open=${open} sel=${sel} choose=${choose} sort=${sort} q=${found && dq} hit=${hits?.get(o.id)} showFolder=${!key.startsWith('f:') && pane.size !== 'wide'} plain=${key === 'daily'} />`;
  const ready = q.trim() === dq && (!dq || found);
  const related = () => {
    // 清單可見或使用者明確選取的部分才會交給比對。搜尋尚未完成時不可退回整份清單。
    if (!ready) return;
    const notes = sel ? list.filter(n => sel.has(n.id)) : list;
    return suggest(notes, open, () => setSel(null));
  };
  const more = () => [{ label: '看法', icon: 'layout-grid', sub: LOOKS.map((l) => ({ label: l.label, icon: l.icon, checked: l.v === look, run: () => settings.set('notes.look', l.v) })) }, { label: '排列', icon: 'arrow-up-down', sub: SORTS.map(([v, label]) => ({ label, checked: v === sort, run: () => settings.set('notes.sort', v) })) }, { label: '選取多篇', icon: 'square-check', disabled: !list.length, run: () => setSel(new Set()) }, { label: '找出相關筆記', icon: 'network', disabled: !ready || (sel ? sel.size : list.length) < 2, run: related }, '-', ...(scope.menu?.() || []), { label: '匯入檔案', icon: 'file-up', run: async () => (await import('./files.mjs')).openImport() }, { label: key === 'all' ? '全部匯出' : '匯出這一類', icon: 'download', disabled: !base.length, run: () => openExport(base.map((x) => x.id), scope.name) }];
  const plus = html`<span class="nt-plus"><${IconBtn} n="plus" label="新的筆記" onClick=${() => add()} /><${IconBtn} n="chevron-down" size="s" label="想記什麼" onClick=${(e) => addMenu(e.currentTarget)} /></span>`, wide = look !== 'list', body = dq && !found ? html`<${Skeleton} />` : !list.length ? html`<${None} scope=${scope} q=${dq} found=${found} add=${(x) => { setQ(''); add(x); }} />` : look === 'cards' ? html`<${Cards} list=${[...pins, ...rest]} open=${open} sel=${sel} choose=${choose} />` : look === 'table' ? html`<${Views} list=${list} open=${open} />` : html`${pins.length > 0 && html`<section class="nt-g"><h2>釘選</h2>${pins.map(row)}</section>`}${groups.map((g, i) => html`<section class="nt-g" key=${g.name || i}>${g.name && html`<h2>${g.name}</h2>`}${g.items.map(row)}</section>`)}${mark}`;
  return html`<${Page} class=${cx('nt', wide && 'is-look', side && 'is-side')} wide=${wide} title=${scope.name} note=${scope.note || (key !== 'all' && key !== 'memo' && base.length ? `${base.length}` : undefined)} end=${end} tabs=${tabs} actions=${plus} more=${more} foot=${sel && html`<${Bulk} sel=${sel} list=${pins.length ? [...pins, ...rest] : list} related=${related} done=${() => setSel(null)} />`}>
    <div ref=${root} class="nt-list">${key==='memo'&&html`<${QuickMemo}/>`}${key === 'daily' && html`<${Days} open=${open} id=${id} />`}${(base.length > 5 || q) && look !== 'table' && html`<${Search} inputRef=${field} class="nt-find" value=${q} onInput=${setQ} placeholder=${key === 'all' ? '搜尋筆記' : `在「${scope.name}」裡找`} />`}${body}</div></${Page}>`;
}
function None({ scope, q, found, add }) {
  if (found && q) return html`<${Empty} small icon="magnifying-glass" title="沒有符合的筆記" text=${`「${q}」不在標題和內文裡。`} action=${html`<${Btn} icon="plus" onClick=${() => add({ title: q })}>寫一篇「${q}」</${Btn}>`} />`;
  const [icon, title, text] = { memo: ['notepad','還沒有備忘','想到什麼，先記一句。'], daily: ['calendar-days', '還沒有每日筆記', '一天一篇，寫幾句也好。'], pinned: ['pin', '還沒有釘選的筆記', '常常要看的，在它的選單裡按「釘選」。'], loose: ['note', '沒有散在外面的筆記'], secret: ['lock', '沒有上鎖的筆記'], archived: ['archive', '沒有封存的筆記'] }[scope.key] || ['note', scope.key.startsWith('f:') ? '這個資料夾是空的' : scope.key.startsWith('t:') ? '沒有用這個標籤的筆記' : '還沒有筆記', scope.key === 'all' ? '想到什麼就寫，之後再整理。' : undefined];
  return html`<${Empty} small icon=${icon} scene=${icon === 'note' ? 'blank' : icon === 'lock' || icon === 'archive' ? 'boxed' : 'hold'} title=${title} text=${text} action=${!['archived', 'secret', 'pinned', 'loose'].includes(scope.key) && html`<${Btn} icon=${scope.key === 'daily' ? 'pen-line' : 'plus'} onClick=${() => add()}>${scope.key === 'daily' ? '寫今天的' : '寫一篇'}</${Btn}>`} />`;
}
// 每日筆記的月曆：有寫的那天有點，點哪天就打開哪天
function Days({ open, id }) { const m = dailies.value, cur = id && store.peek(id)?.date; return html`<div class="nt-days"><${MonthCal} value=${cur || undefined} marks=${(d) => m.has(d)} onPick=${(d) => open(daily(d, { create: true }))} /></div>`; }
