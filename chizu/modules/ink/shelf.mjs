// 手寫本的首頁：上面一疊紙，拿一張就開始寫；下面是寫過的。
import { html, useState, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { has } from '../../core/find.mjs';
import { Page, IconBtn, Search, Empty, toast, menu, pickFiles, objectMenu, useMore, useFileDrop, confirm, Spinner, cx, loadCSS } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { inkNotes, createInk, pagesOf, inkTitle, paperLine, templates, newPage, pagesFromFiles, wordsOf, SHAPES, lastPaper } from './data.mjs';
import { PAPERS, TONES } from './engine/paper.mjs';
import { Thumb, nearOf } from './thumb.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 選 PDF、圖片 → 開一本，直接在上面寫 */
export async function importFiles(files, go) {
  files ||= await pickFiles({ accept: 'application/pdf,image/*', multiple: true }); if (!files?.length) return null; const stop = toast('正在打開…', { ms: 60000 });
  try { const pages = await pagesFromFiles(files), n = await createInk({ title: files[0].name.replace(/\.\w+$/, ''), pages }, '匯入來寫字'); stop?.(); go?.('#/ink/' + n.id); return n; } catch (e) { stop?.(); toast(e.message, { tone: 'bad' }); return null; }
}
const samples = new Map(), blank = (paper, shape, tone) => { const k = `${paper} ${shape} ${tone}`; if (!samples.has(k)) samples.set(k, newPage({ paper, shape, tone })); return samples.get(k); };

function Book({ note, open }) {
  const pages = pagesOf(note), first = pages[0]; if (!first) return null;
  return html`<a class="ik-book" href=${'#/ink/' + note.id} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); open(note.id); }} onContextMenu=${(e) => { e.preventDefault(); menu(e, objectMenu(note)); }}><span class=${cx('ik-book-p', pages.length > 1 && 'is-many')}><${Thumb} page=${first} w=${190} /></span><b>${inkTitle(note)}</b><small>${paperLine(note)}・${fmtAgo(note.updatedAt)}</small></a>`;
}
export default function Shelf() {
  const pane = usePane(), all = inkNotes(), [q, setQ] = useState(''), [busy, setBusy] = useState(''), last = settings.get('ink.new', {}), shape = last.shape || 'a4', tone = last.tone || 'auto', box = useRef();
  const list = q.trim() ? all.filter((n) => has([inkTitle(n), wordsOf(pagesOf(n)), ...(n.tags || [])], q)) : all, [shown, more] = useMore(list.length, 40);
  usePlace({ title: '手寫', ids: [], kinds: ['note'], text: () => `手寫的筆記有 ${all.length} 本：${all.slice(0, 20).map(inkTitle).join('、')}` });
  const open = (id) => pane.go('#/ink/' + id), start = async (paper) => { if (busy) return; setBusy(paper || 'blank'); try { open((await createInk({ paper })).id); } finally { setBusy(''); } }, bring = (files) => importFiles(files, (h) => pane.go(h));
  const fromTpl = async (t) => open((await createInk({ title: t.title, pages: t.pages, endless: t.endless })).id), save = (p) => settings.set('ink.new', { ...lastPaper(), ...p });
  const dropTpl = (t) => async (e) => { e.preventDefault(); if (await confirm({ title: `刪除「${t.title}」模板？`, text: '用它開過的手寫不會動。', ok: '刪除', danger: true })) store.remove(t.id); };
  const kinds = (e) => menu(e.currentTarget, [...SHAPES.map(([v, label, icon]) => ({ label, icon, checked: shape === v, run: () => save({ shape: v }) })), '-', ...TONES.map(([v, label]) => ({ label, checked: tone === v, run: () => save({ tone: v }) }))], { title: '拿的紙' });
  useFileDrop(box, { onDrop: (d) => d.files?.length && bring([...d.files]) }); const mine = templates();
  return html`<${Page} wide title="手寫" class="ik-home" actions=${html`<${IconBtn} n="file-up" label="在 PDF 或圖片上寫" onClick=${() => bring()} /><${IconBtn} n="sliders-horizontal" label=${`拿的紙：${SHAPES.find((s) => s[0] === shape)[1]}`} onClick=${kinds} />`}>
    <div ref=${box} class="ik-homein"><nav class="ik-stack" aria-label="拿一張紙開始寫">${PAPERS.map(([p, name]) => html`<button type="button" key=${p} class="ik-pick" onClick=${() => start(p)}><${Thumb} page=${blank(p, shape === 'endless' ? 'a4' : shape, tone)} w=${84} near=${nearOf(p)} />${busy === (p || 'blank') ? html`<${Spinner} />` : html`<span>${name}</span>`}</button>`)}${mine.map((t) => html`<button type="button" key=${t.id} class="ik-pick" onClick=${() => fromTpl(t)} onContextMenu=${dropTpl(t)}><${Thumb} page=${t.pages[0]} w=${84} /><span>${t.title}</span></button>`)}</nav>
    ${all.length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="找手寫的標題或認出來的字" />`}
    ${!all.length ? html`<${Empty} art=${html`<${Chizu} state="create" size=${96} />`} title="還沒寫過" text="上面拿一張紙就能開始。" />` : !list.length ? html`<${Empty} small icon="search-x" title="沒有找到" text="手寫的字要先「變成文字」才搜得到。" />` : html`<div class="ik-shelf">${list.slice(0, shown).map((n) => html`<${Book} key=${n.id} note=${n} open=${open} />`)}</div>`}${more}</div></${Page}>`;
}
