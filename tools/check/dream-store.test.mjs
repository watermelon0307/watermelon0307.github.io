// 夢境資料安全（os/dream-store.js＋os/dream.js），不用瀏覽器：node tools/check/dream-store.test.mjs
// - 存第 41 個夢／第 401 句：一個都不刪，save() 回 over，畫面跳出「匯出 JSON」「封存舊的夢」
// - 空間滿了（QuotaExceededError）：照實回報 quota，存檔原樣不動；讀不到原本的存檔就不寫；JSON 壞掉先備份
// - 封存＋拿回來來回一次資料一樣；第二個 key 寫失敗時第一個還原
// - 9 千字的角色設定：送出的系統提示第一段就是【分級】、而且整段都在；畫面出現「部分設定因長度未送出」
// - 「■ 停」：AbortController 真的中止（假 fetch 看得到 signal.aborted），舊的回覆留著；「換一個回覆」新的回來才換
// - 「回到夢裡」先問、小記留著；示範句標「示範」、不寫進主線記憶；刪除的確認寫明會同步到雲端存檔
// - 世界線（2026-12-17）：同一位角色 3 條世界線各自的對話分開；換線只記 seen、不改任何一句；舊存檔照樣列得出來；
//   空間滿了換線也不丟資料；不同身分的存檔互不出現；從資料卡／生命檔案進來打開 TA 的清單或那一條；「現代」模板與分級照舊
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const STORE = readFileSync(new URL('../../os/dream-store.js', import.meta.url), 'utf8');
const APP = readFileSync(new URL('../../os/dream.js', import.meta.url), 'utf8');
const RATING = readFileSync(new URL('../../os/rating.js', import.meta.url), 'utf8');
let pass = 0;
const ok = (c, label, detail) => { assert.ok(c, label + (detail === undefined ? '' : '\n  實際：' + JSON.stringify(detail).slice(0, 600))); pass++; };
const flush = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

function makeLS() {
  const m = new Map();
  const ls = {
    m, quota: Infinity, throwGet: false, failKey: null, writes: 0,
    getItem(k) { if (ls.throwGet) throw new Error('SecurityError'); return m.has(k) ? m.get(k) : null; },
    setItem(k, v) {
      v = String(v);
      if (ls.failKey && ls.failKey(k)) { const e = new Error('The quota has been exceeded.'); e.name = 'QuotaExceededError'; e.code = 22; throw e; }
      let size = 0; for (const [kk, vv] of m) if (kk !== k) size += vv.length;
      if (size + v.length > ls.quota) { const e = new Error('The quota has been exceeded.'); e.name = 'QuotaExceededError'; e.code = 22; throw e; }
      ls.writes++; m.set(k, v);
    },
    removeItem(k) { m.delete(k); }
  };
  return ls;
}
function storeIn(ls) { const window = { localStorage: ls }; vm.runInNewContext(STORE, { window, Date, JSON, Math, Promise, Error }); return window.YWDream; }
const dream = (i, extra) => Object.assign({ id: 'd' + i, cid: 'c1', cname: '沈硯', at: 1000 + i, upd: 1000 + i, len: 'daily', world: { name: '夢 ' + i, desc: '', me: '', ta: '', open: '開場', style: 'warm' }, msgs: [{ id: 'm' + i, r: 'u', t: '第 ' + i + ' 個夢', at: 1 }] }, extra || {});

// ---------- 1. 第 41 個夢、第 401 句：不刪 ----------
{
  const ls = makeLS(), D = storeIn(ls);
  const db = D.load();
  for (let i = 0; i < 40; i++) db.dreams.push(dream(i));
  let r = D.save(db);
  ok(r.ok && r.over === null && r.count === 40, '40 個夢：存好、沒有超過', r);
  const all = D.load(); all.dreams.unshift(dream(40, { upd: 9999 }));
  r = D.save(all);
  ok(r.ok === true && r.over === 'dreams' && r.count === 41 && r.quota === false, '第 41 個夢：ok＋over=dreams', r);
  const after = D.load();
  ok(after.dreams.length === 41, '41 個夢全部還在', after.dreams.length);
  ok(after.dreams.some((d) => d.id === 'd0'), '最舊的夢沒有被刪掉');
  ok(D.status().over === 'dreams', 'status() 也說超過了');
  // 第 401 句
  const ls2 = makeLS(), D2 = storeIn(ls2), one = D2.load();
  const msgs = []; for (let i = 0; i < 401; i++) msgs.push({ id: 'x' + i, r: i % 2 ? 'a' : 'u', t: 'line ' + i, at: i });
  one.dreams.push(dream(1, { msgs }));
  r = D2.save(one);
  ok(r.ok && r.over === 'lines' && r.long && r.long.id === 'd1' && r.long.n === 401, '第 401 句：ok＋over=lines＋哪個夢', r);
  const back = D2.load().dreams[0].msgs;
  ok(back.length === 401 && back[0].t === 'line 0', '401 句全部還在、第一句沒被切掉', back.length);
}

