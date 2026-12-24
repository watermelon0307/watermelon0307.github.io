// 筆記右邊那一格：大綱、連結、資料、芝芝。寬的時候並排，窄的時候從旁邊（手機從底下）打開。
import { html, useEffect, useMemo, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { usePane } from '../../../core/router.mjs';
import { Icon, IconBtn, Btn, Seg, Row, Select, TagField, ColorDots, Relations, Empty, Guard, menu, toast, prompt, sheet, useAsync, cx } from '../../../core/ui.mjs';
import { outlineOf, statsOf } from '../../../editor/index.mjs';
import { fmtDate, fmtAgo, dateOf, timeOf } from '../../../core/time.mjs';
import { nameOf, typeOf, folderPath, homeOf, isUnwritten, iconOfNote, plain, isSealed, eachBlock } from '../data.mjs';
import { backlinksOf, outlinksOf, mentionsOf, linkMention, graphOf } from '../links.mjs';
import { askMove, askType } from '../acts.mjs';
import { planOf } from '../todo.mjs';
import { useSettled } from '../list/scope.mjs';
import { versionsOf } from '../../../core/versions.mjs';
import { Remarks } from './remarks.mjs';

// ---------- 大綱 ----------
function Outline({ note, api, save, onGo }) {
  const list = outlineOf(note.review?.blocks || note.blocks || []).filter((h) => h.text), top = Math.min(6, ...list.map((h) => h.level));
  const said = html`<${Remarks} note=${note} save=${save} api=${api} onGo=${onGo} />`, any = note.comments?.some((c) => c?.text);
  if (!list.length) return any ? said : html`<${Empty} small icon="list-tree" title="還沒有標題" text="用標題分段，這裡就會列出來，點了直接跳過去。" />`;
  return html`<nav class="nt-outline" aria-label="大綱">${list.map((h) => html`<button type="button" key=${h.id} style=${{ '--d': h.level - top }} onClick=${() => { onGo(); api.current?.scrollTo(h.id); }}>${plain(h.text)}</button>`)}</nav>${said}`;
}

// ---------- 連結 ----------
const Part = ({ title, n, children, end }) => html`<section class="nt-part"><header><h3>${title}</h3>${n ? html`<small>${n}</small>` : null}<span class="sp" />${end}</header>${children}</section>`;
function LinkRow({ note, name, text, at, end }) {
  const pane = usePane(), go = async () => { if (note) return pane.go(`#/notes/${note.id}${at ? '?b=' + at : ''}`); const { createNote } = await import('../data.mjs'); pane.go('#/notes/' + (await createNote({ title: name })).id); };
  return html`<div class="nt-link-i"><button type="button" onClick=${go}><b>${note && !isUnwritten(note) ? html`<${Icon} n=${iconOfNote(note)} />` : html`<${Icon} n="file-dashed" />`}<span>${note ? nameOf(note) : name}</span></b>${text && html`<p>${text}</p>`}</button>${end}</div>`;
}
function Links({ note }) {
  const id = note.id, sig = useSettled(note.updatedAt, 400), pane = usePane(), all = store.all('note'), title = useSettled(note.title, 500);
  const back = useMemo(() => backlinksOf(id), [all, title]), out = useMemo(() => outlinksOf(id), [sig, all.length]), mentions = useMemo(() => mentionsOf(id), [all, title]);
  const near = useMemo(() => { const ids = new Set([id, ...back.map((b) => b.note.id), ...out.map((o) => o.note?.id)]); return graphOf([...ids].map((x) => store.peek(x)).filter((n) => n && !n.deletedAt), {}); }, [back, out]);
  const others = store.linksOf(id).some((l) => store.peek(l.id)?.kind !== 'note'), none = !back.length && !out.length && !mentions.length;
  return html`${near.nodes.length > 1 && html`<div class="nt-near"><${Near} data=${near} id=${id} /></div>`}
    ${none && html`<${Empty} small icon="link" title="還沒有連到其他筆記" text="在內文打 [[ 就能連到別則。" />`}
    ${back.length > 0 && html`<${Part} title="連到這裡的" n=${back.length}>${back.slice(0, 40).map((b) => html`<${LinkRow} key=${b.note.id} note=${b.note} at=${b.hits[0].at} text=${b.hits[0].text} />`)}</${Part}>`}
    ${mentions.length > 0 && html`<${Part} title="提到但還沒連的" n=${mentions.length} end=${mentions.length > 1 && html`<button type="button" class="nt-link" onClick=${() => { store.tx(`連起 ${mentions.length} 則`, () => mentions.forEach((m) => linkMention(m.note.id, m.at, note.title))); toast('都連起來了', { undo: true }); }}>全部連起來</button>`}>${mentions.map((m) => html`<${LinkRow} key=${m.note.id} note=${m.note} at=${m.at} text=${m.text} end=${html`<${Btn} size="s" onClick=${() => { linkMention(m.note.id, m.at, note.title); toast('連起來了', { undo: true }); }}>連起來</${Btn}>`} />`)}</${Part}>`}
    ${out.length > 0 && html`<${Part} title="這裡連出去的" n=${out.length}>${out.map((o) => html`<${LinkRow} key=${o.note?.id || o.name} note=${o.note} name=${o.name} text=${o.note ? '' : '還沒寫'} />`)}</${Part}>`}
    <div class="nt-part"><${Relations} id=${id} title=${others ? '待辦、日程與其他' : '關聯'} /></div>
    <div class="nt-part nt-make"><${Btn} size="s" icon="circle-check" onClick=${() => import('../ai/plan.mjs').then((m) => m.openPlan(id))}>${planOf(note) ? '改待辦的安排' : '變成待辦'}</${Btn}><${Btn} size="s" icon="calendar-plus" onClick=${async (e) => { const el = e.currentTarget; try { (await import('../../calendar/open.mjs')).openCreate({ title: nameOf(note), links: [id] }, el); } catch { pane.go('#/calendar'); } }}>排進日程</${Btn}></div>`;
}
function Near({ data, id }) {
  const [m] = useAsync(() => import('../../../graph/view.mjs'), []), pane = usePane();
  return m && html`<${Guard}><${m.GraphView} nodes=${data.nodes} edges=${data.edges} options=${{ colorBy: 'auto', layout: 'force', focus: id, depth: 1, embed: true, tools: false }} onOpen=${(x) => x.kind === 'note' && pane.go('#/notes/' + x.id)} label="附近的筆記" /></${Guard}>`;
}

// ---------- 資料：屬性、自訂欄位、統計、版本 ----------
const KINDS = [['text', '文字', 'type'], ['number', '數字', 'hash'], ['date', '日期', 'calendar'], ['check', '勾選', 'square-check'], ['url', '網址', 'link']];
const KIND = new Map(KINDS.map(([id, name, icon]) => [id, { name, icon }]));
function Custom({ note, save }) {
  const props = note.customProperties || {}, set = (k, v) => save({ customProperties: { ...props, [k]: v } }, { label: `修改「${k}」`, merge: 'prop' + k + note.id });
  const add = (e) => menu(e.currentTarget, KINDS.map(([type, name, icon]) => ({ label: name, icon, run: async () => { const k = await prompt({ title: '欄位名稱', placeholder: '例如：作者、進度', ok: '新增', validate: (v) => (!v.trim() ? '取個名字' : props[v.trim()] !== undefined ? '已經有這個欄位了' : '') }); if (k?.trim()) set(k.trim(), type === 'check' ? false : type === 'number' ? 0 : ''); } })), { title: '新增欄位' });
  const drop = (k) => { const { [k]: _, ...rest } = props; save({ customProperties: rest }, { label: `拿掉「${k}」` }); toast(`拿掉「${k}」了`, { undo: true }); };
  // 日期存成 YYYY-MM-DD，型別從值看得出來，匯出成 Markdown 的開頭也讀得懂
  const kindOf = (v) => (typeof v === 'boolean' ? 'check' : typeof v === 'number' ? 'number' : /^\d{4}-\d{2}-\d{2}$/.test(v) ? 'date' : /^https?:\/\//.test(v) ? 'url' : 'text');
  return html`${Object.entries(props).map(([k, v]) => html`<div class="nt-prop" key=${k}><button type="button" title="改名或拿掉" onClick=${(e) => menu(e.currentTarget, [{ label: '改名', icon: 'pencil', run: async () => { const t = await prompt({ title: '欄位名稱', value: k }); if (t?.trim() && t.trim() !== k) save({ customProperties: Object.fromEntries(Object.entries(props).map(([a, b]) => [a === k ? t.trim() : a, b])) }, { label: '改欄位名稱' }); } }, { label: '拿掉這個欄位', icon: 'trash-2', danger: true, run: () => drop(k) }])}><${Icon} n=${KIND.get(kindOf(v)).icon} />${k}</button>
    ${typeof v === 'boolean' ? html`<input type="checkbox" checked=${v} aria-label=${k} onChange=${(e) => set(k, e.target.checked)} />` : html`<input type=${kindOf(v) === 'number' ? 'number' : kindOf(v) === 'date' ? 'date' : 'text'} value=${Array.isArray(v) ? v.join('、') : v} placeholder="還沒填" aria-label=${k} onInput=${(e) => set(k, kindOf(v) === 'number' ? Number(e.target.value) || 0 : e.target.value)} />`}</div>`)}
    <button type="button" class="nt-link" onClick=${add}><${Icon} n="plus" />新增欄位</button>`;
}
function Info({ note, save }) {
  const id = note.id, s = useMemo(() => statsOf(note.blocks || []), [note.blocks]), files = useMemo(() => { let n = 0; eachBlock(note.blocks, (b) => { if (b.blobId) n++; n += (b.items || []).filter((x) => x.blobId).length; }); return n; }, [note.blocks]), saved = store.has(id), [versions] = useAsync(() => (saved && !isSealed(note) ? versionsOf(id) : []), [id]);
  const line = (label, node) => html`<div class="nt-prop"><span>${label}</span>${node}</div>`;
  return html`<${Part} title="屬性">
      ${line('位置', html`<button type="button" onClick=${(e) => saved && askMove(e.currentTarget, [id])}>${folderPath(homeOf(note))}</button>`)}
      ${line('類型', html`<button type="button" onClick=${(e) => askType(e.currentTarget, [id])}>${typeOf(note.type).full}</button>`)}
      ${line('狀態', html`<${Select} size="s" label="狀態" value=${note.status || 'draft'} onChange=${(status) => save({ status }, { label: '改狀態' })} options=${[{ v: 'draft', label: '草稿' }, { v: 'doing', label: '整理中' }, { v: 'done', label: '完成' }]} />`)}
      <div class="nt-prop is-col"><span>標籤</span><${TagField} value=${note.tags || []} onChange=${(tags) => save({ tags }, { label: '修改標籤', merge: 'tag' + id })} /></div>
      <div class="nt-prop is-col"><span>顏色</span><${ColorDots} custom=${false} value=${note.color} onChange=${(c) => save({ color: c === note.color ? null : c }, { label: '筆記顏色' })} /></div>
      <${Custom} note=${note} save=${save} /></${Part}>
    <${Part} title="統計"><dl class="nt-stats"><div><dt>字數</dt><dd>${s.words.toLocaleString()}</dd></div><div><dt>閱讀時間</dt><dd>${s.words ? `${Math.max(1, s.minutes)} 分` : '—'}</dd></div><div><dt>段落</dt><dd>${s.blocks}</dd></div><div><dt>附件</dt><dd>${files}</dd></div>${s.tasks ? html`<div><dt>待辦</dt><dd>${s.done}/${s.tasks}</dd></div>` : null}</dl>
      ${note.createdAt && html`<p class="cz-dim">${fmtDate(dateOf(note.createdAt), { year: true })} ${timeOf(note.createdAt)} 建立，${fmtAgo(note.updatedAt)}修改</p>`}</${Part}>
    ${note.sources?.length > 0 && html`<${Part} title="合併自" n=${note.sources.length}>${note.sources.map((x) => { const o = store.peek(x.id); return html`<${Row} key=${x.id} icon="file-text" title=${x.title} meta=${o?.deletedAt ? '在垃圾桶' : fmtDate(dateOf(x.createdAt))} />`; })}</${Part}>`}
    ${/^https?:\/\//.test(note.sourceUrl || '') && html`<${Part} title="來源"><a class="nt-src-a" href=${note.sourceUrl} target="_blank" rel="noopener noreferrer"><${Icon} n="external-link" /><span>${note.sourceUrl}</span></a></${Part}>`}
    ${versions?.length > 0 && html`<${Part} title="版本" n=${versions.length} end=${html`<button type="button" class="nt-link" onClick=${() => openVersions(id)}>看全部</button>`}>${versions.slice(0, 3).map((v) => html`<${Row} key=${v.key} icon="history" title=${v.label || v.reason} meta=${fmtAgo(v.at)} onClick=${() => openVersions(id)} />`)}</${Part}>`}`;
}
const openVersions = (id) => import('../../history/index.mjs').then((m) => m.openHistory(id), () => toast('版本紀錄沒有載入成功，檢查一下網路再試一次。', { tone: 'warn' }));

// ---------- 外框 ----------
function Panel({ note: given, save, api, ai, onClose, onGo, live }) {
  const kept = live ? store.get(given.id) : null, note = kept && !kept.sealed ? kept : given, saved = store.has(note.id), Ai = ai.default, tabs = [{ v: 'outline', label: '大綱' }, saved && !note.sealed && { v: 'links', label: '連結' }, { v: 'info', label: '資料' }, Ai && saved && !note.sealed && { v: 'ai', label: '芝芝' }].filter(Boolean);
  const want = settings.get('notes.aside.tab', 'outline'), tab = tabs.some((t) => t.v === want) ? want : 'outline';
  return html`<div class="nt-as-h"><${Seg} size="s" block value=${tab} onChange=${(v) => settings.set('notes.aside.tab', v)} options=${tabs} /><${IconBtn} n="x" size="s" label="關閉" onClick=${onClose} /></div>
    <div class=${cx('nt-as-b', tab === 'ai' && 'is-ai')}><${Guard} key=${tab}>${tab === 'outline' ? html`<${Outline} note=${note} api=${api} save=${save} onGo=${onGo} />` : tab === 'links' ? html`<${Links} note=${note} />` : tab === 'ai' ? html`<${Ai} id=${note.id} api=${api.current} close=${onClose} />` : html`<${Info} note=${note} save=${save} />`}</${Guard}></div>`;
}
export function Aside({ note, save, api, dock, ai, onClose }) {
  const pane = usePane(), phone = pane.size === 'narrow';
  // 手機沒有旁邊可以放，改成從底下升起的面板
  useEffect(() => {
    if (!phone) return;
    const s = sheet(({ close }) => html`<div class="nt-aside is-sheet"><${Panel} live note=${note} save=${save} api=${api} ai=${ai} onClose=${close} onGo=${close} /></div>`, { bare: true, size: 'l', title: '筆記資料' });
    s.done.then(onClose);
    return () => s.close();
  }, [phone]);
  if (phone) return null;
  // 放不下的時候蓋在上面：點旁邊或按 Esc 就收起來
  return html`${!dock && html`<div class="nt-scrim" onClick=${onClose} />`}<aside key="aside" class=${cx('nt-aside', dock ? 'is-dock' : 'is-lay')} aria-label="筆記資料" onKeyDown=${(e) => { if (!dock && e.key === 'Escape' && !e.defaultPrevented) onClose(); }}><${Panel} note=${note} save=${save} api=${api} ai=${ai} onClose=${onClose} onGo=${() => {}} /></aside>`;
}
