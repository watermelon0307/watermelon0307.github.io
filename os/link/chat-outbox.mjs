// 斷線時送的訊息：先排隊（標「等待連線」），連回來照原本的順序補送。
// 每一則從按下送出就記在這台裝置（warmth.acct.social.outbox），關掉頁面、手機沒電都還在；編號（cid）固定，伺服器看到同一個編號只存一次，所以不會重複。
// 紅包、轉帳不排隊（錢要當場確認），附件太大的只留在記憶體裡。伺服器明確拒絕的（封鎖、非好友）不再重送，由本人決定。
import { cache } from '../social/net.mjs';

const KINDS = ['text', 'sticker', 'image', 'voice', 'asset', 'card'], ONE = 500000;

export default function (X) {
  const { L, S, W } = X, box = cache('outbox', 1800000);
  const read = () => box.get() || [], write = (a) => (a.length ? box.set(a) : box.drop());
  const same = (cid) => (x) => x.cid === cid;
  let busy = false, t = 0, gap = 4000;
  const fits = (p) => !p.paid && !p.via && !p.destination && KINDS.includes(p.kind) && (p.body?.length || 0) + JSON.stringify(p.meta || {}).length < ONE;

  X.ext.outbox = {
    /** 按下送出 */
    keep(p) { if (fits(p)) write([...read().filter((x) => x.cid !== p.cid), { cid: p.cid, room: p.room, kind: p.kind, body: p.body, meta: p.meta, at: p.at }].slice(-80)); },
    /** 送到了，或本人不要了 */
    drop(cid) { const a = read(); if (a.some(same(cid))) write(a.filter((x) => x.cid !== cid)); },
    /** 這個聊天室前面還有人在排隊嗎 */
    ahead(C, p) { return C.pend.some((x) => x !== p && x.state === 'waiting') && fits(p); },
    /** 網路斷了（系統說沒有網路，或連讀訊息都失敗）：排隊。回傳 false＝不是斷線，照原本的方式顯示失敗 */
    wait(C, p) { if (!fits(p) && (p.paid || p.via || p.destination)) return false; if (navigator.onLine !== false && !C.down) return false; p.state = 'waiting'; p.err = ''; later(); return true; }
  };
  const later = () => { clearTimeout(t); t = setTimeout(flush, gap); gap = Math.min(30000, gap * 1.6); };
  async function flush() {
    if (busy) return; busy = true; clearTimeout(t); let again = false;
    try {
      // 現在這個聊天室：照順序一則一則送
      for (let C = S.chat, p; C && S.chat === C && (p = C.pend.find((x) => x.state === 'waiting' || (x.state === 'failed' && x.lost)));) { p.lost = false; await X.deliver(p, true); if (p.state === 'waiting' || p.state === 'failed') { again = p.state === 'waiting'; if (again) break; } }
      // 其他聊天室留下來的
      if (!again) for (const x of read().filter((x) => x.room !== S.chat?.id && !x.err)) {
        if (Date.now() - new Date(x.at) < 20000) continue;   // 可能是別的分頁正在送
        try { await L.send(x.room, x.kind, x.body, x.meta, x.cid); X.ext.outbox.drop(x.cid); } catch (e) { if (e.code === 'NET') { again = true; break; } write(read().map((y) => (y.cid === x.cid ? { ...y, err: e.message || '沒送出去' } : y))); }
      }
    } finally { busy = false; }
    if (again) later(); else gap = 4000;
  }
  const back = () => { gap = 4000; clearTimeout(t); t = setTimeout(flush, 300); };
  window.addEventListener('online', () => { for (const p of S.chat?.pend || []) if (p.state === 'failed' && !p.final && !p.paid) p.lost = true; back(); });
  L.listen?.((topic, net) => { if (topic === 'sync' && !net && (S.chat?.pend.some((p) => p.state === 'waiting') || read().length)) back(); });
  const restore = (C) => {
    const have = new Set([...C.msgs, ...C.pend].map((m) => m.cid).filter(Boolean)), mine = read().filter((x) => x.room === C.id); let n = 0;
    for (const x of mine) { if (have.has(x.cid)) { X.ext.outbox.drop(x.cid); continue; } C.pend.push({ ...x, sender: S.me.id, pending: true, state: x.err ? 'failed' : 'waiting', err: x.err || '', final: !!x.err, paid: 0 }); n++; }
    if (n) X.paintList(true); if (read().length) back();
  };
  X.on('open', restore); X.on('kept', restore);   // kept：沒有網路，先看這台裝置留著的那一份
}
