// 交換日記：一本一本真的本子。書架在這裡；翻開 diary/read、寫 diary/write、開新的 diary/book、月曆 diary/month、印出來 diary/print。
// 資料與規則見 diary/data.mjs。
import { h, css, btn, iconBtn } from '../social/kit.mjs';
import { called, join, say, zh, frozen } from './keep.mjs';
import { Diary, swap } from './diary/data.mjs';
import { cover, coverOf } from './diary/look.mjs';
import { openBook } from './diary/read.mjs';
import { openBookForm } from './diary/book.mjs';

/** 這一本現在怎麼樣：[一句話, 補充] */
function news(app, d, b) {
  const s = d.status(b), n = d.entries(b).filter((x) => !x.data.skip).length, pages = n ? '寫到第 ' + n + ' 頁' : '還沒開始寫', who = (ids) => join(ids.map((i) => called(app, i)), 2); if (s.t === 'full') return ['寫完了', n + ' 頁']; if (s.t === 'read') return [say`${called(app, d.unread(b)[0].author)}寫好了`, '有新的一頁可以看'];
  if (!swap(b)) return s.my ? ['輪到你寫', pages] : [say`在${called(app, s.turn.who)}那裡`, pages];
  return s.shut.length && !s.did ? [say`${who([...new Set(s.shut.map((x) => x.author))])}寫好了`, '寫下你的就能打開'] : s.t === 'write' ? ['今天還沒寫', pages] : s.left.length ? ['今天的寫好了', say`等${who(s.left)}`] : ['今天都寫好了', pages];
}
const spine = (app, b) => h('button.dia-spine', { key: b.id, class: 'c-' + coverOf(b.data.cover), 'aria-label': (b.title || '交換日記') + '，寫完了', style: { '--h': 150 + (b.id.charCodeAt(0) % 5) * 9 + 'px', '--w': 34 + (b.id.charCodeAt(1) % 4) * 4 + 'px' }, onclick: () => openBook(app, b.id) }, /[\u3400-\u9fff]/.test(b.title || '日') ? h('b', { 'data-no-hans': '', 'aria-hidden': 'true' }, [...(b.title || '交換日記')].slice(0, 8).map((c, i) => h('span', { key: i }, c))) : h('b.lat', { 'data-no-hans': '', 'aria-hidden': 'true' }, b.title));

export default {
  async open(app, item) {
    await Promise.all([css(import.meta.url, './keep.css'), css(import.meta.url, './diary.css')]); const d = new Diary(app), make = () => openBookForm(app, d, null, (x) => openBook(app, x.id, 'now'));
    app.page((v) => {
      v.el.classList.add('dia', 'dia-shelf'); v.title('交換日記', { sub: app.room.title });
      v.draw(() => {
        const all = d.books(), on = all.filter((b) => b.state !== 'full'), full = all.filter((b) => b.state === 'full'), free = !frozen(app), one = on.length === 1 ? on[0] : null, st = one && d.status(one);
        v.right(free && all.length ? iconBtn('plus', '再開一本', make) : null, app.more());
        v.foot(one ? btn(st.t === 'write' ? (swap(one) ? '寫今天的' : '寫下一頁') : '翻開', () => openBook(app, one.id, st.t === 'write' ? (swap(one) && st.shut.some((x) => x.slot === d.today()) ? d.today() : 'now') : null), { kind: 'main', block: true }) : !on.length && free ? btn('開一本', make, { kind: 'main', block: true }) : null);
        return [
          !free && h('p.kp-only', '你們現在不是好友，只能翻，不能寫。'),
          one ? h('div.dia-one', { key: 'one' }, h('button.dia-book', { 'aria-label': '翻開「' + (one.title || '交換日記') + '」', onclick: () => openBook(app, one.id) }, cover(one.data.cover, one.title), h('i.tail', { 'aria-hidden': 'true' })), h('p.st', h('b', { 'data-no-hans': '' }, news(app, d, one)[0]), h('small', { 'data-no-hans': '' }, news(app, d, one)[1])))
            : on.length ? h('div.dia-grid', { key: 'grid' }, on.map((b) => { const [t, sub] = news(app, d, b); return h('button', { key: b.id, 'aria-label': (b.title || '交換日記') + '，' + t, onclick: () => openBook(app, b.id) }, h('span.dia-book', cover(b.data.cover, b.title)), h('span.st', h('b.so-clip', { 'data-no-hans': '' }, t), h('small.so-clip', { 'data-no-hans': '' }, sub))); }))
            : h('div.dia-none', { key: 'none' }, h('div.fan', { 'aria-hidden': 'true' }, ['brick', 'fern', 'indigo'].map((k) => h('span.dia-book', { key: k }, cover(k, '', { bare: k !== 'indigo' })))), h('h2', full.length ? '再開一本吧' : '還沒有日記本'), h('p', app.room.direct ? '挑一本封面，兩個人換著寫。' : '挑一本封面，大家輪著寫。')),
          full.length ? h('section.dia-done', { key: 'done' }, h('h2', '寫完的'), h('div.row', full.map((b) => spine(app, b)))) : null];
      });
    });
    if (item) { const id = item.id || item, x = app.store.get(id), e = x?.kind === 'note' ? app.store.get(x.parent) : x, b = e?.kind === 'book' ? e : e && app.store.get(e.parent); if (b) openBook(app, b.id, e.kind === 'entry' ? e.id : null); else app.toast('那一頁已經不在了'); }
  },
  brief(app) {
    const d = new Diary(app), on = d.books().filter((b) => b.state !== 'full'); if (!on.length) return ''; for (const b of on) { const u = d.unread(b)[0]; if (u) return say`${called(app, u.author)}寫好了新的一頁`; }
    const w = on.find((b) => d.status(b).t === 'write'); return w ? (swap(w) ? '今天還沒寫' : '輪到你寫') : on.length === 1 ? news(app, d, on[0])[0] : zh(on.length) + '本在寫';
  }
};

