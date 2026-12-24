// 書籤頁：最上面一格又能找、又能收藏；釘選的像瀏覽器首頁那樣排開，下面是清單、格子或依網站。
import { html, useState, useMemo, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { has, foldReady } from '../../core/find.mjs';
import { nowISO } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Check, Empty, menu, sheet, toast, confirm, prompt, copyText, useMore, usePress, useFileDrop, cx } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { cleanUrl, onlyUrl, hostOf, letterOf, urlKey } from '../clipper/url.mjs';
import { isBroken } from '../clipper/check.mjs';
import { bookmarks, folders, tagCounts, bySite, sorted, inFolder, SORT, leafOf, parentOf, setPin, setLater, setRead, moveTo, addTags, renameFolder, dropFolder, makeFolder, clipped } from './data.mjs';
import { openBookmark, pickFolder } from './edit.mjs';
import { Tidy } from './tidy.mjs';
import { Port, takeFiles } from './port.mjs';

export default function Bookmarks({ path = [], query = {} }) { return path[0] === 'tidy' ? html`<${Tidy} />` : path[0] === 'port' ? html`<${Port} />` : html`<${Shelf} query=${query} />`; }

const drop = (b) => { store.remove(b.id, { label: '刪除書籤' }); toast('刪掉了', { undo: true, icon: 'trash' }); };
const read = (b, on = true) => { setRead(b.id, on, nowISO()); toast(on ? '讀過了' : '放回稍後讀', { undo: true, icon: 'check-circle' }); };
/** 按了稍後讀的，回來時問一句要不要收掉 */
export const opened = (b) => { if (b.later) setTimeout(() => toast('讀完了嗎？', { icon: 'book-open', action: { label: '讀過了', run: () => read(b) } }), 600); };
const menuOf = (b, pane) => [
  { label: b.pinned ? '取消釘選' : '釘在最上面', icon: 'push-pin', run: () => setPin(b.id, !b.pinned) }, b.later ? { label: '標成讀過了', icon: 'check-circle', run: () => read(b) } : { label: '放進稍後讀', icon: 'book-open', run: () => { setLater(b.id, true); toast('放進稍後讀了', { undo: true, icon: 'book-open' }); } },
  { label: '在芝芝裡打開', icon: 'globe', run: async () => (await import('../clipper/browse.mjs')).browse(b.url) }, { label: '把內容剪下來', icon: 'scissors', run: async () => { const { takeUrl } = await import('../clipper/add.mjs'); takeUrl(b.url, { title: b.title, tags: b.tags }); } }, '-', { label: '編輯…', icon: 'pencil', run: () => openBookmark(b) }, { label: '搬到…', icon: 'folder', run: async () => { const f = await pickFolder(b.folder); if (f !== undefined && f !== b.folder) { moveTo(b.id, f); toast(f ? `搬到「${leafOf(f)}」了` : '移出資料夾了', { undo: true, icon: 'folder' }); } } }, { label: '複製網址', icon: 'copy', run: async () => { if (await copyText(b.url)) toast('複製好了', { icon: 'check' }); } },
  isBroken(b.check) && { label: '找找看備份', icon: 'archive', run: () => pane.go('#/bookmarks/tidy') }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => drop(b) }
];
const Letter = ({ b, big }) => { const l = letterOf(b.url, b.title && b.title.length < 14 ? b.title : ''); return html`<span class=${cx('bm-ic t-' + l.tone, big && 'is-big')} aria-hidden="true">${l.letter}</span>`; };

