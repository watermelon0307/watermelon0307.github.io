// 小遊戲：桌上放著五樣東西，拿起哪一樣就玩哪一個。東西都照自己最近玩的樣子畫。
//   openArcade(stage)                      桌面
//   openArcade(stage, { game:'guess' })    直接打開一個遊戲
//   openArcade(stage, { id })              看一份成績（聊天室和動態上的成績卡片）
// 猜番、年份接龍每天有一份大家都一樣的題目，好友的排行只比那一份。
import { h, btn, iconBtn, waiting, broken } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { TITLE, game, table, loadTable, note, dayText, showRun, openRun, openPast, toFriend, ranking } from './games/table.mjs';
import { cn } from './games/bits.mjs';

const THINGS = ['guess', 'bingo', 'taste', 'order', 'hundred'];
export async function openArcade(stage, { game: key, id } = {}) {
  if (id) return openRun(stage, id);
  if (TITLE[key]) return openGame(stage, key);
  const all = await Promise.all(THINGS.map(game)), [bingo, taste, hundred] = await Promise.all([import('./games/bingo.mjs'), import('./games/taste.mjs'), import('./games/hundred.mjs')]);
  return stage.push((v) => {
    let d = table.get(), err = null;
    const load = async () => { try { d = await loadTable(); err = null; } catch (e) { err = e; if (d) stage.fail(e); } if (v.alive) v.redraw(); };
    const today = (k, yes, no) => { const t = d.today[k]; return !t ? no : t.state === 'on' ? '玩到一半' : yes(t.score); };
    const status = {
      guess: () => today('guess', (n) => '今天 ' + n + ' 分', '今天的十卷還沒看'), order: () => today('order', (n) => '今天放對 ' + n + ' 張', '今天的十六張還沒排'),
      bingo: () => { const n = bingo.used(); return n ? '蓋過 ' + n + ' 張卡' : '八張卡，挑一張蓋'; }, taste: () => { const n = taste.half(); return n ? '送驗單填到第 ' + n + ' 題' : d.last.taste ? '上次驗出' + taste.kindOf(d.last.taste) : '還沒送驗'; },
      hundred: () => { const n = hundred.total(); return n ? '寫了 ' + n + ' 題' : '還沒動筆'; }
    };
    v.title('小遊戲');
    v.draw(() => (!d ? (err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting()) : h('div.gm-table', { key: 'table' }, all.map((m) => h('button.gm-thing', { key: m.key, class: 'x-' + m.key, 'aria-label': m.name + '，' + status[m.key](), onclick: stage.run(() => openGame(stage, m.key)) }, h('span.o', m.cover({ today: d.today[m.key], last: d.last[m.key] })), h('span.cap', h('b', m.name), h('small', status[m.key]())))))));
    load(); v.onShow(load); v.on(prefs.on('', () => v.redraw()));
  });
}

/** 打開一個遊戲的那一頁。again：不看上次的，直接再來一次 */
export async function openGame(stage, key, { again } = {}) {
  const m = await game(key); if (!table.get()) await loadTable().catch(() => {});
  if (key === 'taste') return openTaste(stage, m, again); if (key === 'bingo') return openBingo(stage, m); if (key === 'hundred') return openHundred(stage, m);
  return openDaily(stage, m);
}

/* ---------- 猜番、年份接龍：今天的一份，加上隨時練習 ---------- */
function openDaily(stage, m) {
  return stage.push((v) => {
    let d = table.get(), err = null; const rank = ranking(stage, v, m.key, m.unit);
    const load = async () => { try { d = await loadTable(); err = null; } catch (e) { err = e; } if (v.alive) { v.redraw(); foot(); } };
    const free = (data) => m.play(stage, { data, done: (run) => { note(run); showRun(stage, run, { replace: true, from: () => free(data) }); } });
    const daily = stage.run(async () => {
      const t = d.today[m.key]; if (t?.state === 'done') { const { rpc } = await import('../social/net.mjs'); await showRun(stage, await rpc('arcade_run', { p_id: t.id }), { from: () => {} }); return; }
      m.play(stage, { day: true, id: t?.id, done: (run) => { note(run); showRun(stage, run, { replace: true, from: () => {} }); } });
    });
    const foot = () => { if (!d) { v.foot(); return; } const t = d.today[m.key]; v.foot(btn(!t ? '開始' : t.state === 'on' ? '接著玩' : '看今天的成績', daily, { key: 'go', kind: 'main' })); };
    v.title(m.name, { sub: m.line }); v.right(iconBtn('history', '以前的成績', () => openPast(stage, m.key)));
    v.draw(() => {
      if (!d) return err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting();
      const t = d.today[m.key], best = d.best[m.key];
      return [h('div.gm-stock', { key: 'stock', class: 's-' + m.key }, m.key === 'guess' ? m.stock(d.last[m.key]?.id === t?.id && t?.p ? d.last[m.key] : { day: d.day, data: { p: t?.p } }) : m.cover({ last: d.last[m.key] })),
        h('div.gm-date', { key: 'date' }, h('h2', dayText(d.day)), h('p', t?.state === 'done' ? '今天 ' + t.score + ' ' + m.unit : m.daily + '，每個人都一樣')),
        rank.draw(),
        h('section.gm-free', { key: 'free' }, h('header', h('h2', '練習'), h('p', '題目隨機，不算排行')), m.levels ? m.setup({}, free, stage, { best: best?.lv || {}, going: d.going[m.key]?.lv }) : h('button.gm-one', { onclick: () => free({}) }, h('b', d.going[m.key] ? '接著上一局' : '隨機一局'), best && h('small', '玩過 ' + best.plays + ' 局，最好 ' + best.score + ' ' + m.unit)))];
    });
    load(); foot(); v.onShow(() => { d = table.get() || d; foot(); load(); rank.load(); });
  });
}

