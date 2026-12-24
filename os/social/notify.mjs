// 通知：這台裝置收不收得到、什麼時候不要吵、哪些事要通知、哪些聊天室安靜。
// 設定跟著帳號走（prefs 的 notify），伺服器送推播之前會看（20270312 的 __due、__push、__sent）；這台裝置的訂閱由外殼的 YWDevice 管。
import { h, icon, name, nameOf, btn, row, list, section, switchRow, toggle, broken, css, time } from './kit.mjs';
import { rpc, prefs, watch, maybe } from './net.mjs';

const KINDS = [
  ['聊天', [['message', '訊息'], ['mention', '提到我', '有人 @ 你，或回覆你說的話'], ['special', '特別關注', '他們傳來的訊息和新動態'], ['group', '群組', '群公告、入群申請']]],
  ['好友', [['request', '好友申請', '還有共同暱稱和紀念日的邀請'], ['moment', '動態互動', '回應、留言、提到你'], ['home', '主頁和匿名箱', '字條、回答、新的信'], ['gift', '禮物']]],
  ['約好的事', [['mini', '小程式', '日曆、交換日記、時間膠囊'], ['remind', '提醒', '你設的提醒、生日、尾款']]]
];
const ICON = new URL('../../icons/icon-96.png', import.meta.url).href, STEP = 15;
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } };
const zoneName = (tz) => { try { return new Intl.DateTimeFormat('zh-TW', { timeZone: tz, timeZoneName: 'long' }).formatToParts(new Date()).find((x) => x.type === 'timeZoneName').value; } catch { return tz; } };
/** 那個時區現在幾點幾分（從 0 點算的分鐘）：出國的時候，勿擾還是照原本的時區算 */
const nowIn = (tz) => { try { return mins(new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())); } catch { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); } };
const mins = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? (+m[1] * 60 + +m[2]) % 1440 : 0; };
const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const along = (m) => ((m + 720) % 1440) / 14.4;   // 一條從中午到隔天中午的線：夜裡在正中間，% 位置
const inside = (m, a, b) => (a < b ? m >= a && m < b : m >= a || m < b);

const Y = () => { try { return window.top.YWDevice || null; } catch { return null; } }, S = () => { try { return window.top.YWPushSched || null; } catch { return null; } };
/** 這台裝置現在的情形，一個字 */
async function sense() {
  const y = Y(), i = y?.info; if (!y) return 'none';
  if (i.native) return 'native';
  if (i.inApp) return 'inapp';
  if (i.os === 'ios' && i.osVersion && i.osVersion < 16.4) return 'old';
  if (i.os === 'ios' && !i.standalone) return 'install';
  const [caps, st] = await Promise.all([y.capabilities({ fresh: true }), y.notify.status()]), c = caps.push || {}, want = y.privacy.chosen('push');
  if (c.level === 'no' || st.permission === 'unsupported') return 'none';
  if (st.permission === 'denied') return 'denied';
  if (y.privacy.paused) return 'paused';
  if (c.unavailable) return 'down';
  if (st.permission !== 'granted' || !want) return 'off';
  if (st.channel !== 'webpush') return 'lost';
  // 推播服務退件幾次，伺服器就把這台的訂閱刪了，這台自己不會知道
  const r = await maybe(rpc('push_here', { p_device: S()?.deviceId?.() || '' }), {}).catch(() => ({}));
  return r.on === false ? 'lost' : 'on';
}

