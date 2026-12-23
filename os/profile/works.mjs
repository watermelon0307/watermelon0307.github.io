// 作品牆：openWorks(stage, { user, mine }) 全部、openWork(stage, { id }) 看一件、openWorkEdit(stage, { work, done }) 新增與編輯。
// 圖片用本來的比例；可以從 OC 圖鑑、長文章、流光畫室帶進來（本人自己選，帶進來之後還能改）。
import { h, icon, btn, iconBtn, textBtn, list, row, section, field, input, area, chips, segmented, stepper, empty, waiting, broken, name, nameOf, pic, css, time } from '../social/kit.mjs';
import { rpc, uuid, minor, pid } from '../social/net.mjs';
import { mediaURL, putMedia, pickPhotos } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { sortable } from '../social/group-kit.mjs';
import { justify, workFace, WORK, PROG, progOf, isHTTPS } from './homekit.mjs';
await css(import.meta.url, './home.css');

const OWN = { orig: '原創', fan: '二創', with: '共同創作' }, SEE = { all: '公開', friends: '好友', me: '僅自己可見' };
const isPic = (f) => !f.gone && String(f.mime || 'image/').startsWith('image/'), first = (w) => w.media?.find(isPic), ratio = (w) => { const f = first(w); return f?.w && f?.h ? Math.max(.5, Math.min(2.4, f.w / f.h)) : .82; };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

export function openWorks(stage, { user, mine } = {}) {
  return stage.push((v) => {
    let l = null, n = 0, err = null, more = false; const id = mine ? null : user?.id; v.title(mine ? '我的作品' : h('span', name(nameOf(user)), '的作品'), { big: true });
    const get = (skip) => rpc('works', { p_user: id, p_skip: skip });
    // 從一件作品回來、或改完一件：原本看到第幾件就重讀到第幾件，不會縮回第一頁
    const load = async (add) => { try { const r = await get(add ? l.length : 0); while (!add && l && r.l.length < Math.min(l.length, r.n)) { const x = await get(r.l.length), rest = x.l.filter((y) => !r.l.some((z) => z.id === y.id)); if (!rest.length) break; r.l.push(...rest); } l = add ? [...l, ...r.l.filter((x) => !l.some((y) => y.id === x.id))] : r.l; n = r.n; more = l.length < n && r.l.length > 0; err = null; } catch (e) { err = e; } if (v.alive) v.redraw(); };
    const make = () => openWorkEdit(stage, { done: () => load() });
    const sort = () => { const s = stage.sheet({ title: '排列作品', body: () => h('div.so-list', { role: 'group', key: 'sort', ref: sortable('.so-row', (ids) => { l.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); rpc('work_sort', { p_ids: ids }).catch((e) => stage.fail(e)); v.redraw(); }) }, l.map((w) => h('div.so-row', { key: w.id, 'data-id': w.id }, h('span.so-row-x', h('b.so-clip', { 'data-no-hans': '' }, w.title)), h('button.so-ib', { 'data-grip': '', 'aria-label': '拖曳排序' }, icon('grip-vertical'))))) }); return s; };
    v.onShow(() => load());
    v.draw(() => {
      v.right(mine && l?.length > 1 && iconBtn('list-ordered', '排列', sort), mine && iconBtn('plus', '新增作品', make));
      if (!l) return err ? broken(err, () => load()) : waiting(); if (!l.length) return empty({ icon: 'palette', title: '還沒有作品', action: mine && { label: '新增作品', onclick: make } });
      const w = Math.min(680, v.body.clientWidth - 40);
      return [h('div.hm-wall.wk-all', { key: 'w' }, justify(l, w, 190, ratio).map(([r, sum]) => h('div', { key: r.map((x) => x[0].id).join(), style: { width: Math.min(1, sum * 260 / w) * 100 + '%' } }, r.map(([x, q]) => h('button', { key: x.id, style: { flex: `${q} ${q} 0` }, 'aria-label': x.title, onclick: () => openWork(stage, { id: x.id, done: () => load() }) }, h('span.pp', { style: { aspectRatio: String(q) } }, workFace(x)), first(x) && h('b.so-clip', { 'data-no-hans': '' }, x.title), mine && x.see !== 'all' && h('small', SEE[x.see])))))),
        more && h('div.wk-more', { key: 'm' }, btn('更多', stage.run(() => load(true))))];
    }); load();
  });
}

