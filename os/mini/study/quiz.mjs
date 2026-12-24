// 互相出題：一張考卷。題號前面的括號寫答案，交卷之後才看得到別人寫什麼；對答案在伺服器上做（20270331 的 study_hand）。
//   quiz 的 data.qs 是題目，答案不在裡面；sheet 是答案卷：出題的人那份放答案（key），其他人那份是 { a 寫的, ok 對不對, n, of }
import { h, icon, btn, avatar, avatars, empty, segmented } from '../../social/kit.mjs';
import * as time from '../../social/time.mjs';
import { rpc, uuid, prefs } from '../../social/net.mjs';
import { marks, myMark } from '../store.mjs';
import { pen, score, written, spoken, LETTER } from './pen.mjs';
import { makeQuiz } from './quizmake.mjs';

export const newQuiz = (app) => makeQuiz(app);
export const PARTS = { one: '選擇題', tf: '是非題', say: '簡答題' }, NUM = ['一', '二', '三'];
const sheets = (app, id) => app.store.list('sheet', { parent: id });
const points = (x) => (x?.data.of ? Math.round(x.data.n / x.data.of * 100) : null);
export const over = (x) => x.state === 'done';
/** 一份測驗現在的樣子 */
function look(app, x) {
  const all = sheets(app, x.id), mine = all.find((a) => a.author === app.me && a.data.a), key = all.find((a) => a.author === x.author && a.data.key)?.data.key || null;
  return { key, mine, own: x.author === app.me, done: all.filter((a) => a.author !== x.author), open: x.author === app.me || !!mine || over(x) };
}

/** 主頁：一份一份的考卷 */
export function quizSlips(app) {
  const all = app.store.list('quiz', { sort: (a, b) => b.made - a.made });
  if (!all.length) return h('div.study-first', { key: 'none' }, h('span.study-blank', { 'aria-hidden': 'true' }, h('i', '（'), pen('B'), h('i', '）'), h('b', '1.')), h('div', h('p', '出一份考對方。交卷之前，誰都看不到別人寫了什麼。'), btn('出一份', () => newQuiz(app), { small: true, icon: 'plus' })));
  const most = app.quizMost || 4;
  return h('div.study-papers', { key: 'all' }, all.slice(0, most).map((x) => {
    const g = look(app, x), n = x.data.qs?.length || 0, p = points(g.mine), wait = !g.own && !g.mine && !over(x);
    return h('button', { key: x.id, onclick: () => openQuiz(app, x.id), 'aria-label': x.title + '，' + (p != null ? p + ' 分' : wait ? '還沒寫' : '') }, h('span.no', p != null ? score(p) : g.own ? h('small', '我出的') : wait ? h('small.go', '還沒寫') : h('small', '答案公布了')),
      h('span.x', h('b.so-clip2', { 'data-no-hans': '' }, x.title), h('small', (g.own ? '' : app.room.nameOf(x.author) + '出的，') + n + ' 題' + (g.done.length ? '，' + g.done.length + ' 個人交卷' : ''))), g.done.length > 0 && avatars(g.done.map((a) => app.room.person(a.author)), 24, 3), icon('chevron-right', 'chev'));
  }), all.length > most && btn('還有 ' + (all.length - most) + ' 份', () => { app.quizMost = most + 20; app.stage.top.redraw(); }, { kind: 'text', block: true, key: 'more' }));
}

/** 考卷的抬頭 */
export const head = (x, extra) => h('header.study-head', { key: 'head' }, h('h2', { 'data-no-hans': '' }, x.title), h('p', extra), x.body && h('p.about', { 'data-no-hans': '' }, x.body));
/** 題目照題型分段，標出「一、選擇題」 */
export function parts(qs, one) { let last = '', n = -1; return qs.map((q, i) => { const fresh = q.t !== last; last = q.t; if (fresh) n++; return [fresh && h('h3.study-part', { key: 'p' + i }, (NUM[n] || '') + '、' + PARTS[q.t]), one(q, i)]; }); }

