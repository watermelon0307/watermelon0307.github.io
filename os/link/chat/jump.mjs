// 跳到任何一則。已經載入的捲過去就好；很久以前的，把那一則前後幾十則拿來先放在畫面上（一座「島」），
// 原本最新的那幾則收在一邊：往下捲會一段一段接回去，接上了就跟平常一樣；按「回到最新」或送出訊息就直接回來。
import { h, icon } from '../../social/kit.mjs';
import { forget, takeJump } from '../../social/chatkit.mjs';

const FAR = 1.5;   // 離最新超過一個半螢幕才出現「回到最新」
export default function (X, K) {
  const { S } = X; let moving = false, live = null, lit = null;
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
  const at = (id) => S.chat?.dom?.list?.querySelector('.lk-msg[data-id="' + id + '"],.lk-sys[data-id="' + id + '"]');
  const join = (a, b) => { const has = new Set(a.map((m) => m.id)); return [...a, ...b.filter((m) => !has.has(m.id))].sort((x, y) => x.id - y.id); };

  /** 那一則亮一下。人就在聊天室裡的時候不重畫整頁，鍵盤和打到一半的字都不動 */
  /** 剛打開聊天室時整頁還會再畫一次：亮著的、捲到的位置要跟到新的那一份上 */
  const relight = () => { const n = lit && Date.now() < lit.till && S.chat?.id === lit.room && at(lit.id); if (!n || n.classList.contains('hi')) return; S.chat.atBottom = false; n.scrollIntoView({ block: 'center', behavior: 'instant' }); n.tabIndex = -1; n.classList.add('hi'); setTimeout(() => n.classList.remove('hi'), lit.till - Date.now()); };
  function show(id) {
    lit = { id, room: S.chat?.id, till: Date.now() + 1800 }; for (const t of [0, 120, 500]) setTimeout(relight, t);
    const n = X.top().v === 'chat' && at(id); if (!n) { moving = true; try { X.jumpTo(id); } finally { moving = false; } return; }
    S.chat.atBottom = false; n.scrollIntoView({ block: 'center', behavior: still() ? 'instant' : 'smooth' }); n.tabIndex = -1; n.focus({ preventScroll: true });
    n.classList.add('hi'); setTimeout(() => n.classList.remove('hi'), 1800);
  }
  async function jump(id) {
    const C = S.chat; id = Number(id); if (!C || !id) return; X.closeSheet();
    if (C.msgs.some((m) => m.id === id && !m.recalled)) return show(id);
    if (C.isle?.msgs.some((m) => m.id === id && !m.recalled)) { leave(C); return show(id); }
    const r = await X.L.rpc('around', { p_room: C.id, p_id: id }); if (S.chat !== C) return;
    if (r.gone) return K.float.toast('那一則已經看不到了');
    const all = C.isle ? C.isle.msgs : C.msgs;
    if (!r.newer || r.messages.at(-1).id >= (all[0]?.id || 0)) { C.msgs = join(all, r.messages); C.isle = null; if (r.messages[0].id <= C.msgs[0].id) C.more = r.more; }   // 接得上：就是往前多載了一段
    else { C.isle ||= { msgs: C.msgs, more: C.more, fresh: 0 }; C.msgs = r.messages; C.more = r.more; }
    if (X.top().v === 'chat') { C.atBottom = false; X.paintList(); } show(id); paint();
  }

  // ---------- 島 ----------
  /** 回到最新的那一邊。島上的不留；收在一邊的這段時間可能改過，回來再對一次 */
  function leave(C) {
    const s = C.isle; if (!s) return; C.isle = null; K.quote.keep(C, s.msgs); C.msgs = s.msgs; C.more = s.more; refresh(C, s.msgs); paint();
  }
  const refresh = async (C, msgs) => {
    const ids = msgs.map((m) => m.id); if (!ids.length) return;
    try { for (let i = 0; i < ids.length; i += 100) { const d = await X.L.rpc('changes', { p_room: C.id, p_ids: ids.slice(i, i + 100) }); if (S.chat !== C) return; for (const m of msgs.slice(i, i + 100)) if (d[m.id]) Object.assign(m, d[m.id]); else Object.assign(m, { recalled: true, body: '', meta: {} }); } C.nodes = {}; X.paintList(); } catch { /* 沒對到：下一次有變動時會再對 */ }
  };
  async function forth(C) {
    if (!C.isle || C.isle.busy) return; C.isle.busy = true;
    try {
      const last = C.msgs.at(-1).id, r = await X.L.messages(C.id, { after: last, limit: 50 }), got = r.messages || []; if (S.chat !== C || !C.isle || C.msgs.at(-1).id !== last) return;
      const head = C.isle.msgs[0]?.id || Infinity, meets = got.length < 50 || got.at(-1).id >= head;
      C.msgs = join(C.msgs, got); if (meets) { C.msgs = join(C.msgs, C.isle.msgs); C.isle = null; } C.atBottom = false; X.paintList(); paint();
    } catch (e) { X.fail(e); } finally { if (C.isle) C.isle.busy = false; }
  }
  // 島上的時候別人又說話：新的先收到另一邊，畫面不動；自己送出的就直接回到最新
  X.on('added', (added, polled) => {
    const C = S.chat; for (const m of added) if (m.meta?.recall) forget(m.meta.recall);
    if (!C?.isle) return; const fresh = new Set(added);
    if (!polled) { const s = C.isle; C.isle = null; K.quote.keep(C, s.msgs); C.msgs = join(s.msgs, added); C.more = s.more; refresh(C, s.msgs); paint(); return; }
    C.msgs = C.msgs.filter((m) => !fresh.has(m)); C.isle.msgs = join(C.isle.msgs, added); C.isle.fresh += added.filter((m) => m.kind !== 'system' && !X.isMine(m)).length;
    for (const m of added) if (m.meta?.recall) for (const x of C.isle.msgs) if (x.id === m.meta.recall) Object.assign(x, { recalled: true, body: '', meta: {} });
    paint();
  });
  X.before((C) => { if (C.isle) leave(C); });

  // ---------- 回到最新 ----------
  const latest = () => { const C = S.chat; if (!C) return; leave(C); C.fresh = 0; C.atBottom = true; X.paintList(true); X.markRead(); paint(); };
  /** 島上才寫字：「回到最新」有幾則新的；平常離得遠只有一個箭頭 */
  function paint() {
    const C = S.chat, b = C?.dom?.list; if (!b?.isConnected || !live) return; const isle = !!C.isle, far = b.scrollHeight - b.scrollTop - b.clientHeight > b.clientHeight * FAR;
    live.hidden = !isle && !far; live.classList.toggle('isle', isle); live.lastChild.textContent = isle ? (C.isle.fresh ? C.isle.fresh + ' 則新訊息' : '回到最新') : '';
  }
  function mount(C) {
    const b = C.dom?.list; if (!C.ch?.on || !b?.isConnected || (live?.isConnected && live.parentNode === b.parentNode)) return;
    live = h('button.ch-live', { 'data-a': 'tobottom', 'aria-label': '回到最新', hidden: true }, icon('arrow-down', 20), h('span')); b.after(live);
    b.addEventListener('scroll', () => { if (C.isle && b.scrollHeight - b.scrollTop - b.clientHeight < 500) forth(C); paint(); }, { passive: true });
    if (C.isle && !moving) { leave(C); X.paintList(true); }
    paint();
  }
  X.on('composer', (C) => { mount(C); if (lit) requestAnimationFrame(relight); });

  // ---------- 從別的頁面指定要看哪一則（搜尋、書籤、提醒、收藏） ----------
  const L = X.L, handed = () => { const C = S.chat; if (!C?.opened || L.hidden()) return; const id = takeJump(C.id); if (id) jump(id).catch(X.fail); };
  X.on('open', handed); addEventListener('hashchange', () => setTimeout(handed)); for (const e of ['wos:shown', 'wos:uncovered']) document.addEventListener(e, handed);
  X.jump = (id) => jump(id).catch(X.fail);
  return { jump: X.jump, latest, mount };
}