// ---------- 2. 空間滿了、讀不到、壞掉的 JSON、新版存檔 ----------
{
  const ls = makeLS(), D = storeIn(ls), db = D.load();
  db.dreams.push(dream(1)); assert.ok(D.save(db).ok);
  const before = ls.m.get(D.KEY);
  ls.quota = before.length + 10;
  const big = D.load(); big.dreams[0].msgs.push({ id: 'big', r: 'a', t: 'x'.repeat(5000), at: 2 });
  const r = D.save(big);
  ok(r.ok === false && r.quota === true && r.error === 'quota', 'QuotaExceededError：ok=false、quota=true', r);
  ok(ls.m.get(D.KEY) === before, '空間滿了：原本的存檔一個字都沒動');
  ok(r.db && r.db.dreams[0].msgs.some((m) => m.id === 'big'), '回傳沒存成功的那份（給匯出）');
  const ex = D.exportData(r.db);
  ok(ex.app === 'warmth.dream' && ex.dreams[0].msgs.some((m) => m.id === 'big'), '匯出包含沒存到的內容');
  ls.quota = Infinity;
  // getItem 會丟錯：不寫（免得空白蓋掉真的存檔）
  ls.throwGet = true;
  const blank = D.load();
  ok(blank.dreams.length === 0, '讀不到時 load() 回空的');
  blank.dreams.push(dream(9));
  const r2 = D.save(blank);
  ls.throwGet = false;
  ok(r2.ok === false && r2.error === 'read', '讀不到原本的存檔：不寫、照實回報 read', r2);
  ok(ls.m.get(D.KEY) === before, '讀不到時原本的存檔沒被蓋掉');
  // 壞掉的 JSON：先原樣搬到 broken，再寫
  ls.m.set(D.KEY, '{"v":1,"dreams":[{"id":"a"');
  const fresh = D.load(); fresh.dreams.push(dream(2));
  const r3 = D.save(fresh);
  ok(r3.ok && ls.m.get(D.BKEY) === '{"v":1,"dreams":[{"id":"a"', '壞掉的存檔先備份到 warmth.dream.broken.v1 才覆寫', r3);
  // 新版 App 寫的：不蓋
  ls.m.set(D.KEY, '{"dreams":[],"v":2}');
  const r4 = D.save(D.load());
  ok(r4.ok === false && r4.error === 'newer' && ls.m.get(D.KEY) === '{"dreams":[],"v":2}', '新版存檔：不蓋掉', r4);
  // 讀不懂的舊項目：原樣留著
  ls.m.set(D.KEY, JSON.stringify({ v: 1, dreams: [dream(3), { id: 'weird' }], mem: {} }));
  assert.ok(D.save(D.load()).ok);
  ok(JSON.parse(ls.m.get(D.KEY)).other.some((x) => x.id === 'weird'), '讀不懂的項目留在 other，不刪');
}

// ---------- 3. 封存＋拿回來 ----------
{
  const ls = makeLS(), D = storeIn(ls), db = D.load();
  for (let i = 0; i < 45; i++) db.dreams.push(dream(i));
  assert.ok(D.save(db).ok);
  const snap = JSON.stringify(D.load().dreams.slice().sort((a, b) => a.id < b.id ? -1 : 1));
  const ids = D.oldest(10, 'd0');
  ok(ids.length === 10 && ids.indexOf('d0') < 0 && ids[0] === 'd1', '最舊的 10 個（跳過正在看的）', ids);
  let r = D.archive(ids);
  ok(r.ok && r.moved === 10 && r.count === 35 && r.over === null, '封存 10 個：剩 35 個、不再超過', r);
  ok(D.loadArchive().dreams.length === 10 && D.loadArchive().dreams.every((d) => d.arc), '封存裡有 10 個、記了封存時間');
  ok(ls.m.has(D.AKEY), '封存另存一個 key：' + D.AKEY);
  r = D.restore(ids);
  ok(r.ok && r.moved === 10 && r.count === 45, '全部拿回來', r);
  const back = JSON.stringify(D.load().dreams.slice().sort((a, b) => a.id < b.id ? -1 : 1));
  ok(back === snap, '來回一次資料一模一樣（arc 拿掉了）');
  ok(!ls.m.has(D.AKEY), '封存空了就拿掉那個 key');
  // 第二個 key 寫失敗：第一個還原，兩邊都不會只剩一半
  const mainBefore = ls.m.get(D.KEY);
  ls.failKey = (k) => k === D.KEY;
  r = D.archive(['d5']);
  ls.failKey = null;
  ok(r.ok === false && r.quota === true, '封存時存檔寫不進去：照實回報', r);
  ok(ls.m.get(D.KEY) === mainBefore && !ls.m.has(D.AKEY), '封存失敗：主存檔沒變、封存也還原（沒有只剩一半）');
  // 兩邊有同一個 id（中途斷掉、雲端合併）：兩份都留
  const dupA = D.loadArchive(); dupA.dreams.push(Object.assign(dream(3), { msgs: [{ id: 'old', r: 'u', t: '封存裡的舊版本', at: 1 }] }));
  ls.setItem(D.AKEY, JSON.stringify(dupA));
  r = D.archive(['d3']);
  const arcNow = D.loadArchive().dreams;
  ok(r.ok && arcNow.length === 2 && arcNow.some((d) => d.msgs[0].t === '封存裡的舊版本') && arcNow.some((d) => d.msgs[0].t === '第 3 個夢'), '封存裡已經有同一個 id：兩份都留', arcNow.map((d) => d.id));
  ls.setItem(D.KEY, JSON.stringify(Object.assign(D.load(), { dreams: D.load().dreams.concat([Object.assign(dream(3), { msgs: [{ id: 'm', r: 'u', t: '主存檔的版本', at: 1 }] })]) })));
  r = D.restore(D.loadArchive().dreams.map((d) => d.id));
  const mainNow = D.load().dreams.filter((d) => /第 3 個夢|封存裡的舊版本|主存檔的版本/.test(d.msgs[0].t));
  ok(r.ok && mainNow.length === 3 && !D.loadArchive().dreams.length, '拿回來時我的夢已經有同一個 id：三份都留', mainNow.map((d) => d.id));
  // 封存裡刪掉
  D.archive(['d7']);
  const dm = D.load(); dm.mem.c1 = [{ id: 'd7', at: Date.now(), name: 'x', gist: 'g' }]; D.save(dm);
  r = D.dropArchived('d7');
  ok(r.ok && D.loadArchive().dreams.length === 0 && !(D.load().mem.c1 || []).length, '封存裡刪掉：連「隱約記得」一起忘掉');
}

// ---------- 4. 分級先組裝 ----------
{
  const D = storeIn(makeLS());
  const parts = [
    { k: 'rate', fixed: true, t: '【分級】\n' + '規則'.repeat(300) },
    { k: 'a', p: 1, t: 'A'.repeat(3000) },
    { k: 'b', p: 3, tail: true, label: 'B 設定', t: 'B'.repeat(9000) },
    { k: 'c', p: 2, label: 'C', t: 'C'.repeat(4000) }
  ];
  const r = D.fit(parts, 7900);
  ok(r.text.startsWith('【分級】') && r.text.indexOf('規則'.repeat(300)) === 5, 'fit：【分級】在最前面而且整段');
  ok(r.text.length <= 7900, 'fit：總長不超過上限', r.text.length);
  ok(r.cut.indexOf('B 設定') >= 0 && r.cut.indexOf('C') < 0 && r.text.indexOf('CCCC') > 0, 'fit：照優先順序放，最不重要的被截並回報', r.cut);
  ok(D.fit([{ k: 'r', fixed: true, t: 'R'.repeat(9000) }, { k: 'x', t: 'x' }], 7900).text.length === 9000, 'fit：固定的部分再長也整段送出');
}

