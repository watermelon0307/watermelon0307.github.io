// 剪一則、改一則的那張表。貼上的東西先認出是什麼，欄位跟著換；連結會去看一眼標題；剪過的先說一聲。寫到一半關掉，下次還在。
import { h, icon, btn, chips, field, input, area, list, row } from '../../social/kit.mjs';
import { prefs, uuid } from '../../social/net.mjs';
import { pick } from '../../social/media.mjs';
import { prepare, stash, sendBlob } from '../album/photo.mjs';
import { shot, frozen } from '../album/shot.mjs';
import { KINDS, kindOf, tagsIn, tidy, pack, unpack, rows, sameAs, peek } from './read.mjs';
import { nameOf, short, who } from './cards.mjs';
import { openClip } from './one.mjs';
import { boxMenu } from './find.mjs';
import { keep as keepEdit } from '../merge.mjs';

export { frozen };
export const choosePhoto = async () => (await pick({}))[0] || null;
const ICON = { link: 'link', quote: 'quote', photo: 'image', text: 'align-left', place: 'map-pin', recipe: 'utensils' }, line = (t) => String(t || '').replace(/\s+/g, ' ').trim();
/** 用過的標籤，常用的在前面 */
export const tagsOf = (s) => { const n = new Map(); for (const x of s.list('clip')) for (const t of tagsIn(x)) n.set(t, (n.get(t) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).map(([t]) => t); };
const held = new Map();   // 改到一半就關掉的：這次還開著的時候先留著
/** 剪到一半的，最近的在前面。每一則各留各的，再剪別的不會蓋掉；一份設定最多 32 KB，太多就丟掉最舊的 */
const slot = (app) => 'draft:clips-form:' + app.room.id;
export const halves = (app) => { const l = prefs.peek(slot(app)); return Array.isArray(l) ? l.filter((d) => d?.id) : []; };
const trim = (l) => { let n = 0; return l.slice(0, 5).filter((d, i) => (n += JSON.stringify(d).length) < 10000 || !i); };
export const forget = (app, id) => { const l = halves(app).filter((d) => d.id !== id); return prefs.set(slot(app), l.length ? l : null, 50); };

/** seed：認出來的內容，或剪到一半的那一則（有 id）· file：照片 · x：要改的那一則 · onDone(id) */
export function addSheet(app, { seed, file, x, onDone } = {}) {
  const s = app.store, blank = { t: 'text', title: '', body: '', url: '', by: '', why: '', tags: [], box: '', mats: '', steps: '' }, food = (o) => { const r = o.t === 'recipe' && o.body ? unpack(o.body) : null; return r ? { mats: r.mats.join('\n'), steps: r.steps.join('\n'), body: '' } : null; };
  const f = x ? held.get(x.id) || { ...blank, t: kindOf(x), title: x.title, body: x.body, ...Object.fromEntries(['url', 'by', 'why', 'box'].map((k) => [k, x.data[k] || ''])), tags: tagsIn(x), ...food({ t: kindOf(x), body: x.body }) } : { ...blank, ...seed, ...(seed?.id ? null : food(seed || {})) };
  const id = x?.id || seed?.id || uuid(), blob = uuid(), thumb = uuid(); let photo = null, reading = false, looking = false, miss = false, seen = x ? tidy(f.url) : '', sent = false, saved = false, ctl = null; f.tags ||= [];
  const keep = () => { if (x) held.set(x.id, f); else if ([f.title, f.body, f.url, f.by, f.why, f.mats, f.steps].some((t) => t?.trim())) prefs.set(slot(app), trim([{ ...f, id }, ...halves(app).filter((d) => d.id !== id)]), 600); else if (halves(app).some((d) => d.id === id)) forget(app, id); };
  const put = (k) => (t) => { f[k] = t; keep(); }, body = () => (f.t === 'recipe' ? pack({ mats: rows(f.mats), steps: rows(f.steps) }) : f.body.trim());
  const load = async (one) => { if (!one) return; reading = true; l.redraw(); try { photo = await prepare(one); sent = false; } catch (e) { app.stage.fail(e); } finally { reading = false; if (l.open) l.redraw(); } };
  // 標題空著才去看；看不到就請人自己寫，不擋住
  const look = async () => {
    const u = tidy(f.url); if (f.t !== 'link' || !u || u === seen || f.title.trim()) return; seen = u; ctl?.abort(); const c = ctl = new AbortController(), stop = setTimeout(() => c.abort(), 14000); looking = true; miss = false; l.redraw();
    const r = await peek(u, c.signal); clearTimeout(stop); if (!l.open || seen !== u) return; looking = false; if (r) { f.title ||= r.title; f.body ||= r.text; keep(); } miss = !f.title; l.redraw();
  };
  const twin = () => (x ? null : sameAs(s.list('clip'), { id, title: line(f.title), body: body(), data: { t: f.t, url: tidy(f.url), hash: photo?.hash } }));
  const tags = () => { const used = tagsOf(s).slice(0, 12), opts = [...new Set([...f.tags, ...used])]; return h('div.so-fld', { key: 'tags' }, h('div.lb', h('span', '標籤')), chips(opts.map((t) => [t, t]), f.tags, (t) => { f.tags = t.slice(0, 8); keep(); l.redraw(); }, { multi: true, label: '標籤', tail: h('button.so-chip', { key: '+', onclick: async () => { const t = await app.stage.ask({ title: '新的標籤', placeholder: '例如：花蓮', max: 12, allowEmpty: false, ok: '加上去' }), one = line(t).replace(/^[#＃]/, ''); if (one && !f.tags.includes(one)) { f.tags = [...f.tags, one].slice(-8); keep(); l.redraw(); } } }, icon('plus', 14), '新的') })); };
  const forms = {
    link: () => [field('連結', input({ value: f.url, max: 2000, mode: 'url', placeholder: 'https://', label: '連結', key: 'url', oninput: put('url'), onchange: look, onenter: look })), field('標題', input({ value: f.title, max: 120, label: '標題', placeholder: '自己寫也可以', key: 'title', oninput: put('title') }), { hint: looking ? '正在看這一頁的標題…' : miss ? '這一頁看不到標題，自己寫一個。' : null }), field('摘要', area({ value: f.body, max: 2000, rows: 2, label: '摘要', placeholder: '想先讓人看到的幾句，可以不寫', key: 'body', oninput: put('body') }))],
    quote: () => [field('句子', area({ value: f.body, max: 2000, rows: 3, label: '句子', placeholder: '抄下來的那一句', key: 'body', oninput: put('body') })), field('出處', input({ value: f.by, max: 60, label: '出處', placeholder: '誰說的、哪本書、哪首歌', key: 'by', oninput: put('by') }))],
    photo: () => [h('button.clips-photo', { key: 'ph', disabled: reading || !!x, onclick: app.run(async () => load(await choosePhoto())), 'aria-label': photo || x ? '換一張' : '選一張照片' }, photo ? h('img', { src: photo.thumb || photo.data, alt: '', key: photo.hash || photo.data.length }) : x ? shot(x) : [icon('image-plus'), h('span', reading ? '正在讀…' : '選一張照片或截圖')]), field('圖說', input({ value: f.title, max: 120, label: '圖說', placeholder: '這是什麼，可以不寫', key: 'title', oninput: put('title') }))],
    text: () => [field('標題', input({ value: f.title, max: 120, label: '標題', placeholder: '可以不寫', key: 'title', oninput: put('title') })), field('內容', area({ value: f.body, max: 7000, rows: 4, tall: 300, label: '內容', placeholder: '貼上或寫下來', key: 'body', oninput: put('body') }))],
    place: () => [field('名字', input({ value: f.title, max: 60, label: '名字', placeholder: '店名、景點', key: 'title', oninput: put('title') })), field('地址', input({ value: f.body, max: 160, label: '地址', placeholder: '郵遞區號可以一起寫', key: 'body', oninput: put('body') })), field('地圖或網頁', input({ value: f.url, max: 2000, mode: 'url', label: '地圖或網頁', placeholder: '可以不寫', key: 'url', oninput: put('url') }))],
    recipe: () => [field('菜名', input({ value: f.title, max: 60, label: '菜名', placeholder: '例如：番茄牛肉麵', key: 'title', oninput: put('title') })), field('材料', area({ value: f.mats, max: 1500, rows: 3, label: '材料', placeholder: '一行一樣', key: 'mats', oninput: put('mats') })), field('做法', area({ value: f.steps, max: 5000, rows: 3, label: '做法', placeholder: '一行一步', key: 'steps', oninput: put('steps') })), field('從哪裡看到的', input({ value: f.url, max: 2000, mode: 'url', label: '從哪裡看到的', placeholder: '連結，可以不寫', key: 'url', oninput: put('url') }))]
  };
  const l = app.stage.sheet({ title: x ? '改這一則' : '剪一則', onClose: () => { ctl?.abort(); if (!saved && !x) keep(); }, body: () => { const same = twin();
    return [x && (f.t === 'photo') ? null : h('div.clips-kinds', { key: 'kinds', role: 'radiogroup', 'aria-label': '這是什麼' }, Object.entries(KINDS).filter(([k]) => !x || k !== 'photo').map(([k, [t]]) => h('button', { key: k, role: 'radio', 'aria-checked': f.t === k, onclick: () => { if (f.t === k) return; if (k === 'recipe' && f.body && !f.mats && !f.steps) { f.steps = f.body; } f.t = k; keep(); l.redraw(); look(); } }, icon(ICON[k], 20), h('span', t)))),
      same ? h('div.clips-same', { key: 'same', role: 'status' }, h('span', { 'data-no-hans': '' }, who(app, same.author) + ' ' + short(same.made) + ' 剪過一樣的：' + nameOf(same)), h('button', { onclick: () => { l.close(); openClip(app, same.id); } }, '看那一則')) : null,
      h('div', { key: 'f-' + f.t }, forms[f.t]()), h('div', { key: 'all', style: { marginTop: '20px' } }, field('為什麼留著', input({ value: f.why, max: 120, label: '為什麼留著', placeholder: app.room.direct ? '寫給對方的一句話' : '寫給大家的一句話', key: 'why', oninput: put('why') })), tags(), h('div', { style: { height: '20px' } }), list(row({ key: 'box', title: '放進哪一疊', value: s.get(f.box)?.title || '不放', onclick: (e) => boxMenu(app, e.currentTarget, f.box, (b) => { f.box = b; keep(); l.redraw(); }) })))]; },
  foot: () => btn(x ? '存起來' : '剪下來', app.run(async () => {
    const t = f.t, url = line(f.url) ? tidy(f.url) : '', title = line(f.title), text = body(); if (reading) return void app.toast('照片還在讀，等一下'); if (line(f.url) && !url && t !== 'quote' && t !== 'text' && t !== 'photo') return void app.toast('連結看起來不完整，再貼一次');
    if (t === 'link' && !url) return void app.toast('貼上連結'); if (t === 'photo' && !photo && !x) return void app.toast('先選一張照片'); if ((t === 'quote' || t === 'text') && !text) return void app.toast('還沒有寫內容'); if (t === 'place' && !title && !text && !url) return void app.toast('寫一下是哪裡'); if (t === 'recipe' && !title) return void app.toast('寫一下是什麼菜');
    const data = { t, url: t === 'photo' ? null : url || null, by: line(f.by) || null, why: line(f.why) || null, tags: f.tags.length ? f.tags : null, box: s.get(f.box) ? f.box : null, ...(f.msg ? { msg: f.msg } : {}) };
    if (t === 'photo' && photo) { const p = photo; if (!sent) { if (p.thumb) await sendBlob(app.room.id, thumb, p.thumb, title); await sendBlob(app.room.id, blob, p.data, title); await stash(blob, p.data); if (p.thumb) await stash(thumb, p.thumb); sent = true; } Object.assign(data, { blob, thumb: p.thumb ? thumb : null, w: p.w, h: p.h, c: p.c, hash: p.hash || null }); }
    if (x) { if (!(await keepEdit(app, x, { title, body: t === 'photo' ? x.body : text, data }))) return; } else await s.add('clip', { title, body: t === 'photo' ? '' : text, data }, id);
    saved = true; held.delete(id); if (!x) forget(app, id); l.close(true); onDone?.(id); app.toast(x ? '改好了' : '剪下來了');
  }), { kind: 'main', block: true, icon: x ? undefined : 'scissors' }) });
  if (file) load(file); look(); return l;
}
