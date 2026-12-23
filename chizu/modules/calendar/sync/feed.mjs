// 訂閱網址（.ics）：只讀進來，每小時更新。對方沒開放網頁直接讀時，照實說並引導用自己的轉接。
import { request, ConnectError, relayUrl } from '../../../connect/index.mjs';
import { calTz } from '../../../core/agenda.mjs';
import { parseICS } from '../../../cal/ics.mjs';

export const cleanFeed = (u) => { const s = String(u || '').trim().replace(/^webcals?:\/\//i, 'https://'); if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(s) && !/^http:\/\/(localhost|127\.)/.test(s)) throw new Error('這不像網址。訂閱網址通常以 https:// 或 webcal:// 開頭，結尾常是 .ics。'); return s; };
export async function readFeed(url) {
  let text; try { text = (await request(cleanFeed(url), { as: 'text', relay: !!relayUrl(), timeout: 30, name: '訂閱的日曆' })).data; } catch (e) {
    if (e instanceof ConnectError && e.code === 'cors') throw Object.assign(new Error('對方沒有開放網頁直接讀這個網址。'), { code: 'cors', steps: ['設好「自己的轉接」就能讀，也會自動更新', '或先下載 .ics 檔，用「匯入檔案」加進來（不會自動更新）'] }); throw e;
  }
  if (!/BEGIN:VCALENDAR/i.test(text || '')) throw Object.assign(new Error('這個網址打開的不是行事曆。'), { code: 'format', steps: ['確認複製的是「iCal 格式的網址」，不是網頁的網址'] }); return parseICS(text, { tz: calTz() });
}
export async function pull(link) { const r = await readFeed(link.url), seen = new Map(); r.events.forEach((e, i) => { const rid = e.uid || `row${i}`; if (!seen.has(rid)) seen.set(rid, { rid, etag: null, event: e }); }); return { full: true, items: [...seen.values()] }; }
