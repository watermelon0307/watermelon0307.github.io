// 自動化的主頁：上面一條打了洞的紙帶，下面是編了號的規則，一條一句話。號碼和紙帶上的線是同一個。
import { h, icon, btn, iconBtn, section, toggle, empty, segmented } from '../../social/kit.mjs';
import { rpc } from '../../social/net.mjs';
import * as time from '../../social/time.mjs';
import { Rules, MAX, DAY } from './rules.mjs';
import { short } from './words.mjs';
import { strip, fresh, mark } from './tape.mjs';
import { edit, samples, spell } from './edit.mjs';

const LABEL = { ok: '做了', skip: '這次沒做', fail: '沒做成', stop: '停下來了', try: '試跑' };
/** 一筆紀錄：記號、做了什麼、幾點。做出來的東西還在就點得開 */
export function runRow(app, k, rule) {
  const to = k.data.app && k.state !== 'fail' ? () => app.open(k.data.app, k.data.item) : null;
  return h((to ? 'button' : 'div') + '.flow-run', { key: k.id, onclick: to, 'aria-label': LABEL[k.state] + '，' + k.title + '，' + time.at(k.made) }, mark(k.state), h('span.x', h('b', { 'data-no-hans': '' }, k.title), h('small', time.clock(k.made) + (k.state === 'try' ? '，試跑' : '') + (rule ? '，第 ' + rule + ' 條' : ''))), to && icon('chevron-right', 'chev'));
}

export function home(app, item) {
  const rules = new Rules(app), s = app.store;
  // 沒有排程的時候靠這裡補：打開就把到時間的做掉
  rpc('flow_due', { p_room: app.room.id }).then((r) => { if (r?.n) s.sync(); }, () => {});
  if (s.list('rule').some((x) => x.data.do?.t === 'note')) rules.need('notes').catch(() => {});

  app.page((v) => {
    let last = '', clear = 0; v.el.classList.add('flow-home'); v.title('自動化', { sub: app.room.title });
    v.on(rules.on(() => v.redraw())); const fit = () => v.redraw(); addEventListener('resize', fit); v.on(() => removeEventListener('resize', fit));
    // 每分鐘的零秒紙帶往前走一點；看不到的時候不動
    let t = 0; const beat = () => { clearTimeout(t); if (document.hidden) return; t = setTimeout(() => { v.redraw(); beat(); }, 60050 - s.now() % 6e4); }; beat(); v.onShow(beat); v.onHide(() => clearTimeout(t)); v.on(() => { clearTimeout(t); clearTimeout(clear); });
    const add = (from) => { if (s.list('rule').length >= MAX) return app.toast('最多 ' + MAX + ' 條，先刪掉用不到的'); edit(app, rules, null, from); };
    const all = async () => { const off = !app.config.off; await app.setConfig({ off: off || null }); v.redraw(); app.toast(off ? '全部停下來了' : '繼續跑', off ? { action: { label: '復原', run: async () => { await app.setConfig({ off: null }); v.redraw(); } } } : undefined); };
    v.right(app.lead && iconBtn('plus', '寫一條規則', () => add()), app.more(() => [{ icon: 'history', label: '接下來和做過的', run: () => ledger(app, rules) }, app.lead && s.list('rule').length > 0 && { icon: app.config.off ? 'play' : 'pause', label: app.config.off ? '繼續跑' : '全部先停', sub: app.config.off ? '' : '規則都留著，只是不動', run: () => all().catch((e) => app.stage.fail(e)) }]));

    v.draw(() => {
      const [w, left] = wide(v), list = rules.all(), runs = rules.runs(), now = s.now(), words = rules.words(), hot = fresh(runs, now), show = app.config.off ? list.map((r) => (r.src === 'bot' ? r : { ...r, live: false, over: false })) : list;
      if (hot && hot !== last) { last = hot; clearTimeout(clear); clear = setTimeout(() => v.alive && v.redraw(), 1200); }
      const next = list.filter((r) => r.next && !app.config.off).sort((a, b) => a.next - b.next)[0];
      return [
        strip(w, left, show, { now, runs, words, plucked: hot, times: (r, a, b) => rules.times(r, a, b) }, () => ledger(app, rules), next ? '下一次是' + time.at(next.next) + '。看接下來和做過的' : '看接下來和做過的'),
        app.config.off && h('div.flow-stop', { key: 'off' }, h('p', '全部先停著，到時間也不會動。'), app.lead && btn('繼續跑', app.run(all), { small: true })),
        !list.length ? h('div.flow-none', { key: 'none' }, h('h2', '紙帶還是空的'), h('p', app.lead ? '寫一條規則，到時候就會自己動：提醒大家、開投票、記進筆記。挑一句改也可以。' : '管理的人還沒有寫規則。'), app.lead && samples(app, (x) => add(x)))
          : h('ol.flow-list', { key: 'list' }, list.map((r, i) => line(r, i + 1, words, now))),
        list.length > 0 && runs.length > 0 && section('剛剛做過的', { key: 'runs', more: { label: '全部', onclick: () => ledger(app, rules) } }, h('div.flow-runs', runs.slice(0, 4).map((k) => runRow(app, k, list.findIndex((r) => r.id === k.parent) + 1)))),
        list.length > 0 && !app.lead && h('p.so-note', { key: 'who' }, '規則由管理的人寫，你可以看它們什麼時候會動。')
      ];
    });
    const line = (r, n, words, now) => {
      const [a, b] = short(r, words), off = !r.live || (app.config.off && r.src !== 'bot'), when = app.config.off && r.src !== 'bot' ? '先停著' : !r.live ? (r.why ? '停下來了：' + r.why : '停著') : r.over ? '做完了' : r.next ? '下一次 ' + time.at(r.next) : '等著';
      return h('li', { key: r.id, class: [off && 'off', r.why && 'bad'] },
        h('button.go', { onclick: () => edit(app, rules, r) }, h('i', String(n)), h('span.x', h('b', { 'data-no-hans': '' }, a), h('span.so-clip2', { 'data-no-hans': '' }, spell(b)), h('small', when + (r.src === 'bot' ? '，群組機器人' : '')))),
        app.lead && toggle(r.live, app.run(async (on) => { await rules.pause(r, !on); }), (r.live ? '停住' : '繼續') + '第 ' + n + ' 條'));
    };
  });

  const x = item && s.get(item), at = x?.kind === 'run' ? x.parent : item, r = at && rules.get(at);
  if (r) edit(app, rules, r); else if (item) app.toast('那條規則已經不在了');
}

