// 共同記憶：一本薄薄的冊子，一頁一件事。大家都簽了名才算收進去（state='kept'，由伺服器算，見 0320）。
//
// memory：title 這一頁的話 · body 補充 · data.t 約定 promise／回憶 past／喜好 like／日子 day
//         data.day 哪一天 · data.whose 誰的（喜好）· data.pics 照片 · data.who 群組裡要誰簽名（沒有＝當時在的每個人）
//         data.quote { p, day, text } 從聊天收進來的那一句
// 標記：agree＝簽名（值可以是手寫的線條）· pass＝先不收（{ t:原因 }）。內容改了，別人的簽名就不算了
// 順序：封面 → 還在等簽名的散頁 → 目錄 → 收進去的，照收進去的先後編頁碼
import { h, css, icon, btn, iconBtn, finder, time, name } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { price } from '../social/actions.mjs';
import { marks, myMark } from './store.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { dots, who, away, tall, photo, look, ink, inkOf, myInk, signPad, still } from './memory-kit.mjs';
import { write, tidy, KIND, kindOf } from './memory-write.mjs';
await css(import.meta.url, './memory.css');

const kept = (x) => x.state === 'kept';
const keptAt = (x) => Math.max(x.made, ...marks(x, 'agree').map((m) => m.at));
/** 這一頁要誰簽名：跟伺服器的 warmth_link__memory_need 同一套算法，這裡只拿來顯示 */
export function need(app, x) {
  const all = app.room.info.members || []; if (app.room.direct) return all.map((m) => m.id);
  const there = all.filter((m) => !m.blocked && Date.parse(m.joined_at) <= x.made + 5000).map((m) => m.id), some = Array.isArray(x.data.who) ? there.filter((id) => x.data.who.includes(id)) : [];
  return some.some((id) => id !== x.author) ? some : there;
}
const waits = (app, x) => { const done = new Set(marks(x, 'agree').map((m) => m.p)); return need(app, x).filter((id) => !done.has(id)); };
const mineToSign = (app, x) => !kept(x) && !myMark(x, 'agree') && !myMark(x, 'pass') && need(app, x).includes(app.me);

export default {
  open(app, item) { return book(app, item); },
  /** 從聊天長按一則訊息收進來：先開好寫的那一頁 */
  keep(app, quote) { app.keep?.(quote); }
};

