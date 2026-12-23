// 一部片：票面、各自補到哪、這週補到第幾集、分數和感想。還沒看到的感想先蓋住，內容不會放進畫面。
import { h, icon, btn, avatar, field, input, area, select, section, time, empty } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { marks, myMark } from './store.mjs';
import { paceCard } from './pace-ui.mjs';
import { poster, see, toneOf } from './watch-art.mjs';
import { ep, isShow, seen, spoils, val } from './watch-core.mjs';
import { editFilm, nameFor } from './watch.mjs';

export function openFilm(app, id) {
  const s = app.store, me = app.me, name = nameFor(app), X = () => s.get(id), open = new Set();   // open：自己按開來看的
  return app.page((v) => {
    const eye = see(v.body), fail = oops(app, () => v.redraw()); v.on(eye.stop); v.el.classList.add('wt-film');
    const act = (fn) => app.run(() => Promise.resolve(fn()).catch(fail));
    v.right(app.more(() => { const x = X(), lock = locked(app); if (!x) return []; return [!lock && { icon: 'pencil', label: '編輯', run: () => editFilm(app, x) }, !lock && { icon: 'clapperboard', label: '一起看', run: () => app.open('cinema', { title: x.title }) }, !lock && seen(x, me) && { icon: 'undo', label: '改回還沒看完', run: () => unsee(x) }, !lock && (app.lead || x.author === me) && { icon: 'trash', label: '刪除', bad: true, run: remove }]; }, { share: X }));
    const remove = async () => { const x = X(); if (!await app.stage.confirm({ title: '刪除「' + x.title + '」？', text: '大家的進度、分數和感想會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); };
    const unsee = async (x) => { try { await s.mark(id, 'score', null); await s.mark(id, 'seen', null); if (x.state === 'done') await s.save(id, { state: '', data: { done: null } }, { force: true }); } catch (e) { fail(e); } };
    /** 補到第 n 集。到最後一集就直接問分數 */
    const reach = async (n) => { const x = X(), eps = x.data.eps || 0; if (eps && n >= eps) { await s.mark(id, 'at', { e: eps }); rate(); } else await s.mark(id, 'at', n > 0 ? { e: n } : null); };
    const jump = async () => { const x = X(), t = await app.stage.ask({ title: '補到第幾集', value: ep(x, me) || '', mode: 'numeric', max: 4, raw: true, check: (q) => (q && !/^\d+$/.test(q.normalize('NFKC')) ? '輸入數字' : '') }); if (t !== null) act(() => reach(Math.min(x.data.eps || 9999, parseInt(t.normalize('NFKC'), 10) || 0)))(); };
    /** 看完了：分數一定要自己按，感想可以不寫 */
    const rate = () => {
      const x = X(), old = val(x, 'score', me) || {}, f = { n: old.n || 0, t: old.t || '', d: val(x, 'seen', me)?.d || time.dayKey() };
      const l = app.stage.sheet({ title: seen(x, me) ? '改分數' : '看完了', body: () => [h('div.wt-ten', { key: 'ten' }, h('b', { class: !f.n && 'no' }, f.n ? String(f.n) : '–'), h('div', { role: 'radiogroup', 'aria-label': '分數' }, Array.from({ length: 10 }, (_, i) => h('button', { key: i, role: 'radio', 'aria-checked': f.n === i + 1, class: f.n > i && 'on', 'aria-label': i + 1 + ' 分', onclick: () => { f.n = f.n === i + 1 ? 0 : i + 1; l.redraw(); } }, h('i'))))),
        field('一句感想', input({ value: f.t, max: 80, placeholder: '輸入感想', oninput: (t) => { f.t = t; } }), { key: 't' }), field('哪天看完', input({ type: 'date', value: f.d, max: undefined, onchange: (t) => { f.d = t || time.dayKey(); } }), { key: 'd' })],
      foot: [btn('存好', app.run(async () => {
        await s.mark(id, 'seen', { d: f.d }); await s.mark(id, 'score', f.n || f.t.trim() ? { ...(f.n && { n: f.n }), t: f.t.trim() } : null); l.close(); const now = X();
        if (now && now.state !== 'done' && (app.room.people.length < 2 || marks(now, 'seen').length > 1)) await s.save(id, { state: 'done', data: { done: marks(now, 'seen').map((m) => m.v?.d || '').sort().at(-1) || f.d } }, { force: true }).catch(fail);
      }), { kind: 'main', block: true })] });
    };
    v.draw(() => {
      const x = X(); if (!x) { v.foot(null); return empty({ icon: 'film', title: '這部片已經刪除了' }); }
      const lock = locked(app), show = isShow(x), mine = seen(x, me), at = ep(x, me), eps = x.data.eps || 0, wants = marks(x, 'want').filter((m) => m.p !== me).map((m) => name(m.p)), crowd = !app.room.direct; v.title('');
      const said = marks(x, 'score').filter((m) => m.v?.n || m.v?.t), notes = s.list('note', { parent: id, sort: (a, b) => (a.data.e || 1e6) - (b.data.e || 1e6) || a.made - b.made });
      v.foot(lock ? null : mine ? btn('寫感想', () => write(), { kind: 'main', block: true, icon: 'pencil', key: 'w' }) : show ? [btn('寫感想', () => write(), { key: 'w2', class: 'fit', icon: 'pencil', label: '寫感想' }), btn('看完第 ' + (at + 1) + ' 集', act(() => reach(at + 1)), { kind: 'main', key: 'n' })] : [btn('一起看', () => app.open('cinema', { title: x.title }), { icon: 'clapperboard', key: 'c' }), btn('看完了', rate, { kind: 'main', key: 'd', icon: 'check' })]);
      return [lockBar(app),
        h('header.wt-head', { key: 'head', class: toneOf(x) }, h('div.wt-big', poster(x, { eye, full: true })), h('div.m', h('h2', { 'data-no-hans': '' }, x.title), h('p', [show ? '影集' : '電影', x.data.year, eps ? eps + ' 集' : ''].filter(Boolean).join('・')), wants.length && !mine ? h('p.want', icon('heart', 14), wants.length > 3 ? wants.length + ' 人想看' : wants.join('、') + '想看') : null,
          !mine && !lock && h('button.wt-want', { 'aria-pressed': myMark(x, 'want') != null, onclick: act(() => s.mark(id, 'want', myMark(x, 'want') != null ? null : true)) }, icon('heart', { class: myMark(x, 'want') != null && 'fill', style: { '--i': '16px' } }), '想看'))),
        x.body && h('blockquote.wt-why', { key: 'why' }, h('p', { 'data-no-hans': '' }, x.body), h('small', { 'data-no-hans': '' }, name(x.author))),
        show && lanes(x, at, eps, crowd, lock), show && !mine && paceCard(app, { x, unit: '集', at, total: eps, low: Math.min(...app.room.people.map((p) => ep(x, p.id))), name: '補《' + x.title.slice(0, 80) + '》', key: 'film', lock, fail }),
        said.length || marks(x, 'seen').length ? stubs(x, said, mine, lock) : null,
        notes.length ? section('感想', { key: 'notes' }, h('div.wt-notes', notes.map((n) => note(x, n, lock)))) : null];
    });
    // ---------- 進度 ----------
    const lanes = (x, at, eps, crowd, lock) => {
      const all = app.room.people.map((p) => ({ p, e: ep(x, p.id), t: (x.marks || []).find((m) => m.k === 'at' && m.p === p.id)?.at })).filter((y) => y.e || y.p.me || !crowd).sort((a, b) => !!b.p.me - !!a.p.me || b.e - a.e), far = eps || Math.max(4, ...all.map((y) => y.e)), dots = eps && eps <= 26;
      return section('進度', { key: 'lanes', more: lock ? null : { label: '改集數', onclick: jump } }, h('div.wt-lanes', all.slice(0, 12).map((y) => h('div', { key: y.p.id, class: y.p.me && 'me' }, avatar(y.p, 30), h('span.x', h('span.a', h('b.so-clip', { 'data-no-hans': '' }, name(y.p.id)), h('em', seen(x, y.p.id) ? '看完' : y.e ? '第 ' + y.e + ' 集' : '還沒開始')),
        dots ? h('span.dots', { 'aria-hidden': 'true' }, Array.from({ length: eps }, (_, i) => h('i', { key: i, class: i < y.e && 'on' }))) : h('span.bar', { 'aria-hidden': 'true' }, h('i', { style: { width: Math.min(100, (y.e / far) * 100) + '%' } }))))), all.length > 12 && h('p.wt-tail', '還有 ' + (all.length - 12) + ' 人')));
    };
    // ---------- 分數 ----------
    const stubs = (x, said, mine, lock) => {
      const list = app.room.direct ? app.room.people.map((p) => p.id) : [...new Set([me, ...marks(x, 'seen').map((m) => m.p), ...said.map((m) => m.p)])].filter((p) => p !== me || mine); if (!list.length) return null; list.sort((a, b) => (b === me) - (a === me));
      return section('票根', { key: 'stubs', more: mine && !lock ? { label: '改分數', onclick: rate } : null }, h('div.wt-halves', { class: list.length > 2 && 'many' }, list.map((p) => {
        const sc = val(x, 'score', p), done = seen(x, p), hide = p !== me && !mine && sc && !open.has('s' + p);
        return h('div', { key: p, class: toneOf({ id: p }) }, h('small.so-clip', { 'data-no-hans': '' }, name(p)), hide ? h('button.wt-peek', { onclick: () => { open.add('s' + p); v.redraw(); } }, icon('eye', 18), '看分數') : [h('b', { class: !sc?.n && 'no' }, sc?.n ? String(sc.n) : '–'), sc?.t ? h('p', { 'data-no-hans': '' }, sc.t) : h('p.no', done ? '' : isShow(x) ? '還在看' : '還沒看')]);
      })));
    };
    // ---------- 感想 ----------
    const note = (x, n, lock) => {
      const own = n.author === me, hide = spoils(x, n, me) && !open.has(n.id), liked = myMark(n, 'like') != null, k = marks(n, 'like').length, where = n.data.e ? '第 ' + n.data.e + ' 集' : isShow(x) ? '整部' : '';
      return h('article.wt-note', { key: n.id, class: hide && 'hid' }, avatar(app.room.person(n.author), 32), h('div', h('header', h('b.so-clip', { 'data-no-hans': '' }, name(n.author)), where && h('span', where), h('time', time.ago(n.made))),
        hide ? h('button.cover', { onclick: () => { open.add(n.id); v.redraw(); } }, icon('eye-off', 16), h('span', n.data.e ? '還沒看到這裡' : '看完再打開'), h('em', '看')) : h('p', { 'data-no-hans': '' }, n.body)),
      hide ? null : own && !lock ? h('button.so-ib', { 'aria-label': '改感想', onclick: () => write(n) }, icon('pencil', 17)) : h('button.like', { 'aria-pressed': liked, 'aria-label': '喜歡', disabled: lock || own, onclick: () => s.mark(n.id, 'like', liked ? null : true).catch(fail) }, icon('heart', { class: liked && 'fill', style: { '--i': '16px' } }), k ? h('span', String(k)) : null));
    };
    function write(n) {
      const x = X(), show = isShow(x), at = ep(x, me); let body = n?.body || '', e = n ? n.data.e || 0 : show && !seen(x, me) ? at : 0; const top = x.data.eps || Math.max(at, e) + 1;
      const l = app.stage.sheet({ title: n ? '改感想' : '寫感想', focus: 'textarea', body: () => [field(null, area({ value: body, max: 1000, rows: 5, label: '感想', placeholder: '輸入感想', oninput: (t) => { body = t; } }), { key: 'b' }), show && field('看到哪裡', select([[0, '整部'], ...Array.from({ length: Math.min(top, 400) }, (_, i) => [i + 1, '第 ' + (i + 1) + ' 集'])], e, (q) => { e = +q; }, { label: '集數' }), { key: 'e', hint: '還沒看到的人先蓋住' })],
        foot: [n && btn(null, () => { l.close(); s.drop(n.id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(n.id).catch(fail) } }), fail); }, { icon: 'trash', kind: 'bad', label: '刪除', class: 'fit' }), btn(n ? '儲存' : '貼上去', app.run(async () => { const t = body.trim(); if (!t) { l.body.querySelector('textarea').focus(); return; } if (n) await s.save(n.id, { body: t, data: { e: e || null } }); else s.add('note', { parent: id, body: t, data: { e: e || null } }).catch(fail); l.close(); }), { kind: 'main' })] });
    }
  });
}
