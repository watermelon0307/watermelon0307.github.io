// 好友頁和聊天室接起來的地方：關係卡、共同暱稱、一起留下的日子這三種卡片；從好友頁按語音、視訊時接著撥出；專屬鈴聲。
// 卡片點了都開到好友頁對應的地方：同意、換一個、看時間軸，用的是伺服器現在的狀態，不是卡片傳來當時的。
import { h, name, time } from '../social/kit.mjs';
import { go } from '../social/go.mjs';
import { bondCard } from '../social/bond.mjs';
import { ring } from '../social/rings.mjs';
import { cache, prefs } from '../social/net.mjs';

const CALL = { voicecall: 1, videocall: 1 };
const shellNews = () => { try { return !!window.top.WarmthNews; } catch { return false; } };   // 外殼（os/social/news.mjs）在響的時候這裡就不響，免得響兩次
export default function (X) {
  const peer = (C) => C?.info?.peer?.id, page = (key, params) => X.over.open((stage) => go(stage, key, params));
  const open = (C, key, more) => { const id = peer(C); if (id) page(key, { id, ...more }); };
  X.card('card:bond', (m, C) => {
    const c = m.meta.card, [a, b] = c.who || [], other = { id: peer(C), avatar: C.info?.peer?.avatar }, my = X.S.me || {}, mine = X.isMine(m);   // 卡片裡第一個是傳的人
    return bondCard({ ...c, who: [{ id: my.id, avatar: my.avatar, nickname: (mine ? a : b) || '' }, { ...other, nickname: (mine ? b : a) || '' }] }, { small: true, onclick: () => open(C, 'friend') });
  });
  // 聊天資訊最上面那張卡、「好友分組與權限」：都開好友頁（已經不是好友的話，那一頁會換成名片）
  const was = X.act('preferences', (b) => (X.S.chat ? page('friend', { id: b.dataset.id }) : was?.(b)));
  const card = (small, title, act, onclick) => h('button.fk-card', { onclick, 'data-menu': '1' }, h('small', small), h('b', name(title)), h('em', act));
  X.card('card:nick', (m, C) => card('共同暱稱', m.meta.card.nick, X.isMine(m) ? '查看' : '回覆提議', () => open(C, 'friend', { ask: 'nick' })));
  X.card('card:day', (m, C) => { const d = m.meta.card, at = time.fromKey(d.day); return card((d.kind === 'day' ? '紀念日' : '一起留下') + (at === at ? '，' + time.date(at) : ''), d.title, X.isMine(m) ? '查看' : '一起留下', () => open(C, 'line', { open: d.id })); });

  // 好友頁按了通話：聊天室打開之後接著撥
  X.on('open', (C) => {
    let j = null; try { j = JSON.parse(sessionStorage.getItem('warmth.link.then') || 'null'); } catch { /* 壞掉的就不理 */ }
    if (!j || j.room !== C.id) return; try { sessionStorage.removeItem('warmth.link.then'); } catch { /* 略過 */ }
    if (Date.now() - j.at < 20000 && ['call-voice', 'call-video'].includes(j.act)) setTimeout(() => X.S.chat === C && X.call(j.act), 400);
  });

  // 鈴聲：正在看的聊天不響；畫面被蓋住或切到背景才響。來電一律響，接起、結束、離開或 30 秒後停
  let stop = null, timer = 0, last = 0, ringing = null; const hush = () => { clearTimeout(timer); stop?.(); stop = null; };
  prefs.get('ring:default').catch(() => {});
  X.on('added', (list, polled) => {
    const C = X.S.chat, id = peer(C); if (!polled || !C) return;
    if (list.some((m) => m.kind === 'system' || X.isMine(m))) hush();
    const fresh = list.filter((m) => !X.isMine(m) && m.kind !== 'system' && Date.now() - Date.parse(m.at) < 45000); if (!fresh.length) return;
    const f = cache('contacts', 2500000).get()?.friends.find((x) => x.id === id), silent = fresh.every((m) => m.meta?.silent) || f?.hidden || (C.info?.me?.muted && !f?.special);
    const call = !f?.hidden && fresh.find((m) => m.kind === 'activity' && CALL[m.meta?.type]);
    if (call) {
      const mine = ringing = {}; hush(); ring(id || '', 'call').then((s) => { if (ringing !== mine) return s?.(); hush(); stop = s; timer = setTimeout(hush, 30000); });
      if (!X.over.stage && !X.L.hidden()) X.calls.view(call.meta.activity, true).catch(() => {});   // 正在看這個聊天：直接跳出「拒絕・接聽」，不用再去找那張卡片；接聽之前不碰麥克風
      return;
    }
    if (silent || !X.L.hidden() || shellNews() || Date.now() - last < 1500) return; last = Date.now(); ring(id || '', 'msg');
  });
  const quiet = () => { ringing = null; hush(); };
  X.root.addEventListener('pointerdown', quiet, true); X.on('close', quiet); X.on('call-end', quiet); addEventListener('pagehide', quiet);
}
