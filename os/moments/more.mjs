// 有往來的動態：投票、問答、匿名提問的回答、共同動態、年度回顧。畫法登記在 body.mjs 的 kinds，時間線、單則、預覽共用。
//   o.act(fn(stage))  有給才能投票、提問、回答（預覽和分享的圖沒有給，就只是看）
import { h, svg, icon, avatar, btn, list, row, field, area, chips, switchRow, name, nameOf, css, time, paint } from '../social/kit.mjs';
import { uuid } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import * as D from './data.mjs';
import { shot } from './body.mjs';
css(import.meta.url, './more.css');

const stop = (fn) => (e) => { e.stopPropagation(); fn(e); };
const face = (id, size = 22) => avatar(D.who(id), size, { plain: true });
const full = (n) => (n >= 1 && n < 100 ? Math.round(n) : n >= 100 ? 100 : n > 0 ? '<1' : 0) + '%';

// ---------- 投票 ----------
const pick = new Map();   // 還沒送出的選擇：動態編號 → { set, again 改票中 }
const until = (t) => { const ms = Date.parse(t) - Date.now(); return ms > 1.6 * 864e5 ? '還有 ' + Math.round(ms / 864e5) + ' 天' : time.left(t, '已截止'); };
export function pollState(m) { const d = m.data || {}; return [d.multi && '可複選', d.anon && '匿名', d.shut || d.ends && Date.parse(d.ends) <= Date.now() ? '已截止' : d.ends ? until(d.ends) : ''].filter(Boolean).join('・'); }
export function poll(m, o) {
  const d = m.data || {}, opts = d.opts || [], box = h('div.mvx-poll', { keep: true, key: 'p' + m.id + JSON.stringify([d.opts, d.sum, d.mine, d.n, d.who, d.ends, d.multi, d.anon, o.full]) }); let just = false;
  const draw = () => {
    const P = pick.get(m.id) || {}, mine = d.mine || [], shut = d.shut || d.ends && Date.parse(d.ends) <= Date.now(), live = !!o.act && !shut && m.pal !== false, choose = !shut && (P.again || !mine.length && !(D.mine(m) && d.sum && !P.open)) , set = P.set || new Set(P.again ? mine : []), top = Math.max(0, ...(d.sum || []));
    const send = (x) => o.act(async (s) => { try { just = true; await D.call('vote', { p_id: m.id, p_picks: x }); pick.delete(m.id); } catch (e) { just = false; throw e; } });
    const tap = (i) => stop(() => { if (!d.multi) return send([i]); set.has(i) ? set.delete(i) : set.add(i); pick.set(m.id, { ...P, set }); draw(); });
    paint(box, h('b.mvx-q', m.text || '投票'), h('div.opts', { class: choose ? 'ask' : 'sum', role: choose ? 'group' : null }, opts.map((t, i) => {
      if (choose) return h(live ? 'button.opt' : 'div.opt', { key: 'a' + i, role: live ? (d.multi ? 'checkbox' : 'radio') : null, 'aria-checked': live ? set.has(i) : null, onclick: live ? tap(i) : null }, h('i', { class: [d.multi && 'sq', set.has(i) && 'on'] }, set.has(i) && icon('check', 14)), h('span', t));
      const n = d.sum?.[i], p = d.n && n != null ? n / d.n * 100 : 0, who = d.who?.[i] || [], see = who.length > 0 && o.act;   // 記名的投票，時間線上也看得到誰投了
     
      return h(see ? 'button.opt' : 'div.opt', { key: 'b' + i, class: [n != null && n === top && n > 0 && 'top', mine.includes(i) && 'mine'], onclick: see ? stop(() => o.act((s) => voters(s, t, who, n))) : null, 'aria-label': n != null ? t + '，' + n + ' 票' : t },
        h('span', h('em', t), mine.includes(i) && icon('check', 15)), see && h('span.fs', who.slice(0, o.full ? 4 : 3).map((k) => face(k, 20))), n != null && h('b', o.full ? n + ' 票' : full(p)), n != null && h('u', h('s', { style: { width: Math.max(p, n ? 2 : 0) + '%' } })));
    })),
    h('div.mvx-ft', h('small', [d.n ? d.n + ' 人投票' : '還沒有人投票', pollState(m)].filter(Boolean).join('・')),
      live && choose && d.multi && h('button.gb', { disabled: !set.size, onclick: stop(() => send([...set])) }, '投票'), live && P.again && h('button', { onclick: stop(() => { pick.delete(m.id); draw(); }) }, '取消'),
      live && !choose && h('button', { onclick: stop(() => { pick.set(m.id, mine.length ? { again: true, set: new Set(mine) } : { open: true }); draw(); }) }, mine.length ? '改票' : '投票')),
    !choose && d.few && h('p.mvx-hint', '滿 3 票後顯示結果'), o.full && !d.anon && !shut && !mine.length && h('p.mvx-hint', '記名投票，好友看得到你的選擇'));
  };
  draw(); return box;
}
async function voters(s, title, ids, n) {
  const l = s.sheet({ title, body: [list(ids.map((k) => row({ key: k, person: D.who(k), size: 40, title: name(nameOf(D.who(k))), chevron: false, onclick: () => l.close(k) }))), n > ids.length && h('p.so-note', '另有 ' + (n - ids.length) + ' 位不是你的好友')] });
  const k = await l.done; if (ids.includes(k)) await go(s, 'person', { id: k });   // 等到底，時間線那一層才知道什麼時候可以收走
}

