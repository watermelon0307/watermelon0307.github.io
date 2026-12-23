// 畫布上自己的物件：資料卡、影片、聲音、網頁、表格、程式碼、分鏡格、裝置框、架構圖示，還有「還沒放圖」的圖片格。
// 每一種都有兩份樣子：render 是畫面上能操作的，draw 是匯出圖片時畫的。
import { html, render, useState, useEffect, useRef } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Check, Progress, cx, whenText, openObject, pickFiles, loadCSS } from '../../core/ui.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf, iconOf, canShareWithAI } from '../../core/registry.mjs';
import { setTaskDone } from '../../core/agenda.mjs';
import { loadIcons, iconPaths } from '../../graph/pen.mjs';
import { embedOf } from '../../editor/blocks/sites.mjs';
import { DEVICES } from './make.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// ── 共用 ──
const show = (el, cls, vnode) => { const c = 'cv-body ' + cls; if (el.className !== c) el.className = c; render(vnode, el); return () => render(null, el); };
const clock = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
const tidy = (rows) => { const cols = Math.max(1, ...rows.map((r) => r.length)); return rows.map((r) => Array.from({ length: cols }, (_, i) => String(r[i] ?? ''))); };
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };

// 打字中的內容先留在這裡，結束編輯（點旁邊、Esc、切走）才存進文件，一次打字就是一步復原
function useDraft(value, editing, save) {
  const [v, set] = useState(value), now = useRef(); now.current = { v, value, save };
  useEffect(() => set(value), [value]);
  useEffect(() => { if (!editing) return undefined; return () => { const c = now.current; if (JSON.stringify(c.v) !== JSON.stringify(c.value)) c.save(c.v); }; }, [editing]);
  return [v, set];
}
const endKeys = (ctx) => (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); ctx.edit?.finish(); } };
function Words({ value, onInput, ctx, auto = true, ...p }) { const r = useRef(); useEffect(() => { if (auto) { r.current?.focus({ preventScroll: true }); r.current?.select(); } }, []); return html`<textarea ref=${r} value=${value} onInput=${(e) => onInput(e.target.value)} onKeyDown=${endKeys(ctx)} ...${p} />`; }
async function drawIcon(p, name, x, y, size, color) { await loadIcons(); const got = iconPaths(name); if (!got) return; p.save(); p.translate(x, y); p.scale(size / 24, size / 24); for (const d of got.list) p.path(d, { stroke: color, width: 1.75 }); p.restore(); }
const paper = (p, w, h, r = 12) => p.rect(0.5, 0.5, w - 1, h - 1, { radius: r, fill: 'surface', stroke: 'line', width: 1 });
export async function putPicture(session, id, files) { const f = (files || await pickFiles({ accept: 'image/*' })).filter((x) => x.type.startsWith('image/'))[0]; if (f) await session.setPicture(id, f); }

