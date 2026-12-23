// flomo：用專屬的記錄網址送一則筆記。flomo 沒有提供讀取的介面，要把舊筆記帶過來用匯出檔。
import { defineService } from '../registry.mjs';
import { checkUrl } from '../http.mjs';
import { fail } from '../errors.mjs';

const urlOf = async (conn) => { const u = await conn.secret('url', 'https://flomoapp.com/'); if (!/^https:\/\/flomoapp\.com\/iwh\//.test(u)) throw fail('url', '這不是 flomo 的記錄網址', { steps: ['網址會長得像 https://flomoapp.com/iwh/…', '到 flomo 的「擴充中心 & API」複製'] }); return u; };
// flomo 沒有保證網頁讀得到回應。先照正常方式送；被擋時請求根本沒到，再改用「送得出去、但看不到回覆」的方式
async function send(conn, content, signal) {
  const url = await urlOf(conn);
  if (!conn.config.blind) {
    const r = await conn.fetch(url, { method: 'POST', json: { content }, signal });
    if (r.data && r.data.code !== 0) throw fail(r.data.code === -1 ? 'auth' : 'bad', 'flomo 沒有收下這一則', { detail: r.data.message, steps: ['記錄網址要 PRO 會員才能用', '到 flomo 重新複製一次網址'] });
    return true;
  }
  if (conn.config.relay) return false;
  try { await fetch(checkUrl(url), { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ content }), signal, credentials: 'omit', referrerPolicy: 'no-referrer' }); return false; } catch { throw fail('unreachable', '連不到 flomo', { steps: ['確認這台裝置有網路', '廣告或隱私外掛可能會擋'] }); }
}
export default defineService({
  id: 'flomo', name: 'flomo', icon: 'feather', group: 'notes', desc: '把想到的事送進 flomo，舊筆記用匯出檔帶過來', keywords: '浮墨 memo 筆記 想法',
  hosts: ['flomoapp.com'], how: 'direct', cors: 'needs-setup', reach: 'direct', importer: 'flomo',
  why: 'flomo 只提供「送進去」的網址，不能讀取。送出後不一定看得到 flomo 的回覆，所以第一次會請你到 flomo 確認有沒有收到。',
  auth: { type: 'url', fields: [{ id: 'url', label: '記錄網址', type: 'secret', secret: true, required: true, placeholder: 'https://flomoapp.com/iwh/…', hint: '這串網址等於密碼，拿到的人都能寫進你的 flomo' }],
    help: [{ text: '用電腦打開 flomo 網頁版，到「擴充中心 & API」複製專屬記錄網址。這是 PRO 會員功能。', link: { label: '打開 flomo', url: 'https://v.flomoapp.com/mine?source=incoming_webhook' } }, { text: '貼到下面。按測試時會送出一則「芝芝連線測試」，看完可以刪掉。' }] },
  corsHelp: { message: 'flomo 沒有讓網頁看到回覆', copy: null, steps: ['按「改用只送出」再送一次測試', '到 flomo 看有沒有收到「芝芝連線測試」'], blind: true },
  async test(conn) { const seen = await send(conn, '芝芝連線測試，可以刪掉這一則。'); return { who: '記錄網址', note: seen ? 'flomo 已經收到測試' : '', ask: seen ? '' : '打開 flomo，看有沒有「芝芝連線測試」這一則。沒有的話，網址可能複製錯了。' }; },
  actions: [{ id: 'send_memo', name: '送進 flomo', desc: '新增一則 memo', icon: 'send', level: 'external', fields: [{ id: 'content', label: '內容', type: 'longtext', required: true, vars: true }, { id: 'tags', label: '標籤', type: 'tags', vars: true, hint: '不用打 #' }], outputs: [{ id: 'sent', name: '已送出', type: 'toggle', sample: true }, { id: 'confirmed', name: 'flomo 有回覆收到', type: 'toggle', sample: true }], preview: (p) => `會送進 flomo：\n${p.content}`,
    run: async (conn, p, o) => { const tags = [].concat(p.tags || []).map((t) => '#' + String(t).replace(/^#/, '').replace(/\s+/g, '_')).join(' '), confirmed = await send(conn, [p.content, tags].filter(Boolean).join('\n'), o.signal); if (!confirmed) o.log('已經送出，但 flomo 不讓網頁看到回覆', 'warn'); return { sent: true, confirmed }; } }]
});
