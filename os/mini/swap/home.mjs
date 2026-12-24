// 首頁就是那個傳遞袋：正面印好的表格一行一輪，拆過的劃掉，下一輪寫在下一行。還有東西沒看的話，卡片會從袋口露出來。
import { h, icon, btn, iconBtn, field, input, chips, stepper, toggle, row, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { THEMES, called, dayEnd, frozen, kindOf, look, say, short, theme, todo, zh } from './deal.mjs';
import { button, string, strike } from './bag.mjs';
import { openRound } from './round.mjs';

const DAY = 864e5;
/** 群組的期限到了，伺服器不會有「變更」通知；兩邊都交了、對方那份卻還封著（剛好斷線）也一樣：自己去拿回來 */
export function watchDue(app) {
  const s = app.store, asked = new Map(); let t = 0;
  const arm = () => {
    clearTimeout(t); const now = s.now(), ripe = []; let next = Infinity;
    for (const r of s.list('round')) { const picks = s.list('pick', { parent: r.id }), pair = r.data.mode === 'pair'; if (pair) { if (picks.length > 1 && picks.some((p) => p.author === app.me && !p.fresh)) for (const p of picks) if (p.sealed && now - (asked.get(p.id) || 0) > 2e4) { asked.set(p.id, now); ripe.push(p.id); } continue; }
      const u = r.state === 'drawn' ? Date.parse(r.data.until || '') : NaN; if (!u) continue; if (u > now) next = Math.min(next, u); else for (const p of picks) if (p.sealed && now - (asked.get(p.id) || 0) > 2e4) { asked.set(p.id, now); ripe.push(p.id); } }
    if (ripe.length) s.refresh(ripe.slice(0, 60)).catch(() => {}); if (next - now < DAY) t = setTimeout(arm, next - now + 900);
  };
  app.on(s.on(arm)); app.on(() => clearTimeout(t)); arm();
}
export const opened = (id) => !!prefs.peek('swap:open:' + id);

/** 表格裡那一行的小字：現在輪到誰 */
export function status(app, l) {
  const other = l.pair && l.rest[0] ? called(app, l.rest[0].author) : app.room.direct ? app.room.title : '';
  if (l.step === 'join') return l.inn ? `報名了 ${l.here.length} 個人` : `報名了 ${l.here.length} 個人，你還沒`;
  if (l.step === 'write') return l.pair && l.rest.length ? say`${other}放好了，等你` : '等你寫';
  if (l.step === 'wait') return l.pair ? say`你放好了，等${other}` : `你放好了，還差 ${l.lack.length} 個人`;
  if (l.step === 'out') return '你這次沒有參加';
  if (!opened(l.r.id)) return l.step === 'late' ? '時間到了，先到的已經能拆' : '都到了，可以拆了';
  if (l.step === 'late') return '你那份還可以補';
  const n = todo(app).filter((x) => x.r.id === l.r.id).length; return n ? `還有 ${n} 樣沒動` : l.toMe.length ? '收到的都看過了' : '拆開了';
}

export function home(app) {
  const { store: s } = app; let all = false;
  return app.page((v) => {
    const add = () => editRound(app); v.on(prefs.on('swap:', () => v.redraw()));
    v.title(app.meta.name, { sub: app.room.title }).right(!frozen(app) && iconBtn('plus', '再換一次', add), app.more());
    v.draw(() => {
      const list = s.list('round', { sort: (a, b) => a.made - b.made }), looks = list.map((r) => look(app, r)), left = todo(app), top = left[0], wound = !left.length && looks.some((l) => l.step === 'wait' || (l.open && !opened(l.r.id)));
      const hide = all || looks.length <= 8 ? 0 : looks.length - 7, from = top && called(app, top.p.author);
      return h('div.swap-home', { key: 'home' }, frozen(app) && h('p.swap-note', '你們現在不是好友，換過的清單都還在，只是不能再換新的。'),
        h('div.swap-big', { key: 'big', class: top && 'up' },
          h('i.back'), top ? h('button.peek', { key: 'peek', onclick: () => openRound(app, top.r.id) }, h('small', { 'data-no-hans': '' }, say`${from}給你的，還有 ${left.filter((x) => x.p.id === top.p.id).length} 樣沒動`), h('b', { 'data-no-hans': '' }, icon(kindOf(top.it.k)[2]), top.it.t)) : null,
          h('div.fp', button()),
          h('div.ft', button(), h('header', h('b', '交換片單'), h('span', '寫下一行之前，先把上一行劃掉。')),
            h('div.tb', { key: 'tb' }, h('div.th', h('span', '次'), h('span', '題目'), h('span', '日期')),
              hide ? h('button.ln.old', { key: 'old', onclick: () => { all = true; v.redraw(); } }, h('span.no', '…'), h('span.tx', `前面還有 ${hide} 次`)) : null,
              looks.slice(hide).map((l, i) => { const k = i + hide, done = l.open && opened(l.r.id), hot = l.open ? !done : l.step === 'write' || (l.step === 'join' && !l.inn); return h('button.ln', { key: l.r.id, class: [done && 'x', hot && 'hot'], onclick: () => openRound(app, l.r.id) }, h('span.no', String(k + 1)), h('span.tx', h('b', { 'data-no-hans': '' }, theme(app, l.r), done && strike(k)), h('small', status(app, l))), h('time', short(l.r.made))); }),
              !frozen(app) && h('button.ln.new', { key: 'new', onclick: add }, h('span.no', String(looks.length + 1)), h('span.tx', looks.length ? '再換一次' : '寫第一行'), icon('pencil')),
              Array.from({ length: Math.max(0, 4 - looks.length) }, (_, i) => h('div.ln.no', { key: 'e' + i, 'aria-hidden': 'true' }, h('span.no', String(looks.length + 2 + i)))))),
          string(wound)),
        !looks.length && h('p.swap-lead', { key: 'lead' }, app.room.direct ? '各寫一份給對方，寫完放進袋子。兩份都到了，才能一起拆。' : '先報名，再抽籤決定誰寫給誰。大家都放好了，才一起拆。'));
    });
  });
}

/** 開一輪、改這一輪 */
export function editRound(app, r = null, seed = {}) {
  const { stage, store: s } = app, pair = app.room.direct, fixed = r && r.state !== '', d = { title: r?.title || '', n: r?.data.n || seed.n || 5, mode: r?.data.mode || seed.mode || 'draw', due: r?.due || null }; let busy = false, late = false;
  const next = `第${zh(s.list('round').length + 1)}次交換`;
  const save = stage.run(async () => {
    if (busy || (late && d.due)) return; busy = true;
    try {
      const patch = { title: d.title.replace(/\s+/g, ' ').trim(), due: d.due, data: { n: d.n, ...(pair || fixed ? {} : { mode: d.mode }) } };
      if (r) { await s.save(r.id, patch); sh.close(); return; }
      const p = s.add('round', patch); await p; sh.close(); openRound(app, p.id);
    } finally { busy = false; }
  });
  const sh = stage.sheet({ title: r ? '改這一輪' : s.list('round').length ? '再換一次' : '第一次交換', full: false, body: () => h('div.swap-form',
    field('這次的題目', input({ id: 'swap-title', key: 't', value: d.title, max: 24, raw: true, placeholder: r ? '' : next, oninput: (x) => { d.title = x; sh.redraw(); } }), { key: 'f1' }),
    !d.title && !r && chips(THEMES.map((x) => [x, x]), '', (x) => { d.title = x; sh.redraw.now(); }, { line: true, label: '題目的點子' }),
    row({ key: 'n', class: 'flat', title: '每份最多幾樣', end: stepper(d.n, (n) => { d.n = n; sh.redraw.now(); }, { min: 1, max: 10, label: '每份最多幾樣' }) }),
    !pair && !fixed && h('div.swap-how', { key: 'how', role: 'radiogroup', 'aria-label': '怎麼換' }, [['draw', '抽籤', '一個人只寫給一個人。誰寫給誰要拆開才知道。'], ['all', '寫給大家', '每個人各出一份，拆開之後大家都看得到。']].map(([k, a, b]) => h('button', { key: k, role: 'radio', 'aria-checked': d.mode === k, onclick: () => { d.mode = k; sh.redraw.now(); } }, h('b', a), h('small', b)))),
    row({ key: 'due', class: 'flat', title: '要不要期限', sub: pair ? '只是提醒。沒到齊之前，袋子不會自己打開。' : '時間到就一起拆，還沒交的可以之後補。', end: toggle(!!d.due, (on) => { late = false; d.due = on ? dayEnd(s.now() + 7 * DAY) : null; sh.redraw.now(); }, '要不要期限') }),
    d.due && field('哪一天以前', input({ id: 'swap-due', key: 'd', type: 'date', value: time.toInput(d.due, 'date'), onchange: (x) => { const t = time.fromInput(x); late = !!t && dayEnd(t) <= s.now(); if (t && !late) d.due = dayEnd(t); sh.redraw.now(); } }), { key: 'f2', error: late ? '這天已經過了。' : '' })),
  foot: (l) => [btn('取消', () => l.close()), btn(r ? '改好了' : '開始', save, { kind: 'main' })] });
}
