// AI 權限中心：哪些真人聊天讓 AI 讀、讀過什麼、角色讀得到我哪些資料，一頁看完、一頁收回。
//   openAccess(stage)
// 收回立刻生效：伺服器下一次讀之前就會擋（warmth_link_ai_stop）。已經產生的摘要不會自動消失，收回時可以一起清掉。
import { h, svg, icon, btn, row, list, section, switchRow, waiting, broken, time, empty } from './kit.mjs';
import { css } from './dom.mjs';
import { rpc, watch } from './net.mjs';
import { FEATURES } from './actions.mjs';
import { iris } from './safety.mjs';
await css(import.meta.url, './safety.css');

const eye = (open) => svg('svg', { class: 'sf-eye', viewBox: '0 0 320 112', 'data-so': '', 'aria-hidden': 'true' }, iris(), svg('ellipse', { class: 'orb', cx: 160, cy: 58, rx: 128, ry: 42, transform: 'rotate(-5 160 58)' }),
  open ? [svg('path', { class: 'lid', d: 'M92 60C116 32 140 24 162 24s46 9 68 36' }), svg('path', { class: 'lid', d: 'M92 60c22 22 46 31 70 31s48-10 68-31' }), svg('g', { class: 'look' }, svg('circle', { class: 'iris', cx: 161, cy: 57, r: 25 }), svg('path', { class: 'star', d: 'M161 43l3.400 10.600L175 57l-10.600 3.400L161 71l-3.400-10.600L147 57l10.600-3.400z' })), svg('path', { class: 'lash', d: 'M104 40l-8-8M126 27l-5-10M161 19V8M197 26l5-10M218 39l8-8' })]
    : [svg('path', { class: 'lid', d: 'M92 52c22 24 46 32 70 32s48-9 68-32' }), svg('path', { class: 'lash', d: 'M104 68l-9 9M126 80l-5 11M161 86v13M197 80l5 11M218 67l9 9' })]);
const what = (f) => (FEATURES[f] || [f])[0];
const from = (s) => (s.all ? '含歷史訊息' : s.since ? time.date(s.since) + '起的訊息' : '後續訊息');

