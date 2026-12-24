// 每個遊戲共用的事：載入、玩完的那一頁、對照、傳出去、存成圖片、好友的排行、以前的成績。
// 一個人玩（os/den/arcade.mjs）和聊天室一起玩（os/mini/arcade.mjs）都用這一份。
import { h, btn, iconBtn, textBtn, avatar, segmented, switchRow, empty, waiting, broken, name, nameOf, time, css } from '../../social/kit.mjs';
import { rpc, cache, me, pid } from '../../social/net.mjs';
import { save } from '../../social/media.mjs';
import { snap } from '../../social/snap.mjs';
import { shareCard } from '../../social/share.mjs';
import { go } from '../../social/go.mjs';

export const TITLE = { guess: '猜番', order: '年份接龍', bingo: '賓果', taste: '成分鑑定', hundred: '百題問答' };
const LOAD = { guess: () => import('./guess.mjs'), order: () => import('./order.mjs'), bingo: () => import('./bingo.mjs'), taste: () => import('./taste.mjs'), hundred: () => import('./hundred.mjs') };
/** 一個遊戲：{ key, name, line, setup, play, result, mini, cover, compare, … } */
export async function game(key) { const [m] = await Promise.all([(LOAD[key] || LOAD.guess)(), css(import.meta.url, '../games.css')]); return m.default; }

/** 桌面的資料：今天玩了沒、玩到一半的、最好的成績、最近一次的樣子 */
export const table = cache('arcade', 200000);
export const loadTable = async () => table.set(await rpc('arcade'));
/** 玩完一局：桌面的快取先改好，回到上一頁就看得到 */
export function note(run) {
  const t = table.get(); if (!t) return; t.last ||= {}; t.today ||= {}; t.going ||= {}; t.best ||= {}; t.last[run.game] = run;
  if (run.day === t.day && run.day) t.today[run.game] = { id: run.id, state: 'done', score: run.score, p: run.data?.p }; else if (t.going[run.game]?.id === run.id) delete t.going[run.game];
  const b = t.best[run.game] ||= { score: 0, plays: 0, lv: {} }; b.score = Math.max(b.score, run.score); b.lv[run.lv] = Math.max(b.lv[run.lv] || 0, run.score); table.set(t);
}
/** '2026-07-04' → 七月四日那樣念 */
export const dayText = (d) => { const [, m, n] = String(d || '').split('-').map(Number); return m ? m + ' 月 ' + n + ' 日' : ''; };