// ---------- 5. 跑真的 os/dream.js（假 DOM、假 W.api） ----------
function fakeEl(id) {
  const e = {
    id, _h: '', textContent: '', hidden: false, scrollTop: 0, scrollHeight: 0, value: '', attrs: {}, ls: {},
    style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    get innerHTML() { return this._h; }, set innerHTML(v) { this._h = String(v); },
    get firstChild() { return this._h ? e : null; },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; },
    addEventListener(t, f) { (this.ls[t] = this.ls[t] || []).push(f); },
    querySelector() { return null; }, querySelectorAll() { return []; },
    insertAdjacentHTML(p, h) { this._h += h; }, contains() { return true; }, focus() {}, remove() {}, closest() { return null; }
  };
  return e;
}
function boot({ chars, gate, provider, ls, gateHold, ss }) {
  ls = ls || makeLS();
  const els = {}; const get = (id) => (els[id] = els[id] || fakeEl(id));
  const calls = [], waits = [];
  const docLs = {};
  const STATIC = ['drroot', 'drview', 'drbar', 'drbg', 'drbusy', 'drsheet', 'drtoast', 'drtitle', 'drsub', 'drside', 'drbusyt', 'drbusyp'];
  const document = { getElementById: (id) => els[id] || (STATIC.indexOf(id) >= 0 ? get(id) : null), addEventListener(t, f) { (docLs[t] = docLs[t] || []).push(f); }, createElement: () => fakeEl('a'), body: { appendChild() {} } };
  const W = {
    live: true, host: null,
    api(path, o) {
      calls.push({ path, o });
      if (path === '/api/characters') return Promise.resolve({ characters: chars });
      if (path === '/api/providers') return Promise.resolve(provider);
      if (path.startsWith('/api/theater/gate')) return gateHold ? gateHold.p : Promise.resolve(gate);
      if (path === '/api/ai/design') return new Promise((res, rej) => {
        const w = { body: o.body, signal: o.signal, res, rej };
        waits.push(w);
        // 假 fetch：跟瀏覽器一樣，signal 被中止就 reject
        if (o.signal) o.signal.addEventListener('abort', () => { w.aborted = true; const e = new Error('The operation was aborted.'); e.name = 'AbortError'; rej(e); });
      });
      return Promise.reject(new Error('unexpected ' + path));
    },
    listenHost() {}, back() {}, go() {}
  };
  const window = { WOS: W, localStorage: ls, top: null };
  const ctx = { window, document, localStorage: ls, sessionStorage: ss || { getItem: () => null, setItem() {}, removeItem() {} }, location: { hash: '' },
    matchMedia: () => ({ matches: true }), setTimeout, clearTimeout, setInterval, clearInterval, AbortController, Promise, JSON, Math, Date, Error, Blob, URL, console, navigator: {} };
  ctx.window.document = document;
  vm.createContext(ctx);
  vm.runInContext(RATING, ctx); window.WarmthRating = ctx.window.WarmthRating || ctx.WarmthRating;
  vm.runInContext(STORE, ctx);
  vm.runInContext(APP, ctx);
  const root = get('drroot');
  const click = (t, attrs = {}) => {
    const b = { getAttribute: (k) => (k === 'data-t' ? t : attrs[k]), closest: (sel) => (sel === '[data-t]' ? b : null) };
    root.ls.click.forEach((f) => f({ target: b }));
  };
  const sheetClick = (s, attrs = {}) => {
    const b = { getAttribute: (k) => (k === 'data-s' ? s : attrs[k]), closest: (sel) => (sel === '[data-s]' ? b : null) };
    const w = get('drsheet'); assert.ok(w.onclick, '抽屜沒有打開'); w.onclick({ target: b });
  };
  return { ls, D: window.YWDream, els, get, calls, waits, click, sheetClick, view: get('drview'), sheet: get('drsheet'), toast: get('drtoast') };
}
const longText = (n) => '一'.repeat(n);
const char9k = { id: 'c1', name: '沈硯', data: { age: '28', personality: longText(3000), background: longText(3000), story: longText(3000), persona: longText(400), speech: '說話很慢' } };
const real = { providers: [{ id: 'p1', name: '我的模型', preset: 'openai', baseUrl: 'https://example.invalid' }], defaultId: 'p1', active: { provider: 'openai' } };
const gate = { minor: false, adult: false, user: { name: '小雨' }, chars: [{ id: 'c1', romance: false, kin: false }] };
const seed = (ls, dreams) => ls.setItem('warmth.dream.v1', JSON.stringify({ v: 1, dreams, mem: {} }));

{
  // 9k 設定：系統提示第一段是【分級】、整段；畫面寫「部分設定因長度未送出」
  const ls = makeLS();
  seed(ls, [dream(1, { msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }] })]);
  const T = boot({ chars: [char9k], gate, provider: real, ls });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  ok(T.view.innerHTML.indexOf('部分設定因長度未送出') >= 0, '9k 設定：夢裡顯示「部分設定因長度未送出」');
  T.click('reply');
  await flush();
  ok(T.waits.length === 1, '送出一次 /api/ai/design', T.waits.length);
  const sys = T.waits[0].body.system;
  ok(sys.startsWith('【分級】\n'), '系統提示第一段就是【分級】', sys.slice(0, 40));
  ok(sys.indexOf('界線不變：只有成年人之間才寫戀愛或親密內容') > 0 && sys.indexOf('使用者如果要的內容超出上面的分級') > 0, '分級規則整段都在（內容沒改）');
  ok(sys.length <= 7900, '系統提示不超過 7900 字（後端收 8000）', sys.length);
  ok(T.waits[0].signal && typeof T.waits[0].signal.aborted === 'boolean', '請求帶著 AbortSignal');
  // ■ 停：真的中止
  T.click('stop');
  await flush();
  ok(T.waits[0].signal.aborted === true && T.waits[0].aborted === true, '「■ 停」：假 fetch 的 signal 被中止了');
  const after = JSON.parse(T.ls.getItem('warmth.dream.v1')).dreams[0];
  ok(after.msgs.length === 1 && after.msgs[0].t === '你好', '停了：你的那句還在，沒有多寫一句', after.msgs);
  // 後端晚一點才回：不寫進去
  T.waits[0].res({ text: '晚到的回覆' });
  await flush();
  ok(JSON.parse(T.ls.getItem('warmth.dream.v1')).dreams[0].msgs.length === 1, '中止後晚到的回覆不會寫進夢裡');
}

