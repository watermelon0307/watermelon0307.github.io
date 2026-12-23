// AI 助手（＋面板的「AI 助手」）：上面是 AI 現在能讀這個聊天室的什麼，下面是整理聊天、主持人、翻譯官、問 AI。
// 摘要 ai-digest · 翻譯官與問 AI ai-talk · 價格、同意、扣款 os/social/actions.mjs。登記方式見 ext.mjs。
import { css, empty, h, list, nameOf, row, section, switchRow, time } from '../social/kit.mjs';
import { rpc, watch } from '../social/net.mjs';
import { FEATURES, askConsent, menu } from '../social/actions.mjs';
import { go } from '../social/go.mjs';
import { digestPage, result, seen, span } from './ai-digest.mjs';
import { askPage, auto, translatePage, translating } from './ai-talk.mjs';
await css(import.meta.url, './ai.css');

const money = (n) => Number(n).toLocaleString('en-US') + ' 虹幣';
export default function (X) {
  seen(X); const tr = auto(X);
  const state = (view, s) => (s.n >= view.people ? '成員皆已同意' : '尚有 ' + (view.people - s.n) + ' 位未同意') + (s.mine && !s.all ? '・僅後續訊息' : '');
  const flip = (stage, C, f, after) => async (on) => { if (on) { if (!await askConsent(stage, { room: C.id, feature: f })) throw Object.assign(new Error('取消'), { code: 'CANCEL' }); } else await rpc('ai_scope', { p_room: C.id, p_feature: f, p_on: false }); await after(); };

  /** 讀取權限：每種用途一個開關，下面是最近誰用 AI 讀過 */
  function access(stage, C) {
    stage.push((v) => {
      let view = null, error = null; v.title('AI 讀取權限', { sub: X.chatTitle() });
      const load = () => rpc('ai_view', { p_room: C.id }).then((r) => { view = r; error = null; v.redraw(); }, (e) => { error = e; v.redraw(); });
      const who = (id) => { const m = C.info?.members?.find((p) => p.id === id); return m ? (m.me ? '我' : nameOf(m)) : '已離開的成員'; };
      v.draw(() => (!view ? (error ? empty({ icon: 'cloud-off', title: '沒有讀取成功', action: { label: '再試一次', onclick: load, kind: 'ghost' } }) : h('p.so-wait', { role: 'status' }, '讀取中…')) : [
        list(Object.entries(FEATURES).map(([f, [label]]) => { const s = view.scopes[f]; return switchRow({ key: f + (s?.mine ? 1 : 0), title: label, sub: s ? state(view, s) : '', on: !!s?.mine, onchange: flip(stage, C, f, load) }); })),
        h('p.so-note', { style: { margin: '10px 24px 0' } }, '關閉後 AI 立即無法讀取你的訊息。'),
        view.uses.length ? section('最近讀取', { key: 'uses' }, list(view.uses.map((u) => row({ key: u.at, title: FEATURES[u.feature]?.[0] || 'AI', sub: who(u.who), value: time.ago(Date.parse(u.at)) })))) : null
      ]));
      load(); v.on(watch(['ai'], load));
    });
  }
  /** 我用過的：花了多少、結果還在不在 */
  function history(stage, C) {
    stage.push((v) => {
      let all = null, more = true; v.title('AI 使用紀錄', { sub: '僅自己可見' }); let items = {}; menu().then((m) => { items = m || {}; v.redraw(); });
      const load = async (before) => { const r = await rpc('ai_history', before ? { p_before: before } : {}); all = [...(before ? all : []), ...r.list]; more = r.list.length === 40; v.redraw(); };
      const open = (x) => (x.action === 'chat-digest' ? result(X, stage, C, x.data, x.scope === 'room:' + C.id ? x.id : undefined) : x.action === 'game-host' && x.scope === 'room:' + C.id ? X.mini('host', x.data.game) : stage.toast('請到原本的功能查看'));
      const drop = (e, x) => stage.menu(e, [{ icon: 'trash', label: '刪除內容', sub: '保留扣款紀錄', bad: true, run: stage.run(async () => { await rpc('ai_history', { p_drop: x.id }); await load(); }) }]);
      const STATE = { returned: '已退回', reserved: '處理中', complete: '' };
      v.draw(() => (!all ? h('p.so-wait', { role: 'status' }, '讀取中…') : !all.length ? empty({ icon: 'history', title: '還沒有使用紀錄' }) : [
        list(all.map((x) => row({ key: x.id, title: x.data?.title || items[x.action]?.name || x.about || 'AI', sub: [x.data?.n ? span(x.data) : x.about, time.ago(Date.parse(x.at))].filter(Boolean).join('・'), value: STATE[x.state] || '−' + x.rc, onclick: x.data && ['chat-digest', 'game-host'].includes(x.action) ? () => open(x) : null, menu: x.data ? (e) => drop(e, x) : null }))),
        h('p.so-note', { style: { margin: '10px 24px 0' } }, '內容保留 30 天，扣款紀錄會留著。'),
        more && h('div', { style: { padding: '12px 0', textAlign: 'center' } }, h('button.so-tb', { onclick: stage.run(() => load(all[all.length - 1].at)) }, '查看更早'))]));
      load().catch((e) => { stage.fail(e); all ||= []; v.redraw(); });
    });
  }

  const home = (stage, C) => stage.push((v) => {
    let view = null, items; v.title('AI 助手', { sub: X.chatTitle() });
    const load = () => rpc('ai_view', { p_room: C.id }).then((r) => { view = r; v.redraw(); }, () => { view ||= false; v.redraw(); });
    const cost = (k) => (items === undefined ? '' : items?.[k] ? money(items[k].rc) : '尚未開通');
    v.draw(() => { const mine = view ? Object.entries(view.scopes).filter(([, s]) => s.mine) : []; return [
      section('AI 可讀取', { key: 'can', more: view ? { label: '管理', onclick: () => access(stage, C) } : null }, list(
        mine.length ? mine.map(([f, s]) => switchRow({ key: f, title: FEATURES[f]?.[0] || f, sub: state(view, s), on: true, onchange: flip(stage, C, f, load) })) : row({ key: 'none', icon: 'shield-check', title: view === false ? '尚未開通' : '尚未授權', sub: view === false ? '' : 'AI 無法讀取聊天' }))),
      section('工具', { key: 'do' }, list(
        row({ icon: 'scroll', tone: 't0', title: '整理聊天', value: cost('chat-digest'), onclick: () => digestPage(X, stage, C, load) }),
        row({ icon: 'gamepad', tone: 't4', title: 'AI 主持人', value: '免費起', onclick: () => X.mini('host') }),
        row({ icon: 'languages', tone: 't2', title: '翻譯官', value: translating(C) ? '已開啟' : '已關閉', onclick: () => translatePage(X, stage, C, tr.kick, load) }),
        row({ icon: 'message-circle', tone: 't1', title: '問 AI', onclick: () => askPage(X, stage, C) }))),
      section(null, { key: 'log' }, list(row({ icon: 'shield-check', title: 'AI 權限中心', onclick: () => go(stage, 'ai') }), row({ icon: 'history', title: '使用紀錄', onclick: () => history(stage, C) })))
    ]; });
    load(); menu().then((m) => { items = m; v.redraw(); }); v.onShow(load); v.on(watch(['ai'], load));
  });
  X.act('ai-menu', () => { const C = X.S.chat; if (!C?.info) return; X.setPanel(''); X.over.open((stage) => home(stage, C)); });
  X.act('ai-access', () => { const C = X.S.chat; if (C?.info) X.over.open((stage) => access(stage, C)); });
  X.info(() => ({ at: 'tail', node: h('div.lk-list', X.kv('AI 讀取權限', '', 'ai-access')) }));

  X.card('card:consent', (m, C) => { const f = m.meta.card?.feature, label = FEATURES[f]?.[0] || 'AI', mine = X.isMine(m);
    return h('button.aih-card', { 'data-menu': '1', onclick: async () => { if (!FEATURES[f]) return; if (mine) return X.call('ai-access'); const s = X.sheets(), was = await rpc('ai_scope', { p_room: C.id, p_feature: f }).catch((e) => (X.fail(e), null)); if (!was || X.S.chat !== C) return; const edit = was.mine; if (await askConsent(s, { room: C.id, feature: f, edit })) s.toast(edit ? '已儲存' : '已同意'); } }, h('small', 'AI 讀取授權'), h('b', label), h('em', mine ? '查看狀態' : '選擇是否同意')); });
  X.card('card:digest', (m, C) => { const d = m.meta.card || {}; if (!d.points) return h('div.aih-card', { 'data-menu': '1' }, h('small', '聊天摘要'), h('b', String(m.body || '').replace(/^\[聊天摘要\]\s*/, '') || '傳送中…'));
    return h('button.aih-card', { 'data-menu': '1', 'data-no-hans': '', onclick: () => X.over.open((stage) => result(X, stage, C, { decisions: [], todos: [], voices: [], ...d }, null)) }, h('small', '聊天摘要・' + d.n + ' 則'), h('b', d.title), h('ul', d.points.slice(0, 3).map((x) => h('li', x))), h('em', '查看全部')); });
}