/* ---------- 成分鑑定：驗過就看上次的，沒驗過直接填 ---------- */
async function openTaste(stage, m, again) {
  const { half } = await import('./games/taste.mjs'), last = table.get()?.last?.taste, start = (o) => m.play(stage, { done: (run) => { note(run); showRun(stage, run, { replace: true, from: start }); }, ...o });
  return last && !again && !half() ? showRun(stage, last, { from: start }) : start();
}

/* ---------- 賓果：一抽屜的卡 ---------- */
async function openBingo(stage, m) {
  const { small, owns, marksOf, tally, compose, ownKey, blankTile } = await import('./games/bingo.mjs'), { BOARDS } = await import('./games/boards.mjs'), { uuid } = await import('../social/net.mjs');
  return stage.push((v) => {
    const open = (data, own) => m.play(stage, { data, own, share: (run) => { note(run); return toFriend(stage, m, run); }, done: (run) => { note(run); return showRun(stage, run); }, edit: own && (async () => { const r = await compose(stage, own); if (r && stage.top !== v) { stage.top.close(); open({ board: 'own', ...r }, own); } }) });
    const make = async () => { const id = uuid().slice(0, 8), r = await compose(stage, id); if (r) open({ board: 'own', ...r }, id); };
    const whole = (x) => x.own?.length === 24 && x.own.every((t) => t.trim()), own = (x) => (whole(x) ? open({ board: 'own', own: x.own, title: x.title }, x.id) : compose(stage, x.id).then((r) => { if (r) open({ board: 'own', ...r }, x.id); }));
    const drop = (x) => { const old = prefs.peek(ownKey(x.id)); prefs.set(ownKey(x.id), null); v.redraw(); stage.toast('丟掉了', { action: { label: '復原', run: () => { prefs.set(ownKey(x.id), old); v.redraw(); } } }); };
    v.title('賓果', { sub: m.line }); v.right(iconBtn('history', '以前的成績', () => openPast(stage, 'bingo')));
    v.draw(() => { const list = owns(); return h('div.gm-drawer', { key: 'drawer' }, Object.keys(BOARDS).map((k) => { const marks = marksOf(k); return h('button', { key: k, onclick: () => open({ board: k }) }, small({ board: k, marks }), h('small', tally(marks))); }),
      list.map((x) => { const full = whole(x); return h('div.own', { key: x.id }, h('button', { onclick: () => own(x), 'aria-label': (x.title || '自製的') + '，' + (full ? tally(x.marks) : '還沒寫完') }, small({ board: 'own', title: x.title, marks: x.marks }), h('small', full ? tally(x.marks) : '還差 ' + (24 - (x.own || []).filter((t) => t.trim()).length) + ' 格')), iconBtn('trash', '丟掉這張', () => drop(x))); }),
      blankTile(make)); });
    v.onShow(() => v.redraw()); v.on(prefs.on('bingo', () => v.redraw()));
  });
}

/* ---------- 百題問答：目錄 ---------- */
async function openHundred(stage, m) {
  const { contents, total } = await import('./games/hundred.mjs');
  return stage.push((v) => {
    const open = (ch) => m.play(stage, { data: { ch }, share: (run) => { note(run); return toFriend(stage, m, run); }, done: (run) => { note(run); return showRun(stage, run); } });
    const head = () => { const n = total(); v.title('百題問答', { sub: n ? (n >= 100 ? '一百題都寫完了' : '寫了' + cn(n) + '題') : m.line }); };
    v.right(iconBtn('history', '交出去的', () => openPast(stage, 'hundred'))); v.draw(() => contents({ pick: open })); head(); const again = () => { v.redraw(); head(); }; v.onShow(again); v.on(prefs.on('hundred:', again));
  });
}
