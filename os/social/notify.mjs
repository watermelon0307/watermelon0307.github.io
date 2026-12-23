// 通知：這台收不收、哪些要提醒、夜間不打擾、內容露出多少、鈴聲。
//   openNotify(stage)
// 伺服器照 prefs 'notify' 決定要不要推播：{ message, request, moment, group, mini, special, quiet, from, to, tz, plain }，沒寫的都當作開著。
// 餘溫開著時的橫幅、角色訊息看這台的設定（YWPreferences），夜間不打擾兩邊一起改。
import { h, svg, btn, row, list, section, switchRow, field, input, waiting } from './kit.mjs';
import { css } from './dom.mjs';
import { prefs } from './net.mjs';
import { go } from './go.mjs';
import { inApp } from './account.mjs';
import { iris } from './safety.mjs';
import { local, saveLocal, mirror, zone } from './quiet.mjs';
await css(import.meta.url, './safety.css');

const KINDS = [['message', '訊息'], ['request', '好友申請'], ['moment', '朋友圈'], ['group', '群組公告與申請'], ['mini', '日程與小程式'], ['special', '紀念日']];
const bridge = () => { try { return window.top.YWDevice || window.YWDevice || null; } catch { return null; } };

const chime = (on) => svg('svg', { class: 'sf-bell' + (on ? ' on' : ''), viewBox: '0 0 320 116', 'data-so': '', 'aria-hidden': 'true' }, iris(), svg('path', { d: 'M-14 14C60 26 118 22 160 18S262 10 334 20' }),
  [[84, 22, 12, 'b', 26], [160, 18, 22, '', 40], [238, 14, 10, 'c', 22]].map(([x, y, r, k, l]) => svg('g', { class: 'sw ' + k }, svg('path', { d: `M${x} ${y}v${12 + r * .5}` }), svg('path', { class: 'bk', d: `M${x - r} ${y + 12 + r * 1.7}c0-${r * 1.5} ${r * .35}-${r * 1.2} ${r}-${r * 1.2}s${r} -${r * .3} ${r} ${r * 1.2}c0 ${r * .22}-${2 * r} ${r * .22}-${2 * r} 0z` }), svg('path', { d: `M${x} ${y + 12 + r * 1.3}v${l * .55}` }), svg('path', { class: 'bk', d: `M${x - r * .32} ${y + 12 + r * 1.3 + l * .55}h${r * .64}v${l * .62}l-${r * .32}-${r * .24}-${r * .32} ${r * .24}z` }))));

export function openNotify(stage) {
  let n = null, dev = null, busy = false;
  return stage.push((v) => {
    v.title('通知');
    const status = async () => { try { dev = (await bridge()?.notify?.status?.()) || { permission: 'unsupported' }; } catch { dev = { permission: 'unsupported' }; } if (v.alive) { v.redraw(); foot(); } };
    const load = async () => { n = (await prefs.get('notify').catch(() => null)) || {}; mirror().catch(() => {}); await status(); };
    const put = (patch) => { n = { ...n, ...patch }; prefs.set('notify', n); v.redraw(); };
    const keep = (patch) => { if (!saveLocal(patch)) throw new Error('沒有存成功，請再試一次'); v.redraw(); };
    const on = () => ['webpush', 'native', 'fcm', 'apns'].includes(dev?.channel);
    const ok = () => dev?.permission === 'granted';
    const enable = stage.run(async () => {
      busy = true; try { const r = await bridge().notify.enable(); if (r && r.ok === false) throw Object.assign(new Error(r.message || r.why || '沒有開啟成功，請再試一次'), { code: r.code === 'cancel' ? 'CANCEL' : 'LINK_LATER' }); saveLocal({ notify: true }); stage.toast('已開啟通知'); } finally { busy = false; await status(); }
    });
    const hours = stage.run(async () => {
      const l = local(), d = { a: l.fromTxt, b: l.toTxt };
      const s = stage.sheet({ title: '夜間勿擾', body: () => h('div.sf-two', field('開始', input({ type: 'time', value: d.a, label: '開始', oninput: (t) => { d.a = t; } })), field('結束', input({ type: 'time', value: d.b, label: '結束', oninput: (t) => { d.b = t; } }))), foot: (s) => btn('儲存', () => { if (!d.a || !d.b || d.a === d.b) { stage.toast('開始和結束不能一樣'); return; } s.close(true); }, { kind: 'main' }) });
      if ((await s.done) !== true) return; keep({ dnd: true, dndFrom: d.a, dndTo: d.b }); put({ quiet: true, from: d.a, to: d.b, tz: zone() });
    });
    const foot = () => v.foot(dev && !on() && !(inApp() && ok()) && dev.permission !== 'denied' && dev.permission !== 'unsupported' && btn('開啟通知', enable, { kind: 'main', disabled: busy }));
    v.draw(() => {
      if (!n || !dev) return waiting();
      const l = local(), live = on() || ok(), no = dev.permission === 'denied', iPhone = /iPhone|iPad/.test(navigator.userAgent) && !inApp() && dev.permission === 'unsupported';
      return [
        h('div.sf-head', { key: 'h' }, chime(live && l.notify), h('h2', on() ? '這台會收到通知' : ok() ? '僅在開啟餘溫時提醒' : no ? '系統已關閉通知' : '這台還沒開啟通知'),
          !on() && h('p', no ? '請到系統或瀏覽器設定允許餘溫傳送通知。' : iPhone ? '先把餘溫加入主畫面，再從主畫面開啟。' : dev.permission === 'unsupported' ? '這個瀏覽器不支援背景通知。' : ok() ? (inApp() ? 'App 關閉時收不到好友訊息。' : '關閉餘溫後收不到，可再開啟一次。') : '關閉餘溫時，也能收到好友訊息。')),
        section('通知項目', { key: 'k' }, list(KINDS.map(([k, title]) => switchRow({ key: k, title, on: n[k] !== false, onchange: (x) => put({ [k]: x }) })))),
        section('勿擾與隱私', { key: 'p' }, list(
          switchRow({ key: 'q', title: '夜間勿擾', on: l.dnd, onchange: (x) => { keep({ dnd: x }); put({ quiet: x, from: l.fromTxt, to: l.toTxt, tz: zone() }); } }),
          l.dnd && row({ key: 'qh', title: '勿擾時段', value: l.fromTxt + ' – ' + l.toTxt, onclick: hours }),
          switchRow({ key: 'c', title: '橫幅顯示內容', on: l.preview !== 'name', onchange: (x) => keep({ preview: x ? 'full' : 'name' }) }),
          switchRow({ key: 'pl', title: '背景通知隱藏名字', sub: n.plain ? '僅顯示「有新的通知」' : null, on: !!n.plain, onchange: (x) => put({ plain: x }) }))),
        section(null, { key: 'r' }, list(row({ key: 'ri', title: '鈴聲', onclick: () => go(stage, 'rings') }), row({ key: 'ch', title: '角色通知', onclick: () => window.WOS?.go?.('Settings.dc.html#notify') }))),
        h('div.sf-gap', { key: 'gap' })
      ];
    });
    load(); v.onShow(status); v.on(prefs.on('notify', () => { n = prefs.peek('notify') || {}; if (v.alive) v.redraw(); }));
  });
}