{
  // 換一個回覆：等待中舊的那句一直在存檔裡；停＝中止、舊的留著；新的回來才換，舊的變成版本
  const ls = makeLS();
  seed(ls, [dream(1, { msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }, { id: 'a1', r: 'a', t: '舊的回覆', at: 2 }] })]);
  const T = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: real, ls });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  T.click('regen');
  await flush();
  const mid = JSON.parse(ls.getItem('warmth.dream.v1')).dreams[0].msgs;
  ok(mid.length === 2 && mid[1].t === '舊的回覆', '換一個回覆等待中：舊的那句還在存檔裡（頁面被收掉也不會不見）', mid);
  ok(T.view.innerHTML.indexOf('舊的回覆') >= 0 && T.view.innerHTML.indexOf('正在換一個回覆') >= 0, '等待中畫面照樣顯示舊的那句');
  ok(T.view.innerHTML.indexOf('■ 停') >= 0, '等待中有「■ 停」');
  ok(T.waits[0].body.prompt.indexOf('舊的回覆') < 0 && T.waits[0].body.prompt.indexOf('你好') >= 0, '重新回的是你的上一句（舊回覆不在提示裡）');
  T.click('stop');
  await flush();
  ok(T.waits[0].signal.aborted === true, '換一個回覆的「■ 停」：真的中止請求');
  let now = JSON.parse(ls.getItem('warmth.dream.v1')).dreams[0].msgs;
  ok(now.length === 2 && now[1].t === '舊的回覆' && !now[1].alts, '停了：舊的回覆原封不動', now);
  ok(T.view.innerHTML.indexOf('■ 停') < 0 && T.view.innerHTML.indexOf('換一個回覆') >= 0, '停了：停按鈕收起、「換一個回覆」回來');
  // 再換一次，這次讓它回來
  T.click('regen'); await flush();
  T.waits[1].res({ text: '新的回覆' }); await flush();
  now = JSON.parse(ls.getItem('warmth.dream.v1')).dreams[0].msgs;
  ok(now.length === 2 && now[1].t === '新的回覆' && now[1].alt === '舊的回覆' && now[1].alts[0] === '舊的回覆' && now[1].id === 'a1', '新的回來才換上去，舊的留在版本裡', now[1]);
  // 第三次：舊的兩個版本都留著
  T.click('regen'); await flush();
  T.waits[2].res({ text: '第三個' }); await flush();
  now = JSON.parse(ls.getItem('warmth.dream.v1')).dreams[0].msgs;
  ok(now[1].alts.length === 2 && now[1].alts.indexOf('舊的回覆') >= 0 && now[1].alts.indexOf('新的回覆') >= 0, '換了兩次：兩個舊版本都留著', now[1].alts);
  // 連按兩下：只送一次
  const n0 = T.waits.length;
  T.click('regen'); T.click('regen'); await flush();
  ok(T.waits.length === n0 + 1, '連按兩下「換一個回覆」只送一次', T.waits.length - n0);
  T.waits[n0].rej(Object.assign(new Error('模型掛了'), {})); await flush();
  now = JSON.parse(ls.getItem('warmth.dream.v1')).dreams[0].msgs;
  ok(now.length === 2 && now[1].t === '第三個', '模型出錯：現在那句不動', now[1].t);
}

{
  // 第 41 個夢：從畫面「入夢」，跳出提示、不刪；按「封存舊的夢」真的移過去
  const ls = makeLS(), ds = [];
  for (let i = 0; i < 40; i++) ds.push(dream(i));
  seed(ls, ds);
  const T = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: { providers: [], defaultId: '' }, ls });
  await flush();
  T.click('new'); T.click('pick', { 'data-id': 'c1' }); await flush(); T.click('next'); T.click('tpl', { 'data-id': 'campus' });
  T.click('start');
  await flush(); await new Promise((r) => setTimeout(r, 30)); await flush();
  const all = JSON.parse(ls.getItem('warmth.dream.v1')).dreams;
  ok(all.length === 41 && all.some((d) => d.id === 'd0'), '第 41 個夢：41 個都在，最舊的沒被刪', all.length);
  ok(T.sheet.innerHTML.indexOf('夢存得有點多了') >= 0 && T.sheet.innerHTML.indexOf('匯出 JSON') >= 0 && T.sheet.innerHTML.indexOf('封存舊的夢') >= 0, '跳出提示：「匯出 JSON」「封存舊的夢」', T.sheet.innerHTML.slice(0, 200));
  // 示範模式（沒接 AI）：TA 的開場標「示範」
  const cur = all.filter((d) => d.world.name === '校園')[0];
  ok(cur && cur.msgs[0].demo === true, '示範模式的句子記成 demo', cur && cur.msgs[0]);
  ok(T.view.innerHTML.indexOf('<span class="dr-tag demo">示範</span>') >= 0, '示範句在畫面上標「示範」');
  T.sheetClick('tidy');
  const left = JSON.parse(ls.getItem('warmth.dream.v1')).dreams, arc = JSON.parse(ls.getItem('warmth.dream.archive.v1')).dreams;
  ok(left.length === 35 && arc.length === 6 && left.some((d) => d.id === cur.id), '封存舊的夢：最舊的 6 個移到封存，現在這個留著', [left.length, arc.length]);
  ok(left.length + arc.length === 41, '加起來還是 41 個');
}