/** 紙帶從螢幕這邊拉到那邊，內容欄在中間：[整個寬度, 內容欄從哪裡開始] */
export const wide = (v) => { const w = v.el.clientWidth || 390; return [w, Math.max(0, (w - (v.inner.clientWidth || w)) / 2)]; };
/** 接下來和做過的：同一條紙帶攤成一天一天 */
export function ledger(app, rules) {
  let side = 'next', only = null;
  app.page((v) => {
    v.el.classList.add('flow-book'); v.title('紀錄', { sub: app.room.title }); v.on(rules.on(() => v.redraw()));
    const day = (t) => time.dayKey(t), group = (l, at) => l.reduce((m, x) => { const k = day(at(x)); if (!m.has(k)) m.set(k, []); m.get(k).push(x); return m; }, new Map());
    v.draw(() => {
      const list = rules.all(), no = new Map(list.map((r, i) => [r.id, i + 1])), now = app.store.now(), words = rules.words(), runs = rules.runs(only), rule = only && rules.get(only);
      // 每天都有的只寫一次，不然整頁都是同一句
      const often = (r) => r.on.t === 'time' && (r.on.every === 'day' || r.on.days?.length === 7), daily = app.config.off ? [] : list.filter((r) => r.next && often(r)).sort((a, b) => time.clock(a.next).localeCompare(time.clock(b.next)));
      const next = (r, t) => h('button.flow-run', { key: r.id + t, onclick: () => edit(app, rules, r) }, h('i.at', time.clock(t)), h('span.x', h('b', { 'data-no-hans': '' }, spell(short(r, words)[1])), h('small', '第 ' + no.get(r.id) + ' 條')), icon('chevron-right', 'chev'));
      const plan = side === 'next' && !app.config.off ? list.filter((r) => !often(r)).flatMap((r) => rules.times(r, now, now + 14 * DAY).map((t) => ({ t, r }))).sort((a, b) => a.t - b.t).slice(0, 200) : [];
      const waits = list.filter((r) => r.live && r.on.t !== 'time' && r.on.t !== 'date');
      return [
        h('div.flow-side', { key: 'side' }, segmented([['next', '接下來'], ['done', '做過的']], side, (x) => { side = x; v.redraw(); }, { label: '看哪一邊' })),
        side === 'next' ? [
          app.config.off ? h('div.flow-stop', { key: 'off' }, h('p', '全部先停著，到時間也不會動。')) : null,
          daily.length > 0 && h('section.flow-day.every', { key: 'daily' }, h('h2', '每天'), h('div', daily.map((r) => next(r, r.next)))),
          [...group(plan, (x) => x.t)].map(([k, l]) => h('section.flow-day', { key: k }, h('h2', h('b', String(new Date(l[0].t).getDate())), h('span', time.dayGap(l[0].t) < 3 ? time.day(l[0].t) : time.weekday(l[0].t))), h('div', l.map((x) => next(x.r, x.t))))),
          waits.length > 0 && !app.config.off && section('隨時會動', { key: 'waits' }, h('div.flow-runs', waits.map((r) => h('button.flow-run', { key: r.id, onclick: () => edit(app, rules, r) }, h('i.at', String(no.get(r.id))), h('span.x', h('b', { 'data-no-hans': '' }, short(r, words)[0]), h('small', { 'data-no-hans': '' }, spell(short(r, words)[1]))), icon('chevron-right', 'chev'))))),
          !plan.length && !daily.length && !waits.length && !app.config.off && empty({ title: '接下來兩個禮拜沒有事', text: '規則到時間才會動。', action: app.lead && { label: '寫一條規則', onclick: () => edit(app, rules) } })
        ] : [
          rule && h('div.flow-only', { key: 'only' }, h('span.so-clip', '只看第 ' + no.get(only) + ' 條'), btn('看全部', () => { only = null; v.redraw(); }, { kind: 'text' })),
          runs.length ? [...group(runs.slice(0, 300), (x) => x.made)].map(([k, l]) => h('section.flow-day', { key: k }, h('h2', h('b', String(new Date(l[0].made).getDate())), h('span', time.dayGap(l[0].made) > -3 ? time.day(l[0].made) : time.weekday(l[0].made))), h('div', l.map((x) => runRow(app, x, no.get(x.parent) || 0))))) : empty({ title: '還沒有做過什麼', text: '每次動的時候都會記在這裡，連沒做成的原因也會寫。' }),
          runs.length > 0 && h('p.so-note', { key: 'keep' }, '留最近 300 筆。')
        ]
      ];
    });
  });
}
