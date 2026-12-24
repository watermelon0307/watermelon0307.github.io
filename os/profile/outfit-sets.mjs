// 多套裝扮：存成一套、一鍵換、白天晚上自動換、綁給某個聊天室、發布成主題。最多 12 套。
import { h, btn, icon, input, list, name, row, switchRow, field } from '../social/kit.mjs';
import { rpc, uuid } from '../social/net.mjs';
import { pickRooms } from '../social/share.mjs';
import { outfit } from './wear.mjs';
import { scene, PARTS, same } from './outfit.mjs';
import { go } from '../social/go.mjs';

const MAX = 12, LINES = [[false, '晚安'], [true, '明天見']];
/** 小小一張真的樣子 */
export const preview = (data, o = {}) => scene(data, { lines: LINES, face: 26, mini: true, ...o });
export function setsPane({ stage, look, take, redraw }) {
  const d = outfit.get(); if (!d) return null; const sets = d.sets || [], auto = d.auto || {}, tz = outfit.tz, on = d.now?.set || sets.find((s) => PARTS.every((k) => same(s.data[k], d.now?.[k])))?.id;   // 剛存起來的那套就是現在穿的
  const store = async () => { if (sets.length >= MAX) return stage.toast('最多 ' + MAX + ' 套，先刪掉一套'); if (!PARTS.some((k) => look()[k])) return stage.toast('先換上喜歡的樣子，再存成一套'); const n = await stage.ask({ title: '存成一套', placeholder: '例如：上班、夜裡', max: 20, ok: '存起來', allowEmpty: false }); if (!n) return; outfit.keep(await rpc('wear_set', { p_id: uuid(), p_name: n, p_data: look() })); redraw(); stage.toast('存好了，點一下就能換'); };
  const put = async (s) => { const p = { set: s.id }; for (const k of PARTS) p[k] = s.data[k] ?? null; take(await rpc('wear', { p_patch: p, p_tz: tz })); stage.toast('換成「' + s.name + '」'); };
  const bind = async (s) => { const to = await pickRooms(stage, { title: '這些聊天室穿「' + s.name + '」', max: 12 }); if (!to) return; for (const r of to) await rpc('wear_room', { p_room: r.id, p_what: 'set', p_set: s.id }); await outfit.pull(); redraw(); stage.toast(to.length > 1 ? to.length + ' 個聊天室會穿這套' : '「' + to[0].name + '」會穿這套'); };
  const menu = (s) => (e) => { e.stopPropagation(); stage.menu(e.currentTarget, [
    { icon: 'pencil', label: '改名', run: () => stage.run(async () => { const n = await stage.ask({ title: '這套的名字', value: s.name, max: 20, allowEmpty: false }); if (n) { outfit.keep(await rpc('wear_set', { p_id: s.id, p_name: n })); redraw(); } })() },
    { icon: 'refresh', label: '換成現在的樣子', run: () => stage.run(async () => { outfit.keep(await rpc('wear_set', { p_id: s.id, p_name: s.name, p_data: look() })); redraw(); stage.toast('更新了'); })() },
    { icon: 'message', label: '指定聊天室', run: () => stage.run(() => bind(s))() },
    s.rooms?.length > 0 && { icon: 'x', label: '取消指定（' + s.rooms.length + '）', run: () => stage.run(async () => { for (const r of s.rooms) await rpc('wear_room', { p_room: r, p_what: 'set', p_set: null }); await outfit.pull(); redraw(); })() },
    { icon: 'store', label: '發布成主題', run: async () => { const { publish } = await import('./workshop.mjs'); publish(stage, { data: s.data, name: s.name }); } }, '-',
    { icon: 'trash', label: '刪除', bad: true, run: () => stage.run(async () => { if (!await stage.confirm({ title: '刪掉「' + s.name + '」', text: '只刪掉這一套，現在穿的不會變' + (s.rooms?.length ? '；指定的 ' + s.rooms.length + ' 個聊天室會改穿平常的樣子' : '') + '。不能復原。', ok: '刪除', danger: true })) return; outfit.keep(await rpc('wear_set_drop', { p_id: s.id })); redraw(); })() }]); };
  const name_ = (id) => sets.find((s) => s.id === id)?.name || '還沒選';
  const keep = async (x) => { take(await rpc('wear_auto', { p_auto: { on: false, from: '07:00', to: '19:00', ...auto, ...x }, p_tz: tz })); };
  const choose = async (k) => { const id = await stage.choose({ title: k === 'day' ? '白天穿' : '晚上穿', value: auto[k], items: sets.map((s) => ({ id: s.id, title: s.name, lead: h('span.of-dot', { style: { '--c': s.data.acc || s.data.bub?.mi || '#A9BCD2' } }) })) }); if (id) await keep({ [k]: id }); };
  const times = async () => { let a = auto.from || '07:00', b = auto.to || '19:00'; const s = stage.sheet({ title: '白天的時間', body: () => h('div.of-tm', field('開始', input({ type: 'time', value: a, label: '白天開始', oninput: (t) => { a = t; } })), field('結束', input({ type: 'time', value: b, label: '白天結束', oninput: (t) => { b = t; } }))), foot: () => btn('存起來', stage.run(async () => { await keep({ from: a, to: b }); s.close(); }), { kind: 'main', block: true }) }); };
  const flip = async (x) => { if (!x) return keep({ on: false }); if (sets.length < 2) { stage.toast('先存兩套，白天晚上各一套'); redraw(); return; } await keep({ on: true, day: auto.day || sets[0].id, night: auto.night || sets[1].id }); };
  return [h('div.of-g.sets', { key: 'sets' }, h('button.of-new', { key: 'new', onclick: stage.run(store) }, icon('plus', 24), h('span', '存現在這套'), sets.length > 0 && h('small', sets.length + '/' + MAX)),
    sets.map((s) => h('div.of-set', { key: s.id, class: on === s.id && 'on' }, h('button.of-sb', { 'aria-pressed': on === s.id, 'aria-label': '換成' + s.name, onclick: stage.run(() => put(s)) }, preview(s.data)), h('div.of-sn', h('button.nm', { tabindex: -1, 'aria-hidden': 'true', onclick: stage.run(() => put(s)) }, name(s.name), s.rooms?.length > 0 && h('small', icon('message', 12), String(s.rooms.length))), h('button.so-ib', { 'aria-label': s.name + '的更多動作', onclick: menu(s) }, icon('more', 18)))))),
  h('div.of-end', { key: 'auto' }, list(switchRow({ title: '白天晚上自動換', on: !!auto.on, onchange: (x) => flip(x).catch((e) => { stage.fail(e); redraw(); }) }), auto.on && [row({ key: 'd', icon: 'sun', title: '白天', value: name_(auto.day), onclick: () => choose('day').catch((e) => stage.fail(e)) }), row({ key: 'n', icon: 'moon', title: '晚上', value: name_(auto.night), onclick: () => choose('night').catch((e) => stage.fail(e)) }), row({ key: 't', icon: 'clock', title: '白天的時間', value: (auto.from || '07:00') + '–' + (auto.to || '19:00'), onclick: times })]),
    list(row({ icon: 'store', title: '主題工坊', onclick: () => go(stage, 'workshop') }),   // 主題工坊放的是聊天裝扮；整個介面的配色在應用市場做、在那裡發布
      row({ icon: 'palette', title: '介面主題', value: '應用市場', onclick: () => window.WOS?.go?.('Market.html') })))];
}
