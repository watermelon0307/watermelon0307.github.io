// 一則剪報攤開來看：剪貼簿的一頁。連結和文字是從報紙剪下來的一塊，句子是色紙，地點是信封，食譜是卡片；
// 旁邊是紅鉛筆寫的為什麼留著，最下面是傳閱欄，看過的人蓋一個章。打開就算看過了。
import { h, icon, btn, iconBtn, empty, copy, name, time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { marks } from '../store.mjs';
import { shot, mayEdit, frozen } from '../album/shot.mjs';
import { saveOne } from '../album/out.mjs';
import { chop, dice, inked, weigh } from '../wish/art.mjs';
import { KINDS, kindOf, neat, hostOf, tidy, unpack } from './read.mjs';
import { card, han, nameOf, paras, press, short, starred, toneOf, unread, upright, verse, who, widthOf } from './cards.mjs';
import { addSheet } from './add.mjs';
import { boxMenu } from './find.mjs';
import { print } from './print.mjs';

const go = (u) => { const t = tidy(u); if (t) window.open(t, '_blank', 'noopener'); },   // 對方存的網址也要再看一次，只開 http 和 https
   maps = (x) => (/^https?:/.test(x.data.url || '') && /map|goo\.gl/.test(x.data.url) ? x.data.url : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([x.title, x.body.replace(/^\s*\d{3,6}\s*/, '')].filter(Boolean).join(' ')));
/** 直排得下、讀得順嗎：中文的、沒有英文單字、不太長 */
const upOK = (t, n) => han(t) && !/[a-z]{4}/i.test(t) && weigh(t) <= n;

/** o.pick({ tag } 或 { box })：點了標籤、哪一疊，回到前一頁只看那些 */
export function openClip(app, id, o = {}) {
  const s = app.store; let told = false;
  return app.page((v) => {
    v.el.classList.add('clips-view', 'clips-one'); const ate = new Set(), width = widthOf(app, v), pick = (p) => { v.close(); o.pick(p); };
    const read = () => { const x = s.get(id); if (told || !x || frozen(app) || !unread(app, x)) return; told = true; s.mark(id, 'seen').catch(() => { told = false; }); };
    const star = (x) => s.mark(id, 'star', starred(x) ? null : true).catch((e) => app.stage.fail(e)), say = (t) => copy(t).then((ok) => app.toast(ok ? '複製好了' : '這台裝置不讓複製，長按文字試試看'));
    const whole = (x) => [x.title, x.body, x.data.by && '／' + x.data.by, x.data.url].filter(Boolean).join('\n');
    const menu = (x) => { const t = kindOf(x), may = !frozen(app) && mayEdit(app, x);
      return [may && { icon: 'pencil', label: '修改', run: () => addSheet(app, { x }) }, may && { icon: 'layers', label: '放進哪一疊', run: () => boxMenu(app, v.r.firstChild, x.data.box, (b) => s.save(id, { data: { box: b || null } }).catch((e) => app.stage.fail(e))) }, !frozen(app) && { icon: 'send', label: '發到聊天', run: () => app.share(x, nameOf(x).slice(0, 60)).catch((e) => app.stage.fail(e)) }, (t === 'text' || t === 'link') && { icon: 'image', label: '做成圖片', run: () => print(app, x) },
        t === 'photo' ? { icon: 'download', label: '存下來', run: app.run(() => saveOne(app, x, x.title || '收藏')) } : { icon: 'copy', label: '複製', run: () => say(whole(x)) }, !frozen(app) && x.author !== app.me && !unread(app, x) && { icon: 'eye-off', label: '標成沒看過', run: () => { told = true; s.mark(id, 'seen', null).then(() => v.close(), (e) => app.stage.fail(e)); } },
        may && '-', may && { icon: 'trash', label: '刪掉', bad: true, run: () => { v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch((e) => app.stage.fail(e)) } }), (e) => app.stage.fail(e)); } }]; };
    const foot = (x) => { const t = kindOf(x), main = t === 'link' ? btn('打開', () => go(x.data.url), { kind: 'main', icon: 'external-link' }) : t === 'quote' ? btn('做成圖片', () => print(app, x), { kind: 'main', icon: 'image' }) : t === 'place' ? btn('用地圖打開', () => go(maps(x)), { kind: 'main', icon: 'map-pin' }) : t === 'recipe' ? btn('複製材料', () => say(x.title + '\n' + unpack(x.body).mats.join('\n')), { kind: 'main', icon: 'copy' }) : t === 'photo' ? btn('看大圖', () => big(x), { kind: 'main', icon: 'maximize' }) : btn('複製', () => say(whole(x)), { kind: 'main', icon: 'copy' });
      return frozen(app) ? [main] : [btn(null, () => star(x), { icon: 'star', label: starred(x) ? '拿掉星號' : '加星號', class: ['fit', 'clips-star', starred(x) && 'on'], key: 'star' }), main]; };
    const big = (x) => app.stage.viewer([{ src: () => blobURL(x.data.blob), text: x.title }], 0), text1 = (t, o = {}) => h('p', { 'data-no-hans': '', ...o }, t);
    const line = (t, glyph, onclick, label) => h('button.url', { onclick, 'aria-label': label, 'data-no-hans': '' }, h('span', t), icon(glyph, 14)), web = (x) => (x.data.url && !/map|goo\.gl/.test(x.data.url) ? line(hostOf(x.data.url), 'external-link', () => go(x.data.url)) : null);

    // ---------- 每一種攤開來的樣子 ----------
    const cutting = (x, w) => {
      const link = kindOf(x) === 'link', pad = w > 420 ? 24 : 17, t = x.title || (link ? nameOf(x) : ''), up = t && upOK(t, 40) && (!x.body || upOK(x.body, 420)), p = up ? press(t, x.body, w - 2 * pad) : null;
      return [h('div.cut', { key: 'cut', class: link && 'link', style: { width: p ? Math.max(p.w + 2 * pad, link ? 210 : 150) + 'px' : null, padding: '15px ' + pad + 'px 20px', '--turn': ((dice(x.id, 11) - .5) * 1.8).toFixed(2) + 'deg' } }, h('i.pp', { 'aria-hidden': 'true' }), link ? h('small.from', { 'data-no-hans': '' }, hostOf(x.data.url)) : null, p ? p.node : [t ? h('h2', { key: 'h', 'data-no-hans': '' }, t) : null, paras(x.body).map((q, i) => text1(q, { key: i }))]), link ? line(x.data.url, 'copy', () => say(x.data.url), '複製連結') : web(x)];
    };
    const quote = (x, w) => {
      const n = weigh(x.body), W = Math.min(w, 440), v = upOK(x.body, 130) ? verse(x.body, W - 104, W * 1.08 - 70, [46, 40, 35, 31, 27, 24, 21, 19, 17.5], 1.55) : null;
      return h('div.say', { key: 'say', class: [toneOf(x), v && 'up'], style: { width: W + 'px', minHeight: v ? W * 1.08 + 'px' : null } }, h('i.q', { 'aria-hidden': 'true', 'data-audit': 'off' }, '「'), v ? upright(v.lines, v.size, 'big', v.size * 1.55) : text1(x.body, { class: n > 160 ? 's' : n > 80 ? 'm' : '' }), h('i.q.z', { 'aria-hidden': 'true' }, '」'), x.data.by ? (v && upOK(x.data.by, 24) ? upright(['／' + x.data.by.replace(/\s+/g, '')], 14.5, 'by') : h('small', { 'data-no-hans': '' }, '／' + x.data.by)) : null);
    };
    const photo = (x, w) => { const r = Math.max(.5, x.data.w / x.data.h || 1.2); return h('figure', { key: 'ph', style: { maxWidth: Math.round(Math.min(w, 560 * r)) + 'px' } }, h('button.im', { style: { aspectRatio: String(r) }, onclick: () => big(x), 'aria-label': '看大圖' }, shot(x, true)), h('figcaption', x.title ? h('span', { 'data-no-hans': '' }, x.title) : null, h('em', '圖／' + who(app, x.author)))); };
    const place = (x) => h('div.letter', { key: 'pl' }, h('span.clip.place', { 'aria-hidden': 'true' }, card(app, { ...x, data: { ...x.data, why: '' } }, { w: 224, max: 224 }).firstChild), h('div', h('h2', { 'data-no-hans': '' }, nameOf(x)), x.body ? line(x.body, 'copy', () => say(x.body), '複製地址') : null, web(x)));
    const recipe = (x) => { const r = unpack(x.body); return h('div.dish', { key: 'dish' }, h('h2', { 'data-no-hans': '' }, x.title), r.mats.length ? h('div.mats', { role: 'group', 'aria-label': '材料，點一下劃掉' }, r.mats.map((m, i) => h('button', { key: i, class: ate.has(i) && 'on', 'aria-pressed': ate.has(i), onclick: () => { if (!ate.delete(i)) ate.add(i); v.redraw(); }, 'data-no-hans': '' }, m))) : null, r.steps.length ? h('ol', r.steps.map((t, i) => h('li', { key: i, 'data-no-hans': '' }, t))) : null, web(x)); };
    const FORM = { link: cutting, text: cutting, quote, photo, place, recipe };

    /** 傳閱欄：剪的人先蓋，看過的人跟著蓋，底下寫哪一天 */
    const round = (x) => {
      const at = new Map(marks(x, 'seen').map((m) => [m.p, m.at])), cut = app.room.person(x.author), all = app.room.people.filter((p) => p.id !== x.author), read = all.filter((p) => at.has(p.id)), wait = all.filter((p) => !at.has(p.id)), show = [...read, ...wait].slice(0, 11), more = all.length - show.length;
      const cell = (p, on, day, key) => h('div', { key, class: on && 'in' }, h('b.so-clip', { 'data-no-hans': '' }, p.id === app.me ? '我' : app.room.nameOf(p.id)), h('span.st', on && !p.gone ? chop(app.room.nameOf(p.id), { size: 34, turn: dice(x.id + p.id) * 26 - 13 }) : null), h('small', day));
      return h('div.round', { key: 'round', role: 'group', 'aria-label': '傳閱。' + (read.length ? '看過的人：' + read.map((p) => who(app, p.id)).join('、') : '還沒有人看過') }, h('i', { 'aria-hidden': 'true' }, '傳閱'), h('div', cell(cut, true, '剪 ' + short(x.made), 'cut'), show.map((p) => cell(p, at.has(p.id), at.has(p.id) ? short(at.get(p.id)) : '還沒看', p.id)), more > 0 ? h('div', { key: 'more' }, h('b', '還有'), h('span.st', h('em', String(more))), h('small', '個人')) : null));
    };
    v.onShow(read); queueMicrotask(read);
    v.draw(() => {
      const x = neat(s.get(id)), W = width(); if (!x) { v.title('剪報'); v.right(); v.foot(); return empty({ icon: 'bookmark', title: '這一則拿掉了', text: '刪的人 30 天內可以復原。', action: { label: '看其他的', kind: 'ghost', onclick: () => v.close() } }); }
      const t = kindOf(x), z = W >= 760 ? [28, 34, 218] : W >= 500 ? [18, 30, 0] : [10, 18, 0], w = W - 2 * (z[0] + z[1]) - (z[2] ? z[2] + 38 : 0), box = s.get(x.data.box), stars = marks(x, 'star').map((m) => who(app, m.p)); v.title(KINDS[t][0]);
      v.right(iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, menu(x)))); v.foot(foot(x));
      const tags = x.data.tags, facts = [tags.length && h('div', { key: 't' }, h('dt', '標籤'), h('dd', tags.map((g) => (o.pick ? h('button.tg', { key: g, onclick: () => pick({ tag: g }), 'data-no-hans': '' }, '＃' + g) : h('span.tg', { key: g, 'data-no-hans': '' }, '＃' + g))))), box && h('div', { key: 'b' }, h('dt', '這一疊'), h('dd', o.pick ? h('button.tg', { onclick: () => pick({ box: box.id }), 'data-no-hans': '' }, box.title) : h('span.tg', { 'data-no-hans': '' }, box.title))), stars.length && h('div', { key: 's' }, h('dt', '加星號'), h('dd', { 'data-no-hans': '' }, stars.join('、')))].filter(Boolean);
      return h('div.clips-sheet', { key: 'sheet', class: [t, z[2] && 'two'], style: { margin: '0 ' + z[0] + 'px', padding: '0 ' + z[1] + 'px 26px', '--side': z[2] + 'px' } },
        h('div.clips-folio', { key: 'fo' }, h('span', name(who(app, x.author)), '剪的'), h('span', { 'data-no-hans': '' }, inked(time.dayKey(x.made)))), h('div.main', { key: 'main' }, FORM[t](x, w)),
        h('div.notes', { key: 'notes' }, x.data.why ? h('p.why', { key: 'why', 'data-no-hans': '' }, h('b', who(app, x.author)), x.data.why) : null, round(x), facts.length ? h('dl.meta', { key: 'meta' }, facts) : null));
    });
  });
}
