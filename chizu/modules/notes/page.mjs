// 一篇筆記：一張乾淨的白紙。標題、一行小字、內文；其他東西要用的時候才出現。
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf,isOn } from '../../core/registry.mjs';
import { makeCards } from '../cards/bridge.mjs';
import { usePane, link } from '../../core/router.mjs';
import { fmtRelDay, fmtAgo, today, ymd, toDate, hm } from '../../core/time.mjs';
import { Page, IconBtn, Btn, Icon, Img, Input, Empty, Select, Props, TagField, IconField, DateField, cx, useSize, useSettled, useLatest, pickFiles, menu, popover, sheet, dialog, toast, confirm, prompt, objectMenu, isPhone } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { BlockEditor } from '../../editor/index.mjs';
import { openVersions } from '../../editor/versions.mjs';
import { outline, walk } from '../../fmt/blocks.mjs';
import { mdToBlocks, blocksToMd } from '../../fmt/md.mjs';
import { Grow } from '../tasks/parts.mjs';
import { textOf, nameOf, folderPath, setBlocks, renameLinks, wordsText, isBlank, dropBlank, keepIds } from './data.mjs';
import { NOTE_TYPES, typeInfo } from './types.mjs';
import { canLock, lockNote, openNote, boxOf, writeBox, closeBox, unlockNote } from './secret.mjs';
import { TypeBar } from './bars.mjs';
import { Links } from './links.mjs';
import { askMenu } from './think.mjs';
import { openExport } from './files.mjs';
import { folderItems } from './folders.mjs';

const SIZES = [['s', '小'], ['m', '中'], ['l', '大']], WIDTHS = [['s', '窄'], ['m', '剛好'], ['l', '滿版']];

// ── 標籤 ──
function TagLine({ o, save }) {
  const pane = usePane(), tags = o.tags || [], set = (l) => save({ tags: l }, '修改標籤'), edit = (e) => popover(e.currentTarget, () => html`<${Tags} id=${o.id} />`, { width: 280 });
  return html`${tags.map((t) => html`<button type="button" class="nt-tag" key=${t} onClick=${(e) => menu(e, [{ label: `看 #${t} 的筆記`, icon: 'hash', run: () => pane.go(link('notes', [], { tag: t })) }, !o.locked && { label: '拿掉這個標籤', icon: 'x', run: () => set(tags.filter((x) => x !== t)) }])}>#${t}</button>`)}${!o.locked && html`<button type="button" class="nt-tag is-add" aria-label="加標籤" onClick=${edit}><${Icon} n="plus" />${!tags.length && '標籤'}</button>`}`;
}
const Tags = ({ id }) => { const o = store.get(id); return html`<div class="cz-pick nt-tags"><${TagField} value=${o?.tags || []} onChange=${(tags) => store.update(id, { tags }, { label: '修改標籤', merge: 'tag' + id })} /></div>`; };

// ── 目錄 ──
function Toc({ list, at, go }) { const min = Math.min(...list.map((h) => h.level)); return html`<nav class="nt-toc" aria-label="目錄">${list.map((h) => html`<button type="button" key=${h.id} class=${cx(h.id === at && 'is-on')} style=${{ '--d': h.level - min }} onClick=${() => go(h.id)}>${h.text || '沒有文字的標題'}</button>`)}</nav>`; }

// ── Markdown 原始碼 ──
function Source({ o, blocks, onChange }) {
  const first = useMemo(() => blocksToMd({ ...o, blocks }, { frontmatter: false, title: false }).replace(/^<br>\n\n?/gm, ''), [o.id]), [v, set] = useState(first), saved = useRef(first), t = useRef(), last = useLatest({ blocks, onChange });
  const put = (text) => { if (text === saved.current) return; saved.current = text; last.current.onChange(keepIds(last.current.blocks, mdToBlocks(text, { keepTitle: true, tex: true }).blocks), { label: '編輯原始碼', merge: 'src' }); };
  useEffect(() => () => { clearTimeout(t.current); if (t.v !== undefined) put(t.v); }, [o.id]);
  return html`<textarea class="nt-src" value=${v} readOnly=${o.locked} spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Markdown 原始碼" placeholder=${'# 標題\n- 清單\n- [ ] 待辦\n**粗體** [[連結]]'} onInput=${(e) => { const x = e.target.value; set(x); t.v = x; clearTimeout(t.current); t.current = setTimeout(() => { t.v = undefined; put(x); }, 500); }} onKeyDown=${(e) => { if (e.key !== 'Tab' || e.isComposing) return; e.preventDefault(); const el = e.target, a = el.selectionStart; el.setRangeText('  ', a, el.selectionEnd, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); }} />`;
}

