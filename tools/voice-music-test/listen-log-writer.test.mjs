#!/usr/bin/env node
/* 一起聽的紀錄（yw-listen-log.js）只由拿著寫入權的分頁送出
   用法：node tools/voice-music-test/listen-log-writer.test.mjs
   用真的 yw-lock.js 和 yw-listen-log.js，各分頁放在自己的 vm 裡，共用同一份 localStorage 和 BroadcastChannel；
   計時器是假的（自己往前撥），不連任何網路。 */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const LOCK = readFileSync(new URL('yw-lock.js', ROOT), 'utf8');
const LOG = readFileSync(new URL('yw-listen-log.js', ROOT), 'utf8');

/** 一個瀏覽器：分頁共用 localStorage（改了會通知其他分頁）和 BroadcastChannel */
function browser() {
  const store = new Map(), tabs = [], channels = [];
  return { store, tabs, channels };
}

function openTab(B, { locks = true, lock = 'real' } = {}) {
  const tab = { posts: [], timers: [], now: 0, listeners: {}, reloads: 0, lockCallbacks: [] };
  const el = () => ({ id: '', className: '', textContent: '', hidden: false, disabled: false,
    setAttribute() {}, append() {}, appendChild() {}, remove() {}, addEventListener() {} });
  const storage = (map, shared) => ({
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem(k, v) { map.set(k, String(v)); if (shared) changed(k); },
    removeItem(k) { map.delete(k); if (shared) changed(k); },
  });
  // storage 事件只發給「別的」分頁
  function changed(key) { for (const other of B.tabs) if (other !== tab) (other.listeners.storage || []).forEach((fn) => fn({ key })); }
  const w = {
    console,
    document: { visibilityState: 'visible', head: el(), body: el(), documentElement: el(),
      getElementById: () => null, createElement: el, dispatchEvent() {} },
    navigator: locks ? { locks: { request(name, a, b) { tab.lockCallbacks.push(b || a); return new Promise(() => {}); } } } : {},
    location: { reload() { tab.reloads++; } },
    localStorage: storage(B.store, true),
    sessionStorage: storage(new Map(), false),
    CustomEvent: class { constructor(type) { this.type = type; } },
    BroadcastChannel: class {
      constructor() { this.onmessage = null; this.subs = []; this.tab = tab; B.channels.push(this); }
      addEventListener(_, fn) { this.subs.push(fn); }
      removeEventListener(_, fn) { this.subs = this.subs.filter((x) => x !== fn); }
      postMessage(data) { for (const c of B.channels) if (c.tab !== tab) { c.subs.slice().forEach((fn) => fn({ data })); if (c.onmessage) c.onmessage({ data }); } }
    },
    addEventListener(type, fn) { (tab.listeners[type] = tab.listeners[type] || []).push(fn); },
    setTimeout(fn, ms) { const t = { fn, at: tab.now + (ms || 0), every: 0 }; tab.timers.push(t); return t; },
    setInterval(fn, ms) { const t = { fn, at: tab.now + ms, every: ms }; tab.timers.push(t); return t; },
    clearTimeout(t) { tab.timers = tab.timers.filter((x) => x !== t); },
    // 後端沒起來的分頁：index.html 的墊片最後照舊送到靜態主機，得到的是失敗；這裡只記下「這個分頁送了什麼」
    fetch(path, init) { tab.posts.push({ path, body: JSON.parse(init.body) }); return Promise.resolve({ ok: !!w.__yuwenLocal }); },
  };
  w.window = w;
  vm.createContext(w);
  if (lock === 'real') vm.runInContext(LOCK, w, { filename: 'yw-lock.js' });
  else if (lock === 'stub') w.ywLock = { held() {}, busy() {} };   // index.html 的備用：yw-lock.js 沒載到時只有這兩個
  vm.runInContext(LOG, w, { filename: 'yw-listen-log.js' });
  tab.w = w;
  /** 把這個分頁的時間往前撥，到期的計時器照順序跑 */
  tab.advance = (ms) => {
    const end = tab.now + ms;
    for (;;) {
      const due = tab.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      tab.now = due.at;
      if (due.every) due.at += due.every; else tab.timers = tab.timers.filter((t) => t !== due);
      due.fn();
    }
    tab.now = end;
  };
  tab.logs = () => tab.posts.filter((p) => p.path === '/api/listen/log');
  B.tabs.push(tab);
  return tab;
}