{
  // 示範模式醒來＋「回到夢裡」先問、小記留著；刪除確認寫明雲端同步
  const ls = makeLS();
  seed(ls, [dream(1, { demo: true, msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }, { id: 'a1', r: 'a', t: '示範句', at: 2, demo: true }] })]);
  const T = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: { providers: [], defaultId: '' }, ls });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  T.click('menu'); T.sheetClick('wake');
  ok(T.sheet.innerHTML.indexOf('不會讓沈硯在聊天裡記得') >= 0, '示範模式醒來：說明小記不會讓 TA 記得');
  T.sheetClick('ok'); await flush();
  let d = JSON.parse(ls.getItem('warmth.dream.v1'));
  ok(d.dreams[0].woke && d.dreams[0].woke.demo === true && !(d.mem.c1 || []).length, '示範小記：標 demo、沒有寫進「隱約記得」', d.mem);
  ok(T.D.note('c1') === '', '主線聊天的提示沒有夢');
  ok(T.view.innerHTML.indexOf('dr-tag demo">示範') >= 0, '示範小記標「示範」');
  T.click('resume');
  ok(T.sheet.innerHTML.indexOf('不會刪掉') >= 0 && JSON.parse(ls.getItem('warmth.dream.v1')).dreams[0].woke, '回到夢裡：先問，還沒動存檔');
  T.sheetClick('ok');
  d = JSON.parse(ls.getItem('warmth.dream.v1')).dreams[0];
  ok(!d.woke && d.wakes && d.wakes.length === 1 && d.wakes[0].text && d.wakes[0].n === 2, '回到夢裡：小記移到 wakes 留著', d.wakes);
  ok(T.view.innerHTML.indexOf('上次醒來') >= 0, '畫面上看得到上次醒來的小記');
  T.click('menu'); T.sheetClick('del');
  ok(T.sheet.innerHTML.indexOf('雲端和你其他裝置上的也會一起刪掉') >= 0, '刪除確認：寫明會同步到雲端存檔');
  T.sheetClick('x');
  // 舊版示範模式寫進記憶的固定句：不注入
  const D = T.D, m = D.load(); m.mem.c1 = [{ id: 'old', at: Date.now(), name: '夢', me: '', ta: '', gist: '好像夢到一個很遠的地方，你也在。', turns: 0 }]; D.save(m);
  ok(D.note('c1') === '', '舊版示範句的「隱約記得」不注入主線');
  ok(D.remember({ cid: 'c1', id: 'z', world: { name: 'w' }, woke: { demo: true } }, 'x').ok === false, 'remember() 不收示範小記');
}

{
  // 空間滿了：送出你的那句時存不進去 → 照實說、給匯出，輸入框的字留著
  const ls = makeLS();
  seed(ls, [dream(1, { msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }, { id: 'a1', r: 'a', t: '嗨', at: 2 }] })]);
  const T = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: real, ls });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  ls.failKey = (k) => k === 'warmth.dream.v1';
  const ta = T.get('drmsg'); ta.value = '這句不能丟';
  T.get('drroot').ls.submit.forEach((f) => f({ target: { id: 'drform' }, preventDefault() {} }));
  await flush();
  ok(T.sheet.innerHTML.indexOf('存檔空間滿了') >= 0 && T.sheet.innerHTML.indexOf('匯出 JSON') >= 0, '空間滿了：照實說、給匯出');
  ok(ta.value === '這句不能丟', '沒存起來時輸入框裡的字還在');
  ok(T.waits.length === 0, '沒存起來就不送給模型');
  ls.failKey = null;
  T.sheetClick('retry');
  ok(JSON.parse(ls.getItem('warmth.dream.v1')).dreams[0].msgs.length === 3, '空出空間後「再存一次」：那句存進去了');
}

{
  // 「■ 停」按在讀分級的時候（還沒送出）：根本不送給模型；連按兩下送出只送一次
  const ls = makeLS();
  seed(ls, [dream(1, { msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }, { id: 'a1', r: 'a', t: '嗨', at: 2 }] })]);
  const hold = {}; hold.p = new Promise((r) => { hold.go = r; });
  const T = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: real, ls, gateHold: hold });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  const ta = T.get('drmsg'); ta.value = '第一句';
  const submit = () => T.get('drroot').ls.submit.forEach((f) => f({ target: { id: 'drform' }, preventDefault() {} }));
  submit(); submit();
  await flush();
  ok(JSON.parse(ls.getItem('warmth.dream.v1')).dreams[0].msgs.filter((m) => m.t === '第一句').length === 1, '連按兩下送出：你的那句只存一次');
  T.click('stop');
  hold.go(gate); await flush();
  ok(T.waits.length === 0, '還沒送出就按停：不會再送給模型', T.waits.length);
  ok(T.view.innerHTML.indexOf('讓沈硯回這一句') >= 0, '停了之後可以按「讓 TA 回這一句」');
}

{
  // 讀不到存檔：清單照實說原因，不假裝是空的
  const ls = makeLS(); ls.throwGet = true;
  const T = boot({ chars: [], gate, provider: real, ls });
  await flush();
  ok(T.view.innerHTML.indexOf('讀不到這台裝置的夢境存檔') >= 0 && T.view.innerHTML.indexOf('你的夢沒有被刪') >= 0, '讀不到存檔：清單照實說原因');
}

