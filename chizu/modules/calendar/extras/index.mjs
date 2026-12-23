// 日程的其他面板。用到哪一個才載入哪一個。
import { toast } from '../../../core/ui.mjs';
const AT = { copy: './copy.mjs', stack: './stack.mjs', vote: './vote.mjs', history: './history.mjs', card: './card.mjs', snapshot: './snapshot.mjs', qr: './qr.mjs', scan: './scan.mjs', review: './review.mjs', formula: './formula.mjs', workshop: './workshop.mjs', travel: './travel.mjs', deadline: './deadline.mjs', pack: './pack.mjs', sync: '../sync/index.mjs', import: '../sync/ics.mjs', export: '../sync/ics.mjs' };
export async function openExtra(kind, args = {}) {
  const at = AT[kind]; if (!at) return undefined;
  try { const m = await import(new URL(at, import.meta.url).href); return await (m[kind] || m.open)(args); } catch (e) { console.error('日程面板打不開', kind, e); toast(navigator.onLine === false ? '這一頁還沒有存在裝置上，連上網路再試一次。' : `打不開：${e.message}`, { tone: 'bad' }); return undefined; }
}
