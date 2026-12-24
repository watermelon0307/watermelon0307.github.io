// 每一局都會用到的：往前走一步、偷看自己那一份、下面的對話列、選人、結束後的工作人員表。
import { h, input, iconBtn, icon, time } from '../../social/kit.mjs';
import { rpc, uuid, prefs } from '../../social/net.mjs';
import { pickPeople } from '../parts.mjs';
import { marks } from '../store.mjs';
import * as P from './plays.mjs';
import { num, says } from './stage.mjs';

const wait = (t) => new Promise((r) => setTimeout(r, t));
/** 斷線重送用同一個編號，不會走兩步、開兩局 */
async function send(fn, args) { for (let i = 0; ; i++) { try { return await rpc(fn, args); } catch (e) { if (e.code !== 'NET' || i > 1) throw e; await wait(700 * (i + 1)); } } }
export const act = async (app, id, what, data = {}) => { const r = await send('host_act', { p_id: id, p_turn: uuid(), p_act: what, p_data: data }); await app.store.sync(); return r.item; };
export const deal = async (app, play, opt, id = uuid()) => { const r = await send('host_deal', { p_room: app.room.id, p_id: id, p_play: play, p_opt: opt }); await app.store.sync(); return r.item.id; };
/** 只有我看得到的那一份（湯底、題目、我的詞）。換題了就重新拿 */
export function secret(app, id, redraw) { let sig = null, box = null; return (now, ok = true) => { if (!ok) { sig = box = null; return null; } if (sig !== now) { sig = now; const mine = now; rpc('host_peek', { p_id: id }).then((r) => { if (sig === mine) { box = r; redraw(); } }, () => { if (sig === mine) sig = null; }); } return box; }; }

/** 下面說話的那一列。寫到一半離開會留著 */
export function talk(id, redraw) {
  const key = 'draft:host:' + id.slice(0, 13); let text = prefs.peek(key, '') || '', t = 0, busy = false; const keep = () => { clearTimeout(t); t = setTimeout(() => prefs.set(key, text || null), 400); };
  const set = (v) => { text = v; keep(); }; const o = {
    get text() { return text; }, set, put(v) { set(v); redraw(); },
    draw(app, { hold, max = 60, label, go, lead, tail, mode = 'text', need = 1 }) {
      const fire = app.run(async () => { const w = text.trim(); if (busy || w.length < need) return; busy = true; try { if ((await go(w)) !== false) { set(''); prefs.set(key, null); } } finally { busy = false; redraw(); } });
      return h('form.host-say', { key: 'say', onsubmit: (e) => { e.preventDefault(); fire(); } }, lead, input({ id: 'host-in', value: text, placeholder: hold, label: label || hold, max, type: mode, oninput: (v) => { const was = !!text.trim(); set(v); if (was !== !!v.trim()) redraw(); } }), tail, iconBtn('send', '送出', fire, { key: 'go', class: 'go', disabled: busy || text.trim().length < need }));
    }
  }; return o;
}
/** 誰在玩。兩個人的聊天就是兩個人，不用選 */
export const crowd = (app, who, onchange, label = '誰在玩') => (app.room.direct ? null : h('div.host-crowd', { key: 'who' }, h('h3', label), pickPeople(app.room, who, onchange)));
/** 二選一、三選一：像節目單上打勾 */
export const pick = (key, value, items, onchange, label) => h('div.host-pick', { key, role: 'radiogroup', 'aria-label': label }, items.filter(Boolean).map(([v, title, sub, off]) => h('button', { key: v, role: 'radio', 'aria-checked': value === v, disabled: off, onclick: () => onchange(v) }, h('i', value === v && icon('check')), h('span', h('b', title), sub && h('small', sub)))));

