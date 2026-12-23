// 從書籤小程式、擴充功能接過來的一頁。任何網站都打得開這個網址、也都能傳東西進來，
// 所以這裡只把收到的當資料：先整理給人看，按了「存下來」才會真的存。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { blobs } from '../../core/blobs.mjs';
import { newBlock, blocksToText } from '../../fmt/blocks.mjs';
import { Page, Btn, Icon, Input, Field, Toggle, TagField, Seg, Empty, Note, Spinner, toast, cx } from '../../core/ui.mjs';
import { fromHtml, imagesOf, keepImages } from './take.mjs';
import { addClip, refreshClip, findClip, minutesOf, dayText, hasText } from './data.mjs';
import { cleanUrl, hostOf } from './url.mjs';
import { askExt, rememberExt } from './ext.mjs';

const toBlob = async (url) => (await fetch(url)).blob(), str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const safe = (d) => ({ url: cleanUrl(str(d?.url, 4000)), title: str(d?.title, 400), html: str(d?.html, 8e6), selection: str(d?.selection, 3e6), text: str(d?.text, 8000), shot: /^data:image\/(png|jpeg|webp);base64,/.test(d?.shot || '') ? d.shot : '', marks: (Array.isArray(d?.marks) ? d.marks : []).slice(0, 500).map((m) => ({ text: str(m?.text, 4000), color: /^[a-z]+$/.test(m?.color || '') ? m.color : 'cheese', note: str(m?.note, 4000) })).filter((m) => m.text.trim()) });

/** 打開這個視窗的那一頁：一直問到它把內容送來 */
function fromOpener({ onPage, onNone }) {
  const w = window.opener, waits = new Map(); if (!w) { onNone(); return { stop() {}, ask: null }; } let got = false, n = 0;
  const say = (m) => { try { w.postMessage(m, '*'); } catch { /* 那一頁關掉了 */ } }, hear = (e) => { if (e.source !== w || !e.data) return; if (e.data.chizu === 'page' && !got) { got = true; clearInterval(t); onPage(e.data); } if (e.data.chizu === 'image' && waits.has(e.data.url)) { waits.get(e.data.url)(e.data.blob instanceof Blob ? e.data.blob : null); waits.delete(e.data.url); } };
  addEventListener('message', hear); const t = setInterval(() => { if (got) return; if (++n > 16) { clearInterval(t); onNone(); return; } say({ chizu: 'ready' }); }, 400); say({ chizu: 'ready' });
  return { stop() { clearInterval(t); removeEventListener('message', hear); }, ask: (url) => new Promise((ok) => { waits.set(url, ok); say({ chizu: 'image', url }); setTimeout(() => { if (waits.delete(url)) ok(null); }, 9000); }) };
}

