// AI 主持人：五種玩法的名字、開一局、遊戲頁共用的小零件。規則與謎底都在伺服器（supabase/migrations/20270416）。
import { btn, chips, css, field, h, input, row, segmented, time } from '../social/kit.mjs';
import { rpc, uuid } from '../social/net.mjs';
import { askConsent, menu, runAction } from '../social/actions.mjs';
css(import.meta.url, './host-game.css');

/** 名字、圖示、色、怎麼玩（12 字內）、免費版誰主持、AI 版做什麼 */
export const GAMES = {
  soup: { name: '海龜湯', icon: 'scroll', tone: 't0', sub: '問出背後真相', free: '真人主持', ai: 'AI 主持', cap: 'AI 最多回答 40 次' },
  word: { name: '猜詞', icon: 'search', tone: 't2', sub: '用提問猜出答案', free: '真人主持', ai: 'AI 主持', cap: 'AI 最多回答 30 次' },
  lies: { name: '真假話', icon: 'list-checks', tone: 't3', sub: '三句裡找出假的', free: '內建題庫', ai: 'AI 出題', cap: '一局 3 至 5 題', want: '例如：動物、宇宙' },
  spy: { name: '誰是臥底', icon: 'users', tone: 't4', sub: '三人以上一起玩', free: '內建題庫', ai: 'AI 出題', cap: '一局一組詞', want: '例如：食物、日用品', only: 'group' },
  talk: { name: '話題討論', icon: 'message-circle', tone: 't1', sub: '六個問題輪流聊', free: '內建題庫', ai: 'AI 主持', cap: 'AI 最多追問 12 次', want: '例如：旅行、小時候' }
};
export const LEVEL = [[1, '輕鬆'], [2, '普通'], [3, '燒腦']];
export const ANSWER = { yes: '是', no: '不是', part: '部分是', skip: '無關', hit: '猜中了' };
export const act = (app, id, what, v = {}, tid = null) => rpc('host_do', { p_game: id, p_do: what, p_id: tid, p_v: v }).then(() => app.store.sync());
export const say = (app, id, what, text) => act(app, id, what, { text }, uuid());

/** 開一局。回傳那一局的編號或 null */
export async function start(app, t) {
  const G = GAMES[t], few = G.only && app.room.people.length < 3; let ai = false, lv = 2, want = '', cost; const s = app.stage;
  const l = s.sheet({ title: G.name, body: () => [
    segmented([[false, G.free], [true, G.ai]], ai, (v) => { ai = v; l.redraw(); foot(); }, { label: '主持方式', key: 'by' }),
    ai ? [h('div.hg-set', { key: 'lv' }, h('small', '難度'), chips(LEVEL, lv, (v) => { lv = v; l.redraw(); }, { label: '難度' })), G.want && field('主題（選填）', input({ value: want, max: 40, placeholder: G.want, oninput: (v) => { want = v; } }), { key: 'want' }),
      h('p.so-note', { key: 'cap' }, G.cap + '，24 小時內有效。')]
      : h('p.so-note', { key: 'free' }, G.free === '真人主持' ? '由你主持，謎底只有你看得到。' : '題目皆為原創。')
  ] });
  const foot = () => l.foot(btn(few ? '至少需要 3 人' : !ai ? '開局' : cost === undefined ? '開局' : cost == null ? '尚未開通' : '開局・' + cost.toLocaleString('en-US') + ' 虹幣', go, { kind: 'main', block: true, disabled: few || (ai && cost === null) }));
  const go = s.run(async () => {
    if (!ai) { const id = uuid(); await rpc('host_deal', { p_room: app.room.id, p_id: id, p_type: t }); await app.store.sync(); l.close(id); return; }
    off = true; l.close(null); if (!await askConsent(s, { room: app.room.id, feature: 'host' })) return later(null);
    const r = await runAction(s, 'game-host', { scope: app.room.id, title: G.name, about: LEVEL.find(([k]) => k === lv)[1] + '難度' + (want.trim() ? '・' + want.trim() : ''), payload: { room: app.room.id, t, lv, want: want.trim() } }); later(r?.data?.game || null); if (r) await app.store.sync();
  });
  let later = () => {}, off = false; foot(); menu().then((m) => { cost = m?.['game-host']?.rc ?? null; if (l.open) foot(); });
  const waitAi = new Promise((r) => { later = r; }), first = await l.done; if (first) return first; return off ? waitAi : null;
}
/** 玩家名字；自己就寫「我」 */
export const who = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
export const label = (x) => GAMES[x.data.t]?.name || '遊戲';
export const byline = (app, x) => (x.data.by === 'ai' ? 'AI 主持' : x.data.by === 'me' ? who(app, x.data.host) + '主持' : who(app, x.author) + '開局');
/** 清單上的一列 */
export const line = (app, x, open) => { const G = GAMES[x.data.t] || GAMES.talk, over = x.state === 'done'; return row({ key: x.id, icon: G.icon, tone: G.tone, title: x.title || G.name, sub: (x.title && x.title !== G.name ? G.name + '・' : '') + (over && x.data.win ? who(app, x.data.win) + '猜中' : byline(app, x)), value: time.ago(over ? x.changed : x.made), onclick: () => open(x.id) }); };
