// 共享收藏夾：網站、句子、圖片，存給彼此看。每一樣都可以按喜歡、留一句話。
//   clip：state 'link'｜'text'｜'pic'；title 標題；body 句子本身（text）或為什麼收藏（link、pic）
//         data：{ url?, from?:句子的出處, pics?:[聊天室共享空間的圖片], ratio?:第一張的長寬比, tags?:[…] }
//   標記：like 喜歡、say 每個人留一句 { t }
// 網址只記網域與使用者自己寫的標題，不去抓那個網頁：伺服器代抓會變成別人掃內網的工具，瀏覽器直接抓又會洩漏看的人的 IP。
import { h, icon, btn, iconBtn, section, empty, finder, chips, avatar, name, time, css, field, area, input, segmented, copy } from '../social/kit.mjs';
import { pickPhotos, putBlob, blobURL } from '../social/media.mjs';
import { safeURL, plain } from '../social/markdown.mjs';
import { marks, myMark } from './store.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { tagField } from './notes-kit.mjs';

await Promise.all([css(import.meta.url, './notes.css'), css(import.meta.url, './clips.css')]);
const who = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
export const host = (u) => { try { return new URL(u).hostname.replace(/^(www|m|mobile)\./, ''); } catch { return ''; } };
const find = /https:\/\/[^\s<>"'，。、）」』】]+/i;
/** 一段貼上來的字 → 這是網址還是句子。分享出來的字常常是「標題＋網址」 */
export function guess(text) {
  const t = String(text || '').trim(), m = find.exec(t.replace(/^http:\/\//i, 'https://')), url = m && safeURL(m[0]); if (!url) return { state: 'text', body: t };
  return { state: 'link', url, title: t.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').replace(/^[「『【\s]+|[」』】\s:：-]+$/g, '').slice(0, 120) };
}
const img = (id) => h('img', { alt: '', ref: (el) => { const go = () => blobURL(id).then((u) => { el.src = u; }, () => el.classList.add('no')); if ('IntersectionObserver' in window) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '400px' }); io.observe(el); } else go(); } });

/** 牆上的一張 */
function tile(app, x, open) {
  const like = marks(x, 'like').length, say = marks(x, 'say').length, foot = h('span.cl-meta', !app.room.direct || x.author !== app.me ? avatar(app.room.person(x.author), 18) : null, h('span.so-clip', who(app, x.author)), like ? h('span.n', icon('heart', 13), like) : null, say ? h('span.n', icon('message-circle', 13), say) : null);
  const top = x.state === 'pic' ? h('span.cl-pic', { key: x.data.pics?.[0], keep: true, style: { aspectRatio: String(Math.max(.62, Math.min(1.7, x.data.ratio || 1))) } }, img(x.data.pics?.[0]), x.data.pics?.length > 1 ? h('i', String(x.data.pics.length)) : null)
    : x.state === 'text' ? h('span.cl-text', plain(x.body, 140)) : null;
  return h('button.cl-tile', { key: x.id, class: 'is-' + x.state, onclick: () => open(x.id), 'aria-label': (x.title || x.body || host(x.data.url) || '圖片') + '，' + who(app, x.author) + '收藏的' },
    top, x.state === 'link' ? h('span.cl-link', h('small', icon('link', 14), name(host(x.data.url), { class: 'so-clip' })), h('b', x.title || host(x.data.url))) : null,
    x.state === 'pic' && x.title ? h('b.so-clip2', x.title) : null, x.state === 'text' && x.data.from ? h('small.from', '— ', x.data.from) : null, x.state === 'link' && x.body ? h('small.why.so-clip2', x.body) : null, foot);
}
/** 估一下有多高，兩欄輪流往矮的那一欄放 */
const tall = (x) => 44 + (x.state === 'pic' ? 168 / Math.max(.62, Math.min(1.7, x.data.ratio || 1)) + (x.title ? 24 : 0) : x.state === 'text' ? 28 + Math.ceil(Math.min(140, x.body.length) / 9) * 29 : 60 + Math.ceil((x.title || '').length / 9) * 24 + (x.body ? 40 : 0));
const columns = (xs, n) => { const c = Array.from({ length: n }, () => []), hh = Array(n).fill(0); for (const x of xs) { const i = hh.indexOf(Math.min(...hh)); c[i].push(x); hh[i] += tall(x) + 12; } return c; };

function home(app) {
  const s = app.store; let q = '', kind = null, tag = null, most = 40;
  app.page((v) => {
    v.title('共享收藏夾', { sub: app.room.title }); v.right(app.more());
    const open = (id) => detail(app, id), add = (seed) => compose(app, null, seed);
    v.draw(() => {
      const all = s.list('clip').sort((a, b) => b.made - a.made), ro = locked(app), tags = [...new Set(all.flatMap((x) => x.data.tags || []))]; if (tag && !tags.includes(tag)) tag = null;
      v.fab?.remove(); v.fab = null; if (!ro && all.length) v.el.append(v.fab = h('button.nt-fab', { onclick: () => add() }, icon('plus'), h('span', '收藏')));
      if (!all.length) return [lockBar(app), empty({ icon: 'bookmark', title: '看到喜歡的，放這裡', action: ro ? null : { label: '收藏第一樣', onclick: () => add() } })];
      const k = q.trim().toLowerCase(), hits = all.filter((x) => (!kind || x.state === kind) && (!tag || x.data.tags?.includes(tag)) && (!k || [x.title, x.body, x.data.url, x.data.from, ...(x.data.tags || [])].join(' ').toLowerCase().includes(k)));
      const kinds = [['link', '網站'], ['pic', '圖片'], ['text', '句子']].filter(([t]) => all.some((x) => x.state === t)), wide = (v.body.clientWidth || 390) > 620;
      return [lockBar(app), all.length > 6 ? finder({ value: q, placeholder: '搜尋收藏', oninput: (t) => { q = t; v.redraw(); } }) : null,
        kinds.length > 1 || tags.length ? h('div.nt-pad', chips([[null, '全部'], ...kinds, ...tags.slice(0, 16).map((t) => ['#' + t, '#' + t])], tag ? '#' + tag : kind, (c) => { if (c?.startsWith('#')) { tag = c.slice(1); kind = null; } else { kind = c; tag = null; } v.redraw(); }, { line: true, label: '分類' })) : null,
        hits.length ? h('div.cl-wall', { key: 'wall' }, columns(hits.slice(0, most), wide ? 3 : 2).map((c, i) => h('div', { key: 'c' + i }, c.map((x) => tile(app, x, open))))) : empty({ small: true, title: '沒有符合的收藏' }),
        hits.length > most ? h('div.nt-more', btn('更多', () => { most += 40; v.redraw(); }, { small: true })) : null];
    });
  });
}

function detail(app, id) {
  const s = app.store;
  app.page((v) => {
    const get = () => s.get(id), fail = oops(app, () => v.redraw());
    const own = (x) => x.author === app.me || app.lead;
    v.right(app.more(() => { const x = get(); if (!x) return []; const ro = locked(app); return [x.data.url && { icon: 'copy', label: '複製網址', run: async () => app.toast(await copy(x.data.url) ? '已複製' : '沒有複製成功') }, x.state === 'text' && { icon: 'copy', label: '複製', run: async () => app.toast(await copy(x.body) ? '已複製' : '沒有複製成功') }, !ro && own(x) && { icon: 'pencil', label: '編輯', run: () => compose(app, x) },
      !ro && own(x) && { icon: 'trash', label: '刪除', bad: true, run: async () => { try { await s.drop(id); v.close(); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }); } catch (e) { fail(e); } } }]; }, { share: () => { const x = get(); return { id, title: x.title || plain(x.body, 40) || host(x.data.url) || '圖片' }; } }));
    const speak = async () => { const x = get(), was = myMark(x, 'say')?.t || '', t = await app.stage.ask({ title: '留一句', value: was, multi: true, max: 140, placeholder: '想到什麼' }); if (t != null) s.mark(id, 'say', t ? { t } : null).catch(fail); };
    v.draw(() => {
      const x = get(); if (!x) { v.foot(); return empty({ icon: 'bookmark', title: '這個收藏不在了', action: { label: '回收藏夾', kind: 'ghost', onclick: () => v.stage.back() } }); }
      const says = marks(x, 'say'), likes = marks(x, 'like'), mine = !!myMark(x, 'like'), ro = locked(app), said = !!myMark(x, 'say');
      v.title({ link: '網站', pic: '圖片', text: '句子' }[x.state] || '收藏');
      v.foot(ro ? null : [h('button.cl-like', { class: 'fit', 'aria-pressed': mine, 'aria-label': '喜歡', onclick: () => s.mark(id, 'like', !mine).catch(fail) }, icon('heart', mine ? 'fill' : undefined), likes.length ? h('span', String(likes.length)) : null), x.state === 'link' ? btn('留一句', speak, { class: 'fit' }) : btn(said ? '改我的話' : '留一句', speak, { kind: 'main' }), x.state === 'link' ? h('a.so-btn.main', { href: safeURL(x.data.url) || undefined, target: '_blank', rel: 'noopener noreferrer' }, icon('external-link'), h('span', '打開')) : null]);
      return [lockBar(app),
        x.state === 'pic' ? h('div.cl-pics', { class: x.data.pics.length > 1 && 'many' }, x.data.pics.map((p, i) => h('button', { key: p, keep: true, 'aria-label': '看大圖', onclick: () => app.stage.viewer(get().data.pics.map((z) => ({ src: () => blobURL(z), text: get().title })), i) }, img(p)))) : null,
        x.state === 'text' ? h('blockquote.cl-quote', h('p', x.body), x.data.from ? h('cite', '— ', x.data.from) : null) : null,
        x.state === 'link' ? h('div.cl-site', h('small', name(host(x.data.url))), h('h2', x.title || host(x.data.url)), h('p.url', { 'data-no-hans': '' }, x.data.url)) : x.state === 'pic' && x.title ? h('h2.cl-cap', x.title) : null,
        x.state !== 'text' && x.body ? h('p.cl-why', x.body) : null,
        x.data.tags?.length ? h('div.nt-taglist', x.data.tags.map((t) => h('span.cl-tag', { key: t }, '#' + t))) : null,
        h('p.cl-by', who(app, x.author), '・', time.day(x.made)),
        says.length ? section('留言', { key: 'says' }, h('div.cl-says', says.sort((a, b) => a.at - b.at).map((m) => h('div', { key: m.p }, avatar(app.room.person(m.p), 32), h('span', h('small', who(app, m.p)), h('p', m.v?.t || '')))))) : null];
    });
  });
}