/** 主程式拿到鎖、後端起來（index.app.js 的 EKA → ywLock.held，接著設好 __yuwenLocal） */
function becomeWriter(tab) { tab.stats = { flush: 0, stop: 0 }; tab.w.ywLock.held(() => { tab.released = true; }, () => { tab.stats.flush++; }, () => { tab.stats.stop++; }); tab.w.__yuwenLocal = true; }
/** 主程式拿不到鎖（EKA → ywLock.check → 'busy' → ywLock.busy），後端不會起來 */
async function becomeBusy(tab) { assert.equal(await tab.w.ywLock.check(() => {}, () => {}), 'busy'); tab.w.ywLock.busy(); }

const put = (B, key, value) => { if (value == null) B.store.delete(key); else B.store.set(key, JSON.stringify(value)); };
const get = (B, key) => JSON.parse(B.store.get(key) || 'null');
/** 這個分頁正在一起聽、外殼播放器放著一首歌，放到被記下來 */
function listen(B, tab, title) {
  put(B, 'warmth.listen.cids', { k1: 'c_1' });
  put(B, 'warmth.listen', { who: 'k1', at: Date.now() });
  tab.w.WarmthOS = { music: { state: { song: { name: title, artist: '周杰倫' }, playing: true } } };
  tab.advance(9000);
  assert.deepEqual(get(B, 'warmth.listen.sess')?.songs, [title], '拿著寫入權的分頁要照常記下正在聽的歌');
}
/** 一起聽結束：另一個畫面清掉「warmth.listen」，每個分頁的外殼都收到 storage 事件 */
function endListening(B) { B.store.delete('warmth.listen'); for (const t of B.tabs) (t.listeners.storage || []).forEach((fn) => fn({ key: 'warmth.listen' })); }

let n = 0;
const ok = (label) => { n++; console.log('  ✓ ' + label); };

/* ---------- yw-lock.js：每種分頁狀態下 writable()／ready() 回什麼 ---------- */
{
  const B = browser();
  const a = openTab(B);
  assert.deepEqual([a.w.ywLock.writable(), a.w.ywLock.ready()], [true, false]);
  ok('還在開機、鎖還沒拿到：writable 是 true，ready 是 false');
  becomeWriter(a);
  assert.deepEqual([a.w.ywLock.writable(), a.w.ywLock.ready()], [true, true]);
  ok('拿到鎖：兩個都是 true');
  const b = openTab(B);
  await becomeBusy(b);
  assert.deepEqual([b.w.ywLock.writable(), b.w.ywLock.ready()], [false, false]);
  ok('拿不到鎖、顯示說明卡：兩個都是 false');
  B.channels.find((c) => c.tab === b).postMessage({ t: 'takeover' });   // b 按了「在這裡使用」
  assert.deepEqual([a.w.ywLock.writable(), a.w.ywLock.ready(), !!a.w.__yuwenLocal], [false, false, true]);
  assert.equal(a.stats.stop, 1);
  ok('讓出去之後（後端還在，但已停止寫入）：兩個都是 false');

  const c = openTab(browser());
  becomeWriter(c);
  c.w.ywLock.lost();
  assert.deepEqual([c.w.ywLock.writable(), c.w.ywLock.ready()], [false, false]);
  ok('鎖被別的分頁收回：兩個都是 false');

  const d = openTab(browser(), { locks: false });
  assert.deepEqual([d.w.ywLock.writable(), d.w.ywLock.ready()], [true, true]);
  ok('瀏覽器沒有 Web Locks：一開始就是 true（照舊只有這一頁在用）');
}

