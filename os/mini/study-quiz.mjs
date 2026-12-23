// 互相出題：選擇、是非、填空。答案和解釋收在伺服器，交卷之後才拿得到自己做過的那幾題；成績只有做的人和出題的人看得到。
//   quiz  title · data { q: [{ id, t:'pick|yes|fill', q, o?, a, w?, s? 分大小寫 }] }（別人拿到的沒有 a、w）
import { h, icon, btn, iconBtn, avatar, field, input, area, segmented, section, empty, waiting, broken, time, clone } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { shuffle } from './study-model.mjs';
import { nameFor } from './study.mjs';

const TYPES = [['pick', '選擇'], ['yes', '是非'], ['fill', '填空']], AZ = 'ABCDEFGH', id4 = () => 'q' + Math.random().toString(36).slice(2, 9), clock = (s) => (s < 60 ? s + ' 秒' : Math.floor(s / 60) + ' 分' + (s % 60 ? ' ' + (s % 60) + ' 秒' : ''));
/** 答案寫成看得懂的字 */
const say = (q, a) => (a == null || a === '' || (Array.isArray(a) && !a.length) ? '沒寫' : q.t === 'pick' ? [].concat(a).map((i) => q.o[i]).filter((x) => x != null).join('、') : q.t === 'yes' ? (a ? '對' : '不對') : [].concat(a).join('／'));