/** 新增或修改。seed：{ text } 或 { state, url, title, body }，從聊天存過來的時候用 */
export async function compose(app, x, seed) {
  const g = seed?.text ? guess(seed.text) : seed || {}, f = { state: x?.state || g.state || 'link', url: x?.data.url || g.url || '', title: x?.title || g.title || '', body: x?.body || g.body || '', from: x?.data.from || g.from || '', pics: [...(x?.data.pics || g.pics || [])], ratio: x?.data.ratio || g.ratio, tags: [...(x?.data.tags || [])] }, s = app.store, known = [...new Set(s.list('clip').flatMap((c) => c.data.tags || []))];
  let same = null; const check = () => { const u = safeURL(f.url.trim()), hit = u && s.list('clip').find((c) => c.data.url === u && c.id !== x?.id); if (hit !== same) { same = hit; l.redraw(); } };
  const take = (t) => { const r = guess(t); if (r.state === 'link' && t.trim() !== r.url) { f.url = r.url; f.title ||= r.title; l.redraw(); const el = l.body.querySelector('.cl-url'); if (el) el.value = r.url; } else f.url = t; check(); };
  const pics = app.run(async () => { const got = await pickPhotos({ max: 9 - f.pics.length, side: 1600, bytes: 900000 }); for (const p of got) { f.pics.push(await putBlob(app.room.id, p.data, p.name)); if (f.pics.length === 1) f.ratio = +(p.w / p.h).toFixed(3); l.redraw(); } });
  const l = app.stage.sheet({ title: x ? '編輯收藏' : '收藏', body: () => [
    x ? null : segmented([['link', '網站'], ['pic', '圖片'], ['text', '句子']], f.state, (t) => { f.state = t; l.redraw(); if (t === 'pic' && !f.pics.length) pics(); }, { name: 'cl-kind', key: 'kind' }),
    f.state === 'link' ? [h('div.so-fld', { key: 'url' }, h('label', { for: 'cl-url' }, h('span', '網址')), h('input.so-in1.cl-url', { id: 'cl-url', type: 'url', inputmode: 'url', value: f.url, placeholder: '貼上網址', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'data-no-hans': '', oninput: (e) => take(e.currentTarget.value) }), same ? h('p.err', '已經收藏過：' + (same.title || host(same.data.url))) : null),
      field('標題', input({ value: f.title, placeholder: safeURL(f.url.trim()) ? host(f.url.trim()) : '輸入標題', max: 120, oninput: (t) => { f.title = t; } }), { key: 'title' })]
      : f.state === 'pic' ? [h('div.so-fld', { key: 'pics' }, h('div.lb', '圖片'), h('div.cl-pick', f.pics.map((p) => h('span', { key: p, keep: true }, img(p), iconBtn('x', '拿掉這張', () => { f.pics.splice(f.pics.indexOf(p), 1); l.redraw(); }))), f.pics.length < 9 ? h('button', { key: 'add', onclick: pics, 'aria-label': '選照片' }, icon('image-plus', 24)) : null)), field('標題', input({ value: f.title, placeholder: '可以不寫', max: 120, oninput: (t) => { f.title = t; } }), { key: 'title' })]
        : [field('句子', area({ value: f.body, max: 2000, placeholder: '輸入句子', rows: 4, oninput: (t) => { f.body = t; } }), { key: 'text' }), field('出處', input({ value: f.from, placeholder: '書名、作者', max: 80, oninput: (t) => { f.from = t; } }), { key: 'from' })],
    f.state === 'text' ? null : field('為什麼喜歡', area({ value: f.body, max: 1000, rows: 2, placeholder: '想說的話', oninput: (t) => { f.body = t; } }), { key: 'why' }),
    tagField(f.tags, known, (t) => { f.tags = t; l.redraw(); })
  ], foot: () => [btn(x ? '儲存' : '收藏', app.run(async () => {
    const url = f.state === 'link' ? safeURL(f.url.trim().replace(/^http:\/\//i, 'https://').replace(/^(?!https:\/\/)/, 'https://')) : ''; if (f.state === 'link' && !url) throw new Error('網址要是 https 開頭的完整網址。'); if (f.state === 'pic' && !f.pics.length) throw new Error('先選一張照片。'); if (f.state === 'text' && !f.body.trim()) throw new Error('句子還沒寫。');
    const patch = { state: f.state, title: f.state === 'text' ? '' : f.title.trim() || (url ? host(url) : ''), body: f.body.trim(), data: { url: url || null, from: f.state === 'text' ? f.from.trim() || null : null, pics: f.state === 'pic' ? f.pics : null, ratio: f.state === 'pic' ? f.ratio : null, tags: f.tags.length ? f.tags : null } };
    if (x) await s.save(x.id, patch); else { for (const k in patch.data) if (patch.data[k] == null) delete patch.data[k]; await s.add('clip', patch); } l.close(true);
  }), { kind: 'main' })] });
  return l.done;
}

export default {
  open(app, item) { home(app); const x = item && app.store.get(item); if (x) queueMicrotask(() => detail(app, x.id)); else if (item) app.toast('這個收藏已經不在了'); },
  brief(app) { const x = app.store.list('clip').sort((a, b) => b.made - a.made)[0]; return x ? '最近：' + (x.title || plain(x.body, 20) || '一張圖片') : ''; }
};
