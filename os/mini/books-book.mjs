// 一本書：左邊一條頁碼軸，畫線和短評釘在自己的頁碼上，每個人的書籤也夾在上面。還沒讀到的先用紙條蓋著，內容不放進畫面。
import { h, icon, btn, avatar, field, input, area, range, segmented, section, time, empty, tone } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { see } from './album-photos.mjs';
import { marks, myMark } from './store.mjs';
import { paceCard } from './pace-ui.mjs';
import { axis, finished, page, part, spoils, spot, total, unit, val } from './books-core.mjs';
import { cover, editBook, nameFor } from './books.mjs';

const FEW = 60, int = (t) => parseInt(String(t).normalize('NFKC'), 10) || 0;
export function openBook(app, id, noteId) {
  const s = app.store, me = app.me, name = nameFor(app), X = () => s.get(id), open = new Set(); let shown = FEW, only = 'all';
  return app.page((v) => {
    const eye = see(v.body), fail = oops(app, () => v.redraw()); v.on(eye.stop); v.el.classList.add('bk-book');
    v.right(app.more(() => { const x = X(), lock = locked(app); if (!x) return []; return [!lock && { icon: 'pencil', label: '編輯', run: () => editBook(app, x) }, !lock && finished(x, me) && { icon: 'undo', label: '改回還沒讀完', run: () => unread(x) }, !lock && (app.lead || x.author === me) && { icon: 'trash', label: '刪除', bad: true, run: remove }]; }, { share: X }));
    const remove = async () => { const x = X(); if (!await app.stage.confirm({ title: '刪除「' + x.title + '」？', text: '大家的進度、畫線和短評會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); };
    const unread = async (x) => { try { await s.mark(id, 'page', { n: Math.max(1, total(x) - 1) }); if (x.state === 'done') await s.save(id, { state: '', data: { done: null } }, { force: true }); } catch (e) { fail(e); } };
    v.draw(() => {
      const x = X(); if (!x) { v.foot(null); return empty({ icon: 'book', title: '這本書已經刪除了' }); }
      const lock = locked(app), done = finished(x, me), at = page(x, me), people = [...app.room.people].filter((p) => p.id === me || app.room.direct || page(x, p.id) > 0).sort((a, b) => (b.id === me) - (a.id === me) || page(x, b.id) - page(x, a.id)), notes = s.list('note', { parent: id }), pick = notes.filter((n) => only === 'all' || (only === 'q' ? n.data.q : !n.data.q)), rows = axis(x, pick, people), said = marks(x, 'score').filter((m) => m.v?.n || m.v?.t);
      v.foot(lock ? null : [btn('記一段', () => write(), { icon: 'highlighter', key: 'w' }), done ? btn('改感想', finish, { key: 'f' }) : btn('讀到哪', () => move(), { kind: 'main', icon: 'bookmark', key: 'm' })]);
      const wants = marks(x, 'want').map((m) => name(m.p)); const list = rows.slice(0, shown);
      return [lockBar(app),
        h('header.bk-head', { key: 'head' }, cover(x, eye, true), h('div', h('h2', { 'data-no-hans': '' }, x.title), x.data.author && h('p', { 'data-no-hans': '' }, x.data.author), x.data.pages && h('p', x.data.pages + ' 頁'), x.data.done && h('p.d', time.date(time.fromKey(x.data.done)) + ' 讀完'))),
        edge(x, people), !done && at === 0 && !lock && h('button.bk-want', { key: 'want', 'aria-pressed': myMark(x, 'want') != null, onclick: () => s.mark(id, 'want', myMark(x, 'want') != null ? null : true).catch(fail) }, icon('heart', { class: myMark(x, 'want') != null && 'fill', style: { '--i': '16px' } }), wants.length ? (wants.length > 3 ? wants.length + ' 人' : wants.join('、')) + '想讀' : '想讀'), !done && paceCard(app, { x, unit: unit(x), at, total: total(x), low: Math.min(...app.room.people.map((p) => page(x, p.id))), name: '讀《' + x.title.slice(0, 80) + '》', key: 'book', lock, fail }),
        said.length > 0 && section('讀完的話', { key: 'said' }, h('div.bk-said', said.map((m) => h('div', { key: m.p }, avatar(app.room.person(m.p), 32), h('div', h('b', { 'data-no-hans': '' }, name(m.p)), m.v.n ? h('span.st', { 'aria-label': m.v.n + ' 顆星' }, [1, 2, 3, 4, 5].map((i) => icon('star', { key: i, class: i <= m.v.n && 'fill', style: { '--i': '14px' } }))) : null, m.p !== me && !done && !open.has('s' + m.p) && m.v.t ? h('button.pk', { onclick: () => { open.add('s' + m.p); v.redraw(); } }, '看感想') : m.v.t ? h('p', { 'data-no-hans': '' }, m.v.t) : null))))),
        section('畫線與短評', { key: 'axis' }, notes.length > 6 && h('div.bk-only', { key: 'only' }, segmented([['all', '全部'], ['q', '畫線'], ['say', '短評']], only, (k) => { only = k; shown = FEW; v.redraw(); }, { name: 'bk-only', label: '分類' })),
          rows.length ? h('ol.bk-axis', { key: 'ax' }, list.map((r) => (r.who ? mark(x, r) : note(x, r.n, lock)))) : h('p.bk-none', { key: 'none' }, only === 'all' ? '讀到喜歡的，記一段' : '這一類還沒有'),
          rows.length > shown && h('div.bk-more', { key: 'more' }, btn('看更多', () => { shown += FEW; v.redraw(); }))) ];
    });
    if (noteId) { const go = () => { const el = v.body.querySelector('[data-id="' + noteId + '"]'); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 1600); } }; setTimeout(go, 420); }
    // 書口：從側面看的一整本，每個人的書籤夾在自己讀到的地方
    const edge = (x, people) => h('div.bk-edge', { key: 'edge', class: tone(x.id) }, h('div.in', { 'aria-hidden': 'true' }, h('i.rd', { style: { width: part(x, me) * 100 + '%' } }), people.slice(0, 12).map((p) => (page(x, p.id) && !finished(x, p.id) ? h('i.rb', { key: p.id, class: p.id === me && 'me', style: { left: Math.min(98.5, Math.max(1.5, part(x, p.id) * 100)) + '%' } }) : null))),
      h('div.who', people.slice(0, 6).map((p) => h('span', { key: p.id, class: p.id === me && 'me' }, h('small.so-clip', { 'data-no-hans': '' }, name(p.id)), h('b', finished(x, p.id) ? '讀完' : page(x, p.id) ? spot(x, page(x, p.id)) : '還沒開始'), !finished(x, p.id) && x.data.pages && page(x, p.id) ? h('em', Math.round(part(x, p.id) * 100) + '%') : null))));
    const mark = (x, r) => h('li.mk', { key: 'mk' + r.who.id, class: r.who.id === me && 'me' }, h('span.n', spot(x, r.at)), h('span.t', icon('bookmark', { class: 'fill', style: { '--i': '14px' } }), h('b.so-clip', { 'data-no-hans': '' }, name(r.who.id) + '讀到這裡')));
    const note = (x, n, lock) => {
      const own = n.author === me, hide = spoils(x, n, me) && !open.has(n.id), liked = myMark(n, 'like') != null, k = marks(n, 'like').length;
      return h('li', { key: n.id, 'data-id': n.id, class: [n.data.q && !hide && 'q', hide && 'hid'] }, h('span.n', spot(x, n.data.p || 0)), hide ? h('button.tape', { onclick: () => { open.add(n.id); v.redraw(); } }, h('span.so-clip', { 'data-no-hans': '' }, name(n.author) + (n.data.q ? '畫了一段' : '寫了短評')), h('em', '看'))
        : h('div.b', n.data.q ? h('p.ql', { 'data-no-hans': '' }, h('mark', n.body)) : h('p', { 'data-no-hans': '' }, n.body), n.data.q && n.data.say && h('p.say', { 'data-no-hans': '' }, n.data.say), h('footer', h('span.so-clip', { 'data-no-hans': '' }, name(n.author)), h('time', time.ago(n.made)), h('span.sp'), (!own || k > 0) && h('button.like', { 'aria-pressed': liked, 'aria-label': '喜歡', disabled: lock || own, onclick: () => s.mark(n.id, 'like', liked ? null : true).catch(fail) }, icon('heart', { class: liked && 'fill', style: { '--i': '16px' } }), k ? h('span', String(k)) : null), !lock && h('button.so-ib', { 'aria-label': '更多', onclick: () => more(n, own) }, icon('more', 18)))));
    };
    const more = (n, own) => app.stage.menu([own && { icon: 'pencil', label: '編輯', run: () => write(n) }, { icon: 'share', label: '發到聊天', run: () => app.share(n).then(() => app.toast('發到聊天了'), fail) }, own && { icon: 'trash', label: '刪除', bad: true, run: () => s.drop(n.id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(n.id).catch(fail) } }), fail) }].filter(Boolean));
    /** 讀到哪：填數字或拉一下；拉到底就是讀完 */
    function move() {
      const x = X(), max = total(x), u = unit(x); let n = page(x, me);
      const l = app.stage.sheet({ title: '讀到哪', body: () => h('div.bk-move', h('div.num', x.data.pages && h('span', '第'), input({ value: n, max: 5, mode: 'numeric', raw: true, label: '讀到第幾' + u, oninput: (t) => { n = Math.min(max, Math.max(0, int(t))); const r = l.body.querySelector('.so-range'); if (r) r.value = n; } }), h('span', u)), range(n, (k) => { n = k; const i = l.body.querySelector('.num input'); if (i) i.value = k; }, { min: 0, max, label: '進度' })),
        foot: [btn('讀完了', () => { l.close(); finish(); }, { icon: 'check' }), btn('夾好', app.run(async () => { l.close(); if (n >= max) { finish(); return; } await s.mark(id, 'page', n ? { n } : null).catch(fail); }), { kind: 'main' })] });
    }
    function finish() {
      const x = X(), old = val(x, 'score', me) || {}, f = { n: old.n || 0, t: old.t || '', d: val(x, 'page', me)?.d || time.dayKey() };
      const l = app.stage.sheet({ title: finished(x, me) ? '改感想' : '讀完了', body: () => [h('div.bk-star', { key: 'st', role: 'radiogroup', 'aria-label': '幾顆星' }, [1, 2, 3, 4, 5].map((i) => h('button', { key: i, role: 'radio', 'aria-checked': f.n === i, 'aria-label': i + ' 顆星', onclick: () => { f.n = f.n === i ? 0 : i; l.redraw(); } }, icon('star', { class: i <= f.n && 'fill', style: { '--i': '32px' } })))),
        field('一句感想', input({ value: f.t, max: 50, placeholder: '輸入感想', oninput: (t) => { f.t = t; } }), { key: 't' }), field('哪天讀完', input({ type: 'date', value: f.d, max: undefined, onchange: (t) => { f.d = t || time.dayKey(); } }), { key: 'd' })],
      foot: btn('放回書架', app.run(async () => {
        await s.mark(id, 'page', { n: total(X()), d: f.d }); await s.mark(id, 'score', f.n || f.t.trim() ? { ...(f.n && { n: f.n }), t: f.t.trim() } : null); l.close(); const now = X(), days = marks(now, 'page').map((m) => m.v?.d).filter(Boolean).sort();
        if (now && now.state !== 'done' && (app.room.people.length < 2 || days.length > 1)) await s.save(id, { state: 'done', data: { done: days.at(-1) || f.d } }, { force: true }).catch(fail);
      }), { kind: 'main', block: true }) });
    }
    function write(n) {
      const x = X(), max = total(x), f = { q: n ? !!n.data.q : true, body: n?.body || '', say: n?.data.say || '', p: n ? n.data.p : page(x, me) || '' }; let err = '';
      const l = app.stage.sheet({ title: n ? '改這一段' : '記一段', focus: 'textarea', body: () => [segmented([[true, '畫線'], [false, '短評']], f.q, (k) => { f.q = k; l.redraw(); }, { name: 'bk-kind', label: '種類' }), field(f.q ? '書裡的話' : '短評', area({ value: f.body, max: 1000, rows: 4, placeholder: f.q ? '抄下那一段' : '輸入短評', oninput: (t) => { f.body = t; } }), { key: 'b' }), f.q && field('我的話', input({ value: f.say, max: 150, placeholder: '選填', oninput: (t) => { f.say = t; } }), { key: 's' }),
        field(x.data.pages ? '第幾頁' : '讀到幾 %', input({ value: f.p, max: 5, mode: 'numeric', raw: true, placeholder: '輸入數字', oninput: (t) => { f.p = t; err = ''; } }), { key: 'p', error: err, hint: '還沒讀到的人先蓋住' })],
      foot: btn(n ? '儲存' : '記下來', app.run(async () => {
        const body = f.body.trim(), p = int(f.p); if (!body) { l.body.querySelector('textarea').focus(); return; } if (!(p >= 0 && p <= max) || f.p === '') { err = f.p === '' ? '還沒寫在哪裡' : '最多到 ' + spot(x, max); l.redraw(); return; }
        const data = { q: f.q, p, say: (f.q && f.say.trim()) || null }; const title = x.title.slice(0, 90) + ' ' + spot(x, p);   // 聊天卡片上只寫書名和頁碼，不寫內容，免得劇透
        if (n) await s.save(n.id, { title, body, data }); else s.add('note', { parent: id, title, body, data }).catch(fail); l.close();
      }), { kind: 'main', block: true }) });
    }
  });
}