function book(app, item) {
  const s = app.store; let cur = item?.id || item || 'cover', at = 0, keys = [], box = null, fresh = null, find = '', cost = null;
  app.page((v) => {
    v.el.classList.add('mem-view');
    v.title('共同記憶');
    const failed = oops(app, () => v.redraw());
    price('memory-tidy').then((n) => { cost = n; v.redraw(); }, () => {});

    // ---------- 翻頁 ----------
    const step = () => { const a = box?.children[0], b = box?.children[1]; return b ? b.offsetLeft - a.offsetLeft : box?.clientWidth || 1; };
    const goto = (key, smooth = true) => { cur = key; const i = keys.indexOf(key); if (i < 0 || !box) return; const far = Math.abs(i - at) > 3; at = i; box.scrollTo({ left: i * step(), behavior: smooth && !far && !still() ? 'smooth' : 'instant' }); v.redraw(); };
    const scrolled = () => { if (!box || settling) return; const i = Math.max(0, Math.min(keys.length - 1, Math.round(box.scrollLeft / step()))); if (i !== at) { at = i; cur = keys[i]; v.redraw(); } };
    let settling = false, first = true;
    // 資料變了，頁的順序可能也變：停在同一頁
    const settle = () => { if (!box) return; const i = keys.indexOf(cur); if (i >= 0 && (first || Math.abs(box.scrollLeft - i * step()) > step() * .5 && i !== Math.round(box.scrollLeft / step()))) { settling = true; at = i; box.scrollTo({ left: i * step(), behavior: 'instant' }); requestAnimationFrame(() => { settling = false; }); } first = false; feet(); };
    const turn = () => first && settle(); addEventListener('resize', turn); v.on(() => removeEventListener('resize', turn));

    // ---------- 動作 ----------
    const sign = async (x) => { const mine = myInk() || (prefs.peek('memory.typed') ? true : await signPad(app.stage)); if (!mine) return; if (mine === true) prefs.set('memory.typed', true); await s.mark(x.id, 'agree', mine); };
    const signIt = app.run(async () => { const x = s.get(cur); if (!x) return; const before = waits(app, x).length; await sign(x).catch(failed); const now = s.get(x.id); if (now && kept(now) && before) { fresh = x.id; v.redraw(); setTimeout(() => { fresh = null; }, 900); } });
    const pass = async () => { const x = s.get(cur); const t = await app.stage.ask({ title: '先不收', placeholder: '原因（可不填）', max: 80, ok: '送出' }); if (t == null || !x) return; await s.mark(x.id, 'pass', t ? { t } : true).catch(failed); };
    const unsign = async (x) => { if (await app.stage.confirm({ title: '收回簽名？', text: kept(x) ? '這一頁會退回提議，等你重新簽名。' : '其他人的簽名會留著。', ok: '收回' })) await s.mark(x.id, 'agree', null).catch(failed); };
    const undo = async (x) => { try { await s.drop(x.id); app.toast('已撤回', { action: { label: '復原', run: () => s.restore(x.id).then(() => goto(x.id), failed) } }); } catch (e) { failed(e); } };
    const compose = async (o) => { const id = await write(app, o); if (id) { v.redraw.now(); goto(id, false); } return id; };
    app.keep = (quote) => compose({ quote });
    const past = async (x) => { try { const list = await s.past(x.id); if (!list.length) { app.toast('沒有更早的版本'); return; } app.stage.sheet({ title: '以前的版本', body: h('div.mem-past', list.map((o) => h('article', h('h3', { 'data-no-hans': '' }, o.title), o.body && h('p', o.body), h('small', who(app, o.editor), h('span.mk-num', dots(o.at)))))) }); } catch (e) { failed(e); } };
    const menu = (e, x) => { const mine = x.author === app.me, off = locked(app); app.stage.menu(e.currentTarget, [
      { icon: 'send', label: '發到聊天', run: () => app.share(x).catch(failed) },
      !off && { icon: 'pencil', label: '修改', sub: marks(x, 'agree').some((m) => m.p !== app.me) ? '其他人要重新簽名' : null, run: () => compose({ x }) },
      x.ver > 1 && { icon: 'clock', label: '以前的版本', run: () => past(x) },
      !off && myMark(x, 'agree') && { icon: 'undo', label: '收回簽名', run: () => unsign(x) },
      !off && !kept(x) && (mine || (app.lead && !app.room.direct)) && { icon: 'trash', label: '撤回提議', bad: true, run: () => undo(x) }]); };
    v.right(app.more(() => [!locked(app) && { icon: 'signature', label: '換簽名', run: async () => { const r = await signPad(app.stage, { ok: '儲存' }); if (r) { prefs.set('memory.typed', r === true || null); app.toast('下次簽名會用新的'); } } }]));

    // ---------- 底下的按鈕：看現在翻到哪一頁 ----------
    const feet = () => {
      if (locked(app)) { v.foot(); return; }
      const x = s.get(cur), add = (kind) => btn(s.list('memory').length ? '寫一頁' : '寫第一頁', () => compose({}), { kind, icon: 'feather', key: 'add' });
      if (!x || kept(x)) { v.foot(add('main')); return; }
      if (mineToSign(app, x)) v.foot(btn('先不收', pass, { key: 'pass' }), btn('簽名', signIt, { kind: 'main', icon: 'signature', key: 'sign' }));
      else if (myMark(x, 'pass')) v.foot(btn('改成同意', signIt, { kind: 'main', icon: 'signature', key: 'sign' }));
      else if (marks(x, 'pass').length) v.foot(x.author === app.me && btn('撤回', () => undo(x), { key: 'undo' }), btn('修改', () => compose({ x }), { kind: 'main', icon: 'pencil', key: 'edit' }));
      else if (!x.busy && !waits(app, x).length) v.foot(btn('收進去', signIt, { kind: 'main', key: 'sign' }));   // 在等的人離開了：再簽一次讓伺服器重算
      else v.foot(btn('修改', () => compose({ x }), { key: 'edit' }), add('main'));
    };

    // ---------- 一頁 ----------
    const signs = (x) => {
      const done = marks(x, 'agree'), rest = kept(x) ? [] : waits(app, x), all = [...done.map((m) => ({ id: m.p, m })), ...rest.map((id) => ({ id }))].sort((a, b) => (b.id === x.author) - (a.id === x.author)), show = all.length > 4 ? all.slice(0, 3) : all;
      return h('div.mem-signs', { 'aria-label': '簽名' }, show.map(({ id, m }) => { const d = m && inkOf(m.v), me = id === app.me; return h('div.mem-sign', { key: id, class: m ? 'done' : me && !myMark(x, 'pass') && 'mine' }, h('span', d ? ink(d) : m ? name(who(app, id) === '我' ? app.room.me?.nickname : who(app, id)) : null), h('small', m ? [d && name(me ? '我' : app.room.nameOf(id)), h('i.mk-num', dots(m.at))] : [name(me ? '我' : app.room.nameOf(id))])); }),
        all.length > 4 && h('button.mem-sign.more', { key: 'more', onclick: () => people(x) }, h('span', '＋' + (all.length - 3)), h('small', rest.length ? '尚有 ' + rest.length + ' 位未簽' : '都簽了')));
    };
    const people = (x) => { const done = new Map(marks(x, 'agree').map((m) => [m.p, m])), ids = [...new Set([...need(app, x), ...done.keys()])]; app.stage.sheet({ title: '簽名', body: h('div.mem-who', ids.map((id) => h('p', { key: id }, name(app.room.nameOf(id)), done.has(id) ? h('span.mk-num', dots(done.get(id).at)) : h('span', '未簽')))) }); };
    const no = (x) => marks(x, 'pass').filter((m) => app.room.map?.has(m.p)).map((m) => h('p.mem-no', { key: 'no' + m.p }, h('b', { 'data-no-hans': '' }, who(app, m.p)), ' 先不收', m.v?.t && ['：', h('span', { 'data-no-hans': '' }, m.v.t)]));
    const quote = (x) => { const q = x.data.quote; return q?.text && q.text !== x.title && q.text !== x.body ? h('blockquote.mem-quote', h('p', { 'data-no-hans': '' }, q.text), h('footer', name(app.room.nameOf(q.p)), h('span.mk-num', dots(q.day)))) : null; };
    const shots = (x, big) => { const ids = (x.data.pics || []).slice(0, 6); if (!ids.length) return null; return h('div.mem-pics', { class: ['n' + Math.min(ids.length, 6), big && 'big'] }, ids.map((id, i) => photo(id, { onclick: () => look(app.stage, ids, i), alt: '第 ' + (i + 1) + ' 張照片' }))); };
    const words = (t) => t && h('p.mem-body', { 'data-no-hans': '' }, t);
    const day = (key) => time.fromKey(key) > 0 && h('p.mem-date.mk-num', dots(key));
    const FACE = {
      // 約定：直書，像寫在信紙上的一句話
      promise: (x) => { const n = [...x.title].length, m = [...x.body].length, up = n <= 28, side = up && m <= 34 && !x.body.includes('\n'); return [
        up ? h('div.mem-say', { class: n <= 9 ? 'l' : n <= 16 ? 'm' : 's' }, h('h2', { 'data-no-hans': '' }, tall(x.title)), side && x.body && h('p', { 'data-no-hans': '' }, tall(x.body))) : h('h2.mem-h', { 'data-no-hans': '' }, x.title), !side && words(x.body), shots(x), quote(x)]; },
      // 回憶：照片在上面，日期小小的
      past: (x) => [shots(x, true) || h('div.mem-gap'), day(x.data.day), h('h2.mem-h', { 'data-no-hans': '' }, x.title), words(x.body), quote(x)],
      // 喜好：誰的，喜歡什麼
      like: (x) => h('div.mem-like', h('p.of', x.data.whose ? name(who(app, x.data.whose)) : '我們'), h('h2', { 'data-no-hans': '' }, x.title), words(x.body), shots(x), quote(x)),
      // 日子：日期就是主角
      day: (x) => { const y = time.yearly(x.data.day), [, yy, mm, dd] = /^(\d{4})-(\d\d)-(\d\d)$/.exec(x.data.day || '') || []; return [mm && h('p.mem-day.mk-num', h('span', mm), h('span', dd), h('small', yy)), h('h2.mem-h', { 'data-no-hans': '' }, x.title), y && h('p.mem-next', y.days ? ['還有 ', h('b.mk-num', String(y.days)), ' 天', y.years > 0 && ['滿 ', h('b.mk-num', String(y.years)), ' 年']] : ['就是今天', y.years > 0 && ['，滿 ', h('b.mk-num', String(y.years)), ' 年']]), words(x.body), shots(x), quote(x)]; }
    };
    const state = (x) => { if (kept(x)) return null; const rest = waits(app, x); return marks(x, 'pass').length ? '先不收' : mineToSign(app, x) ? '等你簽名' : x.busy ? '' : rest.length > 1 ? '尚有 ' + rest.length + ' 位未簽' : rest.length ? '等' + app.room.nameOf(rest[0]) + '簽名' : ''; };
    const leaf = (x, n) => { const t = kindOf(x); return h('article.mem-leaf', { key: x.id, class: [kept(x) ? 'kept' : 'loose', 'is-' + t, fresh === x.id && 'fresh'], 'aria-label': KIND[t] + '：' + x.title },
      h('i.mem-bind', { 'aria-hidden': 'true' }), h('header.mem-run', h('span', KIND[t]), h('span.st', { 'data-no-hans': '' }, state(x))),
      h('div.mem-text', FACE[t](x)), no(x), signs(x),
      h('footer.mem-end', iconBtn('more', '這一頁', (e) => menu(e, x)), n > 0 && h('span.mk-num', String(n)))); };

    // ---------- 封面、目錄 ----------
    const cover = (pages, loose) => { const todo = loose.filter((x) => mineToSign(app, x)), r = app.room, from = pages.length ? Math.min(...pages.map(keptAt)) : 0; return h('article.mem-leaf.cover', { key: 'cover', 'aria-label': '封面' },
      h('i.mem-thread', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')),
      h('div.mem-label', h('h2', tall('共同記憶'))),
      h('div.mem-of', r.direct ? [...r.map.values()].map((m) => h('b', { key: m.id }, name(r.nameOf(m.id)))) : [h('b', name(r.title)), h('span', r.info.members.length + ' 人')]),
      h('p.mem-sum', pages.length ? [h('b.mk-num', String(pages.length)), ' 頁', h('span', '始於 ', h('i.mk-num', dots(from)))] : (r.direct ? '兩人' : '全員') + '都簽名才收錄'),
      todo.length > 0 && h('button.mem-slip', { onclick: () => goto(todo[0].id) }, todo.length + ' 頁等你簽名', icon('chevron-right'))); };
    const toc = (pages) => {
      const q = find.trim().toLowerCase(), hit = pages.map((x, i) => [x, i + 1]).filter(([x]) => !q || (x.title + x.body).toLowerCase().includes(q));
      return h('article.mem-leaf.toc.kept', { key: 'toc', 'aria-label': '目錄' }, h('i.mem-bind', { 'aria-hidden': 'true' }), h('header.mem-run', h('span', '目錄'), h('span')),
        h('div.mem-text', pages.length > 24 && finder({ value: find, placeholder: '搜尋記憶', oninput: (t) => { find = t; v.redraw(); } }),
          Object.entries(KIND).map(([t, label]) => { const list = hit.filter(([x]) => kindOf(x) === t); return list.length > 0 && h('section', { key: t }, h('h3', label), list.map(([x, n]) => h('button.mem-line', { key: x.id, onclick: () => goto(x.id) }, h('span', { 'data-no-hans': '' }, x.title), h('i'), h('b.mk-num', String(n))))); }), !hit.length && h('p.mem-none', '沒有找到')),
        !locked(app) && pages.length > 2 && h('footer.mem-end', h('button.mem-ai', { onclick: app.run(() => tidy(app, compose)) }, icon('sparkles'), 'AI 整理', cost != null && h('span', cost + ' 虹幣'))));
    };

    v.draw(() => {
      queueMicrotask(settle);
      const all = s.list('memory'), pages = all.filter(kept).sort((a, b) => keptAt(a) - keptAt(b)), loose = all.filter((x) => !kept(x)).sort((a, b) => mineToSign(app, b) - mineToSign(app, a) || b.made - a.made);
      const list = [['cover', () => cover(pages, loose)], ...loose.map((x) => [x.id, () => leaf(x)]), ...(pages.length > 1 ? [['toc', () => toc(pages)]] : []), ...pages.map((x, i) => [x.id, () => leaf(x, i + 1)])];
      keys = list.map(([k]) => k); if (!keys.includes(cur)) { at = Math.min(at, keys.length - 1); cur = keys[at]; first = true; }
      const here = keys.indexOf(cur);
      v.title('共同記憶', { sub: away(app) ? '離線' : app.room.title });
      return [lockBar(app), h('div.mem-book', { key: 'book', ref: (el) => { box = el; }, onscroll: scrolled, tabindex: '0', onkeydown: (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && keys[at + d]) { e.preventDefault(); goto(keys[at + d]); } } },
        list.map(([k, make], i) => (Math.abs(i - here) <= 2 ? make() : h('article.mem-leaf', { key: k }))))];
    });
  });
}
