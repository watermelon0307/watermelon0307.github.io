// 看一則真人動態：從時間線、通知、聊天卡片打開。文章是一頁閱讀版面，其他是一則動態加留言。
//   openMoment(stage, { id, msg 從哪則聊天訊息打開, comment 要先看到的留言, write 直接留言 })
import { h, btn, iconBtn, icon, avatar, name, nameOf, empty, waiting, broken, time, area, paint } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';
import { md, mdReady, outline } from '../social/markdown.mjs';
import { go } from '../social/go.mjs';
import * as D from './data.mjs';
import { body, inside, minutes } from './body.mjs';
import { momentMenu, reportMoment } from './menu.mjs';

const media = (src) => { const id = /^media:([\w-]{36})$/.exec(src)?.[1]; return id ? () => mediaURL(id) : null; };
/** 文章的內文：圖片寫成 ![說明](media:編號)，只認自己上傳的；連結只收 https */
export const prose = (text, img = media) => h('div.md.long.mvx-prose', md(text, { img, breaks: true }));

export async function openMoment(stage, { id, msg, comment, write } = {}) {
  id = Number(id); await mdReady.catch(() => {});
  let m = D.row(id), error = null, to = null, text = '', fresh = false;
  return stage.push((v) => {
    const load = async () => { try { m = await D.one(id, msg); error = null; fresh = true; } catch (e) { error = e; if (e.code === 'LINK_NOT_FOUND') m = null; } if (v.alive) { draw(); if (comment) { v.redraw.now?.(); v.inner.querySelector('[data-c="' + comment + '"]')?.scrollIntoView({ block: 'center' }); comment = null; } } };
    const act = (fn) => fn().then(() => { m = D.row(id) || m; }).catch((e) => stage.fail(e));
    const more = async () => { const r = await momentMenu(stage, m, { open: (k, p) => go(stage, k, p), gone: () => v.close() }).catch((e) => stage.fail(e)); if (r && v.alive) { m = D.row(id) || m; draw(); } };
    const art = () => m?.type === 'article';
    function chrome() { v.title(m ? (art() ? '' : '動態') : '動態'); v.right(m && iconBtn('more', '更多', more)); }
    // ---- 留言 ----
    const send = stage.run(async () => { const t = text.trim(); if (!t) return; const back = to; text = ''; to = null; foot(); try { await D.say(id, t, back?.id); } catch (e) { text = t; to = back; foot(); throw e; } });
    const pal = () => D.mine(m) || m.pal !== false;
    function foot() {
      if (!m || !fresh && !m.pal && !D.mine(m)) return v.foot(); if (!pal()) return v.foot(h('p.mvx-only', '加為好友後可留言'));
      v.foot(h('div.mvx-say', to && h('div.mvx-to', h('span', '回覆 ', name(nameOf(D.who(to.by)))), iconBtn('x', '取消回覆', () => { to = null; foot(); })),
        h('div.mvx-line', { class: (text || to) && 'on' }, area({ value: text, max: 500, rows: 1, tall: 120, placeholder: to ? '回覆' : '留言', label: '留言', oninput: (t) => { const had = !!text.trim(); text = t; if (had !== !!t.trim()) foot(); } }),
          text.trim() ? iconBtn('send', '送出', send, { class: 'go' }) : iconBtn('heart', m.liked ? '取消讚' : '讚', () => act(() => D.like(id)), { key: 'like', on: m.liked, fill: m.liked }))));
    }
    const answer = (c) => { to = c; foot(); v.f?.querySelector('textarea')?.focus(); };
    const said = (c) => stage.menu(v.inner.querySelector('[data-c="' + c.id + '"]'), [pal() && { icon: 'reply', label: '回覆', run: () => answer(c) }, c.by !== D.meId() && { icon: 'flag', label: '檢舉', run: () => reportMoment(stage, m, c) }, (c.by === D.meId() || D.mine(m)) && { icon: 'trash', label: '刪除', bad: true, run: () => act(() => D.unsay(id, c.id)) }]);
    const who = (k) => go(stage, 'person', { id: k });
    function social() {
      return [m.likes.length > 0 && h('div.mvx-likes', icon('heart', 16), h('div', m.likes.slice(0, 30).map((k) => h('button', { key: k, 'aria-label': nameOf(D.who(k)), onclick: () => who(k) }, avatar(D.who(k), 30, { plain: true }))), m.likes.length > 30 && h('span', '+' + (m.likes.length - 30)))),
        m.comments.length > 0 && h('div.mvx-coms', m.comments.map((c) => h('div.mvx-com', { key: 'c' + c.id, data: { c: c.id }, class: c.wait && 'wait' }, h('button.mvx-av', { 'aria-label': '看名片', onclick: () => who(c.by) }, avatar(D.who(c.by), 34, { plain: true })),
          h('button.mvx-tx', { onclick: () => (c.wait ? null : c.by === D.meId() ? said(c) : answer(c)), oncontextmenu: (e) => { e.preventDefault(); said(c); } }, h('small', name(nameOf(D.who(c.by))), h('time', c.wait ? '傳送中' : time.ago(c.at))), h('span', c.to && ['回覆 ', name(nameOf(D.who(c.to))), '：'], c.text)), iconBtn('more', '更多', () => said(c)))))];
    }
    const view = (list, i) => stage.viewer(list, i);
    function top() {
      const p = D.who(m.by);
      return h('header.mvx-by', h('button.mvx-av', { 'aria-label': '看名片', onclick: () => who(m.by) }, avatar(p, 44)), h('div', h('b', name([m.by, ...(m.co || [])].map((k) => nameOf(D.who(k))).join('、'))), h('small', [time.at(m.at), m.edited && '已編輯', m.data?.place, D.mine(m) ? (m.held ? '審核中' : m.until ? time.left(m.until, '已過期') : D.SEE[m.see]) : m.open && '公開'].filter(Boolean).join('・'))));
    }
    function article() {
      const d = m.data, marks = outline(m.text).filter((x) => x.level <= 3), c = m.media.find((f) => f.id === d.cover), jump = (n) => v.inner.querySelector('[data-h="' + n + '"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return h('article.mvx-read', c && h('div.mvx-hero', h('img', { key: c.id, ref: (el) => { if (!el.__on) { el.__on = 1; mediaURL(c.id).then((u) => { el.src = u; el.classList.add('ok'); }, () => {}); } } })),
        h('h1', d.title), h('div.mvx-byline', h('button', { onclick: () => who(m.by) }, avatar(D.who(m.by), 28, { plain: true }), name(nameOf(D.who(m.by)))), h('span', time.date(m.at) + '・約 ' + minutes(d.chars) + ' 分鐘')),
        marks.length > 2 && h('details.mvx-toc', { key: 'toc' }, h('summary', '目錄', icon('chevron-down', 18)), h('ol', marks.map((x) => h('li', { class: 'l' + x.level }, h('button', { onclick: (e) => { e.currentTarget.closest('details').open = false; jump(x.n); } }, x.text))))),
        m.text ? prose(m.text) : waiting(), h('div.mvx-end', social()));
    }
    function draw() {
      chrome(); foot(); v.el.classList.toggle('mvx-paper', art());
      v.draw(() => { if (!m) return error ? (error.code === 'LINK_NOT_FOUND' ? empty({ icon: 'eye-off', title: '這則動態看不到了', text: '可能已刪除，或沒有開放給你。' }) : broken(error, load)) : waiting();
        return art() ? article() : h('div.mvx-post', top(), m.text && !inside(m) && h('p.mvx-text', m.text), body(m, { full: true, view, act: (fn) => Promise.resolve().then(() => fn(stage)).catch((e) => stage.fail(e)) }), h('div.mvx-end', social())); });
    }
    draw(); load(); v.on(D.on(() => { const n = D.row(id); if (n && n !== m) { m = { pal: m?.pal, ...n }; if (fresh) { v.redraw(); foot(); } } })); if (write) setTimeout(() => v.f?.querySelector('textarea')?.focus(), 380);
  });
}