// ── 互動資料卡：畫布上這張和待辦、日曆、筆記裡的是同一份 ──
const done = (id) => { const tasks = store.all('task').filter((t) => t.projectId === id && !t.parentId && t.status !== 'cancelled'); return [tasks.filter((t) => t.status === 'done').length, tasks.length]; };
const cell = (v) => (Array.isArray(v) ? v.map(cell).join('、') : v && typeof v === 'object' ? v.name || v.title || v.start || '' : v === true ? '是' : v === false ? '否' : store.peek(v)?.title || String(v ?? ''));
function facts(o) { const c = store.get(o.collectionId); return (c?.fields || []).filter((f) => f.type !== 'title' && o.props?.[f.id] !== undefined && o.props[f.id] !== '' && o.props[f.id] !== null).slice(0, 3).map((f) => [f.name, cell(o.props[f.id])]).filter(([, v]) => v); }
/** 匯出的檔案、傳給另一台、交給芝芝的文字裡，資料卡叫什麼：上鎖的和私密的只寫是哪一種，名字和內容都不跟著出去 */
export const cardName = (o, ai = false) => (!o ? '' : o.secret ? '上鎖的內容' : kindInfo(o.kind).private || (ai && !canShareWithAI(o)) ? kindInfo(o.kind).name : titleOf(o));
export function lineOf(o) {
  if (o.secret) return '內容有上鎖';
  if (o.kind === 'task') return [whenText(o), store.peek(o.projectId)?.title, (o.checklist || []).length && `${o.checklist.filter((c) => c.completed).length}/${o.checklist.length}`].filter(Boolean).join('・');
  if (o.kind === 'event') return [whenText(o), o.location].filter(Boolean).join('・');
  if (o.kind === 'project') { const [a, b] = done(o.id); return b ? `完成 ${a}／${b}` : o.desc || '還沒有待辦'; }
  return kindInfo(o.kind).sub?.(o) || o.excerpt || whenText(o) || kindInfo(o.kind).name;
}
export const REF_SIZE = { task: [280, 76], event: [280, 76], project: [280, 104], note: [280, 132], record: [280, 132] };
function RefCard({ id, node }) {
  const o = store.get(id);
  if (!o || o.deletedAt) return html`<div class="cnv-ref is-gone"><${Icon} n="link-2-off" /><p>${!o && node.data.name ? `「${node.data.name}」不在這台裝置上` : '這份內容已經刪除了'}</p></div>`;
  const task = o.kind === 'task', ok = o.status === 'done', bits = o.kind === 'record' && !o.secret ? facts(o) : [], [a, b] = o.kind === 'project' ? done(id) : [0, 0], roomy = node.h > 100;
  return html`<div class=${cx('cnv-ref', ok && 'is-done')}>${task ? html`<${Check} on=${ok} label=${ok ? '改成還沒完成' : '完成'} onChange=${(on) => setTaskDone(id, on)} />` : html`<${Icon} n=${iconOf(o)} />`}<div><b>${titleOf(o)}</b>${bits.length ? bits.map(([k, v]) => html`<small key=${k}><i>${k}</i>${v}</small>`) : html`<small class=${roomy ? 'is-long' : ''}>${lineOf(o)}</small>`}${b > 0 && html`<${Progress} value=${a} max=${b} label="完成多少" />`}</div></div>`;
}
const ref = {
  label: '資料卡', w: 280, h: 96, minW: 150, minH: 52, rotate: false, title: (n) => { const o = store.peek(n.ref); return o ? titleOf(o) : '已經刪除的內容'; },
  render: (n, el) => show(el, 'cnv-card', html`<${RefCard} id=${n.ref} node=${n} />`),
  async draw(n, p, { w, h }) {
    const o = store.peek(n.ref); paper(p, w, h);
    if (!o) return p.text('這份內容已經刪除了', 16, h / 2, { size: 14, color: 'ink-3' });
    const ok = o.status === 'done';
    if (o.kind === 'task') { p.rect(18, 17, 20, 20, { radius: 6, fill: ok ? 'accent' : 'none', stroke: ok ? 'accent-line' : 'ink-3', width: 1.5 }); if (ok) p.path('M23.5 27l3 3l6-6', { stroke: 'accent-ink', width: 2 }); } else await drawIcon(p, iconOf(o), 17, 16, 22, 'ink-2');
    const used = p.textBox(cardName(o), { x: 50, y: 16, w: w - 64, h: h - 40 }, { size: 15, bold: true, color: ok ? 'ink-3' : 'ink', maxLines: h < 84 ? 1 : 2 });
    const bits = o.kind === 'record' && !o.secret && !kindInfo(o.kind).private ? facts(o).map(([k, v]) => `${k}　${v}`).join('\n') : kindInfo(o.kind).private ? '' : lineOf(o);
    p.textBox(bits, { x: 50, y: 16 + used + 3, w: w - 64, h: h - used - 28 }, { size: 13, color: 'ink-2', maxLines: Math.max(1, Math.floor((h - used - 28) / 18)) });
  }
};