export function quizzes(app) {
  const s = app.store, name = nameFor(app); let tries = null;
  app.page((v) => {
    const load = () => rpc('study_tries', { p_room: app.room.id }).then((r) => { tries = r.tries; v.redraw(); }, () => { tries ??= []; }); v.title('題庫'); v.onShow(load); load();
    v.draw(() => {
      const list = s.list('quiz').sort((a, b) => b.made - a.made), lock = locked(app), others = list.filter((x) => x.author !== app.me), n = others.reduce((k, x) => k + (x.data.q?.length || 0), 0);
      v.foot(lock || !list.length ? null : [btn('出題', () => editQuiz(app), { icon: 'plus', key: 'a', kind: n > 9 && others.length > 1 ? undefined : 'main' }), n > 9 && others.length > 1 && btn('抽 10 題', () => mix(app, others), { kind: 'main', icon: 'shuffle', key: 'm' })]);
      if (!list.length) return [lockBar(app), h('div.st-blank', { key: 'blank' }, h('div.opts', { 'aria-hidden': 'true' }, h('i'), h('i.on'), h('i')), h('h2', '出幾題考考' + (app.room.direct ? '對方' : '大家')), !lock && btn('出題', () => editQuiz(app), { kind: 'main', icon: 'plus' }))];
      return [lockBar(app), h('div.st-quizzes', { key: 'list' }, list.map((x) => { const mine = (tries || []).filter((t) => t.quiz === x.id && t.pid === app.me && t.whole), best = mine.length ? Math.max(...mine.map((t) => t.good.length)) : null, q = x.data.q?.length || 0, took = new Set((tries || []).filter((t) => t.quiz === x.id && t.pid !== app.me).map((t) => t.pid)).size;
        return h('button', { key: x.id, onclick: () => openQuiz(app, x.id) }, h('span.x', h('b.so-clip2', { 'data-no-hans': '' }, x.title), h('small', { 'data-no-hans': '' }, [name(x.author) + '出的', q + ' 題', x.author === app.me && took ? took + ' 人做過' : ''].filter(Boolean).join('・'))), best != null ? h('span.sc', h('b', String(best)), h('small', '/' + q)) : x.author !== app.me && tries ? h('span.new', '還沒做') : icon('chevron-right', 17)); }))];
    });
  });
}
export function openQuiz(app, id) {
  const s = app.store, name = nameFor(app); let tries = null, bad = null;
  app.page((v) => {
    const fail = oops(app, () => v.redraw()), X = () => s.get(id), load = () => rpc('study_tries', { p_room: app.room.id, p_quiz: id }).then((r) => { tries = r.tries; bad = null; v.redraw(); }, (e) => { bad = e; v.redraw(); });
    v.onShow(load); load(); let seen = X()?.rev; v.on(s.on(() => { const r = X()?.rev; if (r && r !== seen) { seen = r; load(); } }));
    v.right(app.more(() => { const x = X(), lock = locked(app); return x ? [!lock && x.author === app.me && { icon: 'pencil', label: '編輯', run: () => editQuiz(app, x) }, !lock && (app.lead || x.author === app.me) && { icon: 'trash', label: '刪除', bad: true, run: async () => { if (!await app.stage.confirm({ title: '刪除「' + x.title + '」？', text: '題目和大家的成績會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); } }] : []; }, { share: X }));
    v.draw(() => {
      const x = X(); if (!x) { v.foot(null); return empty({ icon: 'list-checks', title: '這份題目已經刪除了' }); }
      const q = x.data.q || [], lock = locked(app), own = x.author === app.me, mine = (tries || []).some((t) => t.pid === app.me); v.title('');
      v.foot(lock ? null : own ? [btn('自己試做', () => take(app, [x]), { key: 't' }), btn(app.room.direct ? '發給對方' : '發到聊天', app.run(() => app.share(x).then(() => app.toast('發到聊天了'))), { kind: 'main', icon: 'send', key: 's' })] : btn(mine ? '再做一次' : '開始', () => take(app, [x]), { kind: 'main', block: true, key: 'g' }));
      const kinds = TYPES.map(([k, t]) => [t, q.filter((y) => y.t === k).length]).filter((y) => y[1]);
      return [lockBar(app), h('header.st-qh', { key: 'h' }, h('h2', { 'data-no-hans': '' }, x.title), h('p', { 'data-no-hans': '' }, name(x.author) + '出的'), h('div', kinds.map(([t, n]) => h('span', { key: t }, h('b', String(n)), t)))),
        bad ? broken(bad, load) : tries === null ? waiting() : tries.length ? section('成績', { key: 'tries' }, h('div.st-tries', tries.slice(0, 40).map((t) => { const n = t.good.length, all = n + t.bad.length; return h('button', { key: t.id, onclick: () => result(app, [x], [t]) }, avatar(app.room.person(t.pid), 34), h('span.x', h('b.so-clip', { 'data-no-hans': '' }, name(t.pid)), h('small', time.ago(time.ms ? time.ms(t.at) : Date.parse(t.at)) + (t.secs ? '・' + clock(t.secs) : ''))), h('span.sc', h('b', String(n)), h('small', '/' + all))); })))
          : own ? h('p.st-none', { key: 'none' }, '還沒有人做過') : null];
    });
  });
}
function mix(app, list) { const all = shuffle(list.flatMap((x) => (x.data.q || []).map((q) => [x, q]))).slice(0, 10), by = new Map(); for (const [x, q] of all) by.set(x.id, { ...x, data: { q: [...(by.get(x.id)?.data.q || []), q] } }); take(app, [...by.values()]); }

/** 做題：一次一題，可以往回改，最後一起交 */
function take(app, list) {
  const qs = list.flatMap((x) => x.data.q.map((q) => ({ x, q }))), ans = new Map(), t0 = Date.now(); let i = 0, sent = false;
  app.push((v) => {
    v.el.classList.add('st-play'); v.title(''); const key = ({ x, q }) => x.id + q.id, blank = () => qs.filter((y) => { const a = ans.get(key(y)); return a == null || a === '' || (Array.isArray(a) && !a.length); }).length;
    v.guard(async () => sent || !ans.size || app.stage.confirm({ title: '不做了？', text: '寫好的答案不會留下來。', ok: '離開', danger: true }));
    const hand = app.run(async () => {
      const n = blank(); if (n && !await app.stage.confirm({ title: '還有 ' + n + ' 題沒寫', text: '沒寫的會算錯。', ok: '交卷' })) return; const body = {}; for (const y of qs) (body[y.x.id] ??= {})[y.q.id] = ans.get(key(y)) ?? null;
      const r = await rpc('study_hand', { p_room: app.room.id, p_answers: body, p_secs: Math.round((Date.now() - t0) / 1000) }); sent = true; v.close(); app.store.sync?.(); result(app, list, r.tries, r.keys);
    });
    v.draw(() => {
      const y = qs[i], { q } = y, a = ans.get(key(y)), set = (k) => { ans.set(key(y), k); v.redraw(); }, last = i === qs.length - 1;
      v.foot([i > 0 && iconBtn('chevron-left', '上一題', () => { i--; v.redraw(); }, { key: 'b' }), btn(last ? '交卷' : '下一題', last ? hand : () => { i++; v.redraw(); v.body.scrollTop = 0; }, { kind: 'main', key: last ? 'h' : 'n' })]);
      return [h('div.st-bar', { key: 'bar' }, h('span', h('i', { style: { width: ((i + 1) / qs.length) * 100 + '%' } })), h('small', i + 1 + '/' + qs.length)), h('div.st-q', { key: key(y) }, h('h2', { 'data-no-hans': '', class: q.q.length > 40 && 'sm' }, q.q),
        q.t === 'fill' ? field(null, input({ value: a || '', max: 80, label: '答案', placeholder: '輸入答案', oninput: (t) => ans.set(key(y), t), onenter: () => { if (!last) { i++; v.redraw(); } } }), { key: 'f' })
          : h('div.st-opts', { key: 'o' }, (q.t === 'yes' ? [[true, '對'], [false, '不對']] : q.o.map((t, k) => [k, t])).map(([k, t], n) => { const multi = q.t === 'pick' && q.m, on = q.t === 'pick' ? [].concat(a ?? []).includes(k) : a === k; return h('button', { key: String(k), 'aria-pressed': on, onclick: () => set(q.t === 'pick' ? (multi ? (on ? a.filter((z) => z !== k) : [...(a || []), k]) : [k]) : k) }, q.t === 'pick' ? h('i', AZ[n]) : null, h('span', { 'data-no-hans': '' }, t)); })), q.m && h('p.so-note', { key: 'm' }, '不只一個答案'))];
    });
  });
}
/** 對答案 */
function result(app, list, tries, keys = null) {
  const good = tries.reduce((n, t) => n + t.good.length, 0), all = good + tries.reduce((n, t) => n + t.bad.length, 0); let bad = null;
  app.push((v) => {
    const load = async () => { bad = null; v.redraw?.(); try { const got = {}; for (const x of list) got[x.id] = (await rpc('study_key', { p_quiz: x.id })).key; keys = got; } catch (e) { bad = e; } v.redraw(); }; v.title(tries[0].pid === app.me ? '' : app.room.nameOf(tries[0].pid)); if (!keys) load();
    v.draw(() => { v.foot(btn('好了', () => v.close(), { kind: 'main', block: true })); return [h('div.st-score', { key: 's' }, h('b', String(good)), h('span', '/ ' + all)), bad ? broken(bad, load) : !keys ? waiting() : h('div.st-marks', { key: 'm' }, tries.flatMap((t) => (list.find((x) => x.id === t.quiz)?.data.q || []).filter((q) => t.good.includes(q.id) || t.bad.includes(q.id)).map((q) => { const ok = t.good.includes(q.id), k = keys[t.quiz]?.[q.id] || {}; return h('article', { key: t.quiz + q.id, class: ok ? 'ok' : 'no' }, icon(ok ? 'check' : 'x', 18), h('div', h('b', { 'data-no-hans': '' }, q.q), !ok && h('p.a', h('small', '寫的'), h('span', { 'data-no-hans': '' }, say(q, t.answers?.[q.id]))), k.a !== undefined && h('p.a.k', h('small', '答案'), h('span', { 'data-no-hans': '' }, say(q, k.a))), k.w && h('p.w', { 'data-no-hans': '' }, k.w))); })))]; });
  });
}

// ---------- 出題 ----------
async function editQuiz(app, x) {
  const s = app.store, fail = oops(app); let title = x?.title || '', qs = []; if (x) { try { const { key } = await rpc('study_key', { p_quiz: x.id }); qs = x.data.q.map((q) => ({ ...q, ...key[q.id] })); } catch (e) { fail(e); return; } }
  const first = JSON.stringify([title, qs]); let err = '', done = false;
  app.push((v) => {
    v.title(x ? '改題目' : '出題'); v.guard(async () => done || JSON.stringify([title, qs]) === first || app.stage.confirm({ title: '還沒存好', text: '離開的話，剛剛寫的題目不會留下來。', ok: '離開', danger: true }));
    v.draw(() => {
      v.foot(btn(x ? '儲存' : '出好了', app.run(async () => { const t = title.trim(); if (!t) { err = '還沒取名字'; v.redraw(); v.body.scrollTop = 0; return; } if (!qs.length) { one(); return; } const p = { title: t, data: { q: qs } }; const y = x ? await s.save(x.id, p) : await s.add('quiz', p); done = true; v.close(); if (!x) openQuiz(app, y.id); }), { kind: 'main', block: true, disabled: !qs.length }));
      return [field('名字', input({ value: title, max: 60, placeholder: '第三課小考', oninput: (t) => { title = t; err = ''; } }), { key: 't', error: err }), h('div.st-edit', { key: 'l' }, qs.map((q, i) => h('button', { key: q.id, onclick: () => one(q) }, h('i', String(i + 1)), h('span.x', h('b.so-clip2', { 'data-no-hans': '' }, q.q), h('small.so-clip', { 'data-no-hans': '' }, say(q, q.a))), icon('chevron-right', 16)))), qs.length < 100 && h('button.st-addq', { key: 'a', onclick: () => one() }, icon('plus', 19), '加一題')];
    });
    function one(q) {
      const f = q ? clone(q) : { id: id4(), t: qs.at(-1)?.t || 'pick', q: '', o: ['', '', '', ''], a: null, w: '' }; f.o ??= ['', '', '', '']; let right = new Set(f.t === 'pick' ? [].concat(f.a ?? []) : []), yes = f.t === 'yes' ? f.a : null, fill = f.t === 'fill' ? [].concat(f.a).join('／') : '', er = '';
      const l = app.stage.sheet({ title: q ? '改這一題' : '加一題', focus: 'textarea', body: () => [segmented(TYPES, f.t, (k) => { f.t = k; er = ''; l.redraw(); }, { name: 'st-type', label: '題型' }), field('題目', area({ value: f.q, max: 500, rows: 2, placeholder: '輸入題目', oninput: (t) => { f.q = t; er = ''; } }), { key: 'q' }),
        f.t === 'pick' ? h('div.so-fld', { key: 'o' }, h('div.lb', '選項，點左邊選答案'), h('div.st-oe', f.o.map((t, i) => h('div', { key: i }, h('button', { 'aria-pressed': right.has(i), 'aria-label': AZ[i] + ' 是答案', onclick: () => { right.has(i) ? right.delete(i) : right.add(i); er = ''; l.redraw(); } }, right.has(i) ? icon('check', 17) : AZ[i]), input({ value: t, max: 200, label: '選項 ' + AZ[i], placeholder: '選項 ' + AZ[i], oninput: (k) => { f.o[i] = k; er = ''; } })))), f.o.length < 8 && h('button.st-addo', { onclick: () => { f.o.push(''); l.redraw(); } }, icon('plus', 17), '加選項'))
          : f.t === 'yes' ? h('div.so-fld', { key: 'y' }, h('div.lb', '答案'), segmented([[true, '對'], [false, '不對']], yes, (k) => { yes = k; er = ''; l.redraw(); }, { label: '答案' })) : field('答案', input({ value: fill, max: 300, placeholder: '蘋果／apple', oninput: (t) => { fill = t; er = ''; } }), { key: 'a', hint: '有好幾種寫法就用／分開' }),
        field('解釋', input({ value: f.w || '', max: 300, placeholder: '選填', oninput: (t) => { f.w = t; } }), { key: 'w' }), er && h('p.st-err', { key: 'er', role: 'alert' }, er)],
      foot: [q && btn(null, () => { qs = qs.filter((y) => y.id !== q.id); l.close(); v.redraw(); }, { icon: 'trash', kind: 'bad', label: '刪除這題', class: 'fit' }), !q && btn('再一題', () => put(true)), btn('好了', () => put(false), { kind: 'main' })] });
      function put(again) {
        const y = { id: f.id, t: f.t, q: f.q.trim() }, w = (f.w || '').trim(); if (!y.q) { if (!q && !again) { l.close(); return; } er = '還沒寫題目'; l.redraw(); return; }
        if (f.t === 'pick') { const keep = f.o.map((t, i) => [t.trim(), i]).filter((z) => z[0]); y.o = keep.map((z) => z[0]); y.a = keep.map((z, i) => (right.has(z[1]) ? i : -1)).filter((i) => i >= 0); if (y.o.length < 2) er = '至少兩個選項'; else if (!y.a.length) er = '還沒選答案'; if (y.a.length > 1) y.m = true; }
        else if (f.t === 'yes') { y.a = yes; if (yes == null) er = '還沒選答案'; } else { y.a = fill.split(/[／/]/).map((t) => t.trim().slice(0, 80)).filter(Boolean).slice(0, 8); if (!y.a.length) er = '還沒寫答案'; }
        if (er) { l.redraw(); return; } if (w) y.w = w; const at = qs.findIndex((z) => z.id === y.id); if (at < 0) qs.push(y); else qs[at] = y; v.redraw(); l.close(); if (again) setTimeout(() => one(), 260);
      }
    }
  });
}