// ---------- 6. 世界線（2026-12-17）：存檔這一層 ----------
const W3 = (tpl, name, extra) => Object.assign({ tpl, name, desc: '世界 ' + name, me: '你', ta: 'TA', open: name + '的開場', style: 'warm' }, extra || {});
const three = () => [
  dream(1, { world: W3('campus', '校園'), upd: 3000, msgs: [{ id: 'a1', r: 'u', t: '校園線的第一句', at: 1 }] }),
  dream(2, { world: W3('modern', '現代'), upd: 2000, msgs: [{ id: 'b1', r: 'u', t: '現代線的第一句', at: 1 }, { id: 'b2', r: 'a', t: '現代線 TA 的回覆', at: 2 }] }),
  dream(3, { world: W3('ancient', '古風'), upd: 1000, msgs: [{ id: 'c1m', r: 'u', t: '古風線的第一句', at: 1 }] }),
  dream(4, { cid: 'c2', cname: '林見', world: W3('campus', '別人的校園'), upd: 2500 }),
  dream(5, { world: W3('modern', '現代（分支 1）'), from: { id: 'd2', n: 1 }, upd: 500, msgs: [{ id: 'b1x', r: 'u', t: '現代線的第一句', at: 1 }] })
];
const byId = (dbObj) => { const m = {}; dbObj.dreams.forEach((d) => { m[d.id] = d; }); return m; };
{
  const ls = makeLS(), D = storeIn(ls);
  assert.ok(D.save({ v: 1, dreams: three(), mem: {} }).ok);
  const raw0 = ls.m.get(D.KEY), w0 = ls.writes;
  const L = D.lines('c1');
  ok(L.count === 4 && L.lines.map((l) => l.id).join() === 'd1,d2,d5,d3', '一位角色的世界線：依最近的活動排，分支接在原本那條下面', L.lines.map((l) => l.id));
  ok(L.lines.find((l) => l.id === 'd5').depth === 1 && L.lines.find((l) => l.id === 'd2').depth === 0, '分支是第二層');
  ok(!L.lines.some((l) => l.cid !== 'c1'), '別的角色的夢不會出現在這位的世界線');
  ok(L.cur && L.cur.id === 'd1', '上次在哪一條：最近有動的那條', L.cur);
  ok(L.lines[1].kind === '現代' && L.lines[0].kind === '校園' && L.lines[3].kind === '古風', '世界的種類名稱（現代、校園、古風）');
  ok(ls.m.get(D.KEY) === raw0 && ls.writes === w0, 'lines()／cast() 只讀：存檔一個字都沒動');
  const C = D.cast();
  ok(C.length === 2 && C[0].cid === 'c1' && C[0].count === 4 && C[1].cid === 'c2' && C[1].count === 1, '有世界線的角色列：每位幾條、最近有動的在前', C);
  // 換線：只寫 seen，不改 upd、不動任何一句
  const before = byId(JSON.parse(ls.m.get(D.KEY)));
  const r = D.mark('d3');
  const after = byId(JSON.parse(ls.m.get(D.KEY)));
  ok(r.ok && after.d3.seen > 0 && after.d3.upd === before.d3.upd, '換到古風線：只記 seen，upd 不變', after.d3);
  ok(Object.keys(before).every((k) => { const a = Object.assign({}, after[k]); delete a.seen; return JSON.stringify(a) === JSON.stringify(before[k]); }), '換線前後：除了 seen，每個夢的每一句都一模一樣');
  ok(D.lines('c1').cur.id === 'd3', '換過去之後：清單標「上次在」古風線');
  ok(D.mark('nope').ok === false && D.mark('nope').error === 'gone', '換到不存在的線：照實回報 gone，不寫');
  // 空間滿了也照樣打開：存檔原封不動
  const full = ls.m.get(D.KEY);
  ls.failKey = (k) => k === D.KEY;
  const rq = D.mark('d1');
  ls.failKey = null;
  ok(rq.ok === false && rq.quota === true && ls.m.get(D.KEY) === full, '空間滿了換線：沒寫成，但存檔原封不動（什麼都沒少）', rq);
  // 分支互相指（雲端合併等）：一條都不漏
  const ls2 = makeLS(), D2 = storeIn(ls2);
  D2.save({ v: 1, dreams: [dream(7, { from: { id: 'd8', n: 1 } }), dream(8, { from: { id: 'd7', n: 1 } }), dream(9, { from: { id: 'gone', n: 2 } })], mem: {} });
  const L2 = D2.lines('c1');
  ok(L2.count === 3 && ['d7', 'd8', 'd9'].every((id) => L2.lines.some((l) => l.id === id)), '分支互相指來指去、原本那條不在了：三條都列出來', L2.lines.map((l) => l.id));
  // 封存的也算進去（另外寫幾條）
  D.archive(['d3']);
  ok(D.lines('c1').count === 3 && D.lines('c1').archived === 1, '封存了一條：清單少一條、archived=1（沒刪）');
}
{
  // 舊存檔：沒有 tpl、seen、from 的夢照樣列得出來；讀不會改存檔（不用遷移）
  const ls = makeLS(), D = storeIn(ls);
  const old = JSON.stringify({ v: 1, dreams: [{ id: 'o1', cid: 'c1', cname: '沈硯', at: 50, upd: 60, world: { name: '很久以前的夢' }, msgs: [{ id: 'm', r: 'u', t: '舊的一句', at: 1 }] }, { id: 'o2', cid: 'c1', at: 40, world: { name: '' }, msgs: [] }], mem: {} });
  ls.m.set(D.KEY, old);
  const L = D.lines('c1');
  ok(L.count === 2 && L.lines[0].name === '很久以前的夢' && L.lines[0].kind === '' && L.lines[1].name === '平行世界', '舊存檔（沒有 tpl／seen）：兩條都列出來，沒有名字的叫「平行世界」', L.lines);
  ok(ls.m.get(D.KEY) === old, '舊存檔：只是讀，不搬資料、不改格式');
  // 身分分開：yw-idn 讓每個身分的鍵加前綴；換身分後看不到另一個身分的世界線，也不會寫到那邊
  const pre = { v: '' }, base = makeLS();
  const idn = { getItem: (k) => base.getItem(pre.v + k), setItem: (k, v) => base.setItem(pre.v + k, v), removeItem: (k) => base.removeItem(pre.v + k) };
  const DI = storeIn(idn);
  DI.save({ v: 1, dreams: three(), mem: {} });
  pre.v = 'idn:alt:';
  ok(DI.lines('c1').count === 0 && DI.cast().length === 0, '換到另一個身分：看不到原本身分的世界線');
  DI.save({ v: 1, dreams: [dream(30, { world: W3('modern', '小號的現代') })], mem: {} });
  ok(DI.lines('c1').count === 1 && DI.lines('c1').lines[0].name === '小號的現代', '另一個身分有自己的世界線');
  pre.v = '';
  ok(DI.lines('c1').count === 4 && !DI.lines('c1').lines.some((l) => l.name === '小號的現代'), '回到原本的身分：4 條都在，小號的那條沒混進來');
  // KINDS 跟 os/dream.js 的模板一致（外殼、生命檔案、資料卡用這份名字）
  const tpls = [...APP.matchAll(/\{ id: '(\w+)', n: '([^']+)', g: '/g)].map((m) => [m[1], m[2]]);
  ok(tpls.length >= 14 && tpls.every(([id, n]) => D.KINDS[id] === n), 'YWDream.KINDS 跟夢境的模板名稱一致', tpls.filter(([id, n]) => D.KINDS[id] !== n));
  ok(tpls.some(([id, n]) => id === 'modern' && n === '現代'), '有「現代」模板');
}