// ── 影片：平常是一張封面，按播放才換成真的播放器，這樣才拖得動 ──
function Video({ n, selected }) {
  const url = useBlobUrl(n.data.blobId), poster = useBlobUrl(n.data.poster), [on, set] = useState(false), v = useRef();
  useEffect(() => { if (!selected && v.current?.paused) set(false); }, [selected]);
  if (n.data.blobId && !url) return html`<div class="cnv-media is-wait" />`;
  return html`<div class="cnv-media">${on ? html`<video ref=${v} src=${url} controls playsinline autoplay poster=${poster || undefined} />` : html`${poster ? html`<img src=${poster} alt="" draggable=${false} />` : html`<video src=${url} muted playsinline preload="metadata" />`}<button type="button" class="cnv-play" aria-label=${'播放' + (n.data.title || '影片')} onClick=${() => set(true)}><${Icon} n="play" fill size=${26} /></button>`}</div>`;
}
const video = {
  label: '影片', w: 400, h: 225, minW: 140, minH: 80, ratio: true, title: (n) => n.data.title || '影片',
  render: (n, el, { selected }) => show(el, 'cnv-clip', html`<${Video} n=${n} selected=${selected} />`)
};
function Sound({ n }) {
  const url = useBlobUrl(n.data.blobId), a = useRef(), [s, set] = useState({ on: false, t: 0, d: n.data.seconds || 0 }), put = (o) => set((v) => ({ ...v, ...o }));
  return html`<div class="cnv-sound"><button type="button" class="cnv-round" aria-label=${s.on ? '暫停' : '播放'} disabled=${!url} onClick=${() => (s.on ? a.current.pause() : a.current.play().catch(() => put({ bad: true })))}><${Icon} n=${s.on ? 'pause' : 'play'} fill size=${18} /></button><div><b>${n.data.title || '聲音'}</b>${s.bad ? html`<small>這個瀏覽器放不了這種格式</small>` : html`<span><input type="range" min="0" max=${s.d || 1} step="0.1" value=${s.t} aria-label="播放位置" onInput=${(e) => { a.current.currentTime = +e.target.value; }} /><small>${clock(s.t)}／${clock(s.d)}</small></span>`}</div>
    <audio ref=${a} src=${url} preload="metadata" onPlay=${() => put({ on: true })} onPause=${() => put({ on: false })} onTimeUpdate=${(e) => put({ t: e.target.currentTime })} onLoadedMetadata=${(e) => Number.isFinite(e.target.duration) && put({ d: e.target.duration })} onError=${() => url && put({ bad: true })} /></div>`;
}
const audio = {
  label: '聲音', w: 300, h: 76, minW: 200, minH: 68, rotate: false, title: (n) => n.data.title || '聲音', render: (n, el) => show(el, 'cnv-card', html`<${Sound} n=${n} />`),
  draw(n, p, { w, h }) { paper(p, w, h); p.circle(34, h / 2, 19, { fill: 'accent-soft', stroke: 'accent-line', width: 1 }); p.path(`M29 ${h / 2 - 8}l13 8l-13 8z`, { fill: 'accent-ink' }); p.text(n.data.title || '聲音', 66, h / 2 - (n.data.seconds ? 9 : 0), { size: 15, bold: true }); if (n.data.seconds) p.text(clock(n.data.seconds), 66, h / 2 + 12, { size: 12.5, color: 'ink-3', font: 'num' }); }
};

