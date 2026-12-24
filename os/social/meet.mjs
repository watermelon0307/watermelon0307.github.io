// 面對面添加：同一時間輸入一樣四個數字的人，會坐到同一張桌子旁邊。互相點了對方才會成為好友，不用任何定位。
//   伺服器每次回 { id, code, left, people:[{ id, nickname, avatar, state, picked, picked_me }] }；離開這一頁就離座。
//   點一個人，我的手（半條線）就伸過去；對方也點我，兩個半條接起來，就是好友。
import { h, svg, icon, btn, avatar, name, empty, explain, css, time } from './kit.mjs';
import { rpc, me, minor, watch } from './net.mjs';
import { chat, openPerson } from './person.mjs';
import { myCode } from './add.mjs';

const LAST = 300;   // 一桌開五分鐘
const wide = () => document.documentElement.classList.contains('wos-wide');
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* 沒有震動 */ } };
/** 隨機一組：避開伺服器不收的（四個一樣、連號） */
const random = () => { for (;;) { const s = String(crypto.getRandomValues(new Uint16Array(1))[0] % 10000).padStart(4, '0'); if (!/^(.)\1{3}$/.test(s) && !'0123456789012'.includes(s) && !'9876543210987'.includes(s)) return s; } };
/** 我坐在正下方；先到的人坐我對面，再往兩邊坐 */
const seats = (n) => [...Array(n).keys()].slice(1).sort((a, b) => Math.abs(a - n / 2) - Math.abs(b - n / 2) || a - b);
const spot = (i, n, r) => { const a = Math.PI / 2 + i * 2 * Math.PI / n; return [Math.cos(a) * r, Math.sin(a) * r]; };
const move = ([x, y]) => 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';

