// 一篇剪藏的「更多」：畫線清單、變成筆記、改資訊、檢查原文、存圖片、匯出、變更提醒。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { nowISO, fmtAgo, isDate } from '../../core/time.mjs';
import { Btn, Icon, IconBtn, Input, Field, DateField, TagField, Note, Spinner, Empty, sheet, toast, download, copyText, menu, cx } from '../../core/ui.mjs';
import { textOf, hasText, refreshClip, dayText, lookClip } from './data.mjs';
import { checkOne, STATES, isBroken } from './check.mjs';
import { archiveLinks, searchLinks, cleanUrl, hostOf, textLink } from './url.mjs';

const safeName = (s) => String(s || '剪藏').replace(/[\\/:*?"<>|\n]+/g, ' ').trim().slice(0, 60) || '剪藏';
const esc = (s) => String(s).replace(/([\\`*_[\]=~$])/g, '\\$1');
/** 出處那一行：標題、作者、日期、網址 */
const source = (c) => `${[c.byline, c.site, dayText(c.published)].filter(Boolean).map(esc).join('・')}${c.url ? `　[看原文](${c.url})` : ''}`;

// ---------- 變成筆記 ----------
async function makeNote(clip, markdown, label) { const { createNote } = await import('../notes/data.mjs'); const n = await createNote({ title: clip.title, markdown, type: 'reading', tags: clip.tags, links: [{ to: clip.id, rel: '來源' }] }, { label }); toast('筆記做好了', { undo: true, icon: 'notebook-text' }); go('#/notes/' + n.id); return n; }
/** 畫線 → 引文加上自己的想法，每一句都連回原來的位置 */
export function marksMarkdown(clip) {
  const list = (clip.marks || []).slice().sort((a, b) => a.from - b.from); return [source(clip), ...list.map((m) => `> ${esc(m.text).replace(/\n+/g, '\n> ')} [↗](#/clipper/${clip.id}?mark=${m.id})${m.note ? `\n\n${esc(m.note)}` : ''}`)].join('\n\n');
}
export const marksToNote = (clip) => makeNote(clip, marksMarkdown(clip), '把畫線整理成筆記');
export async function toNote(clip) { const { createNote, paragraph } = await import('../notes/data.mjs'), { newBlockId } = await import('../../fmt/blocks.mjs'), copy = (l) => l.map((b) => ({ ...b, id: newBlockId(), ...(b.children ? { children: copy(b.children) } : null) })); const n = await createNote({ title: clip.title, blocks: [paragraph(source(clip)), ...copy(clip.blocks)], type: 'reading', tags: clip.tags, links: [{ to: clip.id, rel: '來源' }] }, { label: '整篇變成筆記' }); toast('筆記做好了', { undo: true, icon: 'notebook-text' }); go('#/notes/' + n.id); return n; }
export async function toSource(clip) { const { pickRoom } = await import('../research/pick.mjs'); await pickRoom(clip); }

// ---------- 畫線清單 ----------
export function openMarks(clip, { jump, open }) {
  return sheet(({ close }) => html`<${Marks} id=${clip.id} jump=${(mid) => { close(); setTimeout(() => jump(mid), 200); }} open=${open} />`, { title: '畫線', side: true });
}
function Marks({ id, jump, open }) {
  const c = lookClip(id), list = (c?.marks || []).slice().sort((a, b) => a.from - b.from); if (!list.length) return html`<${Empty} small icon="highlighter" title="這一篇沒有畫線了" />`;
  return html`<div class="cw-marks"><div class="mk-list">${list.map((m) => html`<button type="button" key=${m.id} class=${cx('mk-it', 't-' + m.color, m.type === 'underline' && 'is-u')} onClick=${() => jump(m.id)}><i /><span><b>${m.text}</b>${m.note && html`<p>${m.note}</p>`}</span></button>`)}</div><footer><${Btn} icon="notebook-text" onClick=${() => marksToNote(c)}>整理成筆記</${Btn}><${Btn} icon="copy" kind="plain" onClick=${async () => { await copyText(list.map((m) => `「${m.text}」${m.note ? '\n' + m.note : ''}`).join('\n\n') + `\n\n——${c.title}${c.url ? '\n' + c.url : ''}`); toast('複製好了', { icon: 'check' }); }}>全部複製</${Btn}></footer></div>`;
}

// ---------- 標題、作者、標籤 ----------
export function editInfo(clip) { return sheet(({ close }) => html`<${Info} clip=${clip} close=${close} />`, { title: '這份剪藏的資訊', size: 's' }); }
function Info({ clip, close }) {
  const [d, set] = useState({ title: clip.title, byline: clip.byline, site: clip.site, published: clip.published, url: clip.url, tags: clip.tags || [] }), put = (k) => (v) => set((o) => ({ ...o, [k]: v })), bad = d.url && !cleanUrl(d.url);
  const save = () => { if (bad) return; store.update(clip.id, { ...d, title: d.title.trim() || clip.title, url: d.url ? cleanUrl(d.url) : '', published: isDate(d.published) ? d.published : '' }, { label: '改剪藏的資訊' }); close(); };
  return html`<div class="cz-form"><${Field} label="標題"><${Input} value=${d.title} onInput=${put('title')} onEnter=${save} /></${Field}><${Field} label="作者"><${Input} value=${d.byline} onInput=${put('byline')} placeholder="好幾位用頓號隔開" /></${Field}><${Field} label="網站"><${Input} value=${d.site} onInput=${put('site')} /></${Field}><${Field} label="發表日期"><${DateField} value=${d.published || null} onChange=${(v) => put('published')(v || '')} /></${Field}><${Field} label="網址" error=${bad && '這個網址看起來不完整'}><${Input} value=${d.url} onInput=${put('url')} inputmode="url" /></${Field}><${Field} label="標籤"><${TagField} value=${d.tags} onChange=${put('tags')} /></${Field}><${Btn} kind="primary" block onClick=${save}>儲存</${Btn}></div>`;
}

// ---------- 原文還在不在、有沒有改過 ----------
export function openHealth(clip) { return sheet(({ close }) => html`<${Health} id=${clip.id} close=${close} />`, { title: '原文與連結', size: 'm' }); }
const FEW = 40;
function Health({ id, close }) {
  const c = lookClip(id), [busy, set] = useState(''), [diff, setDiff] = useState(null); if (!c) return null;
  const run = async (k, fn) => { set(k); try { await fn(); } catch (e) { if (e.name !== 'AbortError') toast(e.message, { tone: 'warn', ms: 5000 }); } set(''); };
  const look = () => run('look', async () => { store.update(id, { check: await checkOne(c.url) }, { undo: false, keepTime: true }); });
  const compare = () => run('diff', async () => { const { fetchPage } = await import('./take.mjs'), fresh = await fetchPage(c.url), { diffLines } = await import('../../text/diff.mjs'), { blocksToText } = await import('../../fmt/blocks.mjs'), d = diffLines(textOf(c), blocksToText(fresh.blocks)).filter((x) => x.text.trim()); setDiff({ fresh, add: d.filter((x) => x.op === 'add'), del: d.filter((x) => x.op === 'del') }); });
  const s = c.check && STATES[c.check.state], arch = archiveLinks(c.url, c.published || c.createdAt), Out = ({ href, icon, t, sub }) => html`<a class="cw-out" href=${href} target="_blank" rel="noopener noreferrer"><${Icon} n=${icon} /><span><b>${t}</b>${sub && html`<small>${sub}</small>`}</span><${Icon} n="arrow-up-right" /></a>`;
  return html`<div class="cw-health"><p class="cw-url">${c.url}</p>
    <div class="cw-hs">${s ? html`<span class=${cx('cw-hs-t', 't-' + s.tone)}><${Icon} n=${s.icon} />${s.name}</span><small>${fmtAgo(c.check.at)}看的${c.check.state === 'up' ? '。沒有設定轉接，只看得出網站有沒有回應，看不出這一頁還在不在' : ''}</small>` : html`<small>還沒檢查過</small>`}<${Btn} size="s" busy=${busy === 'look'} onClick=${look}>${s ? '再看一次' : '檢查'}</${Btn}></div>
    ${diff && html`<section class="cw-diff">${diff.add.length + diff.del.length ? html`<h3>和你剪的時候不一樣了</h3>${diff.del.slice(0, FEW).map((x, i) => html`<p key=${'d' + i} class="is-del"><small>拿掉</small>${x.text}</p>`)}${diff.add.slice(0, FEW).map((x, i) => html`<p key=${'a' + i} class="is-add"><small>新增</small>${x.text}</p>`)}<${Btn} icon="refresh-cw" onClick=${() => { refreshClip(id, diff.fresh); setDiff(null); toast('換成新的內容了，畫線都還在', { undo: true }); }}>換成新的內容</${Btn}>` : html`<${Note} tone="ok">和你剪的時候一樣。</${Note}>`}</section>`}
    ${!diff && html`<div class="cw-hb">${hasText(c) && html`<${Btn} icon="file-diff" busy=${busy === 'diff'} onClick=${compare}>和現在的原文比一比</${Btn}>`}<${Btn} icon="bell" onClick=${() => { close(); follow(c); }}>有變動時提醒我</${Btn}></div>`}
    <h3>${isBroken(c.check) ? '找回原文' : '備份與尋找'}</h3><${Out} href=${arch.near} icon="history" t="當時的備份" sub="網頁時光機裡最接近那一天的一份，不一定有" /><${Out} href=${arch.all} icon="calendar-days" t="所有備份的日期" />${searchLinks(c.url, c.title).map((x) => html`<${Out} key=${x.url} href=${x.url} icon="search" t=${x.label} />`)}${!isBroken(c.check) && html`<${Out} href=${arch.save} icon="archive" t="請網頁時光機現在存一份" sub="會公開保存，私人的頁面不要這樣做" />`}
    <button type="button" class="cz-link" onClick=${() => { close(); editInfo(c); }}>找到新的網址了，換掉它</button></div>`;
}
/** 網頁有變動時提醒：做成一條自動化，要權限時由自動化那邊問 */
export async function follow(clip) {
  const { store: s } = await import('../../core/store.mjs'), old = s.all('flow').find((f) => f.trigger?.type === 'web.changed' && f.trigger.url === clip.url); if (old) { toast('已經在看了', { icon: 'bell' }); go('#/flow/edit/' + old.id); return old; }
  const { relayUrl } = await import('../../connect/index.mjs'), { followFlow } = await import('./follow.mjs'), f = await followFlow(clip); toast(relayUrl() ? '做好了，打開它就會開始看' : '做好了。多數網站要先設定自己的轉接才看得到內容', { undo: true, icon: 'bell', ms: 6000 }); go('#/flow/edit/' + f.id); return f;
}

// ---------- 圖片、匯出 ----------
export async function saveImages(clip) {
  const { keepImages, imagesOf } = await import('./take.mjs'), n = imagesOf(clip.blocks).length; if (!n) { toast('這一篇的圖片都在這台裝置裡了', { icon: 'check' }); return null; } toast(`正在存 ${n} 張圖片…`);
  const r = await keepImages(clip); if (r.saved) store.update(clip.id, { blocks: r.blocks, cover: r.cover }, { label: '把圖片存進來' });
  toast(r.failed ? `存好 ${r.saved} 張，${r.failed} 張沒有拿到：那個網站不讓別的網頁讀它的圖片。用擴充功能或書籤小程式剪的時候可以一起存。` : `存好 ${r.saved} 張，離線也看得到了`, { tone: r.failed ? 'warn' : undefined, icon: 'image', ms: r.failed ? 8000 : 2600 }); return r;
}
export function exportClip(clip) {
  return menu(null, [{ label: 'Markdown', icon: 'file-text', run: async () => { const { blocksToMd } = await import('../../fmt/md.mjs'); download(`# ${clip.title}\n\n${source(clip)}\n\n${blocksToMd(clip.blocks)}`, safeName(clip.title) + '.md', 'text/markdown'); } }, { label: 'HTML 網頁', icon: 'code-xml', run: async () => { const [{ blocksToHtml }, { blobs, blobIdsIn }] = await Promise.all([import('../../fmt/html.mjs'), import('../../core/blobs.mjs')]), own = new Map(); for (const id of blobIdsIn(clip.blocks)) { const b = await blobs.blob(id); if (b) own.set(id, await dataUrl(b)); } download(blocksToHtml({ title: clip.title, blocks: clip.blocks }, { standalone: true, asset: (id) => own.get(id) || '' }), safeName(clip.title) + '.html', 'text/html'); } }], { title: '下載成' });
}
const dataUrl = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
export const quoteLink = (clip, text) => textLink(clip.url, text);
