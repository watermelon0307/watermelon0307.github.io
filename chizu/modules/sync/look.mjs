// 同一件事在首頁、小工具、地點頁說法要一樣：現在安不安全、上次什麼時候、接下來會怎樣。
import { fmtAgo, fmtRelDay, dateOf, hm, toDate, toISO } from '../../core/time.mjs';
import { nameOf, waitingOf, sizeText } from '../../sync/index.mjs';

export const ago = (at) => (at ? fmtAgo(at) : '還沒有');
/** 今天 14:20、昨天 09:05、5 月 1 日 */
export const when = (at) => { if (!at) return ''; const d = typeof at === 'number' ? new Date(at) : toDate(at); return `${fmtRelDay(dateOf(toISO(d)))} ${hm(d)}`; };
export const HOWS = { sync: { name: '同步與備份', icon: 'cloud-arrow-up', text: '幾台裝置都會一樣，也能回到以前。可以加密' }, files: { name: '看得懂的檔案', icon: 'folder-open', text: '筆記是 Markdown，其他是 JSON，只從這台寫過去' }, vault: { name: 'Obsidian 筆記', icon: 'file-text', text: '只放筆記，寫進筆記庫裡的一個資料夾' } };
const WAIT_USER = ['auth', 'expired', 'locked', 'gone', 'empty', 'missing', 'denied', 'forbidden', 'setup', 'quota', 'broken', 'brake'];
export const needsYou = (p) => p.status?.error && WAIT_USER.includes(p.status.error.code);

/** 一個地點現在怎麼樣 → { tone, icon, text, next } */
export function stateOfPlace(p, run) {
  const s = p.status || {}, wait = run ? 0 : waitingOf(p);
  if (run) return { tone: 'info', icon: 'refresh-cw', text: run.text || '進行中', next: '進行中', busy: true };
  if (s.error?.code === 'offline') return { tone: 'warn', icon: 'wifi-off', text: s.at ? `沒有網路・上次 ${ago(s.at)}` : '沒有網路，還沒放上去', next: '連上就放' };
  if (s.error) return { tone: 'bad', icon: 'circle-alert', text: s.error.message, next: needsYou(p) ? '等你處理' : s.retryAt > Date.now() ? `${Math.max(1, Math.round((s.retryAt - Date.now()) / 60000))} 分鐘後再試` : '稍後再試' };
  if (!s.at) return { tone: 'warn', icon: 'cloud-off', text: '還沒放過', next: p.auto ? '馬上' : '按了才放' };
  if (s.gap) return { tone: 'warn', icon: 'triangle-alert', text: `「${s.gap.device || '另一台'}」少了一個檔案，打開那一台就會補上`, next: '等那一台' };
  return { tone: 'ok', icon: 'circle-check', text: wait ? `${ago(s.at)}・還有 ${wait} 項沒放` : ago(s.at), next: !p.auto ? '按了才放' : wait ? '等一下就放' : '有改就放', wait };
}
/** 全部合起來的一句話 → { tone, icon, title, sub } */
export function overview(list, running) {
  if (!list.length) return { tone: 'warn', icon: 'shield-alert', title: '現在只有這台裝置有', sub: '瀏覽器清掉資料、換手機，就找不回來了。選一個地方放備份。', empty: true };
  const run = list.find((p) => running[p.id]), good = list.filter((p) => p.status?.at).sort((a, b) => (a.status.at < b.status.at ? 1 : -1)), bad = list.filter((p) => p.status?.error), last = good[0], names = (l) => l.map((p) => `「${nameOf(p)}」`).join('、');
  if (run) return { tone: 'info', icon: 'refresh-cw', title: '正在備份', sub: running[run.id].text || '', value: running[run.id].at || 0, busy: true, run };
  if (!last) return { tone: bad.length ? 'bad' : 'warn', icon: bad.length ? 'shield-x' : 'shield-alert', title: bad.length ? '還沒有備份成功' : '還沒有備份', sub: bad[0]?.status.error.message || `按一下就會放到${names(list)}` };
  if (bad.length === list.length) { const off = bad.every((p) => p.status.error.code === 'offline'), wait = Math.max(...list.map(waitingOf)); return off ? { tone: 'warn', icon: 'wifi-off', title: '現在沒有網路', sub: wait ? `${wait} 項等著，連上就自動放。上次備份是${ago(last.status.at)}` : `上次備份是${ago(last.status.at)}，之後沒有改過` } : { tone: 'bad', icon: 'shield-x', title: '備份停住了', sub: `${bad[0].status.error.message}。上次成功是${ago(last.status.at)}` }; }
  if (list.every((p) => p.how === 'vault')) return { tone: 'warn', icon: 'shield-alert', title: '只有筆記有備份', sub: `${ago(last.status.at)}放到${names([last])}。待辦、日程和其他內容，還是只有這台有。` };
  const wait = Math.min(...good.map(waitingOf)), sub = `${ago(last.status.at)}放到${names(good.slice(0, 2))}${good.length > 2 ? `等 ${good.length} 個地方` : ''}`;
  return wait ? { tone: 'ok', icon: 'shield-check', title: `${wait} 項還沒備份`, sub: `停下來 30 秒就會自動放。${sub}`, wait } : { tone: 'ok', icon: 'shield-check', title: '都備份好了', sub };
}
export const facts = (p) => [p.status?.count !== undefined && `${p.status.count} 項`, p.status?.bytes ? sizeText(p.status.bytes) : ''].filter(Boolean).join('・');
