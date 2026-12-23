// 參考板上的每一種東西長什麼樣、怎麼新增、怎麼改。牆（board.mjs）與便利貼模式都用這一份。
import { h, icon, btn, field, input, area, list, row, section, pic, time, copy } from '../social/kit.mjs';
import { putBlob, blobURL, shrink, pickPhotos } from '../social/media.mjs';
import * as M from './board-model.mjs';

export const url = (t) => { try { const x = new URL(/^https?:\/\//i.test(t.trim()) ? t.trim().replace(/^http:/i, 'https:') : 'https://' + t.trim()); return !/\s/.test(t.trim()) && x.hostname.includes('.') && !x.username ? x.href : null; } catch { return null; } };
const tail = (u) => { try { const x = new URL(u), t = decodeURIComponent(x.pathname + x.search); return t === '/' ? '' : t; } catch { return ''; } };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const name = (p) => { const t = M.type(p), s = (p.title || p.body).replace(/\s+/g, ' ').slice(0, 40); return { note: '便利貼', pic: '照片', link: '連結', color: '色票', text: '標題', frame: '群組框', arrow: '箭頭' }[t] + (s ? '：' + s : t === 'color' ? '：' + p.data.hex : ''); };

/** 一張裡面的樣子（牆上）。now＝馬上讀圖，不等捲到（做成圖片時用） */
export function face(p, now) {
  const t = M.type(p);
  if (t === 'pic') return [p.data.b ? pic(now ? blobURL(p.data.b) : () => blobURL(p.data.b), { key: 'p' + p.data.b }) : h('span.so-pic', { key: 'none' }), p.title && h('span.cap', { key: 'cap', 'data-no-hans': '' }, p.title)];
  if (t === 'color') { const x = M.hex(p.data.hex) || '#CCCCCC'; return h('span.sw', { key: 'sw' }, h('i', { style: { background: x } }), h('b', x), p.title && h('small.so-clip', { 'data-no-hans': '' }, p.title)); }
  if (t === 'link') return h('span.ln', { key: 'ln', 'data-no-hans': '' }, h('b.so-clip2', p.title || host(p.data.u)), h('small.so-clip', icon('link', 13), h('i.so-clip', p.title ? host(p.data.u) : tail(p.data.u) || '網頁')));
  if (t === 'frame') return h('b.fr', { key: 'fr', 'data-no-hans': '' }, p.title);
  return h('span.tx', { key: 'tx', 'data-no-hans': '' }, p.body || p.title || '');
}

// ---------- 寫便利貼 ----------
const DOTS = ['黃', '藍', '灰藍', '粉', '紫', '橘', '綠', '灰'];
export const dots = (value, on) => h('div.bd-dots', { key: 'dots', role: 'radiogroup', 'aria-label': '紙的顏色' }, M.TONES.map((c, i) => h('button', { key: c, class: c, role: 'radio', 'aria-checked': c === value, 'aria-label': DOTS[i], onclick: () => on(c) }, h('i'))));
/** 開一張來寫。p 有＝改，沒有＝新的；save({ body, c }) 只在真的有改的時候叫 */
export function write(app, p, { tone = 't1', title, max = 4000, locked, save, more }) {
  let body = p?.body || '', c = p?.data.c || tone; const plain = p && M.type(p) === 'text';
  const l = app.stage.sheet({ title: title || (plain ? '標題' : '便利貼'), focus: !p, right: more, body: () => [
    h('div.bd-paper', { key: 'paper', class: [!plain && c, plain && 'plain'] }, area({ key: 'body', value: body, placeholder: plain ? '輸入標題' : '寫點什麼', max: plain ? 80 : max, raw: true, rows: plain ? 2 : 7, tall: 360, label: '內容', disabled: locked, oninput: (v) => { body = v; } })),
    !plain && !locked && dots(c, (v) => { c = v; l.redraw(); }), p?.author && h('p.bd-by', { key: 'by' }, app.room.nameOf(p.author) + '・' + time.ago(p.made))],
    foot: locked ? null : (s) => btn(p ? '完成' : '貼上', () => s.close(true), { kind: 'main' }) });
  l.done.then((ok) => { const t = body.replace(/\s+$/, ''), was = p?.body || '', wc = p?.data.c || tone; if (locked || l.gone) return; if (p ? t !== was || c !== wc : ok === true && t.trim()) save({ body: t, c }); else if (!p && ok !== true && t.trim()) app.toast('沒有貼上', { action: { label: '繼續寫', run: () => write(app, null, { tone: c, title, max, save, start: t }).fill(t) } }); });
  l.fill = (t) => { body = t; l.redraw(); return l; }; return l;
}
/** 兩個人同時改同一張：讓人自己選，不默默蓋掉 */
export async function saveNote(app, id, patch, fail, again) {
  try { await app.store.save(id, patch); } catch (e) {
    if (e.code === 'NET') return again(e, '沒有存到', () => saveNote(app, id, patch, fail, again)); if (e.code !== 'CONFLICT' || !e.item || patch.body === undefined) return fail(e);
    const pick = await app.stage.choose({ title: '對方也改了這張', items: [{ id: 'mine', title: '用我的', sub: patch.body.slice(0, 60) || '（空白）' }, { id: 'both', title: '兩段都留' }, { id: 'theirs', title: '用對方的', sub: e.item.body.slice(0, 60) || '（空白）' }] });
    if (pick === 'mine' || pick === 'both' || pick === null) await app.store.save(id, pick === 'mine' ? patch : { ...patch, body: (e.item.body + '\n\n' + patch.body).slice(0, 4000) }, { force: true }).catch(fail);   // 沒選就兩段都留，不讓字不見
  }
}

// ---------- 照片 ----------
export async function photos(app, files) {
  const got = files ? await Promise.all(files.filter((f) => /^image\//.test(f.type)).slice(0, 9).map(async (f) => ({ ...(await shrink(f)), name: f.name }))) : await pickPhotos({ max: 9 }), out = [];
  for (const [i, g] of got.entries()) { if (got.length > 1) app.toast('正在貼 ' + (i + 1) + '／' + got.length); out.push({ t: 'pic', b: await putBlob(app.room.id, g.data, g.name), r: +(g.w / g.h).toFixed(3), w: g.w >= g.h ? 260 : 190 }); } return out;
}

// ---------- 連結 ----------
export function linkSheet(app, p, { locked, save, more }) {
  let u = p?.data.u || '', t = p?.title || '', err = '', edit = !p;
  const l = app.stage.sheet({ title: '連結', focus: !p, right: more, body: () => (edit ? [field('網址', input({ key: 'u', value: u, type: 'url', mode: 'url', placeholder: 'https://', max: 1500, label: '網址', oninput: (v) => { u = v; if (err) { err = ''; l.redraw(); } } }), { error: err }), field('名稱', input({ key: 't', value: t, max: 100, placeholder: host(url(u) || '') || '可以不填', label: '名稱', oninput: (v) => { t = v; } }))]
    : [h('p.bd-url', { key: 'url', 'data-no-hans': '' }, h('b', t || host(u)), h('small', u)), list(row({ key: 'copy', icon: 'copy', title: '複製網址', chevron: false, onclick: async () => app.toast((await copy(u)) ? '已複製' : '這個瀏覽器不讓網頁複製') }), !locked && row({ key: 'edit', icon: 'pencil', title: '編輯', chevron: false, onclick: () => { edit = true; foot(); l.redraw(); } }))]) });
  const foot = () => l.foot(edit ? btn(p ? '儲存' : '貼上', () => { const x = url(u); if (!x) { err = '網址不完整，例如 example.com/page'; l.redraw(); return; } l.close(); save({ u: x, t: t.trim() }); }, { kind: 'main' }) : h('a.so-btn.main.bd-go', { href: u, target: '_blank', rel: 'noopener noreferrer' }, '打開連結')); foot(); return l;
}

// ---------- 色票 ----------
/** pics：牆上的照片（可以從裡面取色）。save([{ hex, t }]) */
export function colorSheet(app, p, { pics = [], locked, save, more, from }) {
  let x = M.hex(p?.data.hex) || '#8FA9C4', text = x, t = p?.title || '', got = null, src = from || null, on = new Set(), busy = false;
  const take = async (b) => { src = b; busy = true; got = null; l.redraw(); try { const im = new Image(); im.src = await blobURL(b); await im.decode(); const k = Math.min(1, 96 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height); got = M.palette(g.getImageData(0, 0, c.width, c.height).data, 6); on = new Set(got); } catch { app.toast('這張照片讀不出來'); } busy = false; l.redraw(); foot(); };
  const l = app.stage.sheet({ title: src && !p ? '從照片取色' : '色票', right: more, body: () => [
    !(src && !p) && h('label.bd-swatch', { key: 'sw', style: { background: x, color: M.bright(x) > .6 ? '#1F2A38' : '#fff' } }, h('b', x), !locked && h('input', { type: 'color', value: x.toLowerCase(), 'aria-label': '挑顏色', oninput: (e) => { x = M.hex(e.currentTarget.value) || x; text = x; l.redraw(); } })),
    !(src && !p) && (locked ? null : h('div.bd-two', { key: 'two' }, field('色碼', input({ key: 'hex', value: text, max: 7, label: '色碼', oninput: (v) => { text = v; const y = M.hex(v); if (y) { x = y; l.redraw(); } } })), field('名稱', input({ key: 't', value: t, max: 30, placeholder: '可以不填', label: '名稱', oninput: (v) => { t = v; } })))),
    !p && pics.length > 0 && section(from ? null : '從照片取色', { key: 'from' }, h('div.bd-pics', pics.slice(0, 24).map((q) => pic(() => blobURL(q.data.b), { key: q.id, alt: name(q), class: src === q.data.b && 'on', onclick: () => (src === q.data.b && !from ? (src = null, got = null, l.redraw(), foot()) : take(q.data.b)) })))),
    !p && src && h('div.bd-six', { key: 'six' }, busy ? h('p.so-note', '取色中…') : (got || []).map((c) => h('button', { key: c, 'aria-pressed': on.has(c), 'aria-label': c, onclick: () => { if (on.has(c)) on.delete(c); else on.add(c); l.redraw(); foot(); } }, h('i', { style: { background: c, color: M.bright(c) > .6 ? '#1F2A38' : '#fff' } }, on.has(c) && icon('check')), h('small', c))))] });
  const foot = () => l.foot(p && btn('複製色碼', async () => { app.toast((await copy(x)) ? '已複製 ' + x : '這個瀏覽器不讓網頁複製'); }, {}), !locked && btn(p ? '儲存' : src ? '貼上 ' + on.size + ' 個' : '貼上', () => { l.close(); save(!p && src ? [...on].map((c) => ({ hex: c, t: '' })) : [{ hex: x, t: t.trim() }]); }, { kind: 'main', disabled: !p && !!src && !on.size })); foot(); if (from) take(from); return l;
}