// ── 網頁：先是一張卡片，按了才真的連出去 ──
const mine = (url) => { try { return new URL(url).origin === location.origin; } catch { return true; } };
// 匯入的檔案裡可能藏著 javascript: 這種網址，只認 http(s)
const webOnly = (url) => (/^https?:\/\//i.test(url || '') ? url : '');
function Web({ n, selected }) {
  const [open, set] = useState(false), url = webOnly(n.data.url), { title } = n.data, em = embedOf(url), name = title || em?.name || hostOf(url) || url;
  return html`<div class=${cx('cnv-web', open && 'is-open', selected && 'is-sel')}><header><${Icon} n=${em?.video ? 'play' : 'globe'} /><b>${name}</b>${open && html`<${IconBtn} n="x" size="s" label="收起來" onClick=${() => set(false)} />`}<a href=${url || undefined} target="_blank" rel="noopener noreferrer" class="cnv-ext" aria-label="用新分頁打開"><${Icon} n="external-link" /></a></header>${open ? html`<iframe src=${em?.src || url} title=${name} loading="lazy" allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy=${em ? 'strict-origin-when-cross-origin' : 'no-referrer'} sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation" />` : html`<p>${n.data.note || hostOf(url)}</p>${!mine(url) && n.h > 96 && html`<${Btn} size="s" onClick=${() => set(true)}>${em?.video ? '在這裡播放' : '在這裡打開'}</${Btn}>`}`}</div>`;
}
const web = {
  label: '網頁', w: 320, h: 132, minW: 180, minH: 64, rotate: false, title: (n) => n.data.title || hostOf(n.data.url) || '網頁', render: (n, el, { selected }) => show(el, 'cnv-card', html`<${Web} n=${n} selected=${selected} />`),
  async draw(n, p, { w, h }) { paper(p, w, h); await drawIcon(p, 'globe', 16, 16, 20, 'ink-2'); p.textBox(n.data.title || embedOf(n.data.url)?.name || hostOf(n.data.url), { x: 46, y: 15, w: w - 60, h: 44 }, { size: 15, bold: true, maxLines: 2 }); p.textBox(n.data.url, { x: 16, y: Math.min(h - 26, 58), w: w - 32, h: 20 }, { size: 12.5, color: 'ink-3', maxLines: 1 }); }
};

// ── 表格 ──
function Table({ n, ctx }) {
  const saved = tidy(n.data.rows || [['']]), [rows, set] = useDraft(saved, ctx.editing, (v) => ctx.surface.update([n.id], { 'data.rows': v }, '編輯表格')), box = useRef(), at = useRef([0, 0]);
  const put = (y, x, v) => set(rows.map((r, i) => (i === y ? r.map((c, k) => (k === x ? v : c)) : r)));
  const move = (y, x) => { at.current = [y, x]; setTimeout(() => box.current?.querySelector(`[data-c="${y}-${x}"]`)?.focus(), 0); };
  const key = (y, x) => (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); ctx.edit?.finish(); } else if (e.key === 'Tab') { e.preventDefault(); const k = y * rows[0].length + x + (e.shiftKey ? -1 : 1), last = rows.length * rows[0].length; if (k >= last) set([...rows, rows[0].map(() => '')]); if (k >= 0) move(Math.floor(k / rows[0].length), k % rows[0].length); } else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (y + 1 >= rows.length) set([...rows, rows[0].map(() => '')]); move(y + 1, x); } };
  useEffect(() => { if (ctx.editing) move(0, 0); }, [ctx.editing]);
  // 打的字變多就長高，不會有字被切掉
  useEffect(() => { const el = box.current; if (!el || ctx.editing) return; const need = el.scrollHeight; if (need > n.h + 1) ctx.surface.apply([{ op: 'set', kind: 'node', id: n.id, value: { h: need } }]); }, [n.data.rows, ctx.editing, n.w]);
  const cls = (y, x) => cx(n.data.header && y === 0 && 'is-head', n.data.side && x === 0 && 'is-side');
  return html`<div class="cnv-tb" ref=${box}><table><tbody>${rows.map((r, y) => html`<tr key=${y}>${r.map((c, x) => html`<td key=${x} class=${cls(y, x)}>${ctx.editing ? html`<textarea rows="1" data-c=${y + '-' + x} value=${c} aria-label=${`第 ${y + 1} 列第 ${x + 1} 欄`} onInput=${(e) => put(y, x, e.target.value)} onKeyDown=${key(y, x)} />` : c}</td>`)}</tr>`)}</tbody></table></div>`;
}
const table = {
  label: '表格', w: 480, h: 180, minW: 120, minH: 60, editable: true, rotate: false, title: (n) => '表格：' + ((n.data.rows || [])[0] || []).filter(Boolean).join('、'),
  render: (n, el, ctx) => show(el, 'cnv-card', html`<${Table} n=${n} ctx=${ctx} />`),
  draw(n, p, { w, h }) {
    const rows = tidy(n.data.rows || [['']]), cw = w / rows[0].length, need = rows.map((r) => Math.max(...r.map((c) => p.measure(c.split('\n').sort((a, b) => b.length - a.length)[0] || '', { size: 14 }) / Math.max(1, cw - 24)))), lines = need.map((v, i) => Math.max(1, Math.ceil(v), ...rows[i].map((c) => c.split('\n').length))), unit = h / lines.reduce((a, b) => a + b, 0);
    paper(p, w, h, 10); let y = 0;
    rows.forEach((r, i) => { const rh = lines[i] * unit; if (n.data.header && i === 0) p.rect(1, 1, w - 2, rh - 1, { radius: [9, 9, 0, 0], fill: 'surface-2' }); if (i) p.line(0, y, w, y, { stroke: 'line-2', width: 1 }); r.forEach((c, x) => { if (x && !i) p.line(cw * x, 0, cw * x, h, { stroke: 'line-2', width: 1 }); p.textBox(c, { x: cw * x + 12, y: y + 2, w: cw - 24, h: rh - 4 }, { size: 14, valign: 'middle', bold: (n.data.header && i === 0) || (n.data.side && x === 0) }); }); y += rh; });
  }
};

