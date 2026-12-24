// 「掃碼、面對面、邀請、手機聯絡人、狀態、隱私、檢舉」這幾支測試共用的小工具（reach*.e2e.mjs）
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { sleep, open as shell } from './kit.mjs';
const need = createRequire(import.meta.url), PAGE = 'Social.html';
export const F = (x) => x.frame(PAGE);
/** 專案裡的頭像當成測試用的大頭照 */
export const face = (f) => 'data:image/jpeg;base64,' + readFileSync(new URL('../../avatars/' + f, import.meta.url)).toString('base64');
export const until = async (fn, word, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await fn().catch(() => null); if (r) return r; await sleep(120); } throw new Error('沒有等到：' + word); };
/** 畫面最上面那一層（面板或那一頁）裡的東西 */
export const on = (x, sel, hasText) => F(x).locator(sel, hasText ? { hasText } : undefined).last();
export const see = (x, text, ms) => until(() => F(x).evaluate((t) => document.querySelector('.so').innerText.includes(t), text), text, ms);
/** 開一支手機。機器很忙的時候第一次載入會逾時，再試一次 */
export async function start(x, o) { for (let n = 0; ; n++) { try { return await shell(x, o); } catch (e) { if (n > 1 || !/Timeout/.test(e.message)) throw e; await x.ctx?.close().catch(() => {}); } } }
/** 打開一頁；已經在那一頁就先離開再進來。最底下那一頁換網址時會留著，所以一律先放黑名單墊底，不讓要測的那一頁同時有兩個 */
export async function to(x, hash, sel) {
  if (!F(x)) { await x.nav(PAGE + '#blocked'); await until(async () => F(x), '好友中心'); await F(x).locator('.so-view :is(.so-empty, .so-row)').first().waitFor({ timeout: 20000 }); }
  await F(x).evaluate(async (h) => { if (location.hash !== '#blocked') { location.hash = '#blocked'; await new Promise((r) => setTimeout(r, 500)); } if (h !== '#blocked') location.hash = h; }, hash);
  if (sel) await F(x).locator(sel).last().waitFor({ timeout: 15000 });
}
export const open = (x, key, params) => F(x).evaluate(async ([key, params]) => { const { stageOf } = await import('./social/kit.mjs'), { go } = await import('./social/go.mjs'); await go(stageOf(document.querySelector('.so-in')), key, params); }, [key, params]);
/** 檢查一次；換色調的漸變在很忙的機器上會拖比較久，有問題就等它停下來再看一次 */
const check = async (x, why) => { let bad = await x.audit(PAGE); if (bad.length) { await sleep(900); bad = await x.audit(PAGE); } assert.deepEqual(bad, [], why); };
/** 霧與夜、手機與平板都沒有切字、按不到、看不清楚；有 SHOTS 就順便把樣子存下來 */
export async function clean(x, name, { wide = true, file } = {}) {
  const shot = process.env.SHOTS && file; if (shot) await x.tones(file);
  for (const t of ['night', 'mist']) { await x.tone(t); await check(x, name + '，' + (t === 'mist' ? '霧' : '夜')); }
  if (!wide) return;
  await x.size(820, 1180); await sleep(350); if (shot) await x.shot(file + '-wide');
  for (const t of ['night', 'mist']) { await x.tone(t); await check(x, name + '，平板' + (t === 'mist' ? '霧' : '夜')); }
  await x.size(390, 844); await sleep(250);
}
/** 直接看資料庫：只給「存了幾筆、把時間往前撥」這種畫面做不到的檢查用 */
export async function sql() {
  let pg; try { pg = await import('pg'); } catch { pg = createRequire(process.env.SOCIAL_DEPS || import.meta.url)('pg'); }
  const db = new (pg.Client || pg.default.Client)({ host: process.env.PGHOST, port: +process.env.PGPORT, user: process.env.PGUSER, database: process.env.DEV_DB }); await db.connect();
  return { all: async (q, v) => (await db.query(q, v)).rows, end: () => db.end() };
}
/** 文字 → 二維碼的格子 { n, on:'0101…' } */
export function cells(text) { const lib = need('../../vendor/qrcode-generator/qrcode.js'); lib.stringToBytes = lib.stringToBytesFuncs['UTF-8']; const q = lib(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); return { n, on: Array.from({ length: n * n }, (_, i) => (q.isDark(Math.floor(i / n), i % n) ? 1 : 0)).join('') }; }
