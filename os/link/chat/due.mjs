// 到時間的事：提醒響了、定時訊息沒送出去。在那個聊天室裡就在頂列下面放一條；不在的話說一句，點了就過去。
// 有排程工作時由伺服器準時送；沒有的話，這一頁開著、看得到的時候幫忙送（later_due 會一起把我到時間的送掉）。
import { h, icon, name, time } from '../../social/kit.mjs';
import { rpc, uuid, watch } from '../../social/net.mjs';
import { gist, toMessage } from '../../social/chatkit.mjs';

const FAR = 6 * 36e5;
export default function (X, K) {
  const { S } = X, told = new Set(); let d = { rung: [], failed: [] }, timer = 0, off = false, next = 0, busy = null;
  const plan = () => { clearTimeout(timer); if (off || !next || X.L.hidden()) return; timer = setTimeout(check, Math.min(FAR, Math.max(1500, next - Date.now() + 800))); };
  function check() {
    if (off || busy) return busy;
    return busy = rpc('later_due').then((r) => { d = r; next = r.next ? Date.parse(r.next) : 0; say(); }, (e) => { if (e.code === 'MISSING') off = true; else next = Date.now() + 60000; }).finally(() => { busy = null; plan(); });
  }
  const here = (id) => S.chat?.id === id && X.top().v === 'chat' && !X.over.stage;
  function say() {
    X.paintHead();
    for (const r of d.rung) { if (told.has(r.id)) continue; told.add(r.id); if (!here(r.room)) K.float.toast([name(r.by), '：', gist(r.kind, r.text)], { ms: 9000, action: { label: '去看', run: () => open(r) } }); }
    for (const o of d.failed) { if (told.has(o.id)) continue; told.add(o.id); if (!here(o.room)) K.float.toast('有一則定時訊息沒有送出去', { ms: 9000, action: { label: '去看', run: () => K.open('schedule') } }); }
  }
  const done = (r) => { d.rung = d.rung.filter((x) => x.id !== r.id); if (S.chat?.ch) delete S.chat.ch.reminds[r.mid]; X.paintHead(); return rpc('remind_drop', { p_ids: [r.id] }).catch(() => {}); };   // 沒刪成：下次打開還會看到，不吵使用者
  const open = (r) => { done(r); toMessage(r.room, r.mid); };
  const again = (r) => { done(r); K.float.toast('收起來了', { action: { label: '1 小時後再說', run: () => rpc('remind', { p_id: uuid(), p_mid: r.mid, p_due: new Date(Date.now() + 36e5).toISOString(), p_note: r.note }).then(() => { K.float.toast(time.at(Date.now() + 36e5) + ' 再提醒你'); soon(); }, X.fail) } }); };
  X.head((C) => {
    if (!C.ch?.on) return null; const all = d.rung.filter((r) => r.room === C.id), r = all[0], bad = d.failed.filter((o) => o.room === C.id); if (!r && !bad.length) return null;
    return h('div.ch-strip', r && h('div.r', h('button.g', { onclick: () => open(r), 'aria-label': '去看提醒的那一則' }, icon('bell-ring', 19), h('span.x', h('b', r.note || '你要再看的這一則', all.length > 1 && h('small', '還有 ' + (all.length - 1) + ' 個')), h('span.so-clip', { 'data-no-hans': '' }, name(r.by), '：', gist(r.kind, r.text)))), h('button.c', { 'aria-label': '收起這個提醒', onclick: () => again(r) }, icon('x', 18))),
      bad.length > 0 && h('div.r.bad', h('button.g', { onclick: () => K.open('schedule', { room: C.id }) }, icon('clock', 19), h('span.x', h('b', bad.length > 1 ? bad.length + ' 則定時訊息沒有送出去' : '定時訊息沒有送出去'), h('span.so-clip', bad[0].why || '重新排個時間')), icon('chevron-right', 18))));
  });
  const soon = () => { clearTimeout(timer); timer = setTimeout(check, 400); };
  watch(['prefs'], async () => { await check(); }, { live: 6e5, poll: 6e5 });
  for (const e of ['wos:shown', 'wos:uncovered', 'visibilitychange']) document.addEventListener(e, () => { if (X.L.hidden()) clearTimeout(timer); else if (next && next < Date.now()) soon(); else plan(); });
  soon(); return { soon, check };
}