export function openAccess(stage) {
  let d = null, uses = [], more = false, share = null, error = null;
  return stage.push((v) => {
    v.title('AI 權限中心');
    const load = async () => {
      try { d = await rpc('ai_center'); if (uses.length <= 30) { uses = d.uses; more = d.more; } else uses = [...d.uses.filter((x) => !uses.some((y) => y.id === x.id)), ...uses]; error = null; } catch (e) { error = e; }
      if (v.alive) { v.redraw(); foot(); }
    };
    const mine = () => window.WOS?.api?.('/api/life/share').then((x) => { share = x; if (v.alive) v.redraw(); }, () => {});
    const older = stage.run(async () => { const r = await rpc('ai_center', { p_before: uses.at(-1).id }); uses = [...uses, ...r.uses]; more = r.more; v.redraw(); });
    const rooms = () => { const m = new Map(), at = (x) => m.get(x.room) || m.set(x.room, { room: x.room, name: x.name, kind: x.kind, use: [], who: null }).get(x.room); d.scopes.forEach((s) => at(s).use.push(s)); d.chars.forEach((c) => { at(c).who = c.who; }); return [...m.values()]; };
    async function room(r) {
      const items = [...r.use.map((s) => ({ id: s.feature, title: what(s.feature), sub: from(s) })), r.who && { id: 'chars', title: r.who.join('、') || 'AI 角色', sub: '讀取新訊息並回覆' }].filter(Boolean);
      const s = stage.sheet({ title: h('bdi', r.name || '聊天'), body: () => [h('p.so-lead', '關閉後，AI 立即無法讀取你在這裡的訊息。'), list(items.map((x) => switchRow({ key: x.id, title: x.title, sub: x.off ? '已收回' : x.sub, on: !x.off, onchange: async (on) => {
        if (on) { stage.toast('請到聊天室重新授權'); throw Object.assign(new Error(), { code: 'CANCEL' }); }
        await rpc('ai_stop', { p_room: r.room, p_feature: x.id }); x.off = true; s.redraw(); await load();
      } })))] });
    }
    const all = stage.run(async () => {
      let wipe = false; const s = stage.sheet({ title: '收回全部授權？', body: () => [h('p.so-lead', '所有聊天室的 AI 功能與 AI 角色都會停止讀取你的訊息。要再使用，需重新同意。'), list(switchRow({ title: '一併清除 AI 產生結果', sub: '雲端保存的摘要與回覆', on: wipe, onchange: (x) => { wipe = x; s.redraw(); } }))], foot: (s) => [btn('取消', () => s.close(false)), btn('全部收回', () => s.close(true), { kind: 'bad' })] });
      if ((await s.done) !== true) return; await rpc('ai_stop', { p_results: wipe }); await load(); stage.toast('已收回全部授權');
    });
    const foot = () => v.foot(d && (d.scopes.length || d.chars.length) > 0 && btn('收回全部授權', all, { kind: 'bad' }));
    const let2 = (k, title, sub) => switchRow({ key: k, title, sub, on: !!share[k], onchange: async (on) => { const r = await window.WOS.api('/api/life/share', { method: 'PUT', body: { [k]: on } }); if (r?.[k] !== on) throw new Error('沒有存成功，請再試一次'); share = r; v.redraw(); } });
    const open = (page) => () => window.WOS?.go?.(page);
    v.draw(() => {
      if (!d && !error) return waiting();
      const rs = d ? rooms() : [], n = rs.length;
      return [
        d ? h('div.sf-head', { key: 'h' }, eye(n > 0), h('h2', n ? 'AI 可讀取 ' + n + ' 個聊天' : 'AI 讀不到你的真人聊天'), h('p', n ? '僅限你已同意的範圍' : '未經你同意，任何 AI 都不能讀取。')) : broken(error, load),
        n > 0 && section('已授權的聊天', { key: 'r' }, list(rs.map((r) => row({ key: r.room, icon: r.kind === 'direct' ? 'user' : 'users', title: h('bdi', r.name || '聊天'), sub: [...r.use.map((s) => what(s.feature)), r.who && (r.who.length ? r.who.slice(0, 2).join('、') : 'AI 角色')].filter(Boolean).slice(0, 3).join('・'), onclick: () => room(r) })))),
        share && section('AI 角色可讀取', { key: 's' }, list(let2('todos', '待辦'), let2('plans', '計畫'), let2('journal', '今天的日記'), let2('mood', '今天的心情'))),
        section('其他 AI 權限', { key: 'o' }, list(
          row({ key: 'p', icon: 'radar', title: '感知', onclick: open('Percept.html') }), row({ key: 'm', icon: 'message-circle', title: '主動訊息', onclick: open('Proactive.html') }),
          row({ key: 'u', icon: 'book-open', title: '事件簿與權限', onclick: open('Universe.html') }), row({ key: 'c', icon: 'plug', title: '外部服務', onclick: open('Connect.html#mcp') }))),
        d && section('讀取紀錄', { key: 'u', class: 'sf-uses' }, uses.length ? list(uses.map((x) => row({ key: x.id, title: what(x.feature) + (x.n ? '・' + x.n + ' 則' : ''), sub: h('span', h('bdi', x.name || '聊天'), '・', x.mine ? '我' : h('bdi', x.who || '成員'), '使用・', time.at(x.at)) })), more && row({ key: 'more', title: '查看更早的紀錄', chevron: false, onclick: older }))
          : h('p.so-note', { style: { margin: '0 4px' } }, '還沒有 AI 讀取過你的聊天。')),
        h('div.sf-gap', { key: 'gap' })
      ];
    });
    load(); mine(); v.onShow(() => { load(); mine(); }); v.on(watch('ai', load).stop);
  });
}