export function openWork(stage, { id, done } = {}) {
  return stage.push((v) => {
    let w = null, err = null, busy = false; v.title('');
    const load = async () => { try { w = await rpc('work', { p_id: id }); err = null; } catch (e) { err = e; } if (v.alive) v.redraw(); };
    const like = async () => { if (busy) return; busy = true; const was = { liked: w.liked, likes: w.likes }; w.liked = !w.liked; w.likes += w.liked ? 1 : -1; v.redraw(); try { Object.assign(w, await rpc('work_like', { p_id: id, p_on: w.liked })); } catch (e) { Object.assign(w, was); stage.fail(e); } busy = false; if (v.alive) v.redraw(); };
    const drop = async () => { if (!(await stage.confirm({ title: '刪除「' + w.title + '」？', text: '作品與收到的喜歡都會刪除，無法復原。', ok: '刪除', danger: true }))) return; await rpc('work_drop', { p_id: id }); done?.(); v.close(); stage.toast('已刪除'); };
    const menu = (e) => stage.menu(e.currentTarget, w.mine ? [{ icon: 'pencil', label: '編輯', run: () => openWorkEdit(stage, { work: w, done: () => { load(); done?.(); } }) }, { icon: 'trash', label: '刪除', bad: true, run: () => drop().catch((x) => stage.fail(x)) }] : [{ icon: 'flag', label: '檢舉', run: () => go(stage, 'report', { user: w.owner.id, kind: 'work', ref: w.id, name: nameOf(w.owner) }) }]);
    v.draw(() => {
      if (!w) return err ? broken(err, load) : waiting(); if (w.gone) return empty({ icon: 'palette', title: '這件作品已經看不到了' });
      v.right(iconBtn('more', '更多', menu)); const ps = w.media.filter(isPic), see = ps.map((f) => ({ src: () => mediaURL(f.id), text: w.title })), p = w.prog || {}, bar = p.n != null && p.of > 0;
      return h('article.wk-one', { key: 'one' },
        ps.map((f, i) => h('button.im', { key: f.id, 'aria-label': '看大圖', onclick: () => stage.viewer(see, i) }, pic(() => mediaURL(f.id), { key: f.id, keep: true, ratio: f.w && f.h ? f.w / f.h : undefined, alt: '' }))),
        h('header', { key: 'h' }, h('p.k', WORK[w.kind] + '　' + OWN[w.own]), h('h1', { 'data-no-hans': '' }, w.title), !w.mine && h('button.by', { onclick: () => go(stage, 'home', { user: w.owner.id }) }, name(nameOf(w.owner)))),
        (bar || progOf(p)) && h('div.pg', { key: 'pg' }, bar && h('span.so-prog', h('i', { style: { transform: `scaleX(${Math.min(1, p.n / p.of)})` } })), h('small', progOf(p))),
        w.body && h('div.hm-text', { key: 'b' }, w.body.split(/\n{2,}/).map((t, i) => h('p', { key: i, 'data-no-hans': '' }, t))),
        w.tags.length > 0 && h('p.tg', { key: 't', 'data-no-hans': '' }, w.tags.map((t) => '#' + t).join('　')),
        isHTTPS(w.link) && h('a.ln', { key: 'l', href: w.link, target: '_blank', rel: 'noopener noreferrer nofollow' }, icon('external-link', 17), h('span.so-clip', { 'data-no-hans': '' }, host(w.link))),
        h('footer', { key: 'f' }, w.mine ? h('span.lk', icon('heart', 18), w.likes + ' 個喜歡') : h('button.lk', { class: w.liked && 'on', 'aria-pressed': !!w.liked, onclick: like }, icon('heart', w.liked ? 'fill' : 18), w.likes ? String(w.likes) : '喜歡'), h('time', time.fullDate(w.born)), w.mine && w.held && h('span.held', '因檢舉暫時只有你看得到')));
    }); load();
  });
}