// ---------- 問答 ----------
/** 還沒有回答的問答：旁邊一個手寫的問號，一眼看得出是在等人問 */
const mark = () => svg('svg', { class: 'mvx-huh', viewBox: '0 0 44 56', 'aria-hidden': 'true' }, svg('path', { d: 'M10 17 C10 5 34 4 33 17 C32 27 21 26 21 38 M20.5 47.5 q1.5 -1.5 2 .5 q-1 2 -2 -.5' }), svg('path', { class: 'f', d: 'M15 20 C15 10 38 9 37 21 C36 30 26 30 25.5 40' }));
export function ask(m, o) {
  const d = m.data || {}, own = D.mine(m), all = d.asks || [], done = all.filter((x) => x.answer && x.open), show = o.full ? all : done.slice(0, 2), can = !!o.act && !own && !d.shut && m.pal !== false;
  const one = (x) => h(o.full && own && o.act ? 'button.aq' : 'div.aq', { key: x.id, class: [!x.answer && 'wait'], onclick: o.full && own && o.act ? stop(() => o.act((s) => answerAsk(s, x, m))) : null },
    h('p.q', h('small', x.mine ? '我' : x.by ? name(nameOf(D.who(x.by))) : '匿名', x.anon && (x.mine || own && x.by) && '・匿名'), x.text),
    x.answer ? h('p.a', face(m.by, 24), h('span', x.answer, !x.open && h('small', own ? '只有對方看得到' : '只有你看得到'))) : h('p.st', x.way ? '稍後送達' : own ? '回答' : '等待回答', own && icon('chevron-right', 15)));
  return h('div.mvx-ask', h('b.mvx-q', !show.length && mark(), m.text || '問我'), show.length > 0 && h('div.qas', show.map(one)),
    h('div.mvx-ft', h('small', [d.n ? d.n + ' 則回答' : own ? (all.length ? '' : '還沒有提問') : '', d.shut && '已停止提問'].filter(Boolean).join('・')), own && !o.full && d.wait > 0 && o.act && h('button', { onclick: stop(() => o.open?.() ?? o.act((s) => go(s, 'moment', { id: m.id }))) }, d.wait + ' 則待回答'), can && h('button.gb', { onclick: stop(() => o.act((s) => askSheet(s, m))) }, '提問')));
}
/** 匿名之前一定要講的那一句：收的人不知道，平台查得到 */
export const PLEDGE = '對方看不到你是誰。若違規，平台查得到。';
export async function askSheet(s, m) {
  let text = '', anon = false; const may = m.data?.anon, key = uuid();
  const l = s.sheet({ title: '提問', focus: true, body: () => [area({ value: text, max: 300, rows: 3, placeholder: '想問什麼', label: '提問', oninput: (t) => { const had = !!text.trim(); text = t; if (had !== !!t.trim()) foot(); } }), may && list(switchRow({ title: '匿名', on: anon, onchange: (x) => { anon = x; l.redraw(); foot(); } })), anon && h('p.so-note', PLEDGE + '送達時間會隨機延後；看得到這則的人不多時，仍可能被猜到。')] });
  const foot = () => l.foot(btn('送出', s.run(async () => { await D.call('ask_send', { p: { moment: m.id, text: text.trim(), anon, key } }, false); l.close('ok'); }), { kind: 'main', block: true, disabled: !text.trim() })); foot();
  if ((await l.done) === 'ok') { s.toast(anon ? '已送出，稍後送達' : '已送出'); await D.one(m.id).catch(() => {}); await rest(s); }
}
const rest = (s) => (s.views.length ? null : new Promise((r) => setTimeout(r, 2000)));
/** 作者回答一題（問答動態） */
export async function answerAsk(s, x, m) {
  let text = x.answer || '', open = x.answer ? !!x.open : true;
  const l = s.sheet({ title: x.answer ? '修改回答' : '回答', focus: true, right: h('button.so-ib', { 'aria-label': '更多', onclick: async (e) => { const k = await s.choose({ title: '這則提問', items: await askMenu(x) }); if (!k) return; if (await askDo(s, x, k)) l.close('gone'); } }, icon('more')), body: () => [h('p.mvx-quote', x.text), area({ value: text, max: 1000, rows: 3, placeholder: '寫下回答', label: '回答', oninput: (t) => { const had = !!text.trim(); text = t; if (had !== !!t.trim()) foot(); } }), chips([[true, '公開回答'], [false, '只給對方']], open, (v) => { open = v; l.redraw(); foot(); }, { label: '誰看得到' })] });
  const foot = () => l.foot(btn('送出', s.run(async () => { await D.call('ask_answer', { p_id: x.id, p_text: text.trim(), p_how: open ? 'post' : 'back' }); l.close('ok'); }), { kind: 'main', block: true, disabled: !text.trim() })); foot();
  const r = await l.done; if (r === 'gone') await D.one(m.id).catch(() => {});
}
/** 一則提問能做的事。匿名的可以封鎖，不會告訴你是誰 */
export const askMenu = async (x) => [x.anon && { id: 'block', icon: 'ban', title: '封鎖這位投稿者' }, { id: 'report', icon: 'flag', title: '檢舉', bad: true }, { id: 'drop', icon: 'trash', title: '刪除', bad: true }];
export async function askDo(s, x, k) {
  if (k === 'drop') { if (!await s.confirm({ title: '刪除這則提問？', text: '刪除後無法復原，對方不會收到通知。', ok: '刪除', danger: true })) return false; await D.call('ask_drop', { p_id: x.id }, false); s.toast('已刪除'); return true; }
  if (k === 'block') { if (!await s.confirm({ title: '封鎖這位投稿者？', text: '這個人不能再匿名向你提問。不會顯示他是誰，也不會通知他；先前收到的其他則會保留。', ok: '封鎖', danger: true })) return false; await D.call('ask_block', { p_id: x.id }, false); s.toast('已封鎖這位投稿者'); return true; }
  if (k === 'report') {
    let why = '', note = ''; const l = s.sheet({ title: '檢舉提問', body: () => [list(['騷擾', '威脅', '性暗示', '兒少安全', '詐騙', '其他'].map((t) => row({ key: t, title: t, checked: why === t, onclick: () => { why = t; l.redraw(); foot(); } }))), h('div', { style: { marginTop: '20px' } }, field('補充說明', area({ value: note, max: 300, rows: 2, placeholder: '選填', oninput: (t) => { note = t; } }))), h('p.so-note', '管理人員查得到投稿者，但不會告訴你。多次遭檢舉會暫停投稿。')] });
    const foot = () => l.foot(btn('送出檢舉', s.run(async () => { await D.call('ask_report', { p_id: x.id, p_reason: why, p_note: note }, false); l.close('ok'); }), { kind: 'bad', block: true, disabled: !why })); foot(); if ((await l.done) !== 'ok') return false; s.toast('已送出檢舉'); return true;
  }
  return false;
}

