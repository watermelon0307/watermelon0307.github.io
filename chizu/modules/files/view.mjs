// 檔案櫃的主畫面：左邊是放在哪裡，中間是檔案，點開右邊看內容。窄的畫面一次看一樣。
import { html, useState, useEffect, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { warmFind } from '../../core/find.mjs';
import { Page, Btn, IconBtn, Icon, Search, Check, Empty, Skeleton, Select, Progress, menu, sheet, usePress, useMore, useDrag, useDrop, useAsync, inField, cx, toast, isTouch } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { load, loaded, allRows, placeRows, filterRows, rowOf, boxes, inBox, allFileTags, job, snippet, putIn, addTags, setStar } from './data.mjs';
import { indexing, loadTexts, readAll, aboutTick } from './about.mjs';
import { TYPES, typeInfo, sizeText } from './types.mjs';
import { Thumb } from './thumbs.mjs';
import { Detail } from './detail.mjs';
import { addAndTell, pickAndAdd, fileMenu, chooseBox, openTags, openRename, openShrink, removeAndTell, saveOut, archive } from './acts.mjs';
import { askNewBox, openRule, boxMenu } from './folders.mjs';
import { useFilesIn } from './drop.mjs';
import { links, canPick, addComputer } from './links.mjs';

const MAIN = [['all', '全部檔案', 'folders'], ['recent', '最近加入', 'clock'], ['images', '圖片', 'image'], ['av', '影音', 'clapperboard'], ['docs', '文件', 'file-text'], ['star', '有星號的', 'star']];
const NAME = Object.fromEntries(MAIN.map(([id, name]) => [id, name])), SORTS = [{ v: 'new', label: '新的在前' }, { v: 'old', label: '舊的在前' }, { v: 'name', label: '照名稱' }, { v: 'size', label: '大的在前' }];
const LATER = { same: () => import('./same.mjs'), space: () => import('./space.mjs'), tidy: () => import('./tidy.mjs'), at: () => import('./places.mjs') };
const placeName = (p, arg) => (p === 'box' ? titleOf(store.get(arg)) : p === 'tag' ? '#' + arg : NAME[p] || '檔案櫃');

// ── 左邊 ──
function PlaceBtn({ id, icon, label, count, on, onGo, onMore, drop }) {
  const ref = useRef(); useDrop(ref, { accept: (d) => !!drop && !!d.files, onDrop: (d) => drop?.(d.files) });
  return html`<div class=${cx('fx-pl', on && 'is-on')} ref=${ref}><button type="button" aria-current=${on ? 'page' : undefined} onClick=${() => onGo(id)} onContextMenu=${onMore && ((e) => { e.preventDefault(); onMore(e); })}><${Icon} n=${icon} /><span>${label}</span>${count > 0 && html`<small>${count}</small>`}</button>${onMore && html`<${IconBtn} n="dots-three" size="s" label=${`「${label}」的更多選項`} onClick=${(e) => onMore(e.currentTarget)} />`}</div>`;
}
function Places({ at, onGo }) {
  const all = allRows(), tags = allFileTags(), bs = boxes(), ls = links(), [more, setMore] = useState(false), it = (id, label, icon, count, extra) => html`<${PlaceBtn} key=${id} id=${id} label=${label} icon=${icon} count=${count} on=${at === id} onGo=${onGo} ...${extra} />`;
  const add = (e) => menu(e.currentTarget, [{ label: '新資料夾', icon: 'folder-plus', hint: '自己把檔案放進去', run: async () => { const b = await askNewBox(); if (b) onGo('box/' + b.id); } }, { label: '自動資料夾', icon: 'folder-search', hint: '設好條件，符合的自己進來', run: async () => { const b = await openRule(); if (b) onGo('box/' + b.id); } }]);
  return html`<nav class="fx-side cz-scroll" aria-label="檔案放在哪裡"><section>${MAIN.map(([id, name, icon]) => it(id, name, icon, id === 'star' || id === 'recent' ? 0 : placeRows(id).length, id === 'star' ? { drop: (ids) => { setStar(ids, true); toast('加上星號了', { undo: true }); } } : {}))}</section>
    <section><h3>資料夾<${IconBtn} n="plus" size="s" label="新增資料夾" onClick=${add} /></h3>${bs.map((b) => it('box/' + b.id, b.title, b.icon || 'folder', inBox(b, all).length, { onMore: (e) => boxMenu(e, b, { after: () => at === 'box/' + b.id && onGo('all') }), drop: b.rule ? null : (ids) => { putIn(ids, b.id); toast(`放進「${b.title}」了`, { undo: true }); } }))}${!bs.length && html`<p class="fx-quiet">還沒有資料夾</p>`}</section>
    ${tags.length > 0 && html`<section><h3>標籤</h3>${tags.slice(0, more ? 200 : 6).map(([t, n]) => it('tag/' + encodeURIComponent(t), t, 'tag', n, { drop: (ids) => { addTags(ids, [t]); toast(`加上「${t}」了`, { undo: true }); } }))}${tags.length > 6 && html`<button type="button" class="fx-more" onClick=${() => setMore(!more)}>${more ? '收起來' : `還有 ${tags.length - 6} 個`}</button>`}</section>`}
    <section><h3>電腦與雲端<${IconBtn} n="plus" size="s" label="連接資料夾或雲端" onClick=${(e) => menu(e.currentTarget, [canPick() && { label: '電腦上的資料夾', icon: 'folder-open', hint: '直接看、改名、收進來', run: async () => { const id = await addComputer(); if (id) onGo('at/' + id); } }, { label: '雲端硬碟、WebDAV、GitHub…', icon: 'cloud', run: () => onGo('connect') }].filter(Boolean))} /></h3>${ls.map((c) => it('at/' + c.id, c.name, c.service === 'folder' ? 'folder-open' : 'cloud', 0))}${!ls.length && html`<p class="fx-quiet">還沒有連接</p>`}</section>
    <section>${it('same', '重複與相似', 'copy')}${it('space', '空間', 'chart-pie')}${it('tidy', '整理', 'wand-sparkles')}</section></nav>`;
}

// ── 中間 ──
const used = (r) => { const o = r.owners.length && store.peek(r.owners[0].id); return o ? `在「${o.secret ? '鎖起來的內容' : titleOf(o)}」${r.owners.length > 1 ? `等 ${r.owners.length} 處` : ''}` : ''; };
function File({ r, grid, on, sel, q, act }) {
  const ref = useRef(), press = usePress((e) => act.menu(e, r), (e) => act.tap(e, r)); useDrag(ref, () => { const ids = sel?.has(r.id) ? [...sel] : [r.id]; return { files: ids, ids, title: ids.length > 1 ? `${ids.length} 個檔案` : r.name, icon: typeInfo(r.type).icon }; }, { disabled: isTouch.value && !sel });
  const hit = q && snippet(r.id, q), picked = sel?.has(r.id), sub = hit || [grid ? '' : used(r), ...r.tags.map((t) => '#' + t)].filter(Boolean).join('　');
  if (grid) return html`<div class=${cx('fx-tile', on && 'is-on', picked && 'is-sel')} ref=${ref}><button type="button" data-f=${r.id} aria-pressed=${sel ? !!picked : undefined} title=${r.name} ...${press} onDblClick=${() => act.full(r)}><${Thumb} r=${r} big /><b>${r.name}</b><small>${sizeText(r.size)}${r.star ? html`<${Icon} n="star" fill />` : ''}</small></button>${sel && html`<i class="fx-pick">${picked && html`<${Icon} n="check" />`}</i>`}</div>`;
  return html`<div class=${cx('fx-row', on && 'is-on', picked && 'is-sel')} ref=${ref}>${sel && html`<${Check} on=${picked} label=${`選 ${r.name}`} onChange=${() => act.toggle(r)} />`}<button type="button" class="fx-rb" data-f=${r.id} ...${press} onDblClick=${() => act.full(r)}><${Thumb} r=${r} /><span class="fx-row-t"><b>${r.name}</b>${sub && html`<small>${sub}</small>`}</span>${r.star && html`<${Icon} n="star" fill class="fx-star" />`}<span class="fx-row-s">${sizeText(r.size)}</span><span class="fx-row-d">${fmtAgo(r.at)}</span></button>${!sel && html`<${IconBtn} n="dots-three" size="s" label=${`「${r.name}」的更多選項`} onClick=${(e) => act.menu(e.currentTarget, r)} />`}</div>`;
}
function Picked({ rows, sel, setSel, place, arg }) {
  const list = rows.filter((r) => sel.has(r.id)), ids = list.map((r) => r.id), size = list.reduce((n, r) => n + r.size, 0), off = !ids.length, img = list.filter((r) => r.type === 'image');
  const from = place === 'box' && !store.peek(arg)?.rule ? arg : null, more = (e) => menu(e.currentTarget, [{ label: '改名…', icon: 'pencil-simple', run: () => openRename(list) }, img.length > 0 && { label: `壓縮或轉檔（${img.length} 張圖）`, icon: 'image-down', run: () => openShrink(img) }, { label: '收成一個 zip', icon: 'file-archive', run: () => archive(list) }, { label: '加星號', icon: 'star', run: () => { setStar(ids, true); toast('加上星號了', { undo: true }); } }, '-', { label: '全選', icon: 'check-square', run: () => setSel(new Set(rows.map((r) => r.id))) }].filter(Boolean));
  return html`<div class="fx-sel" role="toolbar" aria-label="選取的檔案"><${IconBtn} n="x" label="不選了" onClick=${() => setSel(null)} /><span class="fx-sel-n"><b>${ids.length}</b> 個<small>${sizeText(size)}</small></span><${IconBtn} n="folder-input" label="放進資料夾" disabled=${off} onClick=${(e) => chooseBox(e.currentTarget, ids, { from })} /><${IconBtn} n="tag" label="標籤" disabled=${off} onClick=${() => openTags(ids)} /><${IconBtn} n="download" label="存到這台裝置" disabled=${off} onClick=${() => saveOut(list)} /><${IconBtn} n="trash" label="刪除" disabled=${off} onClick=${() => removeAndTell(ids, () => setSel(null))} /><${IconBtn} n="dots-three" label="更多" disabled=${off} onClick=${more} /></div>`;
}
const Job = () => { const j = job.value; if (!j) return null; return html`<div class="fx-job" role="status"><div><b>${j.label}</b><span>${j.name || (j.total > 1 ? `${j.done} / ${j.total}` : '')}</span></div><${Progress} value=${j.done} max=${j.total} label=${j.label} /><${Btn} size="s" onClick=${j.stop}>停止</${Btn}></div>`; };
const BLANK = { all: ['還沒有檔案', '把檔案拖進來，或按「放進檔案」。筆記裡的附件也會自己出現在這裡。'], star: ['沒有加星號的檔案', '常用的檔案按一下星號，就會收在這裡。'], recent: ['這兩週沒有新的檔案', ''], box: ['資料夾是空的', '把檔案拖到左邊的資料夾，或從檔案的選單放進來。'], rule: ['還沒有符合的檔案', '符合條件的檔案會自己出現。'] };

function Cabinet({ place, arg, fid, pane }) {
  const [q, setQ] = useState(''), [type, setType] = useState(''), [sel, setSel] = useState(null), root = useRef(), last = useRef(null), grid = settings.get('files.grid', place === 'images') === true, sort = settings.get('files.sort', 'new'), here = place === 'all' ? '#/files' : `#/files/${place}${arg ? '/' + encodeURIComponent(arg) : ''}`;
  const base = placeRows(place, arg), rows = filterRows(base, { q, type, sort }), [max, mark] = useMore(rows.length, 90), open = fid && rowOf(fid), wide = pane.size === 'wide', box = place === 'box' && store.get(arg), types = useMemo(() => TYPES.filter((t) => base.some((r) => r.type === t.id)), [base]);
  useEffect(() => { setSel(null); setQ(''); setType(''); }, [place, arg]);
  // 搜尋時才讀文件內容；還沒讀過的在背後一份一份讀，讀到的馬上算進結果
  useEffect(() => { if (q.trim().length < 2) return undefined; warmFind(); loadTexts(); const t = setTimeout(() => readAll(base), 600); return () => clearTimeout(t); }, [q, base.length]); aboutTick.value;
  const take = async (files) => { const ids = await addAndTell(files, { boxId: box && !box.rule ? arg : undefined, tags: place === 'tag' ? [arg] : [] }); if (ids.length === 1 && files.length === 1 && wide) pane.go(here + (here.includes('?') ? '&' : '?') + 'f=' + ids[0]); }, over = useFilesIn(root, take);
  const go = (r) => pane.go(`${here === '#/files' ? '#/files/all' : here}?f=${r.id}`, { replace: !!open && wide }), full = (r) => pane.go('#/files/open/' + r.id), toggle = (r) => setSel((s) => { const n = new Set(s); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n; });
  const act = { toggle, full, menu: (at, r) => (sel ? toggle(r) : menu(at, fileMenu(r, { place, arg, open: () => full(r), select: () => { setSel(new Set([r.id])); last.current = r.id; } }), { title: r.name })),
    tap: (e, r) => { if (e.shiftKey && last.current) { const l = rows.map((x) => x.id), [a, b] = [l.indexOf(last.current), l.indexOf(r.id)].sort((x, y) => x - y); setSel(new Set([...(sel || []), ...l.slice(a, b + 1)])); return; } last.current = r.id; if (sel || e.metaKey || e.ctrlKey) { toggle(r); return; } go(r); } };
  const keys = (e) => {
    if (inField(e.target)) return; const at = e.target.closest?.('[data-f]'), r = at && rowOf(at.dataset.f), step = grid ? Math.max(1, Math.round(at?.closest('.fx-grid')?.clientWidth / (at?.offsetWidth + 12)) || 1) : 1, d = { ArrowDown: step, ArrowUp: -step, ...(grid && { ArrowRight: 1, ArrowLeft: -1 }) }[e.key];
    if (d && r) { e.preventDefault(); const l = [...root.current.querySelectorAll('[data-f]')], n = l[l.indexOf(at) + d]; n?.focus(); if (open && n) go(rowOf(n.dataset.f)); } else if (e.key === 'Enter' && r && !sel) { e.preventDefault(); full(r); } else if (e.key === 'Delete' || (e.key === 'Backspace' && e.metaKey)) { const ids = sel ? [...sel] : r ? [r.id] : []; if (ids.length) { e.preventDefault(); removeAndTell(ids, () => setSel(null)); } } else if (e.key === 'a' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setSel(new Set(rows.map((x) => x.id))); } else if (e.key === 'Escape' && (sel || open)) { e.preventDefault(); if (sel) setSel(null); else pane.go(here, { replace: true }); } else if (e.key === 'F2' && r) { e.preventDefault(); (sel?.size > 1 ? openRename(rows.filter((x) => sel.has(x.id))) : import('./acts.mjs').then((m) => m.renameOne(r))); }
  };
  const onGo = (id) => pane.go(id === 'connect' ? '#/flow/connect?back=files' : id === 'all' ? '#/files' : '#/files/' + id), choose = () => sheet(({ close }) => html`<${Places} at=${arg ? `${place}/${encodeURIComponent(arg)}` : place} onGo=${(id) => { close(); onGo(id); }} />`, { title: '放在哪裡', size: 's' });
  const more = () => [{ label: '選取多個', icon: 'check-square', run: () => setSel(new Set()) }, { label: '新資料夾', icon: 'folder-plus', run: askNewBox }, { label: '新的自動資料夾', icon: 'folder-search', run: async () => { const b = await openRule(); if (b) onGo('box/' + b.id); } }, box?.rule && { label: '改這個資料夾的條件', icon: 'sliders-horizontal', run: () => openRule(box) }, rows.length > 1 && { label: '批次改名', icon: 'pencil-simple', run: () => openRename(rows) }, '-', ...(wide ? [] : [{ label: '重複與相似', icon: 'copy', run: () => onGo('same') }, { label: '空間', icon: 'chart-pie', run: () => onGo('space') }, { label: '整理', icon: 'wand-sparkles', run: () => onGo('tidy') }, '-']), ...SORTS.map((s) => ({ label: s.label, icon: 'arrow-down-up', checked: sort === s.v, run: () => settings.set('files.sort', s.v === 'new' ? undefined : s.v) }))].filter(Boolean);
  const name = placeName(place, arg), size = base.reduce((n, r) => n + r.size, 0), title = wide ? name : html`<h1><button type="button" class="fx-where" onClick=${choose} aria-label=${`現在在「${name}」，換地方`}><span>${name}</span><${Icon} n="chevron-down" /></button></h1>`, blank = BLANK[box?.rule ? 'rule' : place] || ['這裡沒有檔案', ''];
  const list = html`<${Page} class="fx-list" title=${title} note=${base.length ? `${base.length} 個・${sizeText(size)}` : ''} more=${more} actions=${html`<${Btn} kind="primary" icon="plus" onClick=${() => pickAndAdd({ boxId: box && !box.rule ? arg : undefined, tags: place === 'tag' ? [arg] : [] })}>放進檔案</${Btn}>`}
      foot=${sel ? html`<${Picked} rows=${rows} sel=${sel} setSel=${setSel} place=${place} arg=${arg} />` : null}
      tabs=${html`<div class="fx-find"><${Search} value=${q} onInput=${setQ} placeholder="找檔名、標籤或文件裡的字" />${types.length > 1 && !(open && wide) && html`<${Select} size="s" label="種類" value=${type} onChange=${setType} options=${[{ v: '', label: '全部種類' }, ...types.map((t) => ({ v: t.id, label: t.name, icon: t.icon }))]} />`}<${IconBtn} n=${grid ? 'list' : 'layout-grid'} label=${grid ? '改成清單' : '改成縮圖'} onClick=${() => settings.set('files.grid', !grid)} /></div>`}>
      <${Job} />${indexing.value && q.trim() && html`<p class="fx-quiet fx-reading">正在讀文件內容，還有 ${indexing.value.total - indexing.value.done} 份</p>`}
      ${rows.length ? html`<div class=${grid ? 'fx-grid' : 'fx-rows'}>${rows.slice(0, max).map((r) => html`<${File} key=${r.id + (grid ? 'g' : '')} r=${r} grid=${grid} on=${open?.id === r.id} sel=${sel} q=${q.trim().length > 1 ? q : ''} act=${act} />`)}</div>${mark}` : q || type ? html`<${Empty} icon="magnifying-glass" title="沒有找到" text=${q ? '換個字試試，或到「全部檔案」找。' : ''} action=${html`<${Btn} onClick=${() => { setQ(''); setType(''); }}>清掉條件</${Btn}>`} />` : html`<${Empty} art=${place === 'all' ? html`<${Chizu} state="idle" size=${112} />` : null} icon="folder-open" title=${blank[0]} text=${blank[1]} />`}</${Page}>`;
  return html`<div class=${cx('fx', wide && 'is-wide', open && 'has-open')} ref=${root} onKeyDown=${keys}>${wide && html`<${Places} at=${arg ? `${place}/${encodeURIComponent(arg)}` : place} onGo=${onGo} />`}${list}${open && wide && html`<${Detail} key=${open.id} r=${open} onClose=${() => pane.go(here, { replace: true })} onFull=${() => full(open)} />`}${over && html`<div class="fx-over"><${Icon} n="download" size=${28} /><b>放開就收進${box && !box.rule ? `「${box.title}」` : '檔案櫃'}</b></div>`}</div>`;
}
function Shell({ at, children, pane }) { return pane.size === 'wide' ? html`<div class="fx is-wide"><${Places} at=${at} onGo=${(id) => pane.go(id === 'connect' ? '#/flow/connect?back=files' : id === 'all' ? '#/files' : '#/files/' + id)} />${children}</div>` : html`<div class="fx">${children}</div>`; }
function Later({ id, path, query, pane }) { const [m, err, again] = useAsync(LATER[id], [id]); return html`<${Shell} pane=${pane} at=${id === 'at' ? 'at/' + path[1] : id}>${err ? html`<${Empty} icon="cloud-off" title="這一頁還沒下載到" text="連上網路後再試一次。" action=${html`<${Btn} onClick=${again}>再試一次</${Btn}>`} />` : m ? html`<${m.default} key=${path.join('/')} path=${path.slice(1)} query=${query} />` : html`<div class="cz-page"><${Skeleton} lines=${6} /></div>`}</${Shell}>`; }

export default function Files({ path = [], query = {}, pane: given }) {
  const here = usePane(), pane = here || given, [a = 'all', b] = path; useEffect(() => { load(); }, []);
  if (LATER[a]) return html`<${Later} id=${a} path=${path} query=${query} pane=${pane} />`; if (!loaded.value) return html`<div class="cz-page"><${Skeleton} lines=${8} /></div>`;
  const one = a === 'open' ? b : /^(media|blob)_/.test(a) ? a : pane.size !== 'wide' && query.f, r = one && rowOf(one);
  if (one && !r) return html`<div class="cz-page"><${Empty} icon="file-x" title="找不到這個檔案" text="可能刪掉了，在垃圾桶裡救得回來。" action=${html`<${Btn} onClick=${() => pane.go('#/files')}>回檔案櫃</${Btn}><${Btn} onClick=${() => pane.go('#/trash')}>看垃圾桶</${Btn}>`} /></div>`;
  if (r) return html`<div class="fx"><${Detail} key=${r.id} r=${r} full onClose=${() => pane.back()} /></div>`;
  return html`<${Cabinet} place=${NAME[a] || a === 'box' || a === 'tag' ? a : 'all'} arg=${b && decodeURIComponent(b)} fid=${query.f} pane=${pane} />`;
}