// ---------- 帶進來 ----------
const readDB = (dbn) => new Promise((ok) => { const go2 = () => { const r = indexedDB.open(dbn); let fresh = false; r.onupgradeneeded = () => { fresh = true; r.transaction.abort(); }; r.onerror = () => ok(null); r.onsuccess = () => { if (fresh) { r.result.close(); ok(null); } else ok(r.result); }; }; if (indexedDB.databases) indexedDB.databases().then((l) => (l.some((x) => x.name === dbn) ? go2() : ok(null)), go2); else go2(); });
const SRC = {
  oc: ['OC 圖鑑', async () => { const [{ den }, o] = await Promise.all([import('../den/store.mjs'), import('../den/ocs.mjs')]); await den.ready(); return o.ocs().map((x) => ({ id: x.id, t: x.name, s: '角色', img: x.cover ? () => den.imageURL(x.cover) : null, put: () => ({ kind: 'oc', title: x.name, body: String(x.story || '').slice(0, 2000) }) })); }],
  article: ['長文章', async () => { const r = await rpc('moments', { p_who: pid(), p_limit: 40 }); return r.list.filter((m) => m.type === 'article' && m.by === pid()).map((m) => ({ id: String(m.id), t: m.data?.title || '未命名', s: time.date(m.at), img: m.data.cover ? () => mediaURL(m.data.cover) : null, put: async () => { const full = await rpc('moment', { p_id: m.id }).catch(() => null); return { kind: 'novel', title: m.data?.title || '', body: String(full?.text || '').replace(/^\s*(#{1,6}|>|[-*])\s+/gm, '').replace(/[*`_]{1,3}/g, '').trim().slice(0, 2000) }; } })); }],
  lumina: ['流光畫室', async () => { const db = await readDB('lumina-art-studio'); if (!db) return []; const l = await new Promise((ok) => { try { const q = db.transaction('meta').objectStore('meta').getAll(); q.onsuccess = () => ok(q.result || []); q.onerror = () => ok([]); } catch { ok([]); } }); db.close(); return l.filter((m) => /^data:image\//.test(m.thumb || '')).sort((a, b) => b.updated - a.updated).map((m) => ({ id: String(m.id), t: m.name || '未命名', s: time.date(m.updated), img: () => m.thumb, small: true, put: () => ({ kind: 'art', title: m.name || '' }) })); }]
};
async function bring(stage) {
  const k = await stage.choose({ title: '帶入作品', items: [{ id: 'oc', title: 'OC 圖鑑', icon: 'sparkles' }, { id: 'article', title: '長文章', icon: 'book-open' }, { id: 'lumina', title: '流光畫室', icon: 'palette', sub: '帶入縮圖，可再換成原圖' }] }); if (!k) return null;
  let l = null, err = null; const s = stage.sheet({ title: SRC[k][0], body: () => (err ? broken(err) : !l ? waiting() : !l.length ? empty({ small: true, title: '這裡還沒有內容' }) : h('div.wk-from', l.map((x) => h('button', { key: x.id, onclick: () => s.close(x) }, x.img ? pic(x.img, { key: x.id, keep: true, ratio: 1 }) : h('span.no', { 'data-no-hans': '' }, [...x.t][0] || '？'), h('b.so-clip', { 'data-no-hans': '' }, x.t), h('small', x.s))))) });
  SRC[k][1]().then((r) => { l = r; s.redraw(); }, (e) => { err = e; s.redraw(); }); const x = await s.done; if (!x?.put) return null;
  const d = await x.put(), out = { ...d, src: { k, id: x.id.slice(0, 40) }, files: [] }; if (x.img) try { const b = await (await fetch(await x.img())).blob(); if (b.type.startsWith('image/')) { const q = await createImageBitmap(b); out.files.push({ b, w: q.width, h: q.height }); q.close(); } } catch { /* 圖拿不到就只帶文字 */ } return out;
}

export function openWorkEdit(stage, { work, done } = {}) {
  const d = work ? { ...structuredClone(work), media: work.media.filter((f) => !f.gone) } : { kind: 'art', title: '', body: '', link: '', media: [], prog: {}, tags: [], own: 'orig', see: 'all', src: {} }, id = work?.id || uuid();
  return stage.push((v) => {
    let was = JSON.stringify(d), up = 0; v.title(work ? '編輯作品' : '新增作品'); const dirty = () => JSON.stringify(d) !== was;
    v.guard(async () => { if (!dirty()) return true; return stage.confirm({ title: '還沒儲存', text: '離開後這次的修改不會保留。', ok: '不儲存', danger: true }); });
    const add = async (files) => { for (const f of files) { if (d.media.length >= 9) break; up++; v.redraw(); try { const mid = await putMedia(f.b || f.blob || f.data, { name: f.name || '', w: f.w, h: f.h }); d.media.push({ id: mid, w: f.w, h: f.h, mime: 'image/jpeg' }); } finally { up--; v.redraw(); } } };
    const pickSome = stage.run(async () => add(await pickPhotos({ max: 9 - d.media.length, side: 1600 })));
    const from = stage.run(async () => { const x = await bring(stage); if (!x) return; const { files, ...o } = x; Object.assign(d, o, { title: [...o.title].slice(0, 60).join('') }); v.redraw(); await add(files); });
    const save = stage.run(async () => { if (up) return stage.toast('圖片還在上傳'); d.title = d.title.trim(); if (!d.title) { stage.toast('先寫作品名稱'); v.inner.querySelector('#wk-t')?.focus(); return; } if (d.link.trim() && !isHTTPS(d.link.trim())) return stage.toast('連結要用 https:// 開頭'); await rpc('work_save', { p_id: id, p_work: { ...d, media: d.media.map((f) => f.id), link: d.link.trim() } }); was = JSON.stringify(d); done?.(); v.ask = null; v.close(true); stage.toast('已儲存'); });
    v.right(textBtn('儲存', save));
    v.draw(() => [
      h('div.wk-pics', { key: 'p' }, d.media.map((f, i) => h('span', { key: f.id }, pic(() => mediaURL(f.id), { key: f.id, keep: true, ratio: 1 }), h('button', { 'aria-label': '移除圖片', onclick: () => { d.media.splice(i, 1); v.redraw(); } }, icon('x', 15)), i > 0 && h('button.first', { onclick: () => { d.media.unshift(...d.media.splice(i, 1)); v.redraw(); } }, '設為封面'))), Array.from({ length: up }, (_, i) => h('span.up', { key: 'u' + i }, icon('hourglass', 20))), d.media.length + up < 9 && h('button.add', { key: 'add', onclick: pickSome }, icon('image', 22), '加圖片')),
      !work && h('div.wk-bring', { key: 'br' }, btn('從別處帶入', from, { small: true, icon: 'upload' })),
      field('名稱', input({ id: 'wk-t', value: d.title, max: 60, oninput: (t) => { d.title = t; } }), { key: 't' }),
      field('類型', chips(Object.entries(WORK).map(([k, t]) => [k, k === 'other' ? '其他' : t]), d.kind, (k) => { d.kind = k; v.redraw(); }, { label: '類型' }), { key: 'k' }),
      field('創作聲明', segmented(Object.entries(OWN), d.own, (k) => { d.own = k; v.redraw(); }, { label: '創作聲明', name: 'own' }), { key: 'o' }),
      field('說明', area({ value: d.body, max: 2000, rows: 4, placeholder: '選填', oninput: (t) => { d.body = t; } }), { key: 'b' }),
      field('進度', h('div.wk-prog', { key: 'pg' }, segmented([['', '不顯示'], ...Object.entries(PROG)], d.prog.s || '', (k) => { d.prog = k ? { n: 1, u: '章', ...d.prog, s: k } : {}; v.redraw(); }, { label: '進度', name: 'pg' }), d.prog.s && h('div', { key: 'n' }, stepper(d.prog.n || 0, (n) => { d.prog.n = n; v.redraw(); }, { max: 9999, label: '現在到第幾' }), h('span', '共'), h('input.so-in1', { type: 'number', min: 0, max: 99999, inputmode: 'numeric', value: d.prog.of ?? '', placeholder: '未定', 'aria-label': '總數', oninput: (e) => { const n = parseInt(e.currentTarget.value, 10); if (n > 0) d.prog.of = n; else delete d.prog.of; } }), h('input.so-in1', { value: d.prog.u || '', maxlength: 6, 'aria-label': '單位', placeholder: '單位', oninput: (e) => { d.prog.u = e.currentTarget.value; } }))), { key: 'pgf' }),
      field('標籤', input({ value: d.tags.join(' '), placeholder: '用空格分開，最多 8 個', max: 140, oninput: (t) => { d.tags = t.split(/[\s,，、#]+/).filter(Boolean).slice(0, 8); } }), { key: 'tg' }),
      field('連結', input({ value: d.link, type: 'url', mode: 'url', placeholder: 'https://', max: 400, oninput: (t) => { d.link = t; } }), { key: 'l' }),
      section(null, { key: 's' }, list(row({ title: '誰可以看', value: SEE[minor() && d.see === 'all' ? 'friends' : d.see], onclick: async () => { const k = await stage.choose({ title: '誰可以看', value: d.see, items: Object.entries(SEE).filter(([x]) => x !== 'all' || !minor()).map(([x, t]) => ({ id: x, title: t })) }); if (k) { d.see = k; v.redraw(); } } })))
    ]);
  });
}