// ---------- 匿名提問的回答：四種信紙 ----------
export const PAPERS = ['信封', '橫線', '夜空', '對摺'];
export function anon(m) { const d = m.data || {}; return h('div.mvx-anon', { class: 'l' + (d.look || 0) }, h('div.slip', h('i'), h('small', '匿名提問'), h('p', d.q)), m.text && h('p.re', m.text)); }

// ---------- 共同動態：每個人一欄 ----------
export function joint(m, o) {
  const parts = m.data?.parts || [], all = parts.flatMap((p) => (p.media || []).filter((f) => !f.gone).map((f) => ({ src: () => D.url(f), text: [nameOf(D.who(p.by)), p.text].filter(Boolean).join('：') }))); let n = 0;
  const pics = (p) => (p.media || []).map((f) => { const i = f.gone ? -1 : n++; return { f, i }; }), tap = (i) => (o.view && i >= 0 ? (e) => { e.stopPropagation(); o.view(all, i); } : null);
  const cols = parts.map((p) => ({ p, list: pics(p) })).filter((c) => c.p.text || c.list.length || o.full);
  if (o.full) return h('div.mvx-joint.full', cols.map(({ p, list: L }) => h('section', { key: p.by }, h('header', face(p.by, 28), h('b', name(nameOf(D.who(p.by))))), p.text && h('p', p.text), L.length > 0 && h('div.ps', { class: L.length > 1 && 'n' }, L.map(({ f, i }) => shot(f, o, { ratio: L.length > 1 ? 1 : Math.max(.8, Math.min(1.8, (f.w || 4) / (f.h || 3))), onclick: tap(i), alt: '照片' }))))));
  const c = cols.length, two = c > 3; if (!c) return null;
  return h('div.mvx-joint', { class: 'c' + (two ? 4 : c) }, cols.slice(0, two ? 6 : 3).map(({ p, list: L }) => h('div.col', { key: p.by }, L[0] ? h('div.ph1', shot(L[0].f, o, { ratio: c === 1 ? 1.5 : two ? 1 : 3 / 4, onclick: tap(L[0].i), alt: nameOf(D.who(p.by)) + '的照片' }), L.length > 1 && h('i.n', '+' + (L.length - 1))) : null, h('div.wd', { class: !L.length && 'big' }, p.text && h('p', p.text), h('small', face(p.by, 18), name(nameOf(D.who(p.by))))))));
}

// ---------- 年度回顧：一本翻得動的小冊子 ----------
export function year(m, o) {
  const d = m.data || {}, L = m.media, at = h('span', '1 / ' + L.length), strip = h('div.pages', { onscroll: (e) => { const el = e.currentTarget, w = el.firstChild?.offsetWidth + 10 || 1; paint(at, Math.min(L.length, Math.round(el.scrollLeft / w) + 1) + ' / ' + L.length); } }, L.map((f, i) => h('div.pg', { key: f.id || f.src }, shot(f, o, { ratio: 3 / 4, onclick: o.view && ((e) => { e.stopPropagation(); o.view(L.map((x) => ({ src: x.src || (() => D.url(x)) })), i); }), alt: '第 ' + (i + 1) + ' 頁' }))));
  return h('div.mvx-year', { keep: true, key: 'y' + L.map((f) => f.id || f.key).join() }, strip, h('div.mvx-ft', h('b', d.title || d.year + ' 年'), at));
}
