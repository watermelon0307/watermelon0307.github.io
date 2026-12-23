// 聊天摘要：選範圍、結果的一頁（重點、決定、待辦、誰說了什麼）、放進共同待辦／筆記、傳回聊天。
import { btn, empty, h, icon, input, list, name, row, section, segmented, time } from '../social/kit.mjs';
import { cache, rpc, uuid, watch } from '../social/net.mjs';
import { askConsent, runAction } from '../social/actions.mjs';

const two = (n) => String(n).padStart(2, '0'), at = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${two(d.getHours())}:${two(d.getMinutes())}`; };
export const span = (d) => { const a = at(d.from), b = at(d.to); return (a === b ? a : a + '–' + (a.split(' ')[0] === b.split(' ')[0] ? b.split(' ')[1] : b)) + '・' + d.n + ' 則'; };
const midnight = (key) => new Date(key + 'T00:00:00').toISOString();
const live = async (room, app) => { const { MiniStore } = await import('../mini/store.mjs'), s = new MiniStore(room, app); await s.open(); return s; };

/** 記得每個聊天室上次看到哪裡，「未讀」從那裡算起 */
export function seen(X) {
  const box = (C) => cache('ai.seen.' + C.id, 200), last = (C) => C.msgs[C.msgs.length - 1]?.at;
  X.on('open', (C) => { const was = box(C).get(); C.unreadFrom = was && last(C) > was ? was : null; if (last(C)) box(C).set(last(C)); });
  X.on('added', () => { const C = X.S.chat; if (C?.opened && last(C)) box(C).set(last(C)); });
}

export function digestPage(X, stage, C, tell) {
  let mode = 'today', from = time.dayKey(), to = time.dayKey(), old = null, sc = null; const ask = { room: C.id, feature: 'digest' };
  stage.push((v) => {
    v.title('整理聊天', { sub: X.chatTitle() });
    const load = () => rpc('ai_history').then((r) => { old = r.list.filter((x) => x.action === 'chat-digest' && x.scope === 'room:' + C.id && x.data); v.redraw?.(); }, () => { old ||= []; });
    const scope = () => rpc('ai_scope', { p_room: C.id, p_feature: 'digest' }).then((r) => { sc = r; v.redraw(); }, () => {}), mine = (p) => p.id === X.S.me.id;
    const state = () => { const no = sc.people.filter((p) => !p.on).length, late = sc.people.filter((p) => p.on && !p.all); return !sc.mine ? '尚未授權' : no ? '尚有 ' + no + ' 位未同意' : !late.length ? '含歷史訊息' : (late.some(mine) ? '' : sc.people.length === 2 ? '對方' : '部分成員') + '僅後續訊息'; };
    /** 這段時間裡，已同意的人說了幾則、AI 讀得到幾則。還有更早的沒載入、而且可能讀得到，就不知道（null） */
    const reach = (r) => {
      const t = (x) => Date.parse(x.at), from = r.from ? Date.parse(r.from) : 0, to = r.to ? Date.parse(r.to) : Infinity, since = new Map(sc.people.filter((p) => p.on).map((p) => [p.id, p.all ? 0 : Date.parse(p.since)]));
      const all = C.msgs.filter((m) => m.kind === 'text' && !m.recalled && since.has(m.sender) && t(m) >= from && t(m) < to), can = all.filter((m) => t(m) >= since.get(m.sender)).length;
      return C.more && C.msgs[0] && from < t(C.msgs[0]) && [...since.values()].some((x) => x < t(C.msgs[0])) ? null : { can, hid: all.length - can };
    };
    /** 有話，只是有人只授權後續訊息、AI 讀不到：在這裡說清楚、直接改，不要走到付費那一步才失敗 */
    const widen = async () => {
      const me = sc.people.some((p) => mine(p) && !p.all), two = sc.people.length === 2;
      const s = stage.sheet({ title: '目前沒有可整理的訊息', body: () => h('p.so-lead', (me ? '你' : two ? '對方' : '部分成員') + '只授權了後續訊息，先前的聊天 AI 無法讀取。'), foot: (s) => btn(me ? '包含歷史訊息' : two ? '邀請對方' : '邀請成員', stage.run(async () => {
        if (me) sc = await rpc('ai_scope', { p_room: C.id, p_feature: 'digest', p_on: true, p_past: true }); else { await rpc('send', { p_room: C.id, p_kind: 'card', p_body: '', p_meta: { card: { t: 'consent', feature: 'digest' } }, p_client_id: uuid() }); stage.toast('已發到聊天'); }
        s.close(me ? 'ok' : undefined);
      }), { kind: 'main', block: true }) });
      return (await s.done) === 'ok';
    };
    const MODES = [['today', '今天'], C.unreadFrom && ['unread', '未讀'], ['last', '最近 100 則'], ['pick', '自選']].filter(Boolean);
    const go = stage.run(async () => {
      if (mode === 'pick' && from > to) return stage.toast('結束日期要在開始之後');
      const range = mode === 'today' ? { from: midnight(time.dayKey()) } : mode === 'unread' ? { from: new Date(Date.parse(C.unreadFrom) + 1).toISOString() } : mode === 'last' ? { max: 100 } : { from: midnight(from), to: new Date(Date.parse(midnight(to)) + 864e5).toISOString() };
      const yes = await askConsent(stage, ask); tell(); if (!yes) return scope();
      sc = yes; let n; while ((n = reach(range)) && n.can < 3 && n.hid) if (!await widen()) return v.redraw();
      v.redraw(); const about = mode === 'pick' ? [...new Set([from, to])].map((d) => d.slice(5).split('-').map(Number).join('/')).join('–') + ' 的聊天' : { today: '今天的聊天', unread: '未讀的聊天', last: '最近 100 則' }[mode];
      const r = await runAction(stage, 'chat-digest', { scope: C.id, title: '整理聊天', about: about + (n?.hid ? '・可讀取 ' + n.can + ' 則' : ''), payload: { room: C.id, ...range } }); if (!r || !v.alive) return;
      load(); result(X, stage, C, r.data, r.mode === 'official' ? r.id : null);
    });
    v.foot(btn('開始整理', go, { kind: 'main', icon: 'sparkles' }));
    v.draw(() => [
      segmented(MODES, mode, (m) => { mode = m; v.redraw(); }, { label: '範圍', key: 'mode' }),
      mode === 'pick' && section(null, { key: 'pick', tight: true }, list(
        row({ title: '開始', class: 'aih-pick', end: input({ type: 'date', value: from, label: '開始日期', onchange: (x) => { from = x || from; } }) }), row({ title: '結束', class: 'aih-pick', end: input({ type: 'date', value: to, label: '結束日期', onchange: (x) => { to = x || to; } })}))),
      mode === 'unread' && h('p.so-note', { key: 'un', style: { margin: '12px 24px 0' } }, '從 ' + at(C.unreadFrom) + ' 起'),
      sc && section(null, { key: 'scope' }, list(row({ icon: 'shield-check', title: 'AI 可讀取', value: state(), onclick: stage.run(async () => { sc = await askConsent(stage, { ...ask, edit: true }) || sc; v.redraw(); tell(); }) }))),
      old?.length ? section('先前的摘要', { key: 'old' }, list(old.map((x) => row({ key: x.id, title: x.data.title, sub: span(x.data), onclick: () => result(X, stage, C, x.data, x.id) })))) : old && empty({ icon: 'scroll', title: '還沒有摘要', small: true })
    ]);
    load(); scope(); v.onShow(() => { load(); scope(); }); v.on(watch(['ai'], scope));
  });
}

export function result(X, stage, C, d, id) {
  const put = new Set(); let store = null, wait = null; const people = (C.info?.members || []), whoIs = (n) => { const m = people.filter((p) => p.nickname === n); return m.length === 1 ? m[0].id : null; };
  const todos = () => (wait ||= live(C.id, 'todo').then((s) => (store = s), (e) => { wait = null; throw e; }));
  stage.push((v) => {
    v.title('聊天摘要'); v.on(() => store?.close());
    const add = async (list_) => { const s = await todos(); let pos = s.after(s.list('task')); for (const i of list_) { const t = d.todos[i]; await s.add('task', { title: t.text, duty: whoIs(t.who), due: t.due ? new Date(t.due + 'T23:59:00').getTime() : null, pos }); pos += 1024; put.add(i); v.redraw(); } stage.toast('已加入共同待辦'); };
    const note = stage.run(async () => {
      const s = await live(C.id, 'notes'); try {
        const body = ['> ' + span(d), '## 重點', ...d.points.map((x) => '- ' + x), ...(d.decisions.length ? ['## 決定', ...d.decisions.map((x) => '- ' + x)] : []), ...(d.todos.length ? ['## 待辦', ...d.todos.map((x) => '- [ ] ' + x.text + (x.who ? '（' + x.who + '）' : ''))] : []), ...(d.voices.length ? ['## 誰說了什麼', ...d.voices.map((x) => '- **' + x.who + '**：' + x.text)] : [])].join('\n').replace(/\n##/g, '\n\n##');
        const p = s.add('page', { title: d.title, body, parent: null, pos: s.after(s.list('page')), data: {} }); await p; stage.toast('已存成筆記', { action: { label: '查看', run: () => X.mini('notes', p.id) } });
      } finally { s.close(); }
    });
    const send = stage.run(async () => {
      if (id) await rpc('send', { p_room: C.id, p_kind: 'card', p_body: '', p_meta: { card: { t: 'digest', id } }, p_client_id: uuid() });
      else await rpc('send', { p_room: C.id, p_kind: 'text', p_body: (d.title + '\n' + d.points.map((x) => '・' + x).join('\n')).slice(0, 1900), p_meta: {}, p_client_id: uuid() });
      C.watcher?.now(); stage.toast('已傳到聊天');
    });
    if (id !== undefined) v.foot(btn('存成筆記', note, { icon: 'notebook' }), btn('傳到聊天', send, { kind: 'main', icon: 'send' }));
    v.draw(() => h('article.aih-doc', { 'data-no-hans': '' },
      h('span.when', span(d)), h('h2', d.title),
      d.care && h('p.so-note', { role: 'note' }, '這段聊天裡有人可能很不好受。先關心本人；有立即危險請撥當地緊急電話。'),
      h('section', { key: 'p' }, h('h3', '重點'), h('ol', d.points.map((x) => h('li', x)))),
      d.decisions?.length > 0 && h('section', { key: 'd' }, h('h3', '決定'), h('ol', d.decisions.map((x) => h('li', x)))),
      d.todos?.length > 0 && h('section', { key: 't' }, h('h3', '待辦', put.size < d.todos.length && id !== undefined && h('button', { onclick: stage.run(() => add(d.todos.map((_, i) => i).filter((i) => !put.has(i)))) }, '全部加入')),
        d.todos.map((x, i) => h('div.aih-todo', { key: i }, h('span', x.text, (x.who || x.due) && h('small', [x.who, x.due && x.due.slice(5).split('-').map(Number).join('/') + ' 前'].filter(Boolean).join('・'))),
          put.has(i) ? h('span.in', icon('check'), '已加入') : id !== undefined && h('button', { onclick: stage.run(() => add([i])), 'aria-label': '加入共同待辦：' + x.text }, '加入')))),
      d.voices?.length > 0 && h('section', { key: 'v' }, h('h3', '誰說了什麼'), h('ol.said', d.voices.map((x) => h('li', h('b', name(x.who)), x.text))))));
  });
}