function Line({ b, picks, pick, clip, showFolder, lit }) {
  const pane = usePane(), press = usePress((e) => menu(e, menuOf(b, pane), { title: b.title })), info = [hostOf(b.url), showFolder && b.folder && leafOf(b.folder), ...(b.tags || []).slice(0, 3).map((t) => '#' + t)].filter(Boolean).join('・');
  if (picks) return html`<label class=${cx('bm-it', picks.has(b.id) && 'is-on')}><${Check} on=${picks.has(b.id)} label=${b.title} onChange=${() => pick(b.id)} /><span class="bm-a"><b>${b.title}</b><small>${info}</small></span></label>`;
  return html`<div class=${cx('bm-it', lit && 'is-on')} ...${press}><a class="bm-a" href=${b.url} target="_blank" rel="noopener noreferrer" onClick=${() => opened(b)}><${Letter} b=${b} /><span><b>${b.title}</b><small>${info}</small>${b.desc && html`<p>${b.desc}</p>`}</span></a>
    ${isBroken(b.check) && html`<span class="bm-tagx t-bad">打不開</span>`}${clip && html`<a class="bm-tagx" href=${'#/clipper/' + clip}>已剪下</a>`}
    ${b.later && html`<${IconBtn} n="check-circle" label=${`「${b.title}」讀過了`} onClick=${() => read(b)} />`}<${IconBtn} n="dots-three" label=${`「${b.title}」的更多`} onClick=${(e) => { e.stopPropagation(); menu(e.currentTarget, menuOf(b, pane), { title: b.title }); }} /></div>`;
}
function Card({ b, picks, pick }) {
  const pane = usePane(), press = usePress((e) => menu(e, menuOf(b, pane), { title: b.title })), l = letterOf(b.url, b.title && b.title.length < 14 ? b.title : ''), inner = html`<span class=${'bm-cv t-' + l.tone}>${l.letter}</span><b>${b.title}</b><small>${hostOf(b.url)}</small>`;
  if (picks) return html`<button type="button" class=${cx('bm-card', picks.has(b.id) && 'is-on')} aria-pressed=${picks.has(b.id)} onClick=${() => pick(b.id)}>${inner}</button>`;
  return html`<div class="bm-card-w" ...${press}><a class="bm-card" href=${b.url} target="_blank" rel="noopener noreferrer" onClick=${() => opened(b)}>${inner}</a><${IconBtn} n="dots-three" label=${`「${b.title}」的更多`} size="s" onClick=${(e) => { e.stopPropagation(); menu(e.currentTarget, menuOf(b, pane), { title: b.title }); }} /></div>`;
}
function Site({ g, line }) { if (g.items.length === 1) return html`<section class="bm-site is-1">${line(g.items[0])}</section>`; return html`<${Many} g=${g} line=${line} />`; }
function Many({ g, line }) { const [all, set] = useState(false), n = all ? g.items.length : 5, l = letterOf('https://' + g.site); return html`<section class="bm-site"><h3><span class=${'bm-ic t-' + l.tone} aria-hidden="true">${l.letter}</span>${g.site}<small>${g.items.length}</small></h3>${g.items.slice(0, n).map(line)}${g.items.length > n && html`<button type="button" class="cz-link" onClick=${() => set(true)}>還有 ${g.items.length - n} 個</button>`}</section>`; }