// ── 程式碼 ──
function Code({ n, ctx }) {
  const [v, set] = useDraft(n.data.code || '', ctx.editing, (code) => ctx.surface.update([n.id], { 'data.code': code }, '編輯程式碼'));
  const key = (e) => { if (e.key === 'Tab' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); const t = e.target, a = t.selectionStart; t.setRangeText('  ', a, t.selectionEnd, 'end'); set(t.value); } else endKeys(ctx)(e); };
  return html`<div class="cnv-code"><header>${n.data.lang || '程式碼'}</header>${ctx.editing ? html`<${Words} value=${v} onInput=${set} ctx=${ctx} spellcheck=${false} autocapitalize="off" autocomplete="off" aria-label="程式碼" onKeyDown=${key} />` : html`<pre>${v || html`<i>點兩下貼上程式碼</i>`}</pre>`}</div>`;
}
const code = {
  label: '程式碼', w: 420, h: 240, minW: 160, minH: 80, editable: true, rotate: false, title: (n) => '程式碼' + (n.data.lang ? '：' + n.data.lang : ''), render: (n, el, ctx) => show(el, 'cnv-card', html`<${Code} n=${n} ctx=${ctx} />`),
  draw(n, p, { w, h }) { paper(p, w, h); p.text(n.data.lang || '程式碼', 16, 18, { size: 12.5, color: 'ink-3' }); p.line(0, 36, w, 36, { stroke: 'line-2', width: 1 }); p.textBox(n.data.code || '', { x: 16, y: 46, w: w - 32, h: h - 54 }, { size: 13, font: 'mono', lineHeight: 1.5, maxLines: Math.floor((h - 54) / 19.5) }); }
};