export async function openNotify(stage) {
  await css(import.meta.url, './account.css');
  return stage.push((v) => {
    v.title('通知');
    let state = '', rooms = null, hold = null, old = false;   // hold＝正在拖的勿擾時段；old＝伺服器還沒更新，設定存不了也沒有人看
    const set = () => prefs.peek('notify', {}) || {}, save = (patch) => { prefs.set('notify', { ...set(), ...patch }); v.redraw(); };
    const quiet = () => ({ on: false, from: '23:00', to: '07:00', tz: zone(), except: true, remind: true, ...set().quiet, ...hold });
    const keep = (patch) => save({ quiet: { ...quiet(), ...patch } });
    const loud = (key, on) => save({ loud: { ...set().loud, [key]: on } });
    const look = async () => { const s = await sense(); if (v.alive) { state = s; v.redraw(); } };
    const load = async () => { const r = await rpc('rooms'); if (v.alive) { old = !r.channels; rooms = r; v.redraw(); } };

    // ---- 這台裝置 ----
    const enable = stage.run(() => Y().notify.enable().then(async (r) => {   // 系統的「允許通知」只認按下去的那一下，前面不能先等別的
      if (r.ok) { Y().privacy.set('push', true); S()?.run?.(); stage.toast('通知打開了'); } else stage.toast(r.code === 'cancel' ? '沒有按允許，通知還是關著' : r.code === 'denied' ? '系統不讓餘溫通知你' : '通知服務現在連不上，晚點再試一次');
      await look();
    }));
    const test = stage.run(async () => { const r = await S().test(); if (r && r.ok === false) { stage.toast('沒有送出去，等一下再試'); await look(); } else stage.toast('送出去了，幾秒內會跳出來'); });
    const mute = () => { Y().privacy.set('push', false); state = 'off'; v.redraw(); stage.toast('這台不會再跳通知，角色的也是', { action: { label: '復原', run: () => { Y().privacy.set('push', true); setTimeout(look, 1200); } } }); };
    const os = Y()?.info?.os;
    const SAY = {
      on: '不會寫出你們說了什麼', off: '這台還沒打開通知', install: (Y()?.info?.device === 'tablet' ? 'iPad' : 'iPhone') + ' 要先把餘溫加到主畫面\n再從主畫面打開，才收得到通知', inapp: '這是別的 App 裡的網頁，收不到通知\n先用' + (os === 'ios' ? ' Safari ' : '瀏覽器') + '打開餘溫',
      old: 'iOS 16.4 以後才收得到，更新系統就可以', none: '這個瀏覽器收不到通知\n可以改用 Chrome、Edge 或 Safari', native: 'App 版關著的時候，還收不到好友的通知', paused: '「這台手機」的功能全部暫停了，通知也是',
      down: '通知服務現在連不上，晚點再看一次', lost: '這台的通知斷了，重新連接就好',
      denied: os === 'ios' ? '通知被關掉了\n到「設定 › 通知 › 餘溫」打開「允許通知」' : os === 'android' ? '通知被關掉了\n長按主畫面的餘溫，到「應用程式資訊 › 通知」打開' : '通知被瀏覽器擋住了\n點網址列左邊的圖示，把通知改成允許'
    };
    const DO = {
      off: ['開啟通知', enable, 'main'], lost: ['重新連接', enable, 'main'], install: ['怎麼加到主畫面', () => Y().permission.request('install'), 'main'], paused: ['去恢復', () => window.WOS?.go('Device.html'), 'main'],
      denied: ['改好了，再看一次', stage.run(look)], down: ['再看一次', stage.run(look)]
    };

    // ---- 勿擾時段：抓兩頭改時間，抓中間整段移 ----
    const grab = (which) => (e) => {
      const el = e.currentTarget, box = el.closest('.ac-band').getBoundingClientRect(), q = quiet(), a = mins(q.from), b = mins(q.to), x0 = e.clientX; if (e.button) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
      const by = (ev) => Math.round((ev.clientX - x0) / box.width * 1440 / STEP) * STEP, turn = (m, d) => ((Math.round(m / STEP) * STEP + d) % 1440 + 1440) % 1440;
      const move = (ev) => { const d = by(ev), from = which === 'to' ? a : turn(a, d), to = which === 'from' ? b : turn(b, d); if (from !== to) { hold = { from: hhmm(from), to: hhmm(to) }; v.redraw.now(); } };
      const end = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); const h_ = hold; hold = null; if (h_) keep(h_); };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    };
    const nudge = (which) => (e) => { const d = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP }[e.key]; if (!d) return; e.preventDefault(); const q = quiet(), n = hhmm(((mins(q[which]) + d) % 1440 + 1440) % 1440), o = which === 'from' ? 'to' : 'from'; if (n !== q[o]) keep({ [which]: n }); };
    const band = (q, now) => {
      const a = mins(q.from), b = mins(q.to), x = along(a), y = along(b), long = ((b - a + 1440) % 1440), seg = x < y ? [[x, y]] : [[x, 100], [0, y]].filter(([l, r]) => r > l);
      const end = (which, m, label) => h('button.ac-end', { key: which, class: which, role: 'slider', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 1439, 'aria-valuenow': m, 'aria-valuetext': hhmm(m), style: { left: along(m) + '%' }, 'data-no-press': '', onpointerdown: grab(which), onkeydown: nudge(which) });
      return h('div.ac-day', { key: 'day' },
        h('div.ac-band', { role: 'group', 'aria-label': `勿擾時段，${q.from} 到 ${q.to}` },
          seg.map(([l, r], i) => h('div.ac-seg', { key: 's' + i, class: [seg.length > 1 && (i ? 'to' : 'from')], style: { left: l + '%', width: r - l + '%' }, onpointerdown: grab('both') }, r - l > 24 && [icon('moon', 15), h('span', time.span(long * 60e3))])),
          h('i.ac-now', { key: 'now', style: { left: along(now) + '%' }, 'aria-hidden': 'true' }), end('from', a, '勿擾開始'), end('to', b, '勿擾結束')),
        h('div.ac-hours', { 'aria-hidden': 'true' }, [12, 18, 0, 6, 12].map((n) => h('span', n))));
    };
    const pickTime = (q, key, label) => h('label.ac-hm', { key, class: key }, h('small', label), h('b', q[key]),
      h('input', { type: 'time', value: q[key], 'aria-label': '勿擾' + (key === 'from' ? '開始' : '結束') + '的時間', onclick: (e) => { try { e.currentTarget.showPicker?.(); } catch { /* 這個瀏覽器自己會打開 */ } }, onchange: (e) => { if (e.currentTarget.value) keep({ [key]: e.currentTarget.value }); } }));

    // ---- 靜音的聊天室 ----
    const calm = () => {
      if (!rooms) return []; const by = new Map(rooms.rooms.map((r) => [r.id, r])), title = (r) => (r.kind === 'direct' ? nameOf(r.peer) : r.name);
      return [...rooms.rooms.filter((r) => r.muted).map((r) => ({ id: r.id, title: title(r), who: r.peer || { id: r.id, nick: r.name, avatar: r.avatar }, group: r.kind === 'group' })),
        ...rooms.channels.filter((c) => c.muted && !by.get(c.parent)?.muted).map((c) => ({ id: c.id, title: c.name, sub: by.get(c.parent)?.name, who: { id: c.parent, nick: by.get(c.parent)?.name, avatar: by.get(c.parent)?.avatar }, group: true }))];
    };
    const wake = (r) => stage.run(async () => { await rpc('room_update', { p_room: r.id, p_patch: { muted: false } }); await load(); stage.toast(r.title + ' 會再通知你', { action: { label: '復原', run: stage.run(async () => { await rpc('room_update', { p_room: r.id, p_patch: { muted: true } }); await load(); }) } }); });

    v.draw(() => {
      if (old) { v.foot(); return broken({ code: 'MISSING' }, load); }
      const p = set(), q = quiet(), d = new Date(), now = nowIn(q.tz), hush = q.on && q.from !== q.to && inside(now, mins(q.from), mins(q.to)), pal = rooms?.rooms.find((r) => r.kind === 'direct')?.peer, quietly = calm(), act = DO[state];
      v.foot(act ? btn(act[0], act[1], { kind: act[2], key: state }) : null);
      return h('div.ac-nt',
        h('div.a', { key: 'a' },
          h('div.ac-lock', { key: 'lock' },
            h('p', time.date(d) + ' ' + time.weekday(d)), h('b', time.clock(d)),
            h('div.ac-ban', { class: state && state !== 'on' ? 'off' : '' }, h('img', { src: ICON }), h('span.x', h('b.so-clip', name(pal ? nameOf(pal) : '你的好友')), h('span', '傳了一則訊息')), h('time', '現在')),
            h('p.say', { role: 'status' }, state === 'on' && hush ? '現在勿擾，' + q.to + ' 才會送來' : SAY[state] || ''),
            state === 'on' && h('div.do', btn('傳一則試試', test, { small: true, key: 'test' }), btn('關掉這台的', mute, { small: true, kind: 'text', key: 'mute' }))),
          h('section.so-card.ac-quiet', { key: 'quiet', class: q.on ? 'on' : '', 'aria-label': '勿擾時段' },
            h('header', h('h2', '勿擾時段'), toggle(q.on, (on) => keep({ on, tz: on ? zone() || q.tz : q.tz }), '勿擾時段')),
            q.on ? [
              h('div.ac-two', { key: 'two' }, pickTime(q, 'from', '從'), pickTime(q, 'to', '到')), band(q, now),
              h('p.ac-fine', { key: 'say' }, q.from === q.to ? '開始和結束一樣，等於沒有勿擾。' : '通知留到 ' + q.to + ' 一起送來。', q.tz && zone() && q.tz !== zone() && [' 照' + zoneName(q.tz) + '算。', h('button', { onclick: () => keep({ tz: zone() }) }, '改成這裡的時間')]),
              h('p.k', { key: 'k' }, '這兩種照樣通知'),
              list(switchRow({ key: 'except', title: '特別關注', label: '勿擾時特別關注照樣通知', on: q.except !== false, onchange: (on) => keep({ except: on }) }), switchRow({ key: 'remind', title: '自己的提醒', label: '勿擾時自己的提醒照樣通知', on: q.remind !== false, onchange: (on) => keep({ remind: on }) }))
            ] : h('p.ac-fine', { key: 'off' }, '睡覺的時候不響，醒來一起送到。'))),
        h('div.b', { key: 'b' },
          KINDS.map(([title, kinds]) => section(title, { key: title }, list(kinds.map(([k, t, sub]) => row({ key: k, title: t, sub, checked: p[k] !== false, onclick: () => save({ [k]: p[k] === false }) }))))),
          section('靜音的聊天', { key: 'calm', note: rooms && !quietly.length ? '現在沒有靜音的聊天。' : null },
            list(quietly.map((r) => row({ key: r.id, person: r.who, size: 36, group: r.group, title: name(r.title), sub: r.sub, end: btn('解除', wake(r), { small: true, label: '解除靜音，' + r.title }) })),
              switchRow({ key: 'l1', title: '提到我還是要通知', on: !!p.loud?.mention, onchange: (on) => loud('mention', on) }), switchRow({ key: 'l2', title: '特別關注還是要通知', on: !!p.loud?.special, onchange: (on) => loud('special', on) }))),
          section('', { key: 'ta' }, list(row({ title: '角色的通知', sub: '鈴聲、預覽、角色的深夜勿擾', onclick: () => { try { localStorage.setItem('warmth.settings.open', 'notify'); } catch { /* 存不了就開到設定的第一頁 */ } window.WOS?.go('Settings.dc.html#notify'); } })))));
    });
    look(); load().catch(() => {}); prefs.get('notify').then(() => v.redraw());
    v.on(prefs.on('notify', () => v.redraw())); v.on(watch(['list'], load).stop); v.onShow(look);
    let beat = 0; const minute = () => { beat = setTimeout(() => { if (!document.hidden) v.redraw(); minute(); }, 60050 - Date.now() % 60000); }; minute(); v.on(() => clearTimeout(beat));   // 上面的時鐘和時間線上的「現在」
    const back = () => { if (!document.hidden) look(); }; document.addEventListener('visibilitychange', back); v.on(() => document.removeEventListener('visibilitychange', back));
    const off = Y()?.on?.('caps', look); v.on(typeof off === 'function' ? off : null);
  });
}
