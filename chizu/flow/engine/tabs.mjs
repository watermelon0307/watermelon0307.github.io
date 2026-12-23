// 同時開好幾個分頁時：誰還活著、由哪一頁負責排程、怎麼互相傳話。
// 有 navigator.locks 就用它，分頁一關掉瀏覽器會自動放開；沒有的話用 localStorage 的心跳代替。
import { signal } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { ready } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';

export const tabId = 'tab_' + shortId(10);
const locks = globalThis.navigator?.locks || null, forever = () => new Promise(() => {});
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
const box = { get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 無痕模式存不進去：只有這一頁，照常執行 */ } }, del: (k) => { try { localStorage.removeItem(k); } catch { /* 同上 */ } } };

// 不同帳號各自一個資料庫，鎖和頻道都要分開；沿用物件庫的頻道代號
let spaceName = null;
export const space = () => (spaceName ||= (async () => {
  await ready;
  for (let i = 0; i < 40; i++) { const key = await db.kvGet('channel'); if (key) return key; await pause(50); }
  return 'one';
})());
const lockName = async (what) => `chizu-flow-${what}:${await space()}`;

// ---------- 還活著的分頁 ----------
const BEAT = 4000, DEAD = 80000;                                                   // 背景分頁的計時器最慢一分鐘一次，超過 80 秒沒消息才算關掉
let announced = null;
/** 讓別的分頁知道這一頁還在 */
export const announce = () => (announced ||= (async () => {
  const name = `${await lockName('tab')}:${tabId}`;
  if (locks) { await new Promise((ok) => { locks.request(name, () => { ok(); return forever(); }).catch(() => {}); }); return; }
  const key = await lockName('tabs'), beat = () => box.set(key, { ...liveBeats(box.get(key)), [tabId]: Date.now() });
  beat(); setInterval(beat, BEAT);
  addEventListener('pagehide', () => { const all = box.get(key) || {}; delete all[tabId]; box.set(key, all); });
})());
const liveBeats = (all) => Object.fromEntries(Object.entries(all || {}).filter(([, at]) => Date.now() - at < DEAD));
/** 現在開著的分頁代號 */
export async function aliveTabs() {
  if (!locks?.query) return new Set([tabId, ...Object.keys(liveBeats(box.get(await lockName('tabs'))))]);
  const head = `${await lockName('tab')}:`, { held } = await locks.query();
  return new Set([tabId, ...held.filter((l) => l.name.startsWith(head)).map((l) => l.name.slice(head.length))]);
}

// ---------- 由哪一頁負責 ----------
export const leading = signal(false);
/**
 * 排隊當負責的那一頁。輪到時呼叫 start(signal)；被別頁接手時 signal 會中止。
 * 手機會把背景分頁整個凍住：鎖還在，卻不會做事。所以負責的那頁要持續報時，前景的分頁發現它太久沒動靜就接手。
 */
export async function stand(start) {
  await announce();
  const name = await lockName('leader'), beatKey = await lockName('beat'); let ctl = null, timer = 0;
  const begin = () => { ctl = new AbortController(); leading.value = true; box.set(beatKey, { id: tabId, at: Date.now() }); timer = setInterval(() => box.set(beatKey, { id: tabId, at: Date.now() }), 10000); start(ctl.signal); };
  const end = () => { if (!ctl) return; clearInterval(timer); leading.value = false; ctl.abort(); ctl = null; };
  if (!locks) return standByBeat(beatKey, begin, end);
  const wait = (opts = {}) => locks.request(name, opts, () => { begin(); return forever(); }).catch(() => { end(); wait(); });
  wait();
  setInterval(() => { if (leading.peek() || document.hidden) return; const beat = box.get(beatKey); if (beat && Date.now() - beat.at > 100000) wait({ steal: true }); }, 30000);
}
function standByBeat(key, begin, end) {
  let last = 0;
  const look = async () => {
    const beat = box.get(key), mine = beat?.id === tabId;
    if (leading.peek() && !mine && beat && Date.now() - beat.at < DEAD) return end();
    if (leading.peek() || (beat && !mine && Date.now() - beat.at < DEAD)) return;
    box.set(key, { id: tabId, at: Date.now() }); await pause(200 + Math.random() * 200);   // 兩頁同時搶：最後寫進去的那一頁算數
    if (box.get(key)?.id === tabId && Date.now() - last > 1000) { last = Date.now(); begin(); }
  };
  look(); setInterval(look, BEAT); addEventListener('pagehide', () => { if (box.get(key)?.id === tabId) box.del(key); });
}

// ---------- 一次只能有一個在做 ----------
const lines = new Map();
/** 同一個名字同時只跑一個，跨分頁也算；輪到時執行 fn，做完才放開。等待中可以用 signal 取消。 */
export async function alone(what, fn, signal) {
  if (locks) return locks.request(await lockName(what), signal ? { signal } : {}, fn);
  const before = lines.get(what) || Promise.resolve(); let release; const mine = new Promise((ok) => { release = ok; }); lines.set(what, before.then(() => mine));
  await before; try { if (signal?.aborted) throw signal.reason; return await fn(); } finally { release(); }
}

// ---------- 傳話 ----------
let chan = null; const ears = new Map(), waiting = new Map();
export function hear(type, fn) { if (!ears.has(type)) ears.set(type, new Set()); ears.get(type).add(fn); return () => ears.get(type).delete(fn); }
export const tell = (type, data = {}) => { try { chan?.postMessage({ type, from: tabId, ...data }); } catch (e) { console.warn('分頁之間傳話沒有成功', e); } };
/** 問別的分頁，第一個回答的算；沒人回答就是 null */
export function askTabs(type, data, ms = 1500) {
  if (!chan) return Promise.resolve(null); const no = shortId(8);
  return new Promise((ok) => { const timer = setTimeout(() => { waiting.delete(no); ok(null); }, ms); waiting.set(no, (v) => { clearTimeout(timer); waiting.delete(no); ok(v); }); tell(type, { ...data, no }); });
}
let opened = null;
export const openHub = () => (opened ||= (async () => {
  await announce(); if (typeof BroadcastChannel !== 'function') return;
  chan = new BroadcastChannel(await lockName('hub'));
  addEventListener('pagehide', () => tell('bye'));                                    // 關掉前說一聲，負責的那頁馬上接手沒跑完的
  chan.onmessage = async ({ data }) => {
    if (data.type === 'answer') { if (data.to === tabId) waiting.get(data.no)?.(data.value); return; }
    for (const fn of ears.get(data.type) || []) { let value; try { value = await fn(data); } catch (e) { console.error(e); } if (data.no && value !== undefined) tell('answer', { to: data.from, no: data.no, value }); }
  };
})());