// ── 分鏡格：上面是畫面（放圖或直接用筆畫），下面是台詞和秒數；編號照位置自動排 ──
const stage = (n) => Math.round(n.w * 9 / 16);
function Shot({ n, ctx, session }) {
  const url = useBlobUrl(n.data.blobId), no = session.shots.value.get(n.id), [d, set] = useDraft({ text: n.data.text || '', seconds: n.data.seconds ?? 3 }, ctx.editing, (v) => ctx.surface.update([n.id], { 'data.text': v.text, 'data.seconds': Math.max(0, +v.seconds || 0) }, '編輯分鏡'));
  return html`<div class="cnv-shot"><div class="cnv-shot-p" style=${{ height: stage(n) + 'px' }}>${url ? html`<img src=${url} alt="" draggable=${false} />` : ctx.selected && !session.readOnly && html`<${Btn} size="s" icon="image" onClick=${() => putPicture(session, n.id)}>放圖片</${Btn}>`}<span class="cnv-no">${no}</span></div><div class="cnv-shot-t">${ctx.editing ? html`<${Words} value=${d.text} onInput=${(text) => set({ ...d, text })} ctx=${ctx} placeholder="台詞或發生什麼事" aria-label="台詞" /><label><input type="number" min="0" step="0.5" inputmode="decimal" value=${d.seconds} aria-label="秒數" onInput=${(e) => set({ ...d, seconds: e.target.value })} onKeyDown=${endKeys(ctx)} />秒</label>` : html`<p class=${d.text ? '' : 'is-empty'}>${d.text || '點兩下寫台詞'}</p><small>${d.seconds} 秒</small>`}</div></div>`;
}
const shot = (session) => ({
  label: '分鏡格', w: 280, h: 234, minW: 150, minH: 130, editable: true, rotate: false, obstacle: true, container: true, accept: (_, child) => ['ink', 'path', 'text'].includes(child.type), title: (n) => `分鏡 ${session.shots.peek().get(n.id) || ''} ${n.data.text || ''}`.trim(),
  render: (n, el, ctx) => show(el, 'cnv-card cnv-clip', html`<${Shot} n=${n} ctx=${ctx} session=${session} />`),
  async draw(n, p, { w, h, load }) {
    const ph = stage(n), pic = n.data.blobId && await session.blob(n.data.blobId); paper(p, w, h, 10);
    if (pic) { const img = await load(pic), k = Math.max(w / img.w, ph / img.h), cw = w / k / img.w, ch = ph / k / img.h; p.image(img, 1, 1, w - 2, ph - 1, { crop: { x: (1 - cw) / 2, y: (1 - ch) / 2, w: cw, h: ch }, radius: [9, 9, 0, 0] }); } else p.rect(1, 1, w - 2, ph - 1, { radius: [9, 9, 0, 0], fill: 'surface-2' });
    p.rect(10, 10, 28, 24, { radius: 8, fill: 'surface', stroke: 'line', width: 1 }); p.text(String(session.shots.peek().get(n.id) || ''), 24, 22, { size: 13, bold: true, align: 'center', font: 'num' });
    p.textBox(n.data.text || '', { x: 14, y: ph + 12, w: w - 74, h: h - ph - 18 }, { size: 14, maxLines: Math.max(1, Math.floor((h - ph - 18) / 19.6)) }); p.text(`${n.data.seconds ?? 3} 秒`, w - 14, ph + 22, { size: 12.5, color: 'ink-3', align: 'right', font: 'num' });
  }
});

// ── 裝置框：裡面可以放東西，搬動時一起走 ──
const device = {
  label: '裝置框', container: true, obstacle: false, rotate: false, ratio: true, connect: true, minW: 80, minH: 80, size: (n) => { const d = DEVICES[n.data.device] || DEVICES.phone; return { w: d.w, h: d.h }; }, title: (n) => DEVICES[n.data.device]?.label || '裝置框',
  render(n, el) {
    const d = DEVICES[n.data.device] || DEVICES.phone, k = n.w / d.w, [t, r, b, l] = d.pad.map((v) => v * k), bar = n.data.device === 'browser';
    return show(el, 'cnv-dev is-' + n.data.device, html`<div class="cnv-dev-b" style=${{ borderRadius: d.r * k + 'px' }}>${bar && html`<div class="cnv-dev-u" style=${{ height: t + 'px', fontSize: 13 * k + 'px' }}><i /><i /><i /><span>${n.data.url || ''}</span></div>`}<div class="cnv-dev-s" style=${{ inset: `${t}px ${r}px ${b}px ${l}px`, borderRadius: d.r2 * k + 'px' }} />${n.data.device === 'phone' && html`<em style=${{ top: 24 * k + 'px', width: 84 * k + 'px', height: 22 * k + 'px' }} />`}</div>`);
  },
  draw(n, p, { w, h }) { const d = DEVICES[n.data.device] || DEVICES.phone, k = w / d.w, [t, r, b, l] = d.pad.map((v) => v * k); p.rect(1, 1, w - 2, h - 2, { radius: d.r * k, fill: 'surface-2', stroke: 'ink-3', width: 2 }); p.rect(l, t, w - l - r, h - t - b, { radius: d.r2 * k, fill: 'surface', stroke: 'line', width: 1 }); if (n.data.device === 'phone') p.rect(w / 2 - 42 * k, 24 * k, 84 * k, 22 * k, { radius: 11 * k, fill: 'ink' }); if (n.data.device === 'browser') { for (const i of [0, 1, 2]) p.circle((20 + i * 18) * k, t / 2, 5 * k, { fill: 'line' }); p.rect(90 * k, t / 2 - 12 * k, w - 180 * k, 24 * k, { radius: 12 * k, fill: 'surface' }); p.text(n.data.url || '', w / 2, t / 2, { size: 13 * k, align: 'center', color: 'ink-3' }); } }
};