/* ---------- 傳出去 ---------- */
/** 存成圖片用的底：每個遊戲一種襯底，下面一行寫名字和日期 */
async function pictures(stage, m, run) {
  const who = nameOf(run.person || me() || {}), out = h('div.gm-out', { 'aria-hidden': 'true' }), list = []; out.inert = true; stage.root.append(out);
  try {
    // 今天的題目別人可能還沒玩：圖上只有顏色，沒有片名
    const secret = !!run.day && run.day === (table.get()?.day || run.day), sheets = m.print ? await m.print(run, out, who) : [m.result(run, { hide: secret, print: true })];
    for (const n of sheets) { const mat = h('div.gm-mat', { class: 'g-' + run.game }, n, h('p.sign', h('bdi', { 'data-no-hans': '' }, who), h('span', time.date(run.done || run.at)), h('i', '餘溫'))); out.append(mat); list.push(await snap(mat, { scale: 3 })); mat.remove(); }
    return list;
  } finally { out.remove(); }
}
/** 好幾張一起存：手機一次全部交給系統的面板 */
async function saveAll(blobs, title) {
  const files = blobs.map((b, i) => new File([b], title + (blobs.length > 1 ? ' ' + (i + 1) : '') + '.png', { type: 'image/png' }));
  if (files.length > 1 && matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files })) { try { await navigator.share({ files }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  for (const f of files) await save(f, f.name, 'image/png');
}
export async function asPicture(stage, m, run) {
  let blobs = null, urls = [], bad = null;
  const s = stage.sheet({ title: '存成圖片', onClose: () => setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 60000), body: () => (bad ? empty({ small: true, icon: 'image', title: '這張圖沒做出來', text: bad, action: { label: '再試一次', onclick: () => { bad = null; s.redraw(); make(); } } }) : !blobs ? waiting('製作中…') : h('div.gm-shots', { class: urls.length > 1 && 'many' }, urls.map((u, i) => h('img', { key: u, src: u, alt: m.name + '的圖片' + (urls.length > 1 ? '，第 ' + (i + 1) + ' 頁' : '，長按也可以存') }))))  });
  const foot = () => s.foot(btn(urls.length > 1 ? '全部存下來（' + urls.length + ' 頁）' : '存圖片', stage.run(() => saveAll(blobs, m.name)), { kind: 'main', block: true, icon: 'download', disabled: !blobs }));
  const make = async () => { try { blobs = await pictures(stage, m, run); if (!s.open) return; urls = blobs.map((b) => URL.createObjectURL(b)); } catch (e) { bad = e.message || '等一下再試試。'; } s.redraw(); foot(); };
  foot(); make(); await s.done;
}
export const toFriend = (stage, m, run) => shareCard(stage, { t: 'score', id: run.id }, '', { title: '傳給朋友' });
export const toMoment = (stage, m, run) => go(stage, 'compose', { type: 'score', card: { t: 'score', id: run.id, title: run.title } });

/* ---------- 一份成績 ---------- */
/** 我自己有沒有可以拿來對照的：同一天的題目、同一張卡、我最近的標示、同一章 */
async function counterpart(run) {
  const m = run.game, asRun = (data, x = {}) => ({ id: 'mine', game: m, state: 'done', data, score: 0, sub: '', ...x });
  if (m === 'bingo') { if (run.data.board === 'own') return null; const { marksOf } = await import('./bingo.mjs'), { blank, linesOf } = await import('./boards.mjs'), marks = marksOf(run.data.board); return marks === blank() ? null : asRun({ ...run.data, marks }, { score: linesOf(marks).length }); }
  if (m === 'hundred') { const { answersOf } = await import('./hundred.mjs'), { a } = answersOf(run.data.ch); return Object.keys(a).length ? asRun({ ...run.data, a }) : null; }
  const t = await loadTable(); if (m === 'taste') return t.last.taste || null;
  const d = run.day && run.day === t.day ? t.today[m] : null; return d?.state === 'done' ? rpc('arcade_run', { p_id: d.id }) : null;
}
const MEET = { guess: '我也來猜今天的', order: '我也來排今天的', bingo: '我也蓋一張', taste: '我也驗一份', hundred: '我也來寫這一章' };

/** 玩完、從清單點開、從別人的卡片點開，都是這一頁。run：arcade_run / arcade_step 給的 */
export async function showRun(stage, run, { from, ...how } = {}) {
  const m = await game(run.game), own = run.mine !== false; let peer = null, both = false;
  return stage.push((v) => {
    v.el.classList.toggle('gm-mid', run.game === 'bingo'); v.title(own ? m.name : [name(nameOf(run.person)), '的', m.name], { sub: run.day ? dayText(run.day) : time.date(run.done || run.at) });
    const drop = async () => { await rpc('arcade_drop', { p_id: run.id }); const t = table.get(); if (t?.last?.[run.game]?.id === run.id) { delete t.last[run.game]; table.set(t); } v.close(); stage.toast(run.day ? '傳出去的收回來了，今天的紀錄還在' : '刪掉了'); };
    const more = (e) => stage.menu(e.currentTarget, [{ icon: 'image', label: '存成圖片', run: () => asPicture(stage, m, run).catch((x) => stage.fail(x)) }, own && { icon: 'camera', label: '發動態', run: () => toMoment(stage, m, run) }, own && { icon: 'history', label: '以前的成績', run: () => openPast(stage, run.game) }, own && '-', own && { icon: 'trash', label: run.day ? '收回傳出去的' : '刪掉這一份', bad: true, run: () => drop().catch((x) => stage.fail(x)) }]);
    v.right(iconBtn('more', '更多', more));
    /** 換一局：這一頁換掉，不會越疊越多 */
    const again = () => { v.close(); from ? from() : import('../arcade.mjs').then((a) => a.openGame(stage, run.game, { again: true })); };
    const join = () => {
      const o = { with: run, done: async (mine_, w) => { note(mine_); peer = mine_; both = true; w.close(); if (v.alive) { v.redraw(); foot(); } } };
      if (run.game === 'bingo' || run.game === 'hundred') m.play(stage, { ...o, data: run.game === 'bingo' ? { board: run.data.board, own: run.data.own, title: run.data.title } : { ch: run.data.ch } });
      else if (run.game === 'taste') m.play(stage, o); else if (run.day && run.day === table.get()?.day) m.play(stage, { ...o, day: true, done: async (r, w) => { note(r); w.close(); await read(); both = true; if (v.alive) { v.redraw(); foot(); } } }); else import('../arcade.mjs').then((a) => a.openGame(stage, run.game));
    };
    const read = async () => { if (run.hush) run = await rpc('arcade_run', { p_id: run.id }); peer = await counterpart(run); };
    const foot = () => { if (own) v.foot(btn('傳給朋友', stage.run(() => toFriend(stage, m, run)), { key: 'send', kind: 'main', icon: 'send' }), m.again(run) && btn(m.again(run), again, { key: 'again', class: 'fit' }));
      else if (peer) v.foot(btn(both ? '只看對方的' : '和我的對照', () => { both = !both; v.redraw(); v.body.scrollTop = 0; foot(); }, { key: 'both', kind: 'main' })); else v.foot(btn(run.day && run.day !== table.get()?.day ? '我也來玩' : !run.day && /guess|order/.test(run.game) ? '我也來玩' : MEET[run.game], join, { key: 'join', kind: 'main' })); };
    v.draw(() => h('div.gm-shown', { key: both ? 'both' : 'one' }, both ? m.compare([{ person: { ...me(), id: pid() }, run: peer }, { person: run.person, run }], { me: pid() }) : [m.result(run), run.hush && h('p.gm-hush', '等你玩完今天的，就看得到答案')]));
    foot(); if (!own) read().then(() => { if (v.alive) { v.redraw(); foot(); } }, () => {});
  }, null, how);
}
/** 從卡片、清單的編號打開 */
export async function openRun(stage, id) {
  const gate = stage.push((v) => { v.title('小遊戲'); v.draw(() => waiting()); });
  const read = async () => { try { const [run] = await Promise.all([rpc('arcade_run', { p_id: id }), table.get() ? null : loadTable().catch(() => null)]); if (!gate.alive) return; await showRun(stage, run, { instant: true }); const i = stage.views.indexOf(gate); if (i >= 0) { stage.views.splice(i, 1); gate.dead = true; gate.el.remove(); } } catch (e) { if (gate.alive) gate.draw(() => (e?.code === 'LINK_NOT_FOUND' ? empty({ icon: 'gamepad', title: '這份成績已經收起來了', text: '傳的人把它刪掉了，或是你們現在看不到彼此。', action: { label: '去玩小遊戲', onclick: () => { gate.close(); go(stage, 'arcade'); } } }) : broken(e, () => { gate.draw(() => waiting()); read(); }))); } };
  await css(import.meta.url, '../games.css'); await read(); return gate;
}

/* ---------- 以前的成績 ---------- */
export async function openPast(stage, key) {
  const m = await game(key); let runs = null, more = false, err = null;
  return stage.push((v) => {
    v.title('以前的成績', { sub: m.name });
    const read = async (next) => { try { const r = await rpc('arcade_past', { p_game: key, p_before: next && runs?.length ? runs.at(-1).at : null }); if (!v.alive) return; runs = next ? [...runs, ...r.runs] : r.runs; more = r.more; err = null; } catch (e) { err = e; if (runs) stage.fail(e); } v.redraw(); };
    v.draw(() => { if (!runs) return err ? broken(err, () => { err = null; v.redraw(); read(); }) : waiting(); if (!runs.length) return empty({ title: '還沒有成績', text: '玩完一局，這裡就會留下來。' });
      return [h('ol.gm-past', { class: 'p-' + key }, runs.map((r) => h('li', { key: r.id }, h('button', { onclick: () => showRun(stage, r) }, m.mini(r), h('span', h('b', r.title), h('small', r.sub), h('time', time.day(r.done || r.at))))))), more && h('p.gm-give', { key: 'more' }, textBtn('看更早的', stage.run(() => read(true))))]; });
    read(); v.onShow(() => runs && read());
  });
}

/* ---------- 好友的排行：只比今天的題目，大家一樣 ---------- */
const boards = cache('arcade.board', 200000);
export function ranking(stage, v, key, unit) {
  let all = boards.get() || {}, d = all[key], span = 'today', err = null;
  const load = async () => { try { d = await rpc('arcade_board', { p_game: key }); all = boards.get() || {}; all[key] = d; boards.set(all); err = null; } catch (e) { err = e; } if (v.alive) v.redraw(); };
  const set = async (on) => { d = { ...d, on }; v.redraw(); try { await rpc('arcade_set', { p_board: on }); } catch (e) { stage.fail(e); } load(); };
  const people = () => (d?.people || []).filter((p) => (span === 'today' ? p.today != null : p.week > 0)).sort((a, b) => (span === 'today' ? b.today - a.today : b.week - a.week));
  const list = (max) => { const all_ = people(), top = max ? all_.slice(0, max) : all_; return h('ol.gm-rank', { key: 'rank' }, top.map((p, i) => h('li', { key: p.id, class: p.me && 'me' }, h('i', String(all_.findIndex((x) => (span === 'today' ? x.today === p.today : x.week === p.week)) + 1)), avatar(p, 34, { plain: true }), h('b', p.me ? '我' : name(nameOf(p))), h('span', String(span === 'today' ? p.today : p.week), h('small', unit))))); };
  const open = () => stage.sheet({ title: '好友的排行', body: (l) => { const redraw = () => l.redraw(); return [segmented([['today', '今天'], ['week', '最近七天']], span, (x) => { span = x; redraw(); v.redraw(); }), people().length ? list() : h('p.so-note', { style: { padding: '26px 0' } }, span === 'today' ? '今天還沒有人玩。' : '最近七天還沒有人玩。'), h('div.so-list.flat', { style: { marginTop: '10px' } }, switchRow({ title: '讓好友看到我的成績', sub: '關掉之後，好友的排行上不會有你', on: d?.on !== false, onchange: (on) => set(on).then(redraw) }))]; } });
  load(); return { load, draw: () => { if (!d && !err) return null; const n = people().length; return h('section.gm-friends', { key: 'friends' }, h('header', h('h2', '好友'), textBtn('排行', open)), err && !d ? h('p.so-note', '排行讀不到，等一下再看') : n ? list(4) : h('p.so-note', '今天還沒有好友玩過')); } };
}