// ---------- 7. 世界線：跑真的 os/dream.js ----------
const sess = (init) => { const m = new Map(Object.entries(init || {})); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const cast2 = [{ id: 'c1', name: '沈硯', data: { age: '28' } }, { id: 'c2', name: '林見', data: { age: '25' } }, { id: 'c3', name: '還沒做夢的阿澄', data: { age: '24' } }];
const gate2 = { minor: false, adult: false, user: { name: '小雨' }, chars: [{ id: 'c1', romance: false, kin: false }, { id: 'c2', romance: false, kin: false }, { id: 'c3', romance: false, kin: false }] };
{
  // 從聊天資料卡進來（warmth.dream.char）：TA 已經有世界線＝打開 TA 的清單
  const ls = makeLS(); seed(ls, three());
  const T = boot({ chars: cast2, gate: gate2, provider: real, ls, ss: sess({ 'warmth.dream.char': 'c1' }) });
  await flush();
  const h = T.view.innerHTML;
  ok(T.get('drtitle').textContent === '沈硯的世界線' && /4 條世界線/.test(T.get('drsub').textContent), '資料卡進來：打開「沈硯的世界線」', T.get('drtitle').textContent);
  ok(['d1', 'd2', 'd3', 'd5'].every((id) => h.indexOf('data-t="open" data-id="' + id + '"') >= 0) && h.indexOf('data-id="d4"') < 0, '清單只有沈硯的 4 條（林見的不在）');
  ok(h.indexOf('上次在這裡') >= 0 && h.indexOf('data-t="newfor" data-id="c1"') >= 0, '標「上次在這裡」、有「開一條新的世界線」');
  ok(h.indexOf('dr-card sub') >= 0 && h.indexOf('從第 1 句分出來') >= 0, '分支縮排在原本那條下面');
  ok(h.indexOf('data-t="lines" data-id="c2"') >= 0 && h.indexOf('data-t="alllines"') >= 0, '上方的角色列：全部／每一位');
  // 打開校園線，說一句、TA 回
  T.click('open', { 'data-id': 'd1' });
  T.get('drmsg').value = '校園線新的一句';
  T.get('drroot').ls.submit.forEach((f) => f({ target: { id: 'drform' }, preventDefault() {} }));
  await flush();
  T.waits[0].res({ text: '校園線 TA 新的回覆' }); await flush();
  ok(T.view.innerHTML.indexOf('沈硯的世界線：4 條・換一條') >= 0, '夢裡的開頭：「沈硯的世界線：4 條・換一條」');
  // 換到現代線
  T.click('switch');
  ok(T.sheet.innerHTML.indexOf('現在這條') >= 0 && ['d2', 'd3', 'd5'].every((id) => T.sheet.innerHTML.indexOf('data-s="go" data-id="' + id + '"') >= 0), '換一條世界線：列出另外 3 條，現在這條標出來');
  const upd1 = byId(JSON.parse(ls.getItem('warmth.dream.v1'))).d1.upd;
  T.sheetClick('go', { 'data-id': 'd2' });
  ok(T.view.innerHTML.indexOf('現代線 TA 的回覆') >= 0 && T.view.innerHTML.indexOf('校園線新的一句') < 0, '換到現代線：畫面是現代線自己的對話');
  T.get('drmsg').value = '現代線新的一句';
  T.get('drroot').ls.submit.forEach((f) => f({ target: { id: 'drform' }, preventDefault() {} }));
  await flush();
  const p2 = T.waits[1].body;
  ok(p2.prompt.indexOf('現代線新的一句') >= 0 && p2.prompt.indexOf('現代線 TA 的回覆') >= 0 && p2.prompt.indexOf('校園線') < 0, '現代線送給模型的只有現代線的對話（校園線一句都沒有）');
  ok(p2.system.indexOf('【這場夢的世界】現代') >= 0 && p2.system.startsWith('【分級】'), '現代線的系統提示：世界是現代、【分級】照樣第一段');
  T.waits[1].res({ text: '現代線 TA 新的回覆' }); await flush();
  const s = byId(JSON.parse(ls.getItem('warmth.dream.v1')));
  ok(s.d1.msgs.map((m) => m.t).join('|') === '校園線的第一句|校園線新的一句|校園線 TA 新的回覆', '校園線：自己的 3 句，沒有混進現代線', s.d1.msgs.map((m) => m.t));
  ok(s.d2.msgs.map((m) => m.t).join('|') === '現代線的第一句|現代線 TA 的回覆|現代線新的一句|現代線 TA 新的回覆', '現代線：自己的 4 句', s.d2.msgs.map((m) => m.t));
  ok(s.d3.msgs.length === 1 && s.d5.msgs.length === 1 && s.d4.msgs.length === 1, '古風線、分支、別人的夢都沒動');
  ok(s.d1.upd === upd1 && s.d2.seen > 0, '換線本身不改校園線的 upd；現代線記了 seen');
  ok(Object.keys(s).length === 5, '換來換去：5 個夢一個都沒少');
  // 回到清單：上次在現代線
  T.click('back');
  ok(T.get('drtitle').textContent === '沈硯的世界線' && /上次在「現代」/.test(T.view.innerHTML), '返回：回到沈硯的世界線，標上次在「現代」');
  T.click('back');
  ok(T.get('drtitle').textContent === '夢境' && T.view.innerHTML.indexOf('data-id="d4"') >= 0, '再返回：「我的夢」（全部的角色）');
  // 從角色列換一位
  T.click('lines', { 'data-id': 'c2' });
  ok(T.get('drtitle').textContent === '林見的世界線' && T.view.innerHTML.indexOf('data-id="d4"') >= 0 && T.view.innerHTML.indexOf('data-id="d1"') < 0, '角色列點林見：只看林見的世界線');
}
{
  // 開一條新的「現代」世界線：模板文字標「範例」，不當成 TA 的話；開好之後返回回到 TA 的世界線
  const ls = makeLS(); seed(ls, three());
  const T = boot({ chars: cast2, gate: gate2, provider: { providers: [], defaultId: '' }, ls, ss: sess({ 'warmth.dream.char': 'c1' }) });
  await flush();
  T.click('newfor', { 'data-id': 'c1' }); await flush();
  const w = T.view.innerHTML;
  ok(T.get('drsub').textContent === '沈硯的第 5 條世界線' && w.indexOf('data-id="modern"') >= 0 && w.indexOf('data-id="campus"') >= 0, '開新的：選世界（第 5 條），有「現代」', T.get('drsub').textContent);
  ok(w.indexOf('data-id="contract"') < 0 && w.indexOf('data-id="reunion"') < 0, '一般向：戀愛向模板照舊不出現（分級沒動）');
  T.click('tpl', { 'data-id': 'modern' });
  ok(T.view.innerHTML.indexOf('dr-tag smp">範例') >= 0 && T.view.innerHTML.indexOf('App 內建的「現代」範例（不是沈硯寫的）') >= 0, '設定頁：先填好的欄位標「範例」、寫明不是 TA 寫的');
  T.click('start'); await flush(); await new Promise((r) => setTimeout(r, 20)); await flush();
  const all = JSON.parse(ls.getItem('warmth.dream.v1')).dreams, nd = all.find((d) => d.world.tpl === 'modern' && !/分支/.test(d.world.name) && d.id !== 'd2');
  ok(nd && nd.cid === 'c1' && nd.world.name === '現代' && nd.wall === 'christmas-live' && /末班捷運/.test(nd.world.open), '建立「現代」世界線：tpl=modern、桌布、開場', nd && nd.world);
  ok(all.length === 6, '新的一條加進去，舊的 5 個都在');
  ok(T.view.innerHTML.indexOf('dr-tag smp">範例</span><span>世界設定是 App 內建的範例，不是沈硯說的話') >= 0, '夢的開頭：世界設定標「範例」，不是 TA 說的話');
  ok(nd.msgs[0] && nd.msgs[0].demo === true && T.view.innerHTML.indexOf('dr-tag demo">示範') >= 0, '示範模式的開場照舊標「示範」');
  T.click('back');
  ok(T.get('drtitle').textContent === '沈硯的世界線' && /5 條世界線/.test(T.get('drsub').textContent), '返回：回到沈硯的世界線（5 條）');
}
{
  // 「現代」模板的欄位跟其他模板一樣；開場是旁白，沒有替 TA 寫台詞；分級：未成年角色只有一般向
  const m = /\{ id: 'modern',[\s\S]*?style: '(\w+)' \}/.exec(APP), c = /\{ id: 'campus',[\s\S]*?style: '(\w+)' \}/.exec(APP);
  const keys = (t) => (t.match(/\b(id|n|g|wall|hue|d|desc|me|ta|open|style|rom):/g) || []).join();
  ok(m && c && keys(m[0]) === keys(c[0]) && m[0].indexOf('rom:') < 0, '「現代」的欄位跟校園一樣、沒有 rom（不是戀愛限定）', m && keys(m[0]));
  const open = /open: '([^']+)'/.exec(m[0])[1];
  ok(open.indexOf('「') < 0 && !/[他她]/.test(m[0]), '「現代」的開場只是旁白（沒有 TA 的台詞）、沒有「他／她」', open);
  const ls = makeLS();
  const T = boot({ chars: [{ id: 'k1', name: '小葵', data: { age: '16' } }], gate: { minor: false, adult: true, user: {}, chars: [{ id: 'k1', romance: true, kin: false }] }, provider: real, ls, ss: sess({ 'warmth.dream.char': 'k1' }) });
  await flush();
  const h = T.view.innerHTML;
  ok(T.get('drtitle').textContent === '選一個世界' && h.indexOf('data-id="modern"') >= 0, '還沒有世界線的角色：直接選世界，有「現代」');
  ok(h.indexOf('data-id="contract"') < 0 && /未滿 18 歲/.test(h), '未滿 18 的角色：戀愛向模板照舊不出現');
}
{
  // 生命檔案點一條（warmth.dream.open）：直接打開那一條；那條不在了：打開 TA 的清單並照實說
  const ls = makeLS(); seed(ls, three());
  const ss = sess({ 'warmth.dream.open': JSON.stringify({ id: 'd3', cid: 'c1' }) });
  const T = boot({ chars: cast2, gate: gate2, provider: real, ls, ss });
  await flush();
  ok(T.get('drtitle').textContent === '古風' && T.view.innerHTML.indexOf('古風線的第一句') >= 0 && !ss.m.has('warmth.dream.open'), '生命檔案點古風線：直接打開古風線（用過就拿掉）');
  ok(byId(JSON.parse(ls.getItem('warmth.dream.v1'))).d3.seen > 0, '打開的那條記成「上次在這裡」');
  T.click('back');
  ok(T.get('drtitle').textContent === '沈硯的世界線', '返回：沈硯的世界線');
  const T2 = boot({ chars: cast2, gate: gate2, provider: real, ls, ss: sess({ 'warmth.dream.open': JSON.stringify({ id: 'gone', cid: 'c1' }) }) });
  await flush(); await new Promise((r) => setTimeout(r, 450));
  ok(T2.get('drtitle').textContent === '沈硯的世界線' && /已經不在/.test(T2.toast.textContent), '那條不在了：打開 TA 的清單，照實說', T2.toast.textContent);
}
{
  // 刪掉現在這條：TA 還有別條就回到 TA 的世界線
  const ls = makeLS(); seed(ls, three());
  const T = boot({ chars: cast2, gate: gate2, provider: real, ls, ss: sess({ 'warmth.dream.char': 'c1' }) });
  await flush();
  T.click('open', { 'data-id': 'd3' });
  T.click('menu');
  ok(T.sheet.innerHTML.indexOf('換一條世界線') >= 0 && T.sheet.innerHTML.indexOf('一共有 4 條') >= 0, '夢的選單：「換一條世界線」');
  T.sheetClick('del'); T.sheetClick('ok');
  ok(T.get('drtitle').textContent === '沈硯的世界線' && /3 條世界線/.test(T.get('drsub').textContent), '刪掉古風線：回到沈硯的世界線（3 條）');
  ok(JSON.parse(ls.getItem('warmth.dream.v1')).dreams.length === 4, '只刪了那一條');
}

console.log('dream-store：' + pass + ' 項通過');