// ── 架構圖示：一格圖示＋下面的名字 ──
function Mark({ n, ctx }) {
  const [v, set] = useDraft(n.data.text || '', ctx.editing, (text) => ctx.surface.update([n.id], { 'data.text': text }, '改名字')), t = n.style.color || 'sea';
  return html`<div class="cnv-mark" style=${{ '--c': `var(--${t}-ink)`, '--b': `var(--${t}-soft)`, '--l': `var(--${t})` }}><span><${Icon} n=${n.data.icon || 'box'} size=${28} /></span>${ctx.editing ? html`<${Words} rows="2" value=${v} onInput=${set} ctx=${ctx} aria-label="名字" />` : html`<p>${v || '點兩下取名'}</p>`}</div>`;
}
const icon = {
  label: '圖示', w: 104, h: 96, minW: 72, minH: 84, editable: true, rotate: false, resize: 'x', title: (n) => n.data.text || '圖示', render: (n, el, ctx) => show(el, 'cnv-icon', html`<${Mark} n=${n} ctx=${ctx} />`),
  async draw(n, p, { w }) { const t = n.style.color || 'sea', x = w / 2 - 28; p.rect(x, 0.75, 56, 55, { radius: 14, fill: t + '-soft', stroke: t, width: 1.5 }); await drawIcon(p, n.data.icon || 'box', x + 14, 14, 28, t + '-ink'); p.textBox(n.data.text || '', { x: 0, y: 62, w, h: 34 }, { size: 14, align: 'center', maxLines: 2 }); }
};

// ── 圖片：有圖的交給引擎，還沒放圖的顯示一個可以點的空格 ──
const image = (session) => ({
  render(n, el, ctx) {
    if (n.data.blobId || n.data.src) { if (el.dataset.empty) { render(null, el); el.textContent = ''; delete el.dataset.empty; } return false; }
    el.dataset.empty = '1';
    return show(el, 'cnv-slot', html`<div>${ctx.selected && !session.readOnly ? html`<${Btn} size="s" icon="image" onClick=${() => putPicture(session, n.id)}>放圖片</${Btn}>` : html`<${Icon} n="image" size=${24} />${n.h > 90 && n.w > 90 && html`<small>${n.data.alt || ''}</small>`}`}</div>`);
  },
  async draw(n, p, { w, h }) { if (n.data.blobId || n.data.src) return false; p.rect(0.5, 0.5, w - 1, h - 1, { radius: 8, fill: 'surface-2', stroke: 'line', width: 1 }); await drawIcon(p, 'image', w / 2 - 12, h / 2 - (n.data.alt ? 20 : 12), 24, 'ink-3'); if (n.data.alt) p.text(n.data.alt, w / 2, h / 2 + 18, { size: 13, color: 'ink-3', align: 'center' }); return true; }
});

export const nodeTypes = (session) => ({ ref, video: { ...video, draw: (n, p, ctx) => drawVideo(session, n, p, ctx) }, audio, web, table, code, shot: shot(session), device, icon, image: image(session) });
async function drawVideo(session, n, p, { w, h, load }) { const got = n.data.poster && await session.blob(n.data.poster); if (got) p.image(await load(got), 0, 0, w, h, { radius: 10 }); else p.rect(0, 0, w, h, { radius: 10, fill: 'pop' }); p.circle(w / 2, h / 2, 26, { fill: 'surface', opacity: 0.92 }); p.path(`M${w / 2 - 7} ${h / 2 - 11}l18 11l-18 11z`, { fill: 'ink' }); }

/** 點兩下一個不能打字的東西要做什麼 */
export function openNode(session, n) {
  if (n.type === 'ref') { const o = store.peek(n.ref); if (o && !o.deletedAt) openObject(o, matchMedia('(min-width: 1000px)').matches ? 'split' : undefined); return; }
  if (n.type === 'image' && !n.data.blobId && !n.data.src) { putPicture(session, n.id); return; }
  if (n.type === 'image') { session.surface.crop(n.id); return; }
  if (n.type === 'web') window.open(n.data.url, '_blank', 'noopener');
}
