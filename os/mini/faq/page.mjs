// 手冊裡的一頁：上面是問題，下面是回答。正解印成正文，其他的排在後面。
import { h, icon, iconBtn, btn, area, avatar, row, list, pic, time, copy } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { blobURL, pickPhotos, putBlob } from '../../social/media.mjs';
import { marks, myMark } from '../store.mjs';
import { catOf, numbers, answers, contents, tones, ups } from './book.mjs';
import { editAsk, editReply } from './write.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
/** 一段話：網址可以點，換行照原樣 */
export function text(t) {
  const out = []; let at = 0; for (const m of String(t).matchAll(/https?:\/\/[^\s<>"'，。！？、；：（）「」『』【】《》]+/g)) { let u = null; try { u = new URL(m[0]); } catch { continue; } if (m.index > at) out.push(t.slice(at, m.index)); out.push(h('a', { key: m.index, href: u.href, target: '_blank', rel: 'noopener noreferrer' }, u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? decode(u.pathname).slice(0, 24) + (u.pathname.length > 24 ? '…' : '') : ''))); at = m.index + m[0].length; } if (at < t.length) out.push(t.slice(at)); return out;
}
const decode = (s) => { try { return decodeURI(s); } catch { return s; } };
export const photos = (stage, ids, what) => (ids?.length ? h('div.faq-pics', { key: 'pics', class: 'n' + Math.min(4, ids.length) }, ids.map((id, i) => pic(() => blobURL(id), { key: id, ratio: ids.length > 1 ? 1 : 4 / 3, alt: what + '的第 ' + (i + 1) + ' 張照片', onclick: () => stage.viewer(ids.map((k) => ({ src: () => blobURL(k) })), i) }))) : null);
/** 「問」「答」兩個大字 */
export const glyph = (t, cls) => h('i.faq-mark', { class: cls, 'aria-hidden': 'true' }, t);
/** 寫東西的地方要放的照片：最多四張 */
export const tray = (app, ids, set) => (ids.length ? h('div.faq-tray', { key: 'tray' }, ids.map((id, i) => h('span', { key: id }, pic(() => blobURL(id), { ratio: 1 }), h('button', { 'aria-label': '拿掉第 ' + (i + 1) + ' 張照片', onclick: () => set(ids.filter((k) => k !== id)) }, icon('x', 13))))) : null);
export const addPhotos = (app, get, set) => app.run(async () => { const room = 4 - get().length; if (room < 1) { app.toast('最多放四張照片'); return; } for (const p of await pickPhotos({ max: room, side: 1280 })) { const id = await putBlob(app.room.id, p.data, '問答'); set([...get(), id]); } });

export function openAsk(app, first, at = null) {
  const s = app.store, stage = app.stage, key = () => 'draft:mini.faq.' + id; let id = first, say = '', pics = [], show = at;
  const load = () => { const d = prefs.peek(key()); say = d?.say || ''; pics = d?.pics || []; }, keep = () => { const has = say.trim() || pics.length; if (has || prefs.peek(key())) prefs.set(key(), has ? { say, pics } : null); };
  load();
  return app.page((v) => {
    v.el.classList.add('faq-view'); v.title('問答區', { sub: app.room.title }); v.on(keep); const fail = (e) => stage.fail(e);
    v.draw(() => {
      const x = s.get(id); if (x?.kind !== 'ask') { v.right(); v.foot(); return h('div.so-empty', h('h2', '這一題不在了'), h('p', '問的人可能把它刪掉了。'), btn('回到目錄', () => v.close(), { kind: 'ghost' })); }
      const asks = s.list('ask'), by = answers(asks, s.list('reply')), all = by.get(id), best = all.find((r) => r.id === x.data.best), rest = all.filter((r) => r !== best), star = !!myMark(x, 'star'), mine = x.author === app.me, may = mine || app.lead, no = numbers(asks), cat = catOf(x), wish = ups(x), me = !!myMark(x, 'up');
      v.right(iconBtn('bookmark', star ? '拿掉書籤' : '夾一張書籤', () => s.mark(id, 'star', star ? null : true).catch(fail), { on: star, fill: star }), iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, menu(s.get(id), by))));
      foot();
      if (show) requestAnimationFrame(() => { const el = v.inner.querySelector(`[data-r="${show}"]`); if (el) { show = null; el.scrollIntoView({ block: 'center' }); el.classList.add('here'); setTimeout(() => el.classList.remove('here'), 1600); } });
      const foot_ = (r) => { const n = ups(r), on = !!myMark(r, 'up'), own = r.author === app.me; return h('footer', avatar(app.room.person(r.author), 28), h('span.w', h('b.so-clip', { 'data-no-hans': '' }, own ? '我' : app.room.nameOf(r.author)), h('small', time.ago(r.made))),
        may && !best && h('button.faq-act', { key: 'pick', onclick: () => choose(r) }, '選成正解'),
        h('button.faq-up', { key: 'up', 'aria-pressed': on, 'aria-label': (own ? '有 ' + n + ' 個人覺得有用' : on ? '有用，再按一下取消' : '這個回答有用') + (n ? '，' + n + ' 個人' : ''), disabled: own && !n, onclick: () => (own ? fans(r) : s.mark(r.id, 'up', on ? null : true).catch(fail)) }, h('span', '有用'), n > 0 && h('b', String(n))),
        iconBtn('more', '這個回答的選項', (e) => stage.menu(e.currentTarget, replyMenu(x, r, r === best)), { class: 'mo' })); };
      const answer = (r, top) => h('section.faq-a', { key: r.id, 'data-r': r.id, class: top && 'best' }, glyph('答'), h('div.tx', r.body && h('div.faq-text', { 'data-no-hans': '' }, text(r.body)), photos(stage, r.data.pics, '回答')), top && h('span.faq-seal', { 'aria-label': '正解' }, h('i', '正'), h('i', '解')), foot_(r));
      const order = contents(asks, by).flatMap((g) => g.rows), i = order.findIndex((q) => q.id === id), sides = [order[i - 1], order[i + 1]], turn = (q, dir) => q && h('button', { key: dir, class: dir, onclick: () => go(q.id, dir) }, icon(dir === 'prev' ? 'chevron-left' : 'chevron-right', 18), h('span', h('small', dir === 'prev' ? '上一題' : '下一題'), h('b.so-clip', { 'data-no-hans': '' }, q.title)));
      return h('div.faq-desk', { class: 'one' }, h('article.faq-sheet', { key: 'p', class: tones(asks).get(cat) }, star && h('span.faq-ribbon', { key: 'rib', 'aria-hidden': 'true' }),
        h('div.faq-spread', h('div.faq-left', { key: 'l' }, h('p.faq-run', cat ? h('span.ct', { 'data-no-hans': '' }, cat) : h('span'), h('span', '第 ' + no.get(id) + ' 問')),
          h('section.faq-q', glyph('問', 'q'), h('div.tx', h('h2', { 'data-no-hans': '' }, x.title), x.body && h('div.faq-text', { 'data-no-hans': '' }, text(x.body)), photos(stage, x.data.pics, '問題')),
            h('footer', avatar(app.room.person(x.author), 28), h('span.w', h('b.so-clip', { 'data-no-hans': '' }, mine ? '我' : app.room.nameOf(x.author)), h('small', time.ago(x.made))), h('button.faq-up', { 'aria-pressed': me, 'aria-label': '我也想知道' + (wish ? '，' + wish + ' 個人' : ''), disabled: mine && !wish, onclick: () => (mine ? fans(x) : s.mark(id, 'up', me ? null : true).catch(fail)) }, h('span', '我也想知道'), wish > 0 && h('b', String(wish)))))),
        h('div.faq-right', { key: 'r' }, best && answer(best, true), rest.length > 0 && h('h3', { key: 'h' }, best ? '還有 ' + rest.length + ' 個回答' : rest.length + ' 個回答'), rest.map((r) => answer(r)),
          !all.length && h('div.faq-none', { key: 'no' }, glyph('答', 'none'), h('div', h('p', '還沒有人答。'), h('button.faq-act', { onclick: app.run(() => app.share(x, ('問大家：' + x.title).slice(0, 60))) }, '發到聊天問大家'))))),
        order.length > 1 && h('nav.faq-turn', { key: 'n', class: sides.includes(undefined) && 'one', 'aria-label': '翻到別題' }, turn(sides[0], 'prev'), turn(sides[1], 'next'))));
    });
    // 翻到別題：寫到一半的回答留在原來那一題
    const go = (to, dir) => { keep(); id = to; load(); v.redraw.now(); v.body.scrollTo({ top: 0 }); if (!still()) v.inner.querySelector('.faq-sheet')?.animate([{ transform: `translate3d(${dir === 'next' ? 22 : -22}px,0,0)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }); };
    const choose = (r) => s.save(id, { state: 'done', data: { best: r.id } }, { force: true }).then(() => v.body.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' }), fail);
    const fans = (r) => { const l = stage.sheet({ title: r.kind === 'ask' ? '也想知道的人' : '覺得有用的人', body: () => list(marks(s.get(r.id) || r, 'up').map((m) => { const p = app.room.person(m.p); return row({ key: m.p, person: p, title: p.me ? '我' : app.room.nameOf(m.p), value: time.ago(m.at) }); })) }), off = s.on(() => l.redraw()); l.done.then(off); };

    // ---- 寫回答 ----
    const add = addPhotos(app, () => pics, (l) => { pics = l; v.redraw(); });
    const send = app.run(async () => {
      const t = say.trim(), ph = pics, to = id; if (!t && !ph.length) return; say = ''; pics = []; const p = s.add('reply', { parent: to, body: t, data: ph.length ? { pics: ph } : {} }); show = p.id; keep(); v.redraw.now();
      try { await p; } catch (e) { if (id === to && !say.trim()) { say = t; pics = ph; v.redraw(); } else prefs.set('draft:mini.faq.' + to, { say: t, pics: ph }); throw e; }
    });
    const foot = () => v.foot(h('div.faq-reply', { key: 'reply' }, tray(app, pics, (l) => { pics = l; v.redraw(); }), h('div', iconBtn('image-plus', '放照片', add), area({ value: say, rows: 1, tall: 168, max: 6000, placeholder: '寫下你的回答', label: '寫下你的回答', key: 'say' + id, oninput: (t) => { const had = !!say.trim(); say = t; if (had !== !!t.trim()) v.redraw(); } }), iconBtn('send', '送出回答', send, { disabled: !say.trim() && !pics.length }))));
    v.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing && e.target.closest?.('.faq-reply')) { e.preventDefault(); v.el.querySelector('.faq-reply .so-ib:last-child')?.click(); } });

    const menu = (x, by) => { const mine = x.author === app.me, may = mine || app.lead, all = by.get(id) || []; return [
      app.lead && { icon: x.data.pin ? 'pin-off' : 'pin', label: x.data.pin ? '不釘在前面了' : '釘在最前面', run: () => s.save(id, { data: { pin: x.data.pin ? null : true } }, { force: true }).catch(fail) },
      may && { icon: 'pencil', label: '編輯', run: () => editAsk(app, x) }, { icon: 'send', label: '發到聊天', run: () => app.share(x).catch(fail) },
      { icon: 'copy', label: '複製這一題', run: () => copy(['問：' + x.title, x.body, ...all.map((r) => (r.id === x.data.best ? '正解：' : '答：') + r.body)].filter(Boolean).join('\n')).then((ok) => app.toast(ok === false ? '這台裝置不能複製' : '複製好了')) },
      may && '-', may && { icon: 'trash', label: '刪除', bad: true, sub: all.length ? '回答也會一起刪掉' : null, run: () => { v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(x.id).catch(fail) } }), fail); } }
    ]; };
    const replyMenu = (x, r, best) => { const own = r.author === app.me; return [
      (x.author === app.me || app.lead) && (best ? { icon: 'undo', label: '不選它了', run: () => s.save(id, { state: '', data: { best: null } }, { force: true }).catch(fail) } : { icon: 'stamp', label: '選成正解', run: () => choose(r) }),
      ups(r) > 0 && { icon: 'users', label: '誰覺得有用', run: () => fans(r) }, own && { icon: 'pencil', label: '編輯', run: () => editReply(app, r) }, r.body && { icon: 'copy', label: '複製', run: () => copy(r.body).then((ok) => app.toast(ok === false ? '這台裝置不能複製' : '複製好了')) },
      (own || app.lead) && '-', (own || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: () => s.drop(r.id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(r.id).catch(fail) } }), fail) }
    ]; };
  });
}