/* ---------- 等待中的分頁先看到「一起聽結束」：不能把紀錄清掉 ---------- */
{
  const B = browser();
  const a = openTab(B), b = openTab(B);
  becomeWriter(a);
  await becomeBusy(b);
  listen(B, a, '晴天');
  b.advance(9000);
  assert.deepEqual(get(B, 'warmth.listen.sess')?.songs, ['晴天']);
  endListening(B);
  b.advance(3100);   // 等待中的分頁先跑
  assert.deepEqual(b.logs(), [], '等待中的分頁不該自己送出一起聽的紀錄（它的後端沒有起來，送不到）');
  assert.deepEqual(get(B, 'warmth.listen.sess')?.songs, ['晴天'], '等待中的分頁不該清掉這段紀錄');
  a.advance(3100);
  assert.equal(a.logs().length, 1, '正在用的分頁要把這段一起聽送出去');
  assert.deepEqual(a.logs()[0].body, { characterId: 'c_1', songs: ['晴天'], minutes: 0, chat: [] });
  assert.equal(get(B, 'warmth.listen.sess'), null);
  b.advance(60000); a.advance(60000);
  assert.equal(a.logs().length + b.logs().length, 1, '整段只送一次');
  ok('另一個分頁停在「已經在另一個分頁開著」：一起聽結束後，紀錄由正在用的分頁送出，而且只送一次');
}

/* ---------- 已經讓出去的分頁（後端還在但不再寫入）也一樣 ---------- */
{
  const B = browser();
  const a = openTab(B), c = openTab(B);
  becomeWriter(a);
  listen(B, a, '稻香');
  a.w.ywLock.lost();          // c 把鎖收回，a 停止寫入
  becomeWriter(c);
  endListening(B);
  a.advance(3100);
  assert.deepEqual(a.logs(), [], '讓出去的分頁不該送出紀錄（它已經不寫入了）');
  assert.deepEqual(get(B, 'warmth.listen.sess')?.songs, ['稻香']);
  c.advance(3100);
  assert.equal(c.logs().length, 1, '接手的分頁要把這段一起聽送出去');
  assert.deepEqual(c.logs()[0].body.songs, ['稻香']);
  ok('換到另一個分頁之後：紀錄由接手的分頁送出');
}

/* ---------- 鎖還沒拿到的開機階段先等，拿到之後照常送 ---------- */
{
  const B = browser();
  put(B, 'warmth.listen.sess', { key: 'c_1:1', cid: 'c_1', who: 'k1', t0: Date.now() - 600000, end: Date.now() - 120000, songs: ['七里香'], chat: [] });
  const a = openTab(B);
  a.advance(2000);   // 開機 1.5 秒那一次
  assert.deepEqual(a.logs(), []);
  assert.deepEqual(get(B, 'warmth.listen.sess')?.songs, ['七里香'], '還不知道這一頁能不能寫入時，先不動上次留下的紀錄');
  becomeWriter(a);
  a.advance(3000);
  assert.equal(a.logs().length, 1, '拿到鎖之後要把上次留下的紀錄送出去');
  assert.deepEqual([a.logs()[0].body.songs, a.logs()[0].body.minutes], [['七里香'], 8]);
  ok('重新打開時：等這一頁確定能寫入才送出上次留下的紀錄');
}

/* ---------- 沒有鎖的模組（或只有備用的空殼）時照舊 ---------- */
for (const lock of ['none', 'stub']) {
  const B = browser();
  const a = openTab(B, { lock });
  listen(B, a, '晴天');
  endListening(B);
  a.advance(3100);
  assert.equal(a.logs().length, 1, 'yw-lock.js 沒載到時要跟以前一樣送出');
}
ok('yw-lock.js 沒載到：跟以前一樣記、一樣送');

console.log(`\n一起聽的紀錄只由拿著寫入權的分頁送出：${n} 項通過`);
process.exit(0);
