// 長按一則訊息多出來的動作：多選、書籤、提醒、翻譯、回覆串；收藏和轉發換成新的。表情回應多一整排可以挑。
// 選單怎麼畫、怎麼排在 os/link/press.mjs。
import { h, icon, time } from '../../social/kit.mjs';
import { rpc, uuid } from '../../social/net.mjs';
import { forwardEach } from '../../social/chatkit.mjs';
import { editMark } from '../../social/bookmarks.mjs';
import { askRemind } from '../../social/schedule.mjs';
import { go } from '../../social/go.mjs';

const FACES = '👍 ❤️ 😂 😮 😢 🙏 🎉 🔥 👏 🥰 😍 🤣 😊 😎 🤔 🥺 😭 😡 👀 💪 👌 🙌 👋 🤝 ✨ 💯 💔 🌙 ☕ 🍀 🎂 🌸 ⭐ ✅ ❌ ❓'.split(' ');   // 跟伺服器認得的一樣（warmth_link_react）
const LOVED = 5, TAKE = ['text', 'bot', 'voice', 'image', 'sticker', 'asset', 'card'];

export default function (X, K) {
  const { S, float } = { S: X.S, float: K.float }, here = (C) => S.chat === C, redo = (C, m) => { delete C.nodes['m' + m.id]; if (here(C)) X.paintList(); };

  // ---------- 收藏 ----------
  async function save(C, ids) {
    const r = await rpc('fav_save', { p_mids: ids }); if (!here(C)) return; for (const id of r.mids) C.ch.favs.add(id);
    float.toast(ids.length > 1 ? '收藏了 ' + r.mids.length + ' 則' : '收藏好了', { action: { label: '看收藏', run: () => X.over.open((s) => go(s, 'favorites')) } });
  }
  async function unsave(C, m) {
    await X.manage(m.id, 'unsave'); if (!here(C)) return; C.ch.favs.delete(m.id);
    float.toast('不收藏了', { action: { label: '復原', run: () => rpc('fav_save', { p_mids: [m.id] }).then(() => C.ch.favs.add(m.id), X.fail) } });
  }

  // ---------- 書籤 ----------
  const mark = (C, id, x) => { if (x) C.ch.marks[id] = x.mark; else delete C.ch.marks[id]; redo(C, { id }); K.rows(); };
  async function clip(C, m) {
    const r = await rpc('bookmark', { p_id: m.id, p_mark: C.ch.ink || 0 }); if (!here(C)) return; mark(C, m.id, r);
    float.toast('夾好書籤了', { action: { label: '取名字', run: async () => { const n = await editMark(float, { id: m.id, label: '', mark: r.mark }); if (n && here(C)) { C.ch.ink = n.mark; mark(C, m.id, n.on && n); } } } });
  }
  async function unclip(C, m) {
    const ink = C.ch.marks[m.id], old = (await rpc('bookmarks', { p_room: C.id })).marks.find((x) => x.id === m.id); await rpc('bookmark', { p_id: m.id, p_on: false }); if (!here(C)) return; mark(C, m.id, null);
    float.toast('書籤拿掉了', { action: { label: '復原', run: () => rpc('bookmark', { p_id: m.id, p_label: old?.label || '', p_mark: ink || 0 }).then((r) => here(C) && mark(C, m.id, r), X.fail) } });
  }

  // ---------- 提醒 ----------
  async function remind(C, m) {
    let old = null; if (C.ch.reminds[m.id]) old = (await rpc('later_list', { p_room: C.id })).reminders.find((r) => r.mid === m.id && r.state === 'wait'); if (!here(C)) return;
    if (old) {
      const pick = await float.choose({ title: time.at(old.due) + ' 會提醒你', items: [{ id: 'move', icon: 'clock', title: '改時間' }, { id: 'drop', icon: 'bell-off', title: '不用提醒了', bad: true }] }); if (!pick || !here(C)) return;
      if (pick === 'drop') { await rpc('remind_drop', { p_ids: [old.id] }); if (here(C)) { delete C.ch.reminds[m.id]; K.rows(); } float.toast('不提醒了', { action: { label: '復原', run: () => rpc('remind', { p_id: uuid(), p_mid: m.id, p_due: old.due, p_note: old.note }).then((r) => { if (here(C)) { C.ch.reminds[m.id] = r.due; K.rows(); } K.due.soon(); }, X.fail) } }); return; }
    }
    const r = await askRemind(float, { id: m.id, remind: old?.id, due: old ? +new Date(old.due) : 0, note: old?.note }); if (!r) return; if (here(C)) { C.ch.reminds[m.id] = r.due; K.rows(); } K.due.soon();
    float.toast(time.at(r.due) + ' 提醒你', { action: { label: '看全部', run: () => K.open('schedule', { room: C.id }) } });
  }

  X.menu(({ C, m, items, valid, resolveTarget }) => {
    if (!C.ch?.on || !TAKE.includes(m.kind)) return; const add = (label, glyph, run) => items.push({ label, icon: glyph, valid, resolveTarget, run: () => Promise.resolve().then(run).catch(X.fail) }), tr = C.ch.tr[m.id];
    add('多選', 'list-checks', () => K.pick.start(m.id));
    C.ch.marks[m.id] == null ? add('書籤', 'bookmark', () => clip(C, m)) : add('取消書籤', 'bookmark', () => unclip(C, m));
    add('提醒', 'bell', () => remind(C, m));
    if (['text', 'bot'].includes(m.kind) && !X.isMine(m)) add(tr?.on ? '收起翻譯' : '翻譯', 'languages', () => K.tr.flip(C, m));
    if (m.n > 0 || m.thread) add('回覆串', 'messages', () => K.open('thread', { room: C.id, id: m.thread || m.id }));
  });

  // ---------- 表情回應 ----------
  async function react(C, m, emoji) {
    const old = m.reactions || [], had = old.find((r) => r.mine), same = had?.emoji === emoji, next = old.map((r) => (r.mine ? { ...r, mine: false, n: r.n - 1 } : { ...r })).filter((r) => r.n > 0), one = next.find((r) => r.emoji === emoji);
    if (!same) { if (one) { one.n++; one.mine = true; } else next.push({ emoji, n: 1, mine: true }); } m.reactions = next; redo(C, m);
    try { m.reactions = await rpc('react', { p_id: m.id, p_emoji: same ? null : emoji }); } catch (e) { m.reactions = old; X.fail(e); } redo(C, m);
  }
  function faces(C, m) {
    const mine = m.reactions?.find((r) => r.mine)?.emoji;
    const s = float.sheet({ title: '表情回應', body: h('div.ch-faces.picker', { role: 'group', 'aria-label': '表情' }, FACES.map((e) => h('button', { 'aria-pressed': e === mine, 'aria-label': e, onclick: () => { s.close(); if (here(C)) react(C, m, e); } }, e))) });
  }
  // 訊息底下的表情：點一下就是跟著回，再點一下收回
  X.main.addEventListener('click', (e) => {
    const b = e.target.closest?.('.lk-msg .lk-reactions button'), C = S.chat; if (!b || !C?.ch?.on || K.pick.on) return; const m = C.msgs.find((x) => x.id === +b.closest('.lk-msg').dataset.id), r = m?.reactions?.[[...b.parentNode.children].indexOf(b)]; if (!r) return;
    e.preventDefault(); e.stopPropagation(); react(C, m, r.emoji);
  }, true);

  // ---------- 舊的收藏、轉發、表情換成這裡的 ----------
  const press = X.ext.press, more = Object.assign(icon('smile-plus', 23), { toString: () => '更多表情' });   // 選單把它當成最後一個表情來畫，名字用 toString 給
  if (press) X.ext.press = (node, items) => {
    const C = S.chat; if (!C?.ch?.on) return press(node, items); if (K.pick.on) return; const m = C.msgs.find((x) => x.id === +node.closest('.lk-msg')?.dataset.id); if (!m) return press(node, items);
    press(node, items.flatMap((a) => {
      if (a.label === '收藏') return C.ch.sealed ? [] : [C.ch.favs.has(m.id) ? { ...a, label: '取消收藏', icon: 'star', run: () => unsave(C, m).catch(X.fail) } : { ...a, run: () => save(C, [m.id]).catch(X.fail) }];
      if (a.label === '轉發') return C.ch.sealed ? [] : [{ ...a, run: () => forwardEach(float, [m.id]).catch(X.fail) }];
      if (a.react) { const mine = m.reactions?.find((r) => r.mine)?.emoji, list = FACES.slice(0, LOVED); if (mine && !list.includes(mine)) list[LOVED - 1] = mine; return [{ ...a, react: { list: [...list, more], mine, pick: (e) => (e === more ? faces(C, m) : react(C, m, e)) } }]; }
      return [a];
    }).concat(m.kind === 'card' && !C.ch.sealed ? [{ label: '轉發', icon: 'forward', run: () => forwardEach(float, [m.id]).catch(X.fail) }] : []));
  };
  return { save };
}
