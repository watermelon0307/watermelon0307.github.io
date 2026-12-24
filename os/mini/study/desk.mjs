// 一起學習的主頁，一張書桌：上面是大家共用的鐘（一本書），下面是這個禮拜讀了多少、單字卡、互相出的題。
import { h, btn, iconBtn, avatar, input, field, section, stepper } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import * as time from '../../social/time.mjs';
import { Desk, goals } from './room.mjs';
import { Beat } from './beat.mjs';
import { PRESETS, phases, hm } from './clock.mjs';
import { openBook, shutBook, tick, tall } from './book.mjs';
import { focus } from './focus.mjs';
import { weekChart, records } from './record.mjs';
import { deckTiles, openDeck, newDeck } from './cards.mjs';
import { quizSlips, openQuiz, newQuiz } from './quiz.mjs';

export function desk(app, item) {
  const s = app.store, d = new Desk(app), beat = new Beat(app, d), last = d.d.f ? PRESETS.find((p) => p.f === d.d.f && p.r === d.d.r && p.n === d.d.n)?.id : null;
  let pick = last || prefs.peek('study.pick', 'classic'), draft = '';
  const own = () => prefs.peek('study.own') || { f: 40, r: 8, l: 20, n: 3 }, plan = () => (pick === 'own' ? { name: '自己訂', ...own() } : PRESETS.find((p) => p.id === pick) || PRESETS[0]);

  app.page((v) => {
    v.el.classList.add('study-home'); v.title('一起學習', { sub: app.room.title });
    v.right(app.more(() => [{ icon: 'chart', label: '讀書紀錄', run: () => records(app) }, d.read() && { icon: 'x', label: '大家一起收工', sub: '每個人讀到現在的都會記下來', run: () => finishAll() }]));
    v.on(beat.on((r) => { const k = r ? d.d.s + r.k + r.paused : ''; if (k !== v.phase) { v.phase = k; v.redraw(); } else if (r && !r.paused) tick(v.el, r.left); }));
    v.onShow(() => beat.poke());

    // ---------- 還沒開始：一本合著的書，旁邊挑讀多久 ----------
    const idle = () => {
      const p = plan(), sum = p.f * p.n;
      return h('div.study-idle', { key: 'idle' }, shutBook(p.name, String(p.f), p.n + ' 輪', '共 ' + hm(sum)),
        h('div.study-pick', { role: 'radiogroup', 'aria-label': '一輪讀多久' }, h('span.th', h('span', ''), h('span', '專注'), h('span', '休息')),
          [...PRESETS, { id: 'own', name: '自己訂', ...own() }].map((x) => h('button', { key: x.id, role: 'radio', 'aria-checked': pick === x.id, onclick: () => { pick = x.id; prefs.set('study.pick', x.id); if (x.id === 'own') custom(); else v.redraw(); }, 'aria-label': x.name + '，專注 ' + x.f + ' 分鐘，休息 ' + x.r + ' 分鐘，' + x.n + ' 輪' }, h('b', x.name), h('i', String(x.f)), h('i', String(x.r))))));
    };
    const custom = () => {
      const o = own(), l = app.stage.sheet({ title: '自己訂一套', body: () => [
        [['專注幾分鐘', 'f', 5, 120, 5], ['休息幾分鐘', 'r', 1, 40, 1], ['第四輪之後的長休息', 'l', 5, 60, 5], ['讀幾輪', 'n', 1, 8, 1]].map(([t, k, min, max, step]) => h('div.study-set', { key: k }, h('span', t), stepper(o[k], (n) => { o[k] = n; l.redraw(); }, { min, max, step, label: t }))),
        h('p.so-note', '從現在開始的話，' + time.clock(d.now() + phases(o).at(-1).z) + ' 讀完，總共專注 ' + hm(o.f * o.n) + '。')
      ], foot: () => btn('用這一套', () => { prefs.set('study.own', { ...o }); pick = 'own'; prefs.set('study.pick', 'own'); l.close(); v.redraw(); }, { kind: 'main' }) });
    };

    // ---------- 我這一輪要做什麼 ----------
    const slip = (label, go, act) => {
      const old = goals().filter((g) => g !== draft).slice(0, 3);
      return h('div.study-ask', { key: 'ask' },
        h('div.line', input({ key: 'goal', value: draft, placeholder: '這一輪要讀什麼', label: '這一輪要讀什麼', max: 40, enter: 'go', raw: true, oninput: (t) => { draft = t; }, onenter: () => app.run(go)() })),
        old.length > 0 && h('div.old', old.map((g) => h('button', { key: g, onclick: () => { draft = g; v.redraw(); } }, h('span.so-clip', { 'data-no-hans': '' }, g)))),
        btn(label, app.run(go), { kind: 'main', block: true, icon: act }));
    };
    const begin = async () => { const p = plan(), g = draft, mine = await d.start(p, g); draft = ''; v.body.scrollTo({ top: 0 }); if (!mine) app.toast('剛好有人先開始了，已經坐在一起'); };
    const join = async () => { const g = draft; await d.sit(g); draft = ''; };

    // ---------- 從書裡垂下來的書籤：每個人在讀什麼 ----------
    const mark = (m) => {
      const me = m.p === app.me, p = app.room.person(m.p), who = me ? '我' : app.room.nameOf(m.p);
      return h((me ? 'button' : 'div') + '.study-mark', { key: m.p, class: [me && 'me', m.ok && 'ok'], onclick: me ? () => mySeat() : undefined, 'aria-label': who + (m.g ? '：' + m.g + (m.ok ? '，做完了' : '') : '在讀書') },
        h('span.g', { 'data-no-hans': '' }, tall(m.g || (me ? '寫一下要讀什麼' : '安靜讀書'))), avatar(p, 28), h('small.so-clip', { 'data-no-hans': '' }, who));
    };
    const mySeat = () => {
      const m = d.mine(); if (!m) return; let g = m.g || '';
      const l = app.stage.sheet({ title: '這一輪要讀什麼', body: () => [
        field(null, input({ id: 'study-goal', value: g, placeholder: '例如：線代第三章習題', label: '這一輪要讀什麼', max: 40, raw: true, oninput: (t) => { g = t; }, onenter: () => app.run(save)() })),
        goals().length > 0 && h('div.study-ask.in', h('div.old', goals().filter((x) => x !== g).slice(0, 5).map((x) => h('button', { key: x, onclick: () => { g = x; l.redraw(); } }, h('span.so-clip', { 'data-no-hans': '' }, x)))))
      ], foot: () => [m.g && btn(m.ok ? '還沒做完' : '做完了', app.run(async () => { await d.finish(!m.ok); l.close(); if (!m.ok) app.toast('做完了：' + m.g); }), { icon: m.ok ? 'undo' : 'check', class: 'fit' }), btn('寫好了', app.run(() => save()), { kind: 'main' })] });
      const save = async () => { await d.goal(g); l.close(); };
    };

    // ---------- 正在讀 ----------
    const running = (r) => {
      const all = d.seats(), me = d.mine(), others = all.filter((m) => m.p !== app.me), at = time.clock(d.now() + r.left), rest = r.kind === 'rest';
      const say = (r.paused ? '暫停中，' : '') + (rest ? '休息' : '專注') + '，剩 ' + time.span(r.left) + '，第 ' + r.round + ' 輪，共 ' + r.n + ' 輪。打開專注畫面';
      return [
        h('div.study-stand', { key: 'stand' }, openBook(r, { at, label: say, tap: () => focus(app, d, beat) }), all.length > 0 && h('div.study-marks', { class: all.length > 4 && 'many' }, [me && all.find((m) => m.p === app.me), ...others].filter(Boolean).map(mark))),
        !me ? slip(others.length ? '坐下一起讀' : '坐下來讀', join, 'sofa') : h('div.study-keys', { key: 'keys' },
          r.paused ? btn('繼續', app.run(() => d.resume()), { kind: 'main', icon: 'play' }) : rest ? btn('不休息了，下一輪', app.run(() => d.skip()), { kind: 'soft', icon: 'skip-forward' }) : btn('專注畫面', () => focus(app, d, beat), { kind: 'main', icon: 'maximize' }),
          !r.paused && iconBtn('pause', '暫停', app.run(async () => { await d.pause(); if (others.length) app.toast('大家的鐘都停下來了', { action: { label: '繼續', run: () => d.resume().catch((e) => app.stage.fail(e)) } }); })),
          iconBtn(me.q ? 'bell-off' : 'bell', me.q ? '換段的時候不提醒，按一下打開' : '換段的時候會提醒，按一下關掉', app.run(async () => { await d.bell(!!me.q); app.toast(me.q ? '換段的時候會提醒你' : '不提醒了，自己看時間'); }), { key: 'bell' }),
          iconBtn('log-out', '離開', app.run(async () => { const before = d.read(); await d.rise(); app.toast(others.length ? '先走了，讀到現在的記好了' : '收工，讀到現在的記好了'); if (before && !others.length) v.redraw(); })))
      ];
    };
    const finishAll = async () => { const n = d.seats().length; if (n > 1 && !await app.stage.confirm({ title: '大家一起收工？', text: '桌邊的 ' + n + ' 個人都會停下來，讀到現在的分鐘數會記好。只有自己要走的話，按「離開」。', ok: '收工' })) return; try { await d.end(); app.toast('收工了'); } catch (e) { app.stage.fail(e); } };

    v.draw(() => {
      const r = d.read(); v.phase = r ? d.d.s + r.k + r.paused : '';
      return h('div.study-desk', h('div.study-main', { key: 'main' }, r ? running(r) : [idle(), slip('開始讀', begin, 'book-open')]),
        h('div.study-side', { key: 'side' },
          section('這個禮拜', { key: 'week', more: { label: '讀書紀錄', onclick: () => records(app) } }, weekChart(app, (day) => records(app, day))),
          section('單字卡', { key: 'decks', more: s.list('deck').length > 0 && { label: '新的一疊', onclick: () => newDeck(app) } }, deckTiles(app)),
          section('互相出題', { key: 'quiz', more: s.list('quiz').length > 0 && { label: '出一份', onclick: () => newQuiz(app) } }, quizSlips(app))));
    });
  });

  // 從通知、卡片、搜尋點進來：直接打開那一個
  const x = item && s.get(item); if (!item || x?.kind === 'room') return;
  if (x?.kind === 'log') records(app); else if (x?.kind === 'deck') openDeck(app, x.id); else if (x?.kind === 'word') openDeck(app, x.parent, x.id);
  else if (x?.kind === 'quiz') openQuiz(app, x.id); else if (x?.kind === 'sheet') openQuiz(app, x.parent); else app.toast('那個東西已經不在了');
}
