// 面對面添加：在同一個地方的人輸入相同的四位數，互相看得到；兩邊都點了才成為好友。
//   openMeet(stage)
// 一定要成立的事：
// · 不用定位。只認數字，一組五分鐘就結束（伺服器決定時間）；離開這一頁，別人馬上看不到我。
// · 只有我點不算：要對方也點。未成年帳號不提供（伺服器也會擋）。
import { h, icon, btn, avatar, empty, explain, name, nameOf, time, css } from './kit.mjs';
import { rpc, me, minor, watch } from './net.mjs';
import { befriended } from './person.mjs';
await css(import.meta.url, './meet.css');

export function openMeet(stage) {
  let code = '', busy = false, err = '', room = null, end = 0, over = false, gone = 0, timer = 0;
  return stage.push((v) => {
    v.title('面對面添加');
    if (minor()) { v.draw(() => empty({ icon: 'shield-check', title: '此帳號不提供', text: '未成年帳號請用二維碼加好友', action: { label: '我的二維碼', kind: 'ghost', onclick: () => import('./add.mjs').then((m) => m.myCode(stage)) } })); return; }
    const leave = () => { if (room && !over) rpc('meet_act', { p_id: room.id, p_action: 'leave' }).catch(() => {}); room = null; };
    const stop = () => { clearInterval(timer); timer = 0; };
    const take = (r) => {   // 伺服器給的是剩幾秒，不跟這台裝置的時鐘比
      const was = new Set((room?.people || []).filter((p) => p.state !== 'friend').map((p) => p.id));   // 剛才還不是好友的人；本來就是好友的不用再恭喜
      room = r; end = performance.now() + r.left * 1000; over = r.left <= 0;
      const made = r.people.find((p) => p.state === 'friend' && was.has(p.id));
      if (made) { try { navigator.vibrate?.(35); } catch { /* 沒有震動 */ } befriended(stage, r.room || made.room); }
    };
    const enter = async () => {
      busy = true; err = ''; v.redraw();
      try { const r = await rpc('meet', { p_code: code }); if (!v.alive) { rpc('meet_act', { p_id: r.id, p_action: 'leave' }).catch(() => {}); return; } take(r); gone = 0; stop(); timer = setInterval(tick, 500); }
      catch (e) { err = explain(e); code = ''; }
      busy = false; if (v.alive) v.redraw();
    };
    const refresh = async () => { if (!room || over) return; const id = room.id; try { const r = await rpc('meet_act', { p_id: id, p_action: 'get' }); if (v.alive && room?.id === id) { take(r); v.redraw(); } } catch (e) { if (e.code === 'LINK_GONE') { finish(); return; } throw e; } };
    const finish = () => { over = true; stop(); v.redraw(); };
    const tick = () => { const s = Math.max(0, Math.ceil((end - performance.now()) / 1000)); if (!s) finish(); else if (s !== gone) { gone = s; const el = v.inner.querySelector('.mt-left'); if (el) el.textContent = time.track(s); } };
    const key = (k) => { if (busy || room) return; err = ''; code = k === '<' ? code.slice(0, -1) : (code + k).slice(0, 4); v.redraw(); if (code.length === 4) enter(); };
    const pick = (p) => stage.run(async () => { take(await rpc('meet_act', { p_id: room.id, p_action: 'pick', p_user: p.id })); v.redraw(); });
    const again = () => { leave(); stop(); code = ''; over = false; v.redraw(); };

    const cells = () => h('div.mt-code', { key: 'code', role: 'status', 'aria-label': '已輸入 ' + code.length + ' 個數字', class: busy && 'busy' }, [0, 1, 2, 3].map((i) => h('span', { key: i, class: [code[i] && 'has', i === code.length && 'now'] }, code[i] || '')));
    const pad = () => h('div.mt-pad', { key: 'pad' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'].map((k) => (k ? h('button', { key: k, class: k === '<' && 'del', 'aria-label': k === '<' ? '刪除' : k, disabled: k === '<' && !code, onclick: () => key(k) }, k === '<' ? icon('backspace', 26) : k) : h('i', { key: 'gap' }))));
    const person = (p) => h('div.mt-one', { key: p.id }, avatar(p, 76), h('b.so-clip', name(nameOf(p))),
      p.state === 'friend' ? h('span.mt-ok', icon('check', 16), '已是好友') : p.picked ? h('span.mt-ok', '等待對方') : btn(p.picked_me ? '接受' : '加好友', pick(p), { small: true, kind: p.picked_me ? 'main' : 'soft', disabled: over, label: (p.picked_me ? '接受 ' : '加好友：') + nameOf(p) }));

    v.draw(() => {
      if (!room) { v.foot(); return h('div.mt-in', { key: 'in' }, h('div.mt-lead', h('h2', '輸入相同四位數'), h('p', { class: err && 'err', role: err ? 'alert' : undefined }, err || '不使用定位，僅同數字的人可見')), cells(), pad()); }
      const P = room.people;
      v.foot(btn(over ? '重新配對' : '換一組數字', again, { block: true, kind: over ? 'main' : 'ghost' }));
      return [h('div.mt-head', { key: 'head' }, h('p.no', { 'aria-label': '數字 ' + room.code }, [...room.code].map((c, i) => h('span', { key: i }, c))), h('p.sub', over ? '配對已結束' : ['剩 ', h('span.mt-left', { key: 'left', keep: true }, time.track(gone || room.left))])),
        P.length ? h('div.mt-people', { key: 'people', class: P.length === 1 && 'solo' }, P.map(person)) : h('div.mt-wait', { key: 'wait', class: over && 'over' }, !over && [h('i'), h('i')], avatar(me(), 84), h('p', over ? '沒有遇到其他人' : '等待朋友加入'))];
    });
    const typed = (e) => { if (stage.top !== v || stage.layers.length || e.ctrlKey || e.metaKey) return; if (/^\d$/.test(e.key)) key(e.key); else if (e.key === 'Backspace') key('<'); };
    document.addEventListener('keydown', typed); v.on(() => { document.removeEventListener('keydown', typed); stop(); leave(); });
    v.on(watch(['meet'], refresh, { live: 15000, poll: 3000 }).stop);
  });
}