// ── 密碼 ──
function Gate({ o }) {
  const [v, set] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(false), r = useRef(); useEffect(() => { if (!isPhone.peek()) r.current?.focus(); }, []);
  const go = async (e) => { e?.preventDefault(); if (!v || busy) return; setBusy(true); const ok = await openNote(o.id, v); setBusy(false); if (!ok) { setBad(true); r.current?.select(); } };
  return html`<form class="nt-gate" onSubmit=${go}><span class="nt-lock"><${Icon} n="lock" size=${26} /></span><h2>${o.title?.trim() || '上鎖的筆記'}</h2><p>輸入這篇的密碼才能打開。</p><${Input} inputRef=${r} type="password" value=${v} onInput=${(x) => { set(x); setBad(false); }} placeholder="密碼" aria-label="密碼" autocomplete="off" aria-invalid=${bad} />${bad && html`<p class="is-bad" role="alert">密碼不對，再試一次。</p>`}<${Btn} kind="primary" busy=${busy} disabled=${!v} type="submit" onClick=${go}>打開</${Btn}></form>`;
}
function SetPass({ id, close }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [busy, set] = useState(false), bad = b && a !== b, short = a && a.length < 6, go = async () => { set(true); await lockNote(id, a); await openNote(id, a); close(true); };
  return html`<div class="cz-ask"><h3>用密碼上鎖</h3><p>內文會加密，沒有密碼誰都打不開，<b>芝芝也不能</b>。忘記密碼就救不回來了，請記在安全的地方。</p><${Input} type="password" value=${a} onInput=${setA} placeholder="密碼，至少 6 個字" aria-label="密碼" autocomplete="new-password" auto /><${Input} type="password" value=${b} onInput=${setB} placeholder="再輸入一次" aria-label="再輸入一次" autocomplete="new-password" />${(bad || short) && html`<p class="is-bad" role="alert">${short ? '太短了，至少 6 個字。' : '兩次不一樣。'}</p>`}<p class="cz-dim">之前自動留下的版本會清掉；標題、標籤、圖片和附件檔案不會加密。</p><footer><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" icon="lock" busy=${busy} disabled=${a.length < 6 || a !== b} onClick=${go}>上鎖</${Btn}></footer></div>`;
}

// ── 這篇的資料 ──
function Info({ id, close }) {
  const o = store.get(id); if (!o) return null; const t = textOf(o), w = wordsText(t), c = { p: 0, img: 0 }, save = (p, label) => store.update(id, p, { label: label || '修改筆記', keepTime: true }), path = folderPath(o.folderId).map(titleOf).join(' / '), date = (iso) => { const d = toDate(iso); return `${fmtRelDay(ymd(d))} ${hm(d)}`; }, more = Object.entries(o.customProperties || {}).filter(([k]) => !['tags', 'aliases', 'title', 'date'].includes(k));
  walk(o.blocks || [], (b) => { if (b.type === 'image') c.img++; else if ((b.content || '').trim()) c.p++; }); const setMore = (k, v) => { const n = { ...(o.customProperties || {}) }; if (v === undefined) delete n[k]; else n[k] = v; save({ customProperties: n }); };
  const rows = [
    { k: 'type', icon: typeInfo(o).icon, name: '種類', on: true, node: html`<${Select} size="s" label="種類" value=${typeInfo(o).id} options=${NOTE_TYPES.filter((x) => !x.module && (x.id !== 'journal' || o.type === 'journal')).map((x) => ({ v: x.id, label: x.name }))} onChange=${(v) => save({ type: v === 'normal' ? 'block_document' : v, ...(v === 'sticky' && !o.color ? { color: '#F2B84B' } : {}), ...(v === 'reading' && !o.reading ? { reading: { author: '', now: 0, total: 0 } } : {}) }, '換種類')} />` },
    { k: 'folder', icon: 'folder', name: '資料夾', on: true, node: html`<button type="button" class="nt-pick" onClick=${(e) => menu(e.currentTarget, folderItems([id], o.folderId || null))}>${path || '沒有放進資料夾'}</button>` },
    { k: 'tags', icon: 'tag', name: '標籤', on: true, node: html`<${TagField} value=${o.tags || []} onChange=${(tags) => save({ tags }, '修改標籤')} />` },
    o.type === 'journal' && { k: 'date', icon: 'calendar', name: '哪一天', on: true, node: html`<${DateField} value=${o.date} onChange=${(d) => d && save({ date: d }, '改日期')} />` },
    { k: 'icon', icon: 'smile', name: '圖示', on: true, node: html`<${IconField} value=${o.icon} fallback="note" size=${34} onChange=${(icon) => save({ icon }, '換圖示')} />` },
    { k: 'aliases', icon: 'at-sign', name: '別名', on: o.aliases?.length > 0, node: html`<${TagField} value=${o.aliases || []} placeholder="別的叫法，[[ ]] 也找得到" onChange=${(aliases) => save({ aliases }, '修改別名')} />` },
    ...more.map(([k, v]) => ({ k: 'x' + k, icon: 'hash', name: k, on: true, node: html`<${Input} value=${Array.isArray(v) ? v.join('、') : String(v ?? '')} onInput=${(x) => setMore(k, x)} aria-label=${k} end=${html`<${IconBtn} n="x" size="s" label=${`拿掉「${k}」`} onClick=${() => setMore(k)} />`} />` })),
    { k: 'new', icon: 'plus', name: '自訂欄位', add: async () => { const k = (await prompt({ title: '新的欄位', placeholder: '例如：出處、版本、地點', ok: '加上' }))?.trim(); if (k) setMore(k, ''); } }
  ];
  return html`<div class="nt-info"><${Props} rows=${rows} /><dl><div><dt>字數</dt><dd>${w.n.toLocaleString()} 字</dd></div><div><dt>讀完大約</dt><dd>${w.minutes} 分鐘</dd></div><div><dt>段落</dt><dd>${c.p}</dd></div>${c.img > 0 && html`<div><dt>圖片</dt><dd>${c.img}</dd></div>`}<div><dt>建立</dt><dd>${date(o.createdAt)}</dd></div><div><dt>最後改</dt><dd>${date(o.updatedAt)}</dd></div></dl>${!o.secret && html`<${Btn} block icon="history" onClick=${() => { close(); openVersions(id); }}>之前的版本</${Btn}>`}</div>`;
}
const openInfo = (id) => sheet(({ close }) => html`<${Info} id=${id} close=${close} />`, { title: '這篇的資料', side: true });