/** 節目單上的一行：左邊、點點點、右邊 */
export const lead = (key, a, b, o = {}) => h(o.onclick ? 'button.host-lead' : 'div.host-lead', { key, class: [o.on && 'on', o.off && 'off'], onclick: o.onclick }, h('b', a), h('i.dots', { 'aria-hidden': 'true' }), h('span', b));
export const list = (ids, app, most = 3) => [ids.slice(0, most).flatMap((p, i) => [i ? '、' : '', says(app, p)]), ids.length > most && '等 ' + ids.length + ' 個人'];
const days = (g) => { const n = time.dayGap(g.data.end?.at ? Date.parse(g.data.end.at) : g.changed, g.made); return n > 0 ? '演了 ' + (n + 1) + ' 天' : time.date(g.made); };
export const titleOf = (g) => (g.data.play === 'soup' ? g.title || '海龜湯' : g.data.play === 'chain' && g.data.mode === 's' ? g.title || '一人一句' : g.title || P.PLAYS[g.data.play].name);
/** 這一局的工作人員表：畫面最後、和做成圖片都用這一份。值可以是一串人（ids）或一段字 */
export function credits(app, g) {
  const d = g.data, out = [], add = (a, b) => b != null && b !== '' && out.push([a, b]);
  if (d.play === 'soup') { const s = P.soup(app, g); add('主持', d.by === 'ai' ? 'AI 主持人' : s.host ? [s.host] : d.by === 'card' ? '線索卡' : ''); add('問了', s.asks.filter((t) => t.data.k === 'ask').length ? s.asks.filter((t) => t.data.k === 'ask').length + ' 題' : ''); add('翻了', d.open ? d.open + ' 張線索' : ''); add('猜到的人', d.end?.how === 'solved' && d.end.who ? [d.end.who] : ''); }
  else if (d.play === 'have') { const s = P.have(app, g); add('說了', s.l.length + ' 件事'); const only = s.l.filter((t) => marks(t, 'have').length && !marks(t, 'have').some((m) => m.v === 'y')).length; add('只有自己做過', only ? only + ' 件' : ''); add(s.win.length > 1 ? '一起倒下' : '留到最後', s.win.length ? s.win : ''); }
  else if (d.play === 'truth') { const s = P.truth(app, g), n = s.qs.filter((q) => s.answer(q) && !s.answer(q).data.skip).length; add('問了', s.qs.length + ' 題'); add('回答了', n + ' 題'); add('沒說的', s.qs.filter((q) => s.answer(q)?.data.skip).length ? s.qs.filter((q) => s.answer(q)?.data.skip).length + ' 題' : ''); }
  else if (d.play === 'chain') { const s = P.chain(app, g), by = new Map(); s.good.forEach((t) => by.set(t.author, (by.get(t.author) || 0) + 1)); add(s.story ? '寫了' : '接了', s.n + (s.story ? ' 句' : ' 個詞')); const top = [...by].sort((a, b) => b[1] - a[1]); if (top.length > 1 && top[0][1] > top[1][1]) add(s.story ? '寫最多' : '接最多', [top[0][0]]); const long = !s.story && s.good.map((t) => P.bare(t.body)).sort((a, b) => b.length - a.length)[0]; add('最長的詞', long || ''); }
  else if (d.play === 'taboo') { const l = P.turns(app, g.id), hit = l.filter((t) => t.data.k === 'hit'), by = new Map(); hit.forEach((t) => by.set(t.author, (by.get(t.author) || 0) + 1)); add('猜中', (d.hits || 0) + '／' + d.goal + ' 個'); add('說了', l.filter((t) => t.data.k === 'clue').length + ' 句線索'); const top = [...by].sort((a, b) => b[1] - a[1]); if (top.length > 1) add('猜中最多', [top[0][0]]); }
  else if (d.play === 'spy') { const v = g.vault; add('贏的是', d.win === 'spy' ? '臥底' : d.win === 'folk' ? '大家' : ''); if (v) { add('臥底', v.spy); add('臥底的詞', v.words?.[v.spy?.[0]]); add('大家的詞', [v.a, v.b].find((w) => w !== v.words?.[v.spy?.[0]])); } add('玩了', d.r + ' 輪'); }
  else { const s = P.table(app, g), top = s.rows ? [...s.who].sort((a, b) => s.total(b) - s.total(a)) : []; top.slice(0, 6).forEach((p, i) => add('第' + num(i + 1) + '名', [p, s.total(p) + ' 分'])); add('丟了', s.rolls.length ? s.rolls.length + ' 次骰子' : ''); }
  add('時間', days(g)); return out;
}
/** 名單裡的編號變成名字：[id, '12 分'] → 阿哲 12 分 */
export const cast = (app, v) => (Array.isArray(v) ? v.flatMap((x, i) => [i ? (/^\S{8}-\S{4}-/.test(x) ? '、' : ' ') : '', /^\S{8}-\S{4}-/.test(x) ? says(app, x) : x]) : v);
export const roll = (app, g) => h('div.host-roll', { key: 'roll' }, credits(app, g).map(([a, b]) => lead(a, a, cast(app, b))));
