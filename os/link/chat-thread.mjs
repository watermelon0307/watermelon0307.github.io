// 訊息串：從一則訊息開出去的小聊天。它在伺服器上是一間藏起來的聊天室（見 20270405 檔頭），所以收發、已讀、撤回都用聊天室那一套。
// 主聊天室那一則下面顯示「3 則回覆」；回過話或跟著的人才會收到通知。
//   X.openThread({ msg: 訊息編號 } 或 { id: 訊息串編號, at: 要亮起來的那一則 })；X.openThreads()＝這個聊天室的全部訊息串
import { h, icon, iconBtn, avatar, avatars, name, row, list, empty, waiting, broken, time } from '../social/kit.mjs';
import { rpc, gist } from '../social/net.mjs';

export default function (X) {
  const { L, S } = X, person = (C, id) => ({ id, nickname: X.memName(id), avatar: C.mem[id]?.avatar });
  X.menu(({ C, m, push }) => { if (m.room === C.id && !m.pending) push(m.thread ? '看訊息串' : '訊息串', () => X.openThread({ msg: m.id }), { id: 'thread', icon: 'messages' }); });
  const fresh = (C, t) => !!C.mine?.threads.find((x) => x.id === t.id)?.unread;
  X.salt((m, C) => (m.thread ? m.thread.n + '.' + m.thread.at + (fresh(C, m.thread) ? 'u' : '') : ''));
  X.look((node, m, C) => {
    const t = m.thread, col = t && m.room === C.id && node.querySelector('.lk-col'); if (!col) return; const un = fresh(C, t);
    const chip = h('button.lkc-thread', { 'data-a': 'thread', 'data-id': m.id, class: un && 'new' }, avatars(t.who.map((id) => person(C, id)), 20, 3), h('span', t.n + ' 則回覆'), icon('chevron-right', 14)), st = col.querySelector(':scope > .lk-st');
    if (st) st.before(chip); else col.append(chip);
  });
  X.act('thread', (b) => X.openThread({ msg: Number(b.dataset.id) }));
  X.openThread = (o) => { X.over.open((stage) => thread(stage, S.chat, o)); };
  X.openThreads = () => { X.over.open((stage) => threads(stage, S.chat)); };

  /** 這一頁也跟著聊天主題：同一套類別、同樣的氣泡顏色 */
  function look(v) {
    const LK = window.YWRoomLook; if (!LK || !X.main.classList.contains('cr-room')) return;
    v.el.classList.add('gkr', 'cr-room', ...(X.main.classList.contains('custom-bubbles') ? ['custom-bubbles'] : [])); v.inner.classList.add('cr-list'); v.inner.dataset.shape = LK.shape();
    for (const k of X.main.style) if (k.startsWith('--')) v.el.style.setProperty(k, X.main.style.getPropertyValue(k));
  }
  function thread(stage, C, { msg, id, at } = {}) {
    stage.push((v) => {
      v.title('訊息串'); v.el.classList.add('lkc-th');
      let T = null, err = null, msgs = [], pend = [], watcher = null, older = false, rest = 0, sending = Promise.resolve(); const nodes = new Map(), also = (C.also ||= new Map());
      const inp = h('textarea.lk-in', { rows: 1, maxlength: 2000, placeholder: '回覆…', 'aria-label': '回覆', oninput: () => grow(), onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover: hover) and (pointer: fine)').matches) { e.preventDefault(); send(); } } });
      const go = h('button.lk-send', { 'aria-label': '送出', 'aria-disabled': 'true', onclick: () => send() }, icon('arrow-up', 21));
      const grow = () => { inp.style.height = 'auto'; inp.style.height = Math.min(120, Math.max(44, inp.scrollHeight)) + 'px'; if (inp.value.trim()) go.removeAttribute('aria-disabled'); else go.setAttribute('aria-disabled', 'true'); };
      v.el.append(h('div.lk-comp.lkc-comp', inp, go)); v.inner.className = 'lk-msgs lkc-thin'; look(v); const body = v.body, low = () => body.scrollHeight - body.scrollTop - body.clientHeight < 90;
      const node = (m) => { const key = m.id ? 'm' + m.id : 'p' + m.cid, ver = [m.state || '', m.err || '', C.nameVer, m.edited || '', JSON.stringify(m.reactions || []), C.voiceOpen[key] ? 1 : 0, ...X.each(X.ext.salts, m, C)].join('|'); let c = nodes.get(key); if (c?.ver !== ver) { c = { ver, node: X.buildMsg(m, '', key) }; X.each(X.ext.looks, c.node, m, C); nodes.set(key, c); } return c; };
      const count = () => msgs.filter((m) => !m.recalled && m.kind !== 'system').length;   // rest＝更早、還沒載入的有幾則
      const paint = (down) => {
        const stick = down || low(), live = msgs.filter((m) => !m.recalled), n = count() + (older ? rest : 0); let last = 0;
        v.title('訊息串', { sub: n ? n + ' 則回覆' : '' });
        X.reconcileRows(v.inner, X.dressed([T.root ? [T.root, node(T.root)] : h('p.lkc-gone', '原訊息已收回'), h('div.lk-sep.lkc-rule', { class: window.YWRoomLook && 'cr-div' }, h('span', n ? n + ' 則回覆' : '還沒有回覆')),
          ...(older ? [h('button.lkc-older', { onclick: up }, '更早的回覆')] : []),
          ...live.concat(pend).flatMap((m) => { const t = new Date(m.at).getTime(), sep = last && t - last > 36e5; last = t; return [sep && X.sepNode(t, true), [m, node(m)]].filter(Boolean); })]));
        if (stick) body.scrollTop = body.scrollHeight;
      };
      const take = (list) => { const have = new Set(msgs.map((m) => m.id)); for (const m of list) { if (m.kind === 'system' && m.meta?.recall) { const x = msgs.find((y) => y.id === m.meta.recall); if (x) x.recalled = true; } if (m.cid) pend = pend.filter((p) => p.cid !== m.cid); if (!have.has(m.id)) { msgs.push(m); also.set(m.id, m); } } msgs.sort((a, b) => a.id - b.id); };
      const seen = () => { const last = msgs.at(-1)?.id; if (last && !L.hidden() && v.alive) L.read(T.id, last).then(() => X.reloadMine(C), () => {}); };
      const up = () => L.messages(T.id, { before: msgs[0].id, limit: 60 }).then((r) => { older = r.more; const h0 = body.scrollHeight, was = count(); take(r.messages); rest = Math.max(0, rest - count() + was); paint(); body.scrollTop += body.scrollHeight - h0; }, X.fail);
      const bell = () => v.right(iconBtn(T.follow ? 'bell' : 'bell-off', T.follow ? '關閉這個訊息串的通知' : '開啟這個訊息串的通知', stage.run(async () => { await rpc('follow', { p_room: T.id, p_on: !T.follow }); T.follow = !T.follow; bell(); stage.toast(T.follow ? '已開啟通知' : '已關閉通知'); }), { on: T.follow }));
      const send = () => { const t = inp.value.trim(); if (!t || !T) return; inp.value = ''; grow(); const p = { cid: L.clientId(), kind: 'text', body: t, meta: {}, at: new Date().toISOString(), sender: S.me.id, pending: true, state: 'sending', room: T.id }; pend.push(p); paint(true); push(p); inp.focus(); };
      const push = (p) => { p.state = 'sending'; p.err = ''; paint(); sending = sending.then(() => L.send(T.id, 'text', p.body, {}, p.cid)).then((m) => { take([m]); if (!v.alive) return; T.follow || (T.follow = true, bell()); paint(true); watcher?.now(); }, (e) => { p.state = 'failed'; p.err = /^LINK_/.test(e.code || '') ? e.message : '沒送出去（網路）'; if (v.alive) paint(); }); };
      // 失敗的那則在這裡重試，不走主聊天室的佇列
      v.inner.addEventListener('click', (e) => { const b = e.target.closest('[data-a=retry-msg],[data-a=drop-msg]'); if (!b) return; e.stopPropagation(); const p = pend.find((x) => x.cid === b.dataset.cid); if (b.dataset.a === 'retry-msg') push(p); else { pend = pend.filter((x) => x !== p); paint(); } });
      const load = async () => {
        err = null; T = await rpc('thread', id ? { p_room: id } : { p_msg: msg }); const r = await L.messages(T.id, { limit: 60 }); if (!v.alive || S.chat !== C) return;
        const all = T.root?.thread?.n || 0; if (T.root) { T.root.thread = null; also.set(T.root.id, T.root); } older = r.more; take(r.messages); rest = Math.max(0, all - count()); v.redraw.stop(); bell(); paint(true); if (!T.root && !msgs.length) inp.disabled = true;
        const hit = at && v.inner.querySelector('[data-id="' + at + '"]'); if (hit) { hit.scrollIntoView({ block: 'center' }); hit.classList.add('hi'); setTimeout(() => hit.classList.remove('hi'), 1800); }
        seen();
        watcher = L.watchRoom(T.id, { after: msgs.at(-1)?.id || 0, rev: r.rev, onMessages: (l) => { take(l); paint(); seen(); }, onRev: () => refresh(), onGone: (e) => { X.toast(e.message); v.close(); } });
      };
      const refresh = async () => { const ids = msgs.slice(-100).map((m) => m.id); if (!ids.length) return; const c = await rpc('changes', { p_room: T.id, p_ids: ids }).catch(() => null); if (!c || !v.alive) return; for (const m of msgs) if (ids.includes(m.id)) { if (!c[m.id]) m.recalled = true; else Object.assign(m, c[m.id]); } paint(); };
      const off = (m) => { if (T && v.alive && (m.room === T.id || m.id === T.of)) { nodes.delete('m' + m.id); paint(); } }; (X.ext.subs.changed ||= []).push(off);
      v.on(() => { watcher?.stop(); X.ext.subs.changed = X.ext.subs.changed.filter((f) => f !== off); for (const m of msgs) also.delete(m.id); });
      v.draw(() => (err ? broken(err, () => { err = null; v.redraw(); start(); }) : waiting()));
      const start = () => load().catch((e) => { err = e; v.redraw(); }); start();
    });
  }
  // 訊息串裡自己的話也能改
  X.menu(({ C, m, push }) => { if (m.kind === 'text' && X.isMine(m) && m.room !== C.id) push('編輯', async () => { const t = await X.sheets().ask({ title: '編輯訊息', value: m.body, multi: true, max: 2000, allowEmpty: false }); if (!t) return; Object.assign(m, await X.manage(m.id, 'edit', t)); X.touch(m); }, { id: 'edit', icon: 'pencil' }); });

  function threads(stage, C) {
    stage.push((v) => {
      v.title('訊息串'); let rows = null, err = null; const load = () => rpc('threads', { p_room: C.id }).then((r) => { rows = r; v.redraw(); }, (e) => { err = e; v.redraw(); });
      v.onShow(load);
      v.draw(() => (!rows ? (err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting()) : !rows.length ? empty({ icon: 'messages', title: '還沒有訊息串', text: '長按一則訊息就能開一串。' })
        : h('div.lkc-ths', rows.map((t) => h('button', { key: t.id, onclick: () => thread(stage, C, { id: t.id }) },
          h('header', t.root && avatar(person(C, t.root.sender), 24), h('b', t.root ? name(t.root.mine ? '我' : t.root.who) : ''), h('time', time.stamp(t.at))),
          h('p', { 'data-no-hans': '' }, t.root ? gist(t.root.text) : '原訊息已收回'),
          h('footer', avatars(t.thread.who.map((id) => person(C, id)), 20, 3), h('span', t.thread.n + ' 則回覆'), t.last && h('small.so-clip', { 'data-no-hans': '' }, (t.last.mine ? '我' : t.last.who) + '：' + gist(t.last.text)), t.unread ? h('span.so-badge', String(t.unread)) : null))))));
      load();
    });
  }
}