export async function openMeet(stage) {
  await css(import.meta.url, './reach.css');
  return stage.push((v) => {
    v.title('面對面添加');
    if (minor()) { v.draw(() => empty({ icon: 'shield', title: '面對面添加沒有開放', text: '受保護的帳號用二維碼或好友碼加朋友。', action: { label: '我的二維碼', onclick: () => myCode(stage) } })); return; }
    let code = '', room = null, until = 0, over = false, err = '', busy = false, pair = null, w = null, tick = 0, wanted = new Set();
    const left = () => (over ? 0 : Math.max(0, Math.round((until - performance.now()) / 1000))), others = () => room?.people || [], show = () => { if (v.alive) { v.redraw(); foot(); } };

    // ---- 坐下、更新、離開 ----
    const take = (r) => {
      const was = new Map(others().map((p) => [p.id, p.state])); room = r; until = performance.now() + r.left * 1000;
      const p = r.people.find((x) => x.state === 'friend' && wanted.has(x.id) && was.get(x.id) !== 'friend');
      if (p) { wanted.delete(p.id); pair = { ...p, room: r.room }; buzz([12, 50, 24]); }
      show();
    };
    const enter = async () => {
      busy = true; err = ''; show();
      try {
        const r = await rpc('meet', { p_code: code }); busy = false;
        if (!v.alive) { rpc('meet_act', { p_id: r.id, p_action: 'leave' }).catch(() => {}); return; }
        over = false; wanted = new Set(r.people.filter((p) => p.picked).map((p) => p.id)); buzz(10); take(r); listen(); count();
      } catch (e) { busy = false; err = explain(e); buzz([18, 40, 18]); show(); }
    };
    const ended = () => { over = true; w?.stop(); w = null; clearTimeout(tick); show(); };
    const listen = () => {
      w?.stop();
      w = watch(['meet'], async () => {
        const id = room?.id; if (!id || over) return;
        try { const r = await rpc('meet_act', { p_id: id, p_action: 'get' }); if (v.alive && room?.id === id && !over) take(r); } catch (e) { if (e.code === 'LINK_GONE') ended(); else throw e; }
      }, { live: 8000, poll: 2500 });
    };
    const count = () => { clearTimeout(tick); if (!v.alive || !room || over) return; if (left() <= 0) { ended(); return; } if (!pair) v.redraw(); tick = setTimeout(count, document.hidden ? 5000 : 1000); };
    // 整個 App 被關掉時這一頁的連線會跟著斷，離座要請外殼代送
    const bye = () => { if (!room || over) return; over = true; (window.top.WarmthLink || window.WarmthLink).rpc('meet_act', { p_id: room.id, p_action: 'leave' }).catch(() => {}); };
    addEventListener('pagehide', bye); v.on(() => { removeEventListener('pagehide', bye); w?.stop(); clearTimeout(tick); bye(); });

    // ---- 按鍵 ----
    const press = (k) => {
      if (busy || room) return; buzz(6); const old = err ? '' : code;
      code = k === 'any' ? random() : k === 'del' ? old.slice(0, -1) : (old + k).slice(0, 4); err = ''; v.redraw();
      if (code.length === 4) { const c = code; setTimeout(() => { if (v.alive && code === c && !busy && !room) enter(); }, k === 'any' ? 360 : 160); }
    };
    v.el.addEventListener('keydown', (e) => { if (room || stage.layers.length || e.metaKey || e.ctrlKey || e.altKey) return; if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); });
    const keys = () => h('div.re-keys', { key: 'keys', role: 'group', 'aria-label': '數字鍵' }, [...'123456789'].map((k) => h('button', { key: k, onclick: () => press(k) }, k)),
      h('button', { key: 'any', onclick: () => press('any'), 'aria-label': '隨機一組' }, icon('shuffle', 22)), h('button', { key: '0', onclick: () => press('0') }, '0'), h('button', { key: 'del', onclick: () => press('del'), 'aria-label': '刪掉一個' }, icon('arrow-left', 24)));

    // ---- 點人 ----
    const tap = (p) => stage.run(async () => {
      if (pair || over) return; if (p.state === 'friend') { openPerson(stage, { id: p.id }); return; } if (p.picked) return;
      p.picked = true; wanted.add(p.id); buzz(10); v.redraw();
      try { take(await rpc('meet_act', { p_id: room.id, p_action: 'pick', p_user: p.id })); }
      catch (e) { p.picked = false; wanted.delete(p.id); if (e.code === 'LINK_GONE') ended(); else { v.redraw(); throw e; } }
    });
    const talk = stage.run(async () => chat(pair.room || (await rpc('direct', { p_friend: pair.id })).room));
    const foot = () => (pair ? v.foot(btn('繼續加人', () => { pair = null; show(); }), btn('傳訊息', talk, { kind: 'main' }))
      : over ? v.foot(btn('換一組', () => { room = null; over = false; code = ''; show(); }), btn('再開一次', () => { room = null; over = false; enter(); }, { kind: 'main' })) : v.foot());
    const line = () => {
      if (err) return h('span.bad', err);
      if (pair) return ['和', h('b', name(pair.nickname)), '成為好友'];
      if (over) return '時間到了';
      if (!room) return '和對方輸入一樣的四個數字';
      const eager = others().find((p) => p.picked_me && !p.picked && p.state !== 'friend'), wait = others().find((p) => p.picked && p.state !== 'friend');
      return eager ? [h('b', name(eager.nickname)), '想加你，點一下就是好友'] : wait ? ['等', h('b', name(wait.nickname)), '也點你'] : others().length ? '點一下認識的人' : '等對方坐下來';
    };

    // ---- 桌子：全部以圓心為原點 ----
    const table = () => {
      const on = !!room, H = v.el.offsetHeight || 844, k = on ? (wide() ? 1.3 : 1) : Math.max(.7, Math.min(wide() ? 1.3 : 1, (H - 420) / 320));   // 矮的手機：桌子縮小，數字鍵不縮
      const people = others(), n = Math.max(6, people.length + 1), d = (!on ? 36 : n > 9 ? 44 : 58) * k, R = 102 * k, r = R + d / 2 + 13 * k, side = Math.round(2 * (r + d / 2) + (on ? 42 : 4)), half = side / 2;
      const order = seats(n), seat = (p, j) => order[j], empties = order.filter((i) => !people[order.indexOf(i)] || people[order.indexOf(i)].id === pair?.id);
      // 從 a 往 b 伸出的半條線。越是坐對面，越往旁邊繞，才不會被桌子中間的號碼牌擋住
      const hand = (key, a, b, cls) => {
        const q = R - 5 * k, [x1, y1] = spot(a, n, q), [x2, y2] = spot(b, n, q), mx = x1 + x2, my = y1 + y2, far = Math.max(0, 1 - Math.hypot(mx, my) / q) * q * 1.12, side = (a || b) < n / 2 ? -1 : 1;
        return svg('path.re-hand', { key, class: cls, pathLength: 1, d: 'M' + [x1, y1, mx * .6 + side * far, my * .6, x2, y2].map((x) => x.toFixed(1)).join(' ').replace(/^(\S+ \S+) (\S+ \S+) /, '$1Q$2 ') });
      };
      return h('div.re-table', { key: 'table', class: [on && 'on', over && 'over', pair && 'paired'], style: { width: side + 'px', height: side + 'px' } },
        svg('svg', { viewBox: `${-half} ${-half} ${side} ${side}`, 'data-so': '', 'aria-hidden': 'true' },
          svg('circle.top', { cx: 0, cy: 0, r: R }), svg('circle.lip', { cx: 0, cy: 0, r: R - 8 * k }),
          on && svg('circle.re-ring', { cx: 0, cy: 0, r: R - 8 * k, pathLength: 1, transform: 'rotate(-90)', style: { strokeDashoffset: String(1 - left() / LAST) } }),
          on && !over && !pair && people.flatMap((p, j) => (p.state === 'friend' ? [] : [p.picked && hand('a' + p.id, 0, seat(p, j), 'mine'), p.picked_me && hand('b' + p.id, seat(p, j), 0)]))),
        empties.map((i) => h('i.re-stool', { key: 's' + i, style: { transform: move(spot(i, n, r)), '--d': Math.min(d, 40 * k) + 'px' } })),
        h('div.re-seat', { key: 'me', style: { transform: move(spot(0, n, r)), '--d': d + 'px' } }, on && !pair ? avatar(me(), d) : h('i.re-stool.me', { style: { '--d': Math.min(d, 40 * k) + 'px' } })),
        people.map((p, j) => { const at = spot(seat(p, j), n, r), pal = p.state === 'friend'; return h('button.re-seat', { key: p.id, class: [at[1] < 0 && 'high', !pal && p.picked && 'mine', !pal && p.picked_me && 'keen', pair?.id === p.id && 'gone'], style: { transform: move(at), '--d': d + 'px' }, onclick: tap(p), 'aria-label': p.nickname + (pal ? '，已經是好友' : p.picked ? '，等對方點你' : p.picked_me ? '，想加你' : '') }, h('span.re-sit', avatar(p, d), h('small', pal && icon('check', 12), name(p.nickname, { class: 'so-clip' })))); }),
        pair ? h('div.re-pair', { key: 'pair' }, avatar(me(), 76 * k), avatar(pair, 76 * k))
          : h('div.re-plate', { key: 'plate' + (err ? 'x' : ''), class: [err && 'no', busy && 'busy'], role: 'img', 'aria-label': code ? '數字 ' + [...code].join(' ') : '還沒輸入數字' }, [0, 1, 2, 3].map((i) => h('i', { class: code[i] && 'on' }, code[i] || ''))),
        pair && h('i.re-wave', { key: 'wave', style: { width: 2 * R + 'px', height: 2 * R + 'px', margin: -R + 'px' } }));
    };
    v.draw(() => h('div.re-meet', { class: [room && 'on', (pair || over) && 'foot'] }, h('div.re-scene', { key: 'scene' }, table(), h('p.re-line', { key: 'line', role: 'status' }, line()), room && (pair ? h('small.re-left.day', { key: 'day' }, time.dayKey().replaceAll('-', '.')) : h('small.re-left', { key: 'left', role: 'timer' }, over ? '' : time.track(left())))), !room && keys()));
    const again = () => v.redraw(); addEventListener('resize', again); v.on(() => removeEventListener('resize', again));
  });
}