export function openQuiz(app, id) {
  const s = app.store; if (!s.get(id)) { app.toast('這份測驗已經不在了'); return; }
  const slot = 'draft:quiz:' + id; let a = null, view = 'paper', sending = false;
  app.page((v) => {
    v.el.classList.add('study-quiz');
    const redo = () => { const n = s.get(id).data.qs.length; if (!a || a.length !== n) { const d = prefs.peek(slot); a = Array.isArray(d) && d.length === n ? [...d] : Array(n).fill(null); } };
    const write = (i, val) => { a[i] = val; prefs.set(slot, a.some((x) => x != null && x !== '') ? a : null); };
    const hand = async () => {
      const blank = a.filter((x) => x == null || x === '').length; if (blank && !await app.stage.confirm({ title: '還有 ' + blank + ' 題沒寫', text: '交出去就不能改了。', ok: '交卷', cancel: '回去寫' })) return;
      if (sending) return; sending = true;
      try { const sheet = prefs.peek('draft:sheet:' + id) || uuid(); prefs.set('draft:sheet:' + id, sheet); await rpc('study_hand', { p_id: id, p_sheet: sheet, p_answers: a.map((x) => (x === '' ? null : x)) }); prefs.set(slot, null); prefs.set('draft:sheet:' + id, null); await s.sync(); a = null; v.body.scrollTop = 0; }   // 被退回重考的話要從空白卷開始
      finally { sending = false; v.redraw(); }
    };
    const more = () => { const x = s.get(id), g = x && look(app, x); return !x ? [] : [
      g.own && !g.done.length && { icon: 'pencil', label: '改題目', run: () => makeQuiz(app, x, g.key) }, (g.own || g.open) && g.key && { icon: 'copy', label: '照這份再出一份', run: () => makeQuiz(app, null, null, { title: x.title, about: x.body, qs: x.data.qs.map((q, i) => ({ ...q, ...g.key[i] })) }) },
      g.own && { icon: over(x) ? 'lock' : 'eye', label: over(x) ? '收起答案，繼續收卷' : '公布答案', sub: over(x) ? '還沒交的人可以繼續寫' : '沒交的人也看得到答案，之後不能再交', run: () => s.save(id, { state: over(x) ? '' : 'done' }).catch((e) => app.stage.fail(e)) },
      { icon: 'send', label: '這份發到聊天', run: () => app.share(x).catch((e) => app.stage.fail(e)) }, (g.own || app.lead) && { icon: 'trash', label: '刪掉這份', bad: true, run: () => gone(x) }]; };
    const gone = async (x) => { if (!await app.stage.confirm({ title: '刪掉「' + x.title + '」？', text: '大家的答案和分數會一起刪掉。', ok: '刪掉', danger: true })) return; v.close(); try { await s.drop(id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } };
    v.right(app.more(more));

    // ---------- 作答 ----------
    const ask = (q, i) => h('div.study-q', { key: i, class: q.t },
      h('div.stem', h('span.at', { 'aria-hidden': 'true' }, q.t === 'say' ? null : [h('i', '（'), h('span', written(q, a[i])), h('i', '）')], h('b', i + 1 + '.')), h('p', { 'data-no-hans': '' }, q.q)),
      q.t === 'one' ? h('div.opts', { role: 'radiogroup', 'aria-label': '第 ' + (i + 1) + ' 題的答案' }, q.o.map((o, n) => h('button', { key: n, role: 'radio', 'aria-checked': a[i] === n, onclick: () => { write(i, a[i] === n ? null : n); v.redraw(); } }, h('i', LETTER[n]), h('span', { 'data-no-hans': '' }, o)))) :
      q.t === 'tf' ? h('div.opts.tf', { role: 'radiogroup', 'aria-label': '第 ' + (i + 1) + ' 題對還是錯' }, [[true, 'o', '對'], [false, 'x', '錯']].map(([val, c, t]) => h('button', { key: c, role: 'radio', 'aria-checked': a[i] === val, onclick: () => { write(i, a[i] === val ? null : val); v.redraw(); } }, pen(c), h('span', t)))) :
      h('input.line', { key: 'in' + i, value: a[i] || '', maxlength: 60, placeholder: '寫在這裡', 'aria-label': '第 ' + (i + 1) + ' 題的答案', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', oninput: (e) => { write(i, e.currentTarget.value); count(); } }));
    const count = () => { const n = a.filter((x) => x != null && x !== '').length, el = v.el.querySelector('.study-count'); if (el) el.textContent = '寫了 ' + n + '／' + a.length + ' 題'; };

    // ---------- 批改過的卷子 ----------
    const marked = (g, sheet) => (q, i) => {
      const mine = sheet?.data.a[i] ?? null, ok = sheet?.data.ok[i], k = g.key?.[i], right = k?.a;
      return h('div.study-q.done', { key: i, class: [q.t, sheet && (ok ? 'ok' : 'no')] },
        h('div.stem', h('span.at', { 'aria-label': sheet ? '第 ' + (i + 1) + ' 題，' + (ok ? '答對' : '答錯') + '，寫的是' + spoken(q, mine) : undefined }, q.t === 'say' ? null : [h('i', '（'), h('span', sheet ? written(q, mine) : k && written(q, right, { red: true })), h('i', '）')], h('b', i + 1 + '.'), sheet && pen(ok ? 'v' : 'x', { red: true, key: 'm' })), h('p', { 'data-no-hans': '' }, q.q)),
        q.t === 'one' && h('div.opts', q.o.map((o, n) => h('div', { key: n, class: [n === mine && 'mine', n === right && 'right'] }, h('i', LETTER[n]), h('span', { 'data-no-hans': '' }, o)))),
        q.t === 'say' && h('p.said', sheet && h('span', { 'data-no-hans': '', class: !mine && 'none' }, mine || '沒寫'), k && (!sheet || !ok) && h('em', { 'data-no-hans': '' }, right.join('、'))),
        q.t === 'tf' && sheet && !ok && k && h('p.said', h('em', right ? '這句是對的' : '這句是錯的')), k?.why && h('p.why', { 'data-no-hans': '' }, k.why));
    };
    // ---------- 大家的答案放在一起看 ----------
    const table = (x, g) => {
      const all = [...g.done].filter((a) => a.data.a).sort((a, b) => (b.author === app.me) - (a.author === app.me) || b.data.n - a.data.n), sealed = g.done.filter((a) => a.sealed), fixed = (p) => marks(x, 'score').some((m) => m.p === p && m.v?.fixed > (all.find((a) => a.author === p)?.made || 0));
      if (!all.length) return h('p.study-none', { key: 'none' }, sealed.length ? '交卷之後才看得到。' : '還沒有人交卷。');
      return h('div.study-cmp', { key: 'cmp' }, h('table', h('thead', h('tr', h('th', { scope: 'col' }, h('span.so-sr', '題號')), all.map((a) => h('th', { key: a.id, scope: 'col' }, h('button', { onclick: (e) => person(e.currentTarget, x, g, a), 'aria-label': (a.author === app.me ? '我' : app.room.nameOf(a.author)) + '，' + points(a) + ' 分' }, avatar(app.room.person(a.author), 30), h('small.so-clip', { 'data-no-hans': '' }, a.author === app.me ? '我' : app.room.nameOf(a.author)), h('b', String(points(a))), fixed(a.author) && h('small.fx', '訂正了')))), g.key && h('th.key', { scope: 'col' }, h('small', '答案')))),
        h('tbody', x.data.qs.map((q, i) => h('tr', { key: i }, h('th', { scope: 'row' }, String(i + 1)), all.map((a) => h('td', { key: a.id, class: a.data.ok[i] ? 'ok' : 'no' }, q.t === 'say' && g.own ? h('button', { onclick: () => judge(x, a, i) }, h('span.so-clip2', { 'data-no-hans': '' }, a.data.a[i] || '沒寫')) : q.t === 'say' ? h('span.so-clip2', { 'data-no-hans': '' }, a.data.a[i] || '沒寫') : a.data.a[i] == null ? h('span', '沒寫') : written(q, a.data.a[i], { label: spoken(q, a.data.a[i]) + (a.data.ok[i] ? '，對' : '，錯') }))), g.key && h('td.key', q.t === 'say' ? h('span.so-clip2', { 'data-no-hans': '' }, g.key[i].a.join('、')) : written(q, g.key[i].a, { red: true, label: spoken(q, g.key[i].a) })))))));
    };
    const judge = async (x, a, i) => {
      const ok = a.data.ok[i], pick = await app.stage.choose({ title: '第 ' + (i + 1) + ' 題', text: (a.author === app.me ? '我' : app.room.nameOf(a.author)) + '寫的是「' + (a.data.a[i] || '沒寫') + '」。意思對了但寫法不一樣，可以改判。', value: ok ? 'y' : 'n', items: [{ id: 'y', title: '算對', icon: 'check' }, { id: 'n', title: '算錯', icon: 'x' }] });
      if (!pick || (pick === 'y') === ok) return; try { await rpc('study_judge', { p_sheet: a.id, p_n: i, p_ok: pick === 'y' }); await s.sync(); } catch (e) { app.stage.fail(e); }
    };
    const person = (el, x, g, a) => { const who = app.room.nameOf(a.author); app.stage.menu(el, [{ icon: 'file-text', label: a.author === app.me ? '看我的卷子' : '看' + who + '的卷子', run: () => { view = a.id; v.redraw(); v.body.scrollTop = 0; } },
      g.own && a.author !== app.me && !over(x) && { icon: 'undo', label: '退回重考', sub: '他的這一份會收掉，可以再寫一次', run: async () => { if (!await app.stage.confirm({ title: '退給' + who + '重考？', text: '這一次的答案和分數會不見。', ok: '退回' })) return; try { await rpc('study_judge', { p_sheet: a.id }); await s.sync(); app.toast('退回去了'); } catch (e) { app.stage.fail(e); } } }]); };

    v.draw(() => {
      const x = s.get(id); if (!x) { v.title('測驗'); v.foot(); return empty({ icon: 'file-text', title: '這份測驗已經不在了' }); }
      const g = look(app, x), qs = x.data.qs || [], n = qs.length, from = (g.own ? '我' : app.room.nameOf(x.author)) + '出題　共 ' + n + ' 題'; v.title('測驗', { sub: app.room.title });
      if (!g.open) {   // 還沒交：只有題目
        redo(); v.foot(h('span.study-count', { key: 'n', role: 'status' }, '寫了 ' + a.filter((y) => y != null && y !== '').length + '／' + n + ' 題'), btn('交卷', app.run(hand), { kind: 'main', key: 'hand' }));
        return h('article.study-exam', { key: 'ask' }, head(x, from), h('div.study-name', h('span', '姓名', h('b', { 'data-no-hans': '' }, app.room.me?.nick || app.room.me?.nickname || '我')), h('span', '得分', h('b', ''))), parts(qs, ask), h('p.study-end', g.done.length ? '已經有 ' + g.done.length + ' 個人交卷' : '交卷之後就能看答案'));
      }
      const seen = view === 'paper' || view === 'table' ? g.mine : g.done.find((y) => y.id === view) || g.mine, wrong = g.mine ? qs.map((_, i) => i).filter((i) => !g.mine.data.ok[i]) : [], done_ = myMark(x, 'score')?.fixed, fixed = g.mine && done_ > g.mine.made ? done_ : 0;   // 退回重寫過的，之前那次訂正不算數
      v.foot(g.own && !g.done.length ? btn('發到聊天，請大家寫', app.run(() => app.share(x)), { kind: 'main', icon: 'send', key: 'share' }) : g.mine && wrong.length > 0 && g.key ? btn(fixed ? '再訂正一次' : '訂正錯的 ' + wrong.length + ' 題', () => fix(app, x, g, wrong), { kind: fixed ? '' : 'main', icon: 'pencil', key: 'fix' }) : null);
      return [
        h('div.study-tabs', { key: 'tabs' }, segmented([['paper', g.own && !g.mine ? '題目和答案' : '我的卷子'], ['table', '放在一起看']], view === 'table' ? 'table' : 'paper', (t) => { view = t; v.redraw(); v.body.scrollTop = 0; }, { label: '看哪一種' })),
        view === 'table' ? table(x, g) : h('article.study-exam', { key: 'paper' + (seen?.id || '') }, head(x, from), h('div.study-name', h('span', '姓名', h('b', { 'data-no-hans': '' }, seen ? (seen.author === app.me ? app.room.me?.nick || app.room.me?.nickname || '我' : app.room.nameOf(seen.author)) : '答案')), h('span', '得分', h('b', seen ? score(points(seen)) : ''))),
          parts(qs, marked(g, seen)), h('p.study-end', fixed && seen && seen === g.mine ? '訂正完了，' + time.ago(fixed) : seen ? '答對 ' + seen.data.n + ' 題' : over(x) ? '答案已經公布' : g.done.length ? g.done.length + ' 個人交卷了' : '還沒有人交卷'))
      ];
    });
  });
}

/** 訂正：錯的一題一題重寫，寫對了才翻下一題 */
function fix(app, x, g, wrong) {
  let i = 0, val = null, bad = 0, shown = false;
  app.page((v) => {
    v.el.classList.add('study-quiz', 'study-fix');
    const right = (q, k, a) => (q.t === 'say' ? k.a.some((y) => plain(y) === plain(a)) : k.a === a), plain = (t) => String(t || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu, '');
    const next = async () => { val = null; bad = 0; shown = false; if (++i >= wrong.length) { try { await app.store.mark(x.id, 'score', { fixed: app.store.now() }); } catch (e) { app.stage.fail(e); } } v.redraw(); v.body.scrollTop = 0; };
    const check = () => { const q = x.data.qs[wrong[i]], k = g.key[wrong[i]]; if (val == null || val === '') { app.toast('先寫一個答案'); return; } if (right(q, k, val)) { shown = true; v.redraw(); } else { bad++; app.toast(bad > 1 ? '還是不對，看看答案' : '不對，再想一下'); if (bad > 1) shown = true; v.redraw(); } };
    v.draw(() => {
      if (i >= wrong.length) { v.title('訂正'); v.foot(btn('回到考卷', () => v.close(), { kind: 'main' })); return h('div.study-done', { key: 'end' }, h('b', String(wrong.length)), h('h2', '題都訂正完了'), h('p', '考卷上會記一筆，出題的人看得到。')); }
      const n = wrong[i], q = x.data.qs[n], k = g.key[n], ok = shown && right(q, k, val); v.title('訂正', { sub: '第 ' + (i + 1) + ' 題，共 ' + wrong.length + ' 題' });
      v.foot(shown ? btn(i + 1 < wrong.length ? '下一題' : '訂正完了', next, { kind: 'main', key: 'next' }) : btn('對答案', check, { kind: 'main', key: 'check' }));
      const set = (y) => { if (!shown) { val = y; v.redraw(); } };
      return h('article.study-exam', { key: n }, h('div.study-q', { class: [q.t, shown && 'done'] }, h('div.stem', h('span.at', q.t !== 'say' && [h('i', '（'), h('span', written(q, val)), h('i', '）')], h('b', n + 1 + '.'), shown && pen(ok ? 'v' : 'x', { red: true, key: 'm' })), h('p', { 'data-no-hans': '' }, q.q)),
        q.t === 'one' ? h('div.opts', { role: 'radiogroup', 'aria-label': '答案' }, q.o.map((o, m) => h('button', { key: m, role: 'radio', disabled: shown, 'aria-checked': val === m, class: shown && m === k.a && 'right', onclick: () => set(m) }, h('i', LETTER[m]), h('span', { 'data-no-hans': '' }, o)))) :
        q.t === 'tf' ? h('div.opts.tf', { role: 'radiogroup', 'aria-label': '對還是錯' }, [[true, 'o', '對'], [false, 'x', '錯']].map(([y, c, t]) => h('button', { key: c, role: 'radio', disabled: shown, 'aria-checked': val === y, onclick: () => set(y) }, pen(c), h('span', t)))) :
        h('input.line', { key: 'in' + n, value: val || '', disabled: shown, maxlength: 60, placeholder: '寫在這裡', 'aria-label': '答案', autocomplete: 'off', oninput: (e) => { val = e.currentTarget.value; }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) check(); } }),
        shown && !ok && h('p.said', h('em', { 'data-no-hans': '' }, q.t === 'say' ? k.a.join('、') : spoken(q, k.a))), shown && k.why && h('p.why', { 'data-no-hans': '' }, k.why)), h('p.study-end', '原本寫的是' + spoken(q, g.mine.data.a[n])));
    });
  });
}