const nameOf = (at) => (!at ? '全部' : at === 'later' ? '稍後讀' : at === 'none' ? '不分類' : at === 'read' ? '讀過的' : at.startsWith('t:') ? '#' + at.slice(2) : leafOf(at.slice(2)));
const holds = (at) => (!at ? () => true : at === 'later' ? (b) => b.later : at === 'read' ? (b) => !!b.readAt && !b.later : at === 'none' ? (b) => !b.folder : at.startsWith('t:') ? (b) => (b.tags || []).includes(at.slice(2)) : (b) => inFolder(b, at.slice(2)));
function folderMenu(path, go) {
  return [{ label: '改名…', icon: 'pencil', run: async () => { const v = await prompt({ title: '資料夾的名稱', value: leafOf(path) }); if (v?.trim()) { const to = [parentOf(path), v.trim().replace(/\//g, '／')].filter(Boolean).join('/'); renameFolder(path, to); go('f:' + to); } } }, { label: '搬到…', icon: 'folder-input', run: async () => { const up = await pickFolder(parentOf(path), { title: `把「${leafOf(path)}」放到`, not: path }); if (up !== undefined) { const to = [up, leafOf(path)].filter(Boolean).join('/'); renameFolder(path, to); go('f:' + to); } } }, { label: '在裡面加資料夾…', icon: 'folder-plus', run: async () => { const v = await prompt({ title: '新資料夾', placeholder: '名稱', ok: '建立' }); if (v?.trim()) go('f:' + makeFolder(path + '/' + v.trim().replace(/\//g, '／'))); } }, '-',
    { label: '拿掉資料夾，書籤留著', icon: 'folder-minus', run: () => { dropFolder(path, false); go(parentOf(path) ? 'f:' + parentOf(path) : ''); toast('資料夾拿掉了，書籤都還在', { undo: true, icon: 'folder' }); } }, { label: '連書籤一起刪除', icon: 'trash', danger: true, run: async () => { const n = bookmarks().filter((b) => inFolder(b, path)).length; if (n && !(await confirm({ title: `刪除「${leafOf(path)}」？`, text: `裡面的 ${n} 個書籤會移到垃圾桶。`, ok: '刪除', danger: true }))) return; dropFolder(path, true); go(''); toast('刪掉了', { undo: true, icon: 'trash' }); } }];
}
function Nav({ at, go, all }) {
  const list = folders(all), tags = tagCounts(all).slice(0, 30), count = (v) => all.filter(holds(v)).length, row = (v, label, icon, n, d = 0) => html`<button type="button" key=${v} class=${cx('bm-f', at === v && 'is-on')} style=${{ '--d': d }} aria-current=${at === v ? 'true' : undefined} onClick=${() => go(v)} onContextMenu=${v.startsWith('f:') ? (e) => { e.preventDefault(); menu(e, folderMenu(v.slice(2), go)); } : undefined}><${Icon} n=${icon} /><span>${label}</span>${n > 0 && html`<small>${n}</small>`}</button>`;
  return html`<nav class="bm-nav" aria-label="分類">${row('', '全部', 'bookmark-simple', all.length)}${row('later', '稍後讀', 'book-open', count('later'))}${count('read') > 0 && row('read', '讀過的', 'check-circle', count('read'))}${list.length > 0 && row('none', '不分類', 'inbox', count('none'))}
    <h4>資料夾<${IconBtn} n="plus" label="新資料夾" size="s" onClick=${async () => { const v = await prompt({ title: '新資料夾', placeholder: '名稱', ok: '建立' }); if (v?.trim()) go('f:' + makeFolder(v.trim().replace(/\//g, '／'))); }} /></h4>${list.map((f) => row('f:' + f.path, f.name, 'folder', f.count, f.depth))}
    ${tags.length > 0 && html`<h4>標籤</h4><div class="bm-tags">${tags.map(([t, n]) => html`<button type="button" key=${t} class=${cx('cz-chip', at === 't:' + t && 'is-on')} onClick=${() => go('t:' + t)}><span>#${t}</span><small>${n}</small></button>`)}</div>`}</nav>`;
}

function Shelf({ query }) {
  const pane = usePane(), at = query.in || '', view = settings.get('bookmarks.view', 'list'), by = settings.get('bookmarks.sort', 'new'), [q, setQ] = useState(''), [picks, setPicks] = useState(null), all = bookmarks(), fold = foldReady(), body = useRef(), wide = pane.size === 'wide';
  const url = q.trim() && !/\s/.test(q.trim()) && /\.[a-z]{2,}|^https?:/i.test(q) ? cleanUrl(q) : onlyUrl(q)?.url || '', want = url && /^https?:/i.test(q.trim()) ? '' : q.trim();
  const list = useMemo(() => { const f = holds(at); return sorted(all.filter((b) => (want ? has([b.title, b.url, b.desc, b.folder, ...(b.tags || [])], want) : url && q ? urlKey(b.url) === urlKey(url) : f(b))), by); }, [all, at, want, url, by, fold]), clips = clipped(), hit = query.at && !q ? all.find((b) => b.id === query.at) : null;
  const pins = !q && !at && !picks ? all.filter((b) => b.pinned) : [], shown = list.filter((b) => b !== hit), [n, mark] = useMore(shown.length, 60), kids = !q && at.startsWith('f:') ? folders(all).filter((f) => parentOf(f.path) === at.slice(2)) : [];
  const go = (v) => { setPicks(null); setQ(''); pane.go('#/bookmarks' + (v ? '?in=' + encodeURIComponent(v) : ''), { replace: true }); body.current?.closest('.cz-pb')?.scrollTo({ top: 0 }); };
  useFileDrop(body, (d) => { const files = [...(d.files || [])]; if (files.length) { takeFiles(files); pane.go('#/bookmarks/port'); } else { const u = onlyUrl(d.text || d.url || ''); if (u) openBookmark({ ...u, folder: at.startsWith('f:') ? at.slice(2) : '' }); } });
  const save = async () => { const u = onlyUrl(q) || { url }; const done = await openBookmark({ ...u, folder: at.startsWith('f:') ? at.slice(2) : '', tags: at.startsWith('t:') ? [at.slice(2)] : [], later: at === 'later' }); if (done) setQ(''); }, enter = () => { if (url) save(); else if (list[0]) { window.open(list[0].url, '_blank', 'noopener'); opened(list[0]); } };
  const pick = (id) => setPicks((s) => { const x = new Set(s); if (!x.delete(id)) x.add(id); return x; }), ids = picks ? [...picks].filter((id) => store.peek(id)) : [], end = () => setPicks(null), line = (b) => html`<${Line} key=${b.id} b=${b} picks=${picks} pick=${pick} clip=${clips.get(urlKey(b.url))} showFolder=${!at.startsWith('f:') || b.folder !== at.slice(2)} />`;
  useEffect(() => { if (!picks) return undefined; const f = (e) => { if (e.key === 'Escape') end(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [!!picks]);
  const more = () => [{ label: '選取好幾個', icon: 'list-checks', run: () => setPicks(new Set()) }, ...(at.startsWith('f:') ? ['-', ...folderMenu(at.slice(2), go)] : []), '-', ...Object.entries(SORT).map(([v, l]) => ({ label: l, checked: by === v, run: () => settings.set('bookmarks.sort', v) })), '-', { label: '重複和失效的', icon: 'link', run: () => pane.go('#/bookmarks/tidy') }, { label: '匯入和匯出', icon: 'file-input', run: () => pane.go('#/bookmarks/port') }];
  const foot = picks && html`<span class="bm-n">${ids.length ? `選了 ${ids.length} 個` : '點一下來選'}</span><button type="button" class="cz-link" onClick=${() => setPicks(ids.length === list.length ? new Set() : new Set(list.map((b) => b.id)))}>${ids.length === list.length ? '都不選' : '全選'}</button><span class="sp" /><${IconBtn} n="folder" label="搬到…" disabled=${!ids.length} onClick=${async () => { const f = await pickFolder(''); if (f !== undefined) { moveTo(ids, f); toast(`搬了 ${ids.length} 個`, { undo: true, icon: 'folder' }); end(); } }} /><${IconBtn} n="hash" label="加標籤" disabled=${!ids.length} onClick=${async () => { const v = await prompt({ title: '加上標籤', placeholder: '好幾個用逗號隔開', ok: '加上' }); const t = (v || '').split(/[,，、\s]+/).filter(Boolean); if (t.length) { addTags(ids, t); toast('加好了', { undo: true, icon: 'hash' }); end(); } }} /><${IconBtn} n="trash" label="刪除" disabled=${!ids.length} onClick=${() => { store.remove(ids, { label: `刪除 ${ids.length} 個書籤` }); toast(`刪掉 ${ids.length} 個`, { undo: true, icon: 'trash' }); end(); }} /><${Btn} onClick=${end}>完成</${Btn}>`;
  const main = !all.length ? html`<${Empty} art=${html`<${Chizu} state="read" size=${120} label="" />`} title="還沒有書籤" text="把網址貼到上面，或把瀏覽器裡的一次搬過來。" action=${html`<${Btn} icon="file-input" onClick=${() => pane.go('#/bookmarks/port')}>匯入書籤</${Btn}>`} />` : html`
    ${pins.length > 0 && html`<div class="bm-pins" aria-label="釘選的">${pins.slice(0, 24).map((b) => html`<${Pin} key=${b.id} b=${b} />`)}</div>`}
    <div class="bm-h">${wide || q ? html`<h2>${q ? '找到的' : nameOf(at)}</h2>` : html`<button type="button" class="bm-where" aria-haspopup="dialog" onClick=${() => { const s = sheet(() => html`<${Nav} at=${at} all=${bookmarks()} go=${(v) => { s.close(); go(v); }} />`, { title: '看哪些', size: 's' }); }}>${nameOf(at)}<${Icon} n="caret-down" /></button>`}<small>${list.length}</small><span class="sp" /><${Seg} size="s" label="怎麼排" value=${view} onChange=${(v) => settings.set('bookmarks.view', v)} options=${[{ v: 'list', icon: 'list', title: '清單' }, { v: 'grid', icon: 'layout-grid', title: '格子' }, { v: 'site', icon: 'globe', title: '依網站' }]} /></div>
    ${kids.length > 0 && html`<div class="bm-kids">${kids.map((f) => html`<button type="button" key=${f.path} onClick=${() => go('f:' + f.path)}><${Icon} n="folder" /><span>${f.name}</span><small>${f.count || ''}</small></button>`)}</div>`}
    ${hit && html`<${Line} b=${hit} lit clip=${clips.get(urlKey(hit.url))} showFolder />`}
    ${!list.length ? (url ? null : html`<${Empty} small icon=${q ? 'magnifying-glass' : at === 'later' ? 'book-open' : 'folder'} title=${q ? '找不到' : at === 'later' ? '沒有等著讀的' : '這裡還是空的'} text=${q ? '換個字，或貼上網址來收藏。' : ''} />`) : view === 'grid' ? html`<div class="bm-grid">${shown.slice(0, n).map((b) => html`<${Card} key=${b.id} b=${b} picks=${picks} pick=${pick} />`)}</div>` : view === 'site' ? bySite(shown).slice(0, n).map((g) => html`<${Site} key=${g.site} g=${g} line=${line} />`) : shown.slice(0, n).map(line)}${mark}`;
  return html`<${Page} title="書籤" wide class="bm-page" foot=${foot} actions=${html`<${IconBtn} n="plus" label="收藏網址" onClick=${() => openBookmark({ folder: at.startsWith('f:') ? at.slice(2) : '' })} />`} more=${more}>
    <div ref=${body} class=${cx('bm-body', wide && all.length > 0 && 'has-nav')}>${wide && all.length > 0 && html`<${Nav} at=${at} go=${go} all=${all} />`}<div class="bm-main">
      <div class="bm-box"><${Icon} n=${url ? 'link' : 'magnifying-glass'} /><input type="text" value=${q} aria-label="找書籤，或貼上網址" placeholder="找書籤，或貼上網址" autocapitalize="off" autocomplete="off" spellcheck=${false} onInput=${(e) => setQ(e.target.value)} onKeyDown=${(e) => { if (e.isComposing) return; if (e.key === 'Enter') enter(); if (e.key === 'Escape') setQ(''); }} />${url ? html`<${Btn} size="s" onClick=${save}>收藏</${Btn}>` : q && html`<${IconBtn} n="x" label="清掉" size="s" onClick=${() => setQ('')} />`}</div>${main}</div></div>
  </${Page}>`;
}
function Pin({ b }) { const pane = usePane(), press = usePress((e) => menu(e, menuOf(b, pane), { title: b.title })); return html`<a class="bm-pin" href=${b.url} target="_blank" rel="noopener noreferrer" title=${b.title} onClick=${() => opened(b)} ...${press}><${Letter} b=${b} big /><span>${b.title}</span></a>`; }
