// 問答區：一本訂起來的小手冊。前面是目錄，書邊是分類的索引標籤，翻進去一頁一題。
//   faq/book.mjs 編號、排序、搜尋（不碰畫面）   faq/page.mjs 一題與它的回答   faq/write.mjs 問問題、改內容
// 內容：ask 問題（標記 up 我也想知道、star 我夾的書籤）、reply 回答（標記 up 有用）。發問的人或管理者選出正解。
// 別的畫面要把一段字變成問題：prefs.set('draft:mini.faq.' + 聊天室, { title, body, go: true })，再開 faq
import { h, btn, icon, finder, css } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { save } from '../social/media.mjs';
import { myMark } from './store.mjs';
import { answers, catOf, cats, contents, flow, marked, numbers, print, search, tones, words } from './faq/book.mjs';
import { openAsk } from './faq/page.mjs';
import { editAsk } from './faq/write.mjs';

const FIRST = { group: ['平常都約在哪裡', '新來的人先看什麼', '有什麼雷不要踩'], direct: ['你有什麼不吃的', '臨時有事打給誰', '送禮物有什麼雷'] };
const STAR = '\u2605', PAGE = 80;

export default {
  async open(app, item) {
    await css(import.meta.url, './faq.css');
    const s = app.store, stage = app.stage; let q = '', at = null, most = PAGE;
    app.page((v) => {
      v.el.classList.add('faq-view', 'faq-home'); v.title('問答區', { sub: app.room.title });
      v.right(app.more(() => { const asks = s.list('ask'), all = cats(asks); return [
        asks.length > 0 && { icon: 'download', label: '存成文字檔', run: () => save(print(app.room.title, asks, answers(asks, s.list('reply')), (p) => app.room.nameOf(p)), app.room.title + ' 問答手冊.txt', 'text/plain;charset=utf-8').catch((e) => stage.fail(e)) },
        app.lead && all.length > 0 && { icon: 'tag', label: '改分類名稱', run: async () => { const c = await stage.choose({ title: '要改哪一類', items: all.map(([id, n]) => ({ id, title: id, sub: n + ' 題' })) }); if (!c) return; const to = (await stage.ask({ title: '改成', value: c, max: 8, ok: '改', hint: '改成已經有的名字，兩類會合在一起。', allowEmpty: false }))?.trim(); if (!to || to === c) return; try { for (const x of s.list('ask', { where: (y) => catOf(y) === c })) await s.save(x.id, { data: { cat: to } }, { force: true }); if (at === c) at = to; v.redraw(); app.toast('改好了'); } catch (e) { stage.fail(e); } } }
      ]; }));
      v.foot(btn('問一個問題', () => editAsk(app, null, { cat: at && at !== STAR ? at : '' }), { kind: 'main', icon: 'pencil' }));
      const go = (to) => { if (at === to) return; at = to; most = PAGE; v.redraw.now(); v.body.scrollTo({ top: 0 }); };
      v.draw(() => {
        const asks = s.list('ask'), by = answers(asks, s.list('reply')), no = numbers(asks), all = cats(asks), hue = tones(asks), stars = asks.filter((x) => myMark(x, 'star')), w = words(q); if (at && at !== STAR && !all.some(([c]) => c === at)) at = null; if (at === STAR && !stars.length) at = null;
        const say = (t) => (w.length ? marked(t, w).map((p, i) => (p.on ? h('mark', { key: i }, p.t) : p.t)) : t);
        const line = (x, hit) => { const l = by.get(x.id), best = l.find((r) => r.id === x.data.best), top = best || l[0], more = hit?.text ?? (top && (flow(top.body).slice(0, 160) || '（照片）')); return h('li', { key: x.id }, h('button.faq-line', { class: [myMark(x, 'star') && 'star', best && 'ok'], onclick: () => openAsk(app, x.id), 'aria-label': x.title + '，' + (l.length ? l.length + ' 個回答' + (best ? '，有正解' : '') : '還沒有人答') },
          h('span.no', String(no.get(x.id))), h('span.ti', h('b', { 'data-no-hans': '' }, say(x.title)), h('i'), l.length ? h('em', String(l.length)) : h('small', '沒人答')), more && h('span.an.so-clip2', { 'data-no-hans': '' }, h('u', '答'), say(more)))); };
        if (!asks.length) return h('div.faq-desk', h('div.faq-book', { class: 'bare' }, h('article.faq-sheet', { class: 'cover' }, cover(0), h('section.faq-part', h('h3', '這本還是空的'), h('p', '可以先問這幾題，之後就查得到。'), h('ol.faq-toc', FIRST[app.room.direct ? 'direct' : 'group'].map((t, i) => h('li', { key: t }, h('button.faq-line', { onclick: () => editAsk(app, null, { title: t }) }, h('span.no', String(i + 1)), h('span.ti', h('b', t), h('i'), icon('pencil', 15))))))))));
        const found = w.length ? search(asks, by, q) : null, pool = at === STAR ? stars : at ? asks.filter((x) => catOf(x) === at) : asks; let room = most;
        const parts = found ? [] : at ? [{ key: 'one', title: at === STAR ? '我夾書籤的' : at, cat: at === STAR ? null : at, rows: [...pool].sort((a, b) => (b.data.pin ? 1 : 0) - (a.data.pin ? 1 : 0) || a.made - b.made) }] : contents(asks, by), total = parts.reduce((n, g) => n + g.rows.length, 0);
        const side = all.slice(0, 7).map(([c]) => c); if (at && at !== STAR && !side.includes(at)) side[6] = at;   // 書邊貼不下的分類收在最後一張標籤裡
        const tabs = all.length || stars.length ? h('nav.faq-tabs', { key: 'tabs', 'aria-label': '分類' }, [null, ...side, ...(stars.length ? [STAR] : [])].map((k) => h('button', { key: k || 'all', class: [k === STAR ? 'mark' : hue.get(k)], 'aria-current': !found && at === k ? 'true' : undefined, 'aria-label': k === STAR ? '我夾書籤的' : k || '全部', onclick: () => { q = ''; go(k); v.redraw(); } }, k === STAR ? icon('bookmark', 18) : [...(k || '全部')].slice(0, 4).map((ch, i) => h('i', { key: i, 'data-no-hans': '' }, ch)))),
          all.length > 7 && h('button', { key: 'more', 'aria-label': '其他分類', onclick: async () => { const c = await stage.choose({ title: '翻到哪一類', items: all.map(([id, n]) => ({ id, title: id, sub: n + ' 題' })), value: at }); if (c) { q = ''; go(c); } } }, icon('more', 18))) : null;
        return h('div.faq-desk', finder({ value: q, placeholder: '查一下', oninput: (t) => { q = t; most = PAGE; v.redraw(); } }), h('div.faq-book', { key: 'book', class: !tabs && 'bare' },
          h('article.faq-sheet', { key: found ? 'find' : at || 'all', class: asks.length > 99 && 'wide' }, found ? [h('section.faq-part', { key: 'f' }, h('h3', found.length ? '找到 ' + found.length + ' 題' : '沒有找到'), !found.length && h('p', '換個說法再查，或是直接問大家。'), h('ol.faq-toc', found.slice(0, most).map((r) => line(r.x, r)))), !found.length && btn('問「' + q.trim().slice(0, 12) + '」', () => editAsk(app, null, { title: q.trim().slice(0, 120) }), { kind: 'ghost', key: 'askit' })]
            : [!at && cover(asks.length), parts.map((g) => { if (room <= 0) return null; const rows = g.rows.slice(0, room); room -= rows.length; return h('section.faq-part', { key: g.key, class: hue.get(g.cat) }, h('h3', { class: [g.cat && 'ct', g.key === 'pin' && 'pin'], 'data-no-hans': g.cat ? '' : undefined }, g.title), h('ol.faq-toc', rows.map((x) => line(x)))); }), total > most && btn('往後翻', () => { most += PAGE; v.redraw(); }, { kind: 'text', block: true, key: 'more' })]), tabs));
      });
      const cover = (n) => h('header.faq-cover', { key: 'cover' }, h('p', { 'data-no-hans': '' }, app.room.direct ? '我們的' : app.room.title), h('h2', '問答手冊'), n > 0 && h('span', h('b', String(n)), ' 題'));
    });
    const x = item && s.get(item), up = x?.kind === 'reply' ? s.get(x.parent) : x, d = prefs.peek('draft:mini.faq.' + app.room.id);
    if (up?.kind === 'ask') openAsk(app, up.id, x.kind === 'reply' ? x.id : null); else if (item) app.toast('那個問題已經不在了'); else if (d?.go) { prefs.set('draft:mini.faq.' + app.room.id, { ...d, go: null }); editAsk(app); }
  },
  brief(app) { const s = app.store, has = new Set(s.list('reply').map((r) => r.parent)), n = s.list('ask', { where: (x) => !has.has(x.id) }).length; return n ? n + ' 題等人回答' : ''; }
};