export function Catch({ query }) {
  const pane = usePane(), [raw, setRaw] = useState(null), [d, setD] = useState(null), [none, setNone] = useState(false), [err, setErr] = useState(''), [whole, setWhole] = useState(false), [tags, setTags] = useState([]), [title, setTitle] = useState(''), [pics, setPics] = useState(settings.peek('clipper.pics', false)), [busy, setBusy] = useState(''), [done, setDone] = useState(null), link = useRef({}), ext = query.ext, basic = { url: cleanUrl(query.url || ''), title: query.title || '', text: query.text || '' };
  useEffect(() => {
    if (ext) { askExt(ext, { type: 'take', key: query.key }, 15000).then((r) => { rememberExt(ext); setRaw(safe(r)); }, (e) => setErr(e.message)); link.current = { stop() {}, ask: async (url) => { const r = await askExt(ext, { type: 'image', key: query.key, url }, 15000); return r.data ? toBlob(r.data) : null; } }; return undefined; }
    link.current = fromOpener({ onPage: (p) => setRaw(safe(p)), onNone: () => setNone(true) }); return () => link.current.stop();
  }, []);
  useEffect(() => { if (!raw) return; let on = true; (async () => {
    try {
      if (raw.shot) { const id = await blobs.put(await toBlob(raw.shot), { name: (raw.title || '網頁截圖').slice(0, 60) + '.png' }); if (on) { setD({ url: raw.url, title: raw.title, site: hostOf(raw.url), blocks: [newBlock('image', { blobId: id })], cover: id, part: true, via: 'extension', shot: true }); setTitle(raw.title); } return; }
      const r = await fromHtml(raw.html, raw.url, { selection: whole ? '' : raw.selection, via: ext ? 'extension' : 'bookmarklet' }); if (!on) return; if (!r.blocks.length && raw.text) { const { mdToBlocks } = await import('../../fmt/md.mjs'); r.blocks = mdToBlocks(raw.text).blocks; } r.marks = raw.marks.map((m, i) => ({ id: 'm_x' + Date.now().toString(36) + i, from: 0, to: 0, type: 'highlight', at: new Date().toISOString(), ...m })); setD(r); setTitle((t) => t || r.title || raw.title);
    } catch (e) { if (on) setErr(e.message); } })(); return () => { on = false; };
  }, [raw, whole]);
  const had = d?.url && !d.part ? findClip(d.url) : null, n = d ? imagesOf(d.blocks).length : 0;
  const save = async (fresh) => {
    setBusy('save'); try { let data = { ...d, title: title.trim() || d.title, tags }; if (pics && n) { const r = await keepImages(data, { ask: link.current.ask, onStep: (a, b) => setBusy(`圖片 ${a}／${b}`) }); data = { ...data, blocks: r.blocks, cover: r.cover }; if (r.failed) toast(`${r.failed} 張圖片拿不到，先留原本的網址`, { tone: 'warn' }); }
      const c = had && !fresh ? refreshClip(had.id, data) : addClip(data); setDone(c.id); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy('');
  };
  const keepLink = async (as) => { const x = { url: d?.url || basic.url, title: title || d?.title || basic.title }; if (as === 'bookmark') { const { addBookmark } = await import('../bookmarks/data.mjs'), b = addBookmark({ ...x, tags }); setDone({ bookmark: b.id }); } else { let blocks = []; if (basic.text) { const { mdToBlocks } = await import('../../fmt/md.mjs'); blocks = mdToBlocks(basic.text).blocks; } const c = findClip(x.url) || addClip({ ...x, tags, blocks, part: blocks.length > 0, via: 'link' }); setDone(c.id); } };
  const close = () => { window.close(); setTimeout(() => pane.go('#/clipper', { replace: true }), 150); };
  if (done) return html`<${Page} title="存好了" foot=${html`<span class="sp" /><${Btn} onClick=${close}>關掉</${Btn}><${Btn} kind="primary" onClick=${() => pane.go(done.bookmark ? '#/bookmarks?at=' + done.bookmark : '#/clipper/' + done, { replace: true })}>${done.bookmark ? '看書籤' : '打開來讀'}</${Btn}>`}><${Empty} icon="circle-check" title=${title || basic.title} text=${done.bookmark ? '放進書籤了。' : '放進剪藏的「還沒讀」了。'} /></${Page}>`;
  if (err || (none && !raw)) return html`<${Page} title="剪這一頁" foot=${basic.url && html`<${Btn} onClick=${() => keepLink('bookmark')}>存成書籤</${Btn}><span class="sp" /><${Btn} kind="primary" onClick=${() => keepLink('webclip')}>${basic.text ? '存網址和這段字' : '先存網址'}</${Btn}>`}>
    <${Note} tone="warn">${err || (basic.url ? '這個網站把視窗之間的連線關掉了，只收到網址和標題。內容可以之後貼上，或用擴充功能剪。' : '沒有收到網頁的內容。回到那一頁，再按一次按鈕。')}</${Note}>${basic.url && html`<div class="cw-got"><b>${basic.title || hostOf(basic.url)}</b><small>${hostOf(basic.url)}</small>${basic.text && html`<p>${basic.text}</p>`}</div>`}</${Page}>`;
  if (!d) return html`<${Page} title="剪這一頁"><div class="cw-wait"><${Spinner} size=${24} /><p>正在把這一頁拿過來</p></div></${Page}>`;
  const meta = [d.site || hostOf(d.url), d.byline, dayText(d.published), hasText(d) && !d.shot && `${minutesOf(d)} 分鐘`].filter(Boolean).join('・'), empty = !d.blocks.length;
  return html`<${Page} title="剪這一頁" class="cw-catch" foot=${html`<${Btn} kind="plain" onClick=${() => keepLink('bookmark')}>只存書籤</${Btn}><span class="sp" />${had && html`<${Btn} disabled=${!!busy} onClick=${() => save(true)}>另存一份</${Btn}>`}<${Btn} kind="primary" busy=${busy === 'save'} disabled=${!!busy || empty} onClick=${() => save(false)}>${busy && busy !== 'save' ? busy : had ? '更新內容' : '存下來'}</${Btn}>`}>
    ${raw.selection && !raw.shot && html`<${Seg} block label="剪哪些" value=${whole ? 'all' : 'part'} onChange=${(v) => { setD(null); setWhole(v === 'all'); }} options=${[{ v: 'part', label: '選取的部分' }, { v: 'all', label: '整篇' }]} />`}
    <${Field} label="標題"><${Input} value=${title} onInput=${setTitle} /></${Field}><p class="cw-got-m">${meta}</p>
    ${had && html`<${Note}>這一頁剪過了。更新內容時，原本的畫線和標籤都會留著。</${Note}>`}
    ${empty ? html`<${Note} tone="warn">這一頁找不到文章的內容。選取你要的部分再剪一次，或只存書籤。</${Note}>` : d.shot ? html`<img class="cw-shot" src=${raw.shot} alt="網頁截圖" />` : html`<div class="cw-got"><p>${blocksToText(d.blocks).slice(0, 700)}</p></div>`}
    ${d.marks?.length > 0 && html`<p class="cw-got-m"><${Icon} n="highlighter" size=${14} /> ${d.marks.length} 處畫線會一起存</p>`}
    ${n > 0 && html`<${Field} label=${`${n} 張圖片也存進這台裝置`} hint=${pics ? '離線看得到，會多佔一些空間' : ''} row><${Toggle} label="圖片也存進來" on=${pics} onChange=${(v) => { setPics(v); settings.set('clipper.pics', v || undefined); }} /></${Field}>`}
    <${Field} label="標籤"><${TagField} value=${tags} onChange=${setTags} /></${Field}>
  </${Page}>`;
}