async function newCover(id) { const [f] = await pickFiles({ accept: 'image/*' }); if (f) store.update(id, { cover: await blobs.put(f, { name: f.name }) }, { label: '換封面' }); }
const Cover = ({ o }) => html`<div class="nt-cover"><${Img} id=${o.cover} alt="" />${!o.locked && html`<${IconBtn} n="ellipsis" kind="glass" label="封面" onClick=${(e) => menu(e.currentTarget, [{ label: '換一張', icon: 'image', run: () => newCover(o.id) }, { label: '拿掉封面', icon: 'x', run: () => store.update(o.id, { cover: null }, { label: '拿掉封面' }) }])} />`}</div>`;

export function NotePage({ id, query, back, close, open, solo, flipSolo }) {
  const o = store.get(id), pane = usePane(), ed = useRef(null), paper = useRef(), scroll = useRef(), title = useRef(), was = useRef(null), room = useSize(paper), box = o?.secret ? boxOf(id) : null, blocks = box ? box.blocks : o?.blocks || [], [src, setSrc] = useState(() => !!typeInfo(o).source), [at, setAt] = useState(null);
  const calm = useSettled(o, 500), words = useMemo(() => (o?.secret ? null : wordsText(textOf(calm?.id === id ? calm : o || {}))), [calm, id]), heads = useMemo(() => outline(blocks), [blocks]), editor = () => ed.current?.editor || null, live = o && !o.deletedAt && (!o.secret || box);
  usePlace(o && !o.secret ? { title: nameOf(o), ids: [id], text: () => textOf(store.peek(id) || {}), apply: o.locked ? undefined : (t) => { const l = mdToBlocks(t, { keepTitle: true }).blocks, e = editor(); if (l.length && e) e.insertBlocks(l, e.blocks[e.blocks.length - 1].id); } } : null);
  // 剛開的一篇：游標先放好
  useLayoutEffect(() => {
    if (!o || o.locked || o.secret || !isBlank({ ...o, title: o.type === 'journal' ? '' : o.title })) return;
    // 空白標題已經掛載，直接接收輸入。內文要等子編輯器註冊後才有游標。
    if (o.type !== 'journal' && !o.title) { title.current?.focus(); return; }
    const frame = requestAnimationFrame(() => editor()?.focus());
    return () => cancelAnimationFrame(frame);
  }, [id]);
  // 離開的時候：空白的收掉。只是換版面（直的轉橫的）不算離開
  useEffect(() => () => setTimeout(() => { if (!location.hash.includes(id) && !document.querySelector(`[data-paper="${id}"]`)) dropBlank(id); }, 500), [id]);
  // 從連結跳到某一段、某個標題
  useEffect(() => { if (!live || (!query.b && !query.h)) return; const b = query.b || outline(blocks).find((h) => h.text.trim() === query.h.trim())?.id; if (!b) return; let n = 0; const t = setInterval(() => { if (ed.current?.scrollTo(b) || ++n > 20) clearInterval(t); }, 80); return () => clearInterval(t); }, [id, query.b, query.h, !!live]);
  useLayoutEffect(() => { if (scroll.current && !query.b && !query.h) scroll.current.scrollTop = 0; setSrc(!!typeInfo(store.peek(id)).source); }, [id]);
  const wide = settings.get('notes.width', 'm'), gap = room.w >= 1000 && heads.length > 1 && wide !== 'l';
  const track = () => { if (!heads.length) return; const top = scroll.current.getBoundingClientRect().top + 90; let hit = heads[0].id; for (const h of heads) { const n = scroll.current.querySelector(`[data-id="${h.id}"]`); if (n && n.getBoundingClientRect().top <= top) hit = h.id; else break; } if (hit !== at) setAt(hit); };

  if (!o || o.deletedAt) return html`<${Page} class="nt-page" back=${back || close} title=""><${Empty} icon="note" title=${o ? '這篇在垃圾桶裡' : '找不到這篇筆記'} text=${o ? '30 天內都救得回來。' : '可能已經刪掉了，或在另一台裝置上還沒同步過來。'} action=${o ? html`<${Btn} icon="undo-2" onClick=${() => { store.restore(id); toast('救回來了'); }}>救回來</${Btn}>` : html`<${Btn} onClick=${back || close}>回到筆記</${Btn}>`} /></${Page}>`;

  const save = (p, label) => store.update(id, p, { label: label || '修改筆記', merge: Object.keys(p)[0] + id }), change = (b, m = {}) => (o.secret ? writeBox(id, b) : setBlocks(id, b, m)), path = folderPath(o.folderId), ro = !!o.locked, w = words;
  const blur = () => { const from = was.current, to = (store.peek(id)?.title || '').trim(); was.current = null; if (from == null || from === to) return; const n = renameLinks(id, from, to); if (n) toast(`${n} 篇裡的連結也一起改了`, { undo: true }); };
  const lock = async () => { const ok = await dialog(({ close: c }) => html`<${SetPass} id=${id} close=${c} />`, { bare: true }).done; if (ok) toast('上鎖了，五分鐘沒動會自己關上', { icon: 'lock' }); };
  const size = settings.get('notes.size', 'm'), look = [...SIZES.map(([v, label]) => ({ label: `字${label}`, icon: 'type', checked: size === v, run: () => settings.set('notes.size', v) })), ...(pane.size !== 'narrow' ? ['-', ...WIDTHS.map(([v, label]) => ({ label: v === 'l' ? label : `一行${label}`, icon: 'move-horizontal', checked: wide === v, run: () => settings.set('notes.width', v) }))] : []), ...(ro ? [] : ['-', !o.cover && { label: '放一張封面', icon: 'image', run: () => newCover(id) }, { label: src ? '回到一般編輯' : '看原始碼', icon: 'code', run: () => setSrc(!src) }])].filter(Boolean);
  const guard = [!o.secret && { label: '只能看，不會改到', icon: 'shield-check', checked: ro, run: () => { store.update(id, { locked: !ro }, { label: ro ? '解除保護' : '保護', keepTime: true }); toast(ro ? '可以修改了' : '現在只能看，不會不小心改到'); } }, canLock() && !o.secret && !ro && { label: '用密碼上鎖', icon: 'lock', run: lock }, box && { label: '現在就關上', icon: 'lock', run: () => closeBox(id) }, box && { label: '不用密碼了', icon: 'lock-open', run: async () => { if (await confirm({ title: '拿掉密碼？', text: '內文會變回一般的筆記，搜尋和芝芝都看得到。', ok: '拿掉密碼' })) { await unlockNote(id); toast('變回一般筆記了'); } } }].filter(Boolean);
  const more = () => objectMenu(o, { hide: ['rename', 'open', 'tags', 'link', ...(pane.size === 'narrow' ? ['tab'] : [])], extra: [{ label: '這篇的資料', icon: 'info', run: () => openInfo(id) }, { label: '放進資料夾', icon: 'folder-input', sub: folderItems([id], o.folderId || null) }, isOn('cards') && !o.secret && !o.locked && !o.archived && { label: '從筆記製卡', icon: 'cards-three', run: () => makeCards({source:o}) }, !o.secret && { label: '之前的版本', icon: 'history', run: () => openVersions(id) }, { label: '匯出、列印', icon: 'download', run: () => openExport([id]) }, '-', { label: '版面', icon: 'a-large-small', sub: look }, guard.length > 0 && { label: '保護', icon: 'shield-check', sub: guard }].filter(Boolean) });
  const crumbs = html`<nav class="nt-path" aria-label="在哪個資料夾">${path.length ? path.slice(-2).map((f, i) => html`${i > 0 && html`<${Icon} n="caret-right" />`}<button type="button" key=${f.id} onClick=${() => pane.go('#/notes/folder/' + f.id)}>${titleOf(f)}</button>`) : o.type === 'journal' ? html`<button type="button" onClick=${() => pane.go(link('notes', [], { view: 'daily' }))}>每日筆記</button>` : !ro && html`<button type="button" class="is-none" onClick=${(e) => menu(e.currentTarget, folderItems([id], null))}><${Icon} n="folder-plus" />放進資料夾</button>`}</nav>`;
  const acts = html`${live && heads.length > 1 && !gap && html`<${IconBtn} n="list-tree" label="目錄" onClick=${(e) => popover(e.currentTarget, ({ close: c }) => html`<${Toc} list=${heads} at=${at} go=${(h) => { c(); setTimeout(() => ed.current?.scrollTo(h), 60); }} />`, { width: 280 })} />`}${flipSolo && html`<${IconBtn} n=${solo ? 'minimize' : 'maximize'} label=${solo ? '清單放回旁邊' : '只看這一篇'} onClick=${flipSolo} />`}${live && !o.secret && html`<${IconBtn} n="wand-sparkles" class="t-ai nt-ai" label="請芝芝幫忙" onClick=${(e) => { const el = e.currentTarget; menu(el, askMenu(store.peek(id), { editor, at: el }), { title: '請芝芝幫忙' }); }} />`}`;
  return html`<${Page} class=${cx('nt-page', typeInfo(o).id === 'sticky' && 'is-sticky')} style=${typeInfo(o).id === 'sticky' && o.color ? { '--k': o.color } : undefined} flush title=${crumbs} back=${back} actions=${acts} more=${more} scrollRef=${scroll} onScroll=${gap ? track : undefined}>
    <div class="nt-sheet" ref=${paper} data-paper=${id} data-size=${size} data-width=${wide}>${o.secret && !box ? html`<${Gate} key=${id} o=${o} />` : html`${o.cover && html`<${Cover} o=${o} />`}<article class="nt-paper">
      <header class="nt-top">${o.icon && html`<span class="nt-ic"><${Icon} n=${o.icon} size=${30} /></span>`}${ro ? html`<h1>${nameOf(o)}</h1>` : html`<${Grow} inputRef=${title} class="nt-title" label="標題" placeholder="標題" value=${o.title || ''} onInput=${(v) => { if (was.current == null) was.current = (o.title || '').trim(); save({ title: v }, '改標題'); }} onBlur=${blur} onEnter=${() => { blur(); editor()?.focus(undefined, 'start'); }} />`}
        <p class="nt-meta"><button type="button" title="看這篇的資料" onClick=${() => openInfo(id)}>${ymd(toDate(o.updatedAt)) === today() ? fmtAgo(o.updatedAt) : fmtRelDay(ymd(toDate(o.updatedAt)))}改過${w?.n > 0 ? `・${w.n.toLocaleString()} 字` : ''}</button>${ro && html`<button type="button" class="nt-ro" onClick=${() => store.update(id, { locked: false }, { label: '解除保護', keepTime: true })}><${Icon} n="shield-check" />只能看，按一下就能改</button>`}${box && html`<span class="nt-ro"><${Icon} n="lock-open" />打開中</span>`}<${TagLine} o=${o} save=${save} /></p></header>
      <${TypeBar} o=${o} editor=${editor} open=${open} save=${save} />
      ${src && !ro ? html`<${Source} key=${'s' + id} o=${o} blocks=${blocks} onChange=${change} />` : html`<${BlockEditor} key=${id + (ro ? 'r' : '') + (box ? 'x' : '')} blocks=${blocks} onChange=${change} readOnly=${ro} noteId=${id} apiRef=${ed} toolbar="float" placeholder=${typeInfo(o).id === 'sticky' ? '寫在這裡' : '開始寫，按 / 插入表格、圖片、待辦…'} onExit=${() => { const t = title.current; if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }} />`}
      ${!o.secret && html`<${Links} key=${'l' + id} id=${id} />`}</article>${gap && html`<aside class="nt-side"><${Toc} list=${heads} at=${at || heads[0].id} go=${(h) => ed.current?.scrollTo(h)} /></aside>`}`}</div></${Page}>`;
}
