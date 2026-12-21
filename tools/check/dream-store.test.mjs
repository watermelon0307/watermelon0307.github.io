// 夢境資料安全（os/dream-store.js＋os/dream.js），不用瀏覽器：node tools/check/dream-store.test.mjs
// - 存第 41 個夢／第 401 句：一個都不刪，save() 回 over，畫面跳出「匯出 JSON」「封存舊的夢」
// - 空間滿了（QuotaExceededError）：照實回報 quota，存檔原樣不動；讀不到原本的存檔就不寫；JSON 壞掉先備份
// - 封存＋拿回來來回一次資料一樣；第二個 key 寫失敗時第一個還原
// - 9 千字的角色設定：送出的系統提示第一段就是【分級】、而且整段都在；畫面出現「部分設定因長度未送出」
// - 「■ 停」：AbortController 真的中止（假 fetch 看得到 signal.aborted），舊的回覆留著；「換一個回覆」新的回來才換
// - 「回到夢裡」先問、小記留著；示範句標「示範」、不寫進主線記憶；刪除的確認寫明會同步到雲端存檔
// - 世界線（2026-12-17）：同一位角色 3 條世界線各自的對話分開；換線只記 seen、不改任何一句；舊存檔照樣列得出來；
//   空間滿了換線也不丟資料；不同身分的存檔互不出現；從資料卡／生命檔案進來打開 TA 的清單或那一條；「現代」模板與分級照舊
// - 每條世界線自己記得的事（2026-12-17）：校園線的經歷、關係不會出現在奇幻線（送給模型的、畫面上的都沒有），也不寫進主線的記憶；
//   上限照實擋、舊版本最多 3 份會先說；經歷＋關係＋人格調配＋9 千字設定擠在預算上限時【分級】照樣第一段、整段；
//   人格：性格版本、人格調配槽只讀，選了第二個槽送出去的就是那個；槽刪掉了照實說；校園鎖的角色不換版本；舊夢照舊不帶人格調配；
//   讓 AI 整理：先說費用、送的提示【分級】第一段、存成 AI 生成；示範模式不送；分支／重來不把後面的經歷帶過去
// - 世界書（2026-12-17）：校園線綁的詞條只出現在校園線送出的系統提示，奇幻線、主線聊天的都沒有；持續輪數接著算、換一個回覆同一輪；
//   擠在預算上限時世界書最先讓出空間、【分級】照樣第一段；世界書讀不到照樣回覆並照實說；示範模式不判斷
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
function storeIn(ls, clock = Date) { const window = { localStorage: ls }; vm.runInNewContext(STORE, { window, Date: clock, JSON, Math, Promise, Error }); return window.YWDream; }
const dream = (i, extra) => Object.assign({ id: 'd' + i, cid: 'c1', cname: '沈硯', at: 1000 + i, upd: 1000 + i, len: 'daily', world: { name: '夢 ' + i, desc: '', me: '', ta: '', open: '開場', style: 'warm' }, msgs: [{ id: 'm' + i, r: 'u', t: '第 ' + i + ' 個夢', at: 1 }] }, extra || {});

{
  const ls = makeLS(), D = storeIn(ls);
  const start = D.load();
  start.dreams.push(dream(1), dream(2));
  start.mem.c1 = [{id:'d2',at:Date.now(),gist:'已分享'}];
  ok(D.save(start).ok, '瀏覽器舊存檔有兩則故事與一筆授權');
  const pending = D.load();
  pending.dreams[0].msgs.push({id:'draft',r:'u',t:'斷線前的草稿',at:2});
  ls.failKey = key => key === D.KEY;
  const failure = D.save(pending);
  const retry = D.prepareRetry(failure.db);
  ok(failure.quota && typeof retry === 'function','空間不足時可安全重試');
  ls.failKey = null;
  const newer = D.load();
  newer.mem = {};
  newer.dreams[0].msgs.push({id:'current',r:'u',t:'另一頁的句子',at:3});
  D.save(newer);
  const before = ls.getItem(D.KEY), writes = ls.writes;
  ok(retry().error === 'stale' && ls.getItem(D.KEY) === before && ls.writes === writes,
    '舊視窗不能覆蓋新句子或重開已撤回的授權');
  const again = D.prepareRetry(D.load());
  ls.setItem(D.AKEY,JSON.stringify({v:1,dreams:[dream(3)]}));
  ok(again().error==='stale','封存資料有變動也拒絕覆寫');
  const stopped = D.prepareRetry(D.load());
  ls.throwGet = true;
  ok(stopped().error==='stale' && !D.prepareRetry(newer),'無法核對時保留原檔');
}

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
function boot({ chars, gate, provider, ls, gateHold, ss, top, wb, clock = Date }) {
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
      // 世界書（只讀）：預設沒有綁任何一條線
      if (path === '/api/world-studio/dream') return wb ? Promise.resolve().then(() => wb(o.body)) : Promise.resolve({ bound: 0, titles: [], entries: [], next: {} });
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
  const window = { WOS: W, localStorage: ls, top: top || null };
  const ctx = { window, document, localStorage: ls, sessionStorage: ss || { getItem: () => null, setItem() {}, removeItem() {} }, location: { hash: '' },
    matchMedia: () => ({ matches: true }), setTimeout, clearTimeout, setInterval, clearInterval, AbortController, Promise, JSON, Math, Date: clock, Error, Blob, URL, console, navigator: {} };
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
  const ls = makeLS();
  const d = dream(1, { msgs: [{ id: 'u1', r: 'u', t: '校園', at: 1 }] });
  seed(ls,[d]);
  const T = boot({ chars: [char9k], gate, provider: real, ls });
  await flush(); T.click('open',{'data-id':'d1'});T.click('reply');await flush();
  ok(T.waits.length===1,'世界線改動前送出一次');
  d.msgs[0].t='書店';
  seed(ls,[d]);
  T.waits[0].res({text:'舊世界的答案'}); await flush();
  const updated=JSON.parse(ls.getItem('warmth.dream.v1')).dreams[0];
  ok(updated.msgs.length===1 && updated.msgs[0].t===d.msgs[0].t, '字數、訊息編號與時間相同也不採用舊世界回覆');
}
{
  const ls=makeLS();seed(ls,[dream(1,{msgs:[{id:'u1',r:'u',t:'書',at:1}]})]);
  const T=boot({chars:[char9k],gate,provider:real,ls,wb:q=>{
    if(q.peek)return {bound:0,titles:[]};
    throw Object.assign(new Error('世界線已變更'),{status:409});
  }});
  await flush();T.click('open',{'data-id':'d1'});T.click('reply');await flush();
  ok(T.waits.length===0,'世界書核對失敗時不使用舊世界線呼叫模型');
}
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

{
  let now = 1800000000000;
  class TestClock extends Date { static now() { return now; } }
  const ls = makeLS(), D = storeIn(ls, TestClock), data = three();
  data[3].seen = now + 86400000;
  assert.ok(D.save({ v: 1, dreams: data, mem: {} }).ok);
  const before = byId(D.load());
  for (const id of ['d1', 'd2', 'd5', 'd3', 'd1', 'd1']) {
    assert.ok(D.mark(id).ok);
    const current = storeIn(ls, TestClock).lines('c1').cur;
    ok(current.id === id, '同一毫秒內切換後重開，回到剛選取的線 ' + id, current);
    assert.ok(current.seen < before.d4.seen, '別人的時間不影響這位角色');
  }
  now -= 30000;
  ok(D.mark('d2').ok && D.lines('c1').cur.id === 'd2', '裝置時間往回走後，仍保留最後選擇');
  const ended = byId(D.load());
  ok(JSON.stringify(ended.d4) === JSON.stringify(before.d4), '另一位角色的時間和資料完全不變');
  for (const id of ['d1', 'd2', 'd3', 'd5']) {
    const item = { ...ended[id] };
    delete item.seen;
    assert.deepEqual(item, before[id], '只寫入 seen，不動原訊息和更新時間');
  }
  const stored = ls.getItem(D.KEY);
  ls.quota = 0;
  ok(D.mark('d5').quota && ls.getItem(D.KEY) === stored && D.lines('c1').cur.id === 'd2', '沒有空間時保持上次成功的選擇');
}

// ---------- 7. 世界線：跑真的 os/dream.js ----------
const sess = (init) => { const m = new Map(Object.entries(init || {})); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const cast2 = [{ id: 'c1', name: '沈硯', data: { age: '28' } }, { id: 'c2', name: '林見', data: { age: '25' } }, { id: 'c3', name: '還沒做夢的阿澄', data: { age: '24' } }];
const gate2 = { minor: false, adult: false, user: { name: '小雨' }, chars: [{ id: 'c1', romance: false, kin: false }, { id: 'c2', romance: false, kin: false }, { id: 'c3', romance: false, kin: false }] };
{
  // 從聊天資料卡進來（warmth.dream.char）：TA 已經有世界線＝打開 TA 的清單
  const ls = makeLS(); seed(ls, three());
  // 快速連續換線時，系統時鐘可能只跳動一次。固定時間來覆蓋同一毫秒的寫入。
  class SameTick extends Date { static now() { return 1800000000000; } }
  const T = boot({ chars: cast2, gate: gate2, provider: real, ls, ss: sess({ 'warmth.dream.char': 'c1' }), clock: SameTick });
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
  // 從同一毫秒內開啟的母線另存分支。分支沿用原訊息，另存時要更新位置。
  const ls = makeLS(); seed(ls, three());
  class BranchClock extends Date { static now() { return 1800000000000; } }
  const T = boot({ chars: cast2, gate: gate2, provider: real, ls, ss: sess({ 'warmth.dream.char': 'c1' }), clock: BranchClock });
  await flush();
  T.click('open', { 'data-id': 'd2' });
  const before = byId(T.D.load()).d2, writes = ls.writes;
  T.click('msg', { 'data-i': '1' });
  T.sheetClick('branch');
  const all = storeIn(ls).load(), fork = all.dreams.find(d => d.from?.id === 'd2' && d.id !== 'd5');
  ok(fork && storeIn(ls).lines('c1').cur.id === fork.id, '新分支和母線同一時刻，重開選取新分支');
  assert.deepEqual(byId(all).d2, before);
  assert.deepEqual(fork.msgs, before.msgs);
  ok(ls.writes === writes + 1, '新分支和位置一次寫入');
}
{
  // 開一條新的「現代」世界線：模板文字標「範例」，不當成 TA 的話；開好之後返回回到 TA 的世界線
  const ls = makeLS(), existing = three();
  existing[0].seen = Date.now() + 30000;
  seed(ls, existing);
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
  ok(storeIn(ls).lines('c1').cur.id === nd.id, '裝置時間往回走時，新建的線仍是最後選擇');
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

// ---------- 8. 每條世界線自己記得的事：經歷、關係、人格（2026-12-17） ----------
{
  // 存檔這一層：只寫在那一條、上限照實擋、舊版本最多 3 份
  const ls = makeLS(), D = storeIn(ls);
  assert.ok(D.save({ v: 1, dreams: three(), mem: {} }).ok);
  let r = D.setMemo('d1', { saga: { text: '校園線：社團博覽會那天你們一起撿傳單。', upto: 1, by: 'user' }, rel: { text: '剛認識的社團同學', upto: 1, by: 'user' } });
  ok(r.ok && r.dropped === 0, 'setMemo：校園線存好了', r);
  const m1 = byId(JSON.parse(ls.m.get(D.KEY)));
  ok(m1.d1.saga.text.indexOf('撿傳單') > 0 && m1.d1.saga.by === 'user' && m1.d1.rel.text === '剛認識的社團同學', '經歷和關係存在校園線上');
  ok(!m1.d2.saga && !m1.d2.rel && !m1.d3.saga && !m1.d4.saga, '別條線（現代、古風、別人的夢）都沒有');
  ok(JSON.stringify(JSON.parse(ls.m.get(D.KEY)).mem) === '{}', '主線的「隱約記得」沒有多任何東西');
  ok(D.lines('c1').lines.find((l) => l.id === 'd1').rel === '剛認識的社團同學' && !D.lines('c1').lines.find((l) => l.id === 'd2').rel, 'lines()：只有校園線帶著關係');
  const raw = ls.m.get(D.KEY);
  r = D.setMemo('d1', { saga: { text: '長'.repeat(D.SAGA_MAX + 1), upto: 1, by: 'user' } });
  ok(r.ok === false && r.error === 'long' && r.field === 'saga' && r.max === 600 && r.n === 601 && ls.m.get(D.KEY) === raw, '經歷超過 600 字：不存、照實回報幾個字，存檔沒動', r);
  r = D.setMemo('d1', { rel: { text: '關'.repeat(121), by: 'user' } });
  ok(r.ok === false && r.field === 'rel' && r.max === 120, '關係超過 120 字：不存', r);
  ok(D.setMemo('d1', { saga: { text: '校園線：社團博覽會那天你們一起撿傳單。', upto: 1, by: 'user' } }).same === true, '字一樣：不多存一份');
  for (let k = 2; k <= 4; k++) D.setMemo('d1', { saga: { text: '第 ' + k + ' 版經歷', upto: 1, by: 'ai' } });
  let mm = D.memoOf(D.load().dreams.find((d) => d.id === 'd1'));
  ok(mm.hist.length === 3 && mm.saga.text === '第 4 版經歷' && mm.hist[2].saga.text.indexOf('撿傳單') > 0, '換了三次：三份舊版本都留著（新→舊）', mm.hist.map((h) => h.saga && h.saga.text));
  r = D.setMemo('d1', { saga: { text: '第 5 版經歷', upto: 1, by: 'ai' } });
  mm = D.memoOf(D.load().dreams.find((d) => d.id === 'd1'));
  ok(r.ok && r.dropped === 1 && mm.hist.length === 3 && !mm.hist.some((h) => h.saga && /撿傳單/.test(h.saga.text)), '第四次：最舊的那份拿掉，回報 dropped=1（畫面先說）', r);
  r = D.undoMemo('d1', 0);
  mm = D.memoOf(D.load().dreams.find((d) => d.id === 'd1'));
  ok(r.ok && mm.saga.text === '第 4 版經歷' && mm.hist[0].saga.text === '第 5 版經歷' && mm.hist.length === 3, '換回之前的版本：現在那份放回舊版本，一份都沒少', mm.hist.map((h) => h.saga && h.saga.text));
  ok(D.setMemo('nope', { rel: { text: 'x' } }).error === 'gone', '找不到的線：照實回報');
  r = D.setPersona('d2', { ver: 'v2', verName: '高中版', mix: 's2', mixName: '溫柔' });
  ok(r.ok && D.memoOf(D.load().dreams.find((d) => d.id === 'd2')).persona.mix === 's2' && !D.load().dreams.find((d) => d.id === 'd1').persona, 'setPersona：只寫在那一條');
  const legacy = D.memoOf({ id: 'x', msgs: [] });
  ok(legacy.saga === null && legacy.rel === null && legacy.persona.ver === 'chat' && legacy.persona.mix === 'none' && legacy.persona.set === false, '舊夢（沒有這些欄位）：沒有經歷、性格跟著聊天、不帶人格調配（跟以前一樣）', legacy);
  // VERK（夢境跟著性格版本換的欄位）都是後端 ywVerKeys 的欄位，也都是夢境人設 PF 的欄位
  const IDX = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
  const vk = JSON.parse(/const ywVerKeys = (\[[^\]]+\])/.exec(IDX)[1]), verk = JSON.parse(/var VERK = (\[[^\]]+\])/.exec(APP)[1].replace(/'/g, '"'));
  const pf = [...(/var PF = \[([\s\S]*?)\];/.exec(APP)[1]).matchAll(/\['(\w+)'/g)].map((x) => x[1]);
  ok(verk.length >= 8 && verk.every((k) => vk.indexOf(k) >= 0 && pf.indexOf(k) >= 0) && vk.filter((k) => pf.indexOf(k) >= 0).every((k) => verk.indexOf(k) >= 0), 'VERK＝ywVerKeys 和夢境人設欄位的交集', { verk, missing: vk.filter((k) => pf.indexOf(k) >= 0 && verk.indexOf(k) < 0) });
}

// 假的外殼人格調配（yw-persona.js 的 store／promptOf 只讀介面）
const fakeTop = (slots, active) => ({ YWPersona: { store: { of: () => ({ active, slots: slots.slice() }), put() { throw new Error('夢境不應該改人格調配'); }, remove() { throw new Error('不應該刪'); }, setActive() { throw new Error('不應該換'); } },
  promptOf: (rc, o) => '## 人格調配（玩家在 PERSONA STUDIO 調的「' + o.name + '」）\n- ' + (rc.say || '') + (rc.big ? '調'.repeat(rc.big) : '') } });
const twoSlots = [{ id: 's1', name: '傲嬌調配', recipe: { say: '嘴硬心軟' } }, { id: 's2', name: '溫柔調配', recipe: { say: '說話很輕' } }];
const verChar = (extra) => ({ id: 'c1', name: '沈硯', data: Object.assign({ age: '28', personality: '現在版本的個性ABC', activeVersion: 'v1',
  versions: [{ id: 'v1', name: '原本的樣子' }, { id: 'v2', name: '高中版', fields: { personality: '高中版的個性XYZ', speech: '高中版的說話' } }] }, extra || {}) });
const sendIn = async (T, id, text) => {
  T.click('open', { 'data-id': id });
  T.get('drmsg').value = text;
  T.get('drroot').ls.submit.forEach((f) => f({ target: { id: 'drform' }, preventDefault() {} }));
  await flush();
};
{
  // 校園線的經歷不會出現在奇幻線：真的 os/dream.js 送給模型的提示
  const ls = makeLS();
  const ds = three(); ds[2] = dream(3, { world: W3('fantasy', '公會委託'), upd: 1000, msgs: [{ id: 'f1', r: 'u', t: '奇幻線的第一句', at: 1 }, { id: 'f2', r: 'a', t: '奇幻線 TA 的回覆', at: 2 }] });
  ds[0].saga = { text: '校園線的經歷：你們在社團博覽會撿傳單，約好期中考一起去圖書館。', upto: 1, at: 1, by: 'user' };
  ds[0].rel = { text: '剛認識的社團同學（校園線）', upto: 1, at: 1, by: 'ai' };
  seed(ls, ds);
  const T = boot({ chars: cast2, gate: gate2, provider: real, ls, ss: sess({ 'warmth.dream.char': 'c1' }) });
  await flush();
  ok(/剛認識的社團同學（校園線）/.test(T.view.innerHTML) && (T.view.innerHTML.match(/dr-card-rel/g) || []).length === 1, 'TA 的世界線：只有校園線的卡片寫著關係');
  await sendIn(T, 'd3', '奇幻線新的一句');
  const fq = T.waits[0].body;
  ok(fq.system.indexOf('【這場夢的世界】公會委託') >= 0 && fq.system.startsWith('【分級】'), '奇幻線的系統提示：世界是公會委託、【分級】第一段');
  ok(!/校園線的經歷|社團同學|圖書館/.test(fq.system + fq.prompt) && fq.system.indexOf('【這條世界線到目前為止') < 0 && fq.system.indexOf('【你們在這條世界線的關係') < 0, '奇幻線送出去的：沒有校園線的經歷和關係', fq.system.slice(0, 200));
  ok(!/校園線的經歷|社團同學/.test(T.view.innerHTML) && /還沒有整理這條線的經歷/.test(T.view.innerHTML), '奇幻線的畫面：「這條線記得的事」是空的，沒有校園線的');
  T.waits[0].res({ text: '奇幻線 TA 新的回覆' }); await flush(); await new Promise((r) => setTimeout(r, 20));
  T.click('back');
  await sendIn(T, 'd1', '校園線新的一句');
  const cq = T.waits[1].body;
  ok(cq.system.startsWith('【分級】') && cq.system.indexOf('【這條世界線到目前為止（只屬於這條線，跟你們的主線、其他世界線都無關）】\n校園線的經歷') > 0 && cq.system.indexOf('【你們在這條世界線的關係（只在這條線）】剛認識的社團同學') > 0, '校園線送出去的：帶著自己的經歷和關係、【分級】照樣第一段');
  ok(cq.system.indexOf('【這場夢的世界】') < cq.system.indexOf('【這條世界線到目前為止'), '經歷接在世界設定後面');
  T.waits[1].res({ text: '校園線 TA 新的回覆' }); await flush();
  const after = JSON.parse(ls.getItem('warmth.dream.v1')), m = byId(after);
  ok(!m.d3.saga && !m.d3.rel && m.d1.saga.text.indexOf('圖書館') > 0, '存檔：奇幻線沒有被寫進經歷，校園線的還在');
  ok(JSON.stringify(after.mem) === '{}' && T.D.note('c1') === '', '主線聊天的提示（隱約記得）沒有經歷，記憶沒動');
  ok(T.calls.every((c) => /^\/api\/(characters|providers|theater\/gate|ai\/design|world-studio\/dream$)/.test(c.path)), '沒有叫主線的記憶、關係或其他寫入的路由（世界書那支只讀）', T.calls.map((c) => c.path));
}
{
  // 預算上限：9 千字設定＋600 字經歷＋120 字關係＋很長的人格調配，【分級】照樣第一段、整段，總長 ≤ 7900
  const ls = makeLS();
  seed(ls, [dream(1, { persona: { ver: 'chat', mix: 'big' }, saga: { text: '經'.repeat(600), upto: 1, at: 1, by: 'ai' }, rel: { text: '關'.repeat(120), upto: 1, at: 1, by: 'user' },
    world: { tpl: 'custom', name: '長長的夢', desc: '設'.repeat(300), me: '我'.repeat(60), ta: '他'.replace('他', 'T').repeat(80), open: '開'.repeat(300), style: 'warm' }, msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }] })]);
  const T = boot({ chars: [char9k], gate, provider: real, ls, top: fakeTop([{ id: 'big', name: '超長調配', recipe: { say: '很長', big: 3000 } }], 'big') });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  ok(/部分設定因長度未送出/.test(T.view.innerHTML) && /人格調配/.test(T.view.innerHTML.slice(T.view.innerHTML.indexOf('部分設定因長度未送出'))), '畫面照實寫「部分設定因長度未送出」（含人格調配）');
  T.click('reply'); await flush();
  const sys = T.waits[0].body.system;
  ok(sys.startsWith('【分級】\n') && sys.indexOf('界線不變：只有成年人之間才寫戀愛或親密內容') > 0 && sys.indexOf('使用者如果要的內容超出上面的分級') > 0, '預算上限：【分級】第一段、整段都在', sys.slice(0, 60));
  ok(sys.length <= 7900, '預算上限：總長不超過 7900', sys.length);
  ok(sys.indexOf('關'.repeat(120)) > 0 && sys.indexOf('經'.repeat(100)) > 0, '關係整段、經歷（至少前面）都送出了');
  ok(sys.indexOf('調'.repeat(1300)) < 0, '人格調配被截短（最先讓出空間）');
}
{
  // 人格：性格版本＋人格調配槽（只讀），選第二個槽、高中版；舊夢照舊；槽刪掉照實說；校園鎖不換版本
  const ls = makeLS();
  seed(ls, [dream(1, { msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }] }), dream(2, { upd: 2000, persona: { ver: 'chat', mix: 'chat' }, msgs: [{ id: 'u2', r: 'u', t: '新線', at: 1 }] })]);
  let slots = twoSlots.slice();
  const top = { YWPersona: Object.assign({}, fakeTop(twoSlots, 's1').YWPersona, { store: Object.assign({}, fakeTop(twoSlots, 's1').YWPersona.store, { of: () => ({ active: 's1', slots: slots.slice() }) }) }) };
  const T = boot({ chars: [verChar()], gate, provider: real, ls, top });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  ok(/不帶人格調配/.test(T.view.innerHTML), '舊夢：畫面寫「不帶人格調配」（跟以前一樣）');
  T.click('reply'); await flush();
  let sys = T.waits[0].body.system;
  ok(sys.indexOf('人格調配') < 0 && sys.indexOf('現在版本的個性ABC') > 0 && sys.indexOf('高中版') < 0, '舊夢送出去的：沒有人格調配、用聊天現在的版本（跟以前一樣）');
  T.waits[0].res({ text: '回覆一' }); await flush(); await new Promise((r) => setTimeout(r, 20));
  // 從畫面選：這條線用「高中版」＋「溫柔調配」
  T.click('memo');
  ok(T.sheet.innerHTML.indexOf('只屬於這條世界線') >= 0 && T.sheet.innerHTML.indexOf('不會寫進你們主線聊天的記憶和關係') >= 0, '「這條線記得的事」：照實說只在這條線');
  T.sheetClick('pz');
  const ph = T.sheet.innerHTML;
  ok(ph.indexOf('高中版') >= 0 && ph.indexOf('溫柔調配') >= 0 && ph.indexOf('傲嬌調配') >= 0 && ph.indexOf('不會改它們') >= 0, '人格抽屜：列出性格版本和人格調配槽、寫明只讀');
  T.sheetClick('ver', { 'data-id': 'v2' });
  T.sheetClick('mix', { 'data-id': 's2' });
  const p1 = byId(JSON.parse(ls.getItem('warmth.dream.v1'))).d1.persona;
  ok(p1.ver === 'v2' && p1.verName === '高中版' && p1.mix === 's2' && p1.mixName === '溫柔調配', '存在這條線：高中版＋溫柔調配', p1);
  ok(!byId(JSON.parse(ls.getItem('warmth.dream.v1'))).d2.persona.mix.startsWith('s2'), '別條線的人格沒變');
  T.sheetClick('back');
  ok(T.sheet.innerHTML.indexOf('「你好」') < 0 && T.sheet.innerHTML.indexOf('記得的事') >= 0, '「回上一頁」回到這條線記得的事');
  T.sheetClick('x');
  T.get('drmsg').value = '第二句';
  T.get('drroot').ls.submit.forEach((f) => f({ target: { id: 'drform' }, preventDefault() {} }));
  await flush();
  sys = T.waits[1].body.system;
  ok(sys.startsWith('【分級】') && sys.indexOf('高中版的個性XYZ') > 0 && sys.indexOf('現在版本的個性ABC') < 0 && sys.indexOf('「高中版」這個性格版本') > 0, '送出去的人設是高中版那一版', sys.slice(sys.indexOf('【你原本的設定'), sys.indexOf('【你原本的設定') + 160));
  ok(sys.indexOf('溫柔調配') > 0 && sys.indexOf('說話很輕') > 0 && sys.indexOf('傲嬌調配') < 0, '送出去的人格調配是選的第二個槽（不是聊天正在用的）');
  T.waits[1].res({ text: '回覆二' }); await flush(); await new Promise((r) => setTimeout(r, 20));
  // 槽刪掉了：照實說、不帶
  slots = [twoSlots[0]];
  T.click('memo');
  ok(/選的人格調配不在了/.test(T.sheet.innerHTML), '槽刪掉了：抽屜照實說');
  T.sheetClick('x');
  T.click('regen'); await flush();
  sys = T.waits[2].body.system;
  ok(sys.indexOf('溫柔調配') < 0 && sys.indexOf('傲嬌調配') < 0 && sys.indexOf('高中版的個性XYZ') > 0, '槽刪掉了：這條線先不帶人格調配（不會偷偷換成聊天的）');
  T.waits[2].res({ text: '回覆三' }); await flush();
  // 新的世界線：跟著聊天（聊天正在用傲嬌調配）
  T.click('back'); T.click('open', { 'data-id': 'd2' }); T.click('reply'); await flush();
  sys = T.waits[3].body.system;
  ok(sys.indexOf('傲嬌調配') > 0 && sys.indexOf('嘴硬心軟') > 0, '「跟著聊天」的線：帶聊天正在用的人格調配');
  T.waits[3].res({ text: '回覆四' }); await flush();
  // 校園鎖：不另外選版本
  const ls2 = makeLS();
  seed(ls2, [dream(1, { persona: { ver: 'v2', verName: '高中版', mix: 'none' }, msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }] })]);
  const T2 = boot({ chars: [verChar({ schoolLock: true })], gate, provider: real, ls: ls2, top: fakeTop(twoSlots, 's1') });
  await flush();
  T2.click('open', { 'data-id': 'd1' }); T2.click('reply'); await flush();
  const s2 = T2.waits[0].body.system;
  ok(s2.indexOf('高中版的個性XYZ') < 0 && s2.indexOf('現在版本的個性ABC') > 0, '校園鎖的角色：夢裡不換性格版本（分級跟著聊天現在的版本）');
  T2.waits[0].res({ text: '回覆' }); await flush(); await new Promise((r) => setTimeout(r, 20));
  T2.click('memo'); T2.sheetClick('pz');
  ok(/有校園鎖/.test(T2.sheet.innerHTML) && T2.sheet.innerHTML.indexOf('data-s="ver"') < 0, '校園鎖：抽屜照實說原因、沒有版本可以選');
}
{
  // 讓 AI 整理：先說費用、【分級】第一段、存成 AI 生成；很長的線分次整理
  const ls = makeLS(), msgs = [];
  for (let i = 0; i < 60; i++) msgs.push({ id: 'L' + i, r: i % 2 ? 'a' : 'u', t: (i % 2 ? 'TA 第 ' : '你第 ') + i + ' 句：' + '雨'.repeat(300), at: i });
  seed(ls, [dream(1, { msgs })]);
  const T = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: real, ls });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  ok(/前面有 \d+ 句沈硯回覆時已經看不到/.test(T.view.innerHTML), '很長的線：開頭照實寫前面幾句 TA 看不到了');
  T.click('memo');
  ok(T.sheet.innerHTML.indexOf('data-s="gen"') >= 0 && /還有 \d+ 句沒整理進經歷/.test(T.sheet.innerHTML), '抽屜：有「讓 AI 整理」、寫還有幾句沒整理');
  T.sheetClick('gen');
  ok(/讓 AI 整理這條線？/.test(T.sheet.innerHTML) && /整理一次算一句「短」的回覆/.test(T.sheet.innerHTML) && T.waits.length === 0, '整理前先問、寫明費用，還沒送');
  ok(/這次先整理到第 \d+ 句/.test(T.sheet.innerHTML), '太長：照實說這次先整理到第幾句');
  T.sheetClick('ok'); await flush();
  ok(T.waits.length === 1, '確認了才送一次', T.waits.length);
  const q = T.waits[0].body;
  ok(q.system.startsWith('【分級】\n') && /只用在這條線/.test(q.system) && /第 1～\d+ 句/.test(q.prompt) && q.characterId === 'c1' && q.long === true, '整理的請求：【分級】第一段、只用在這條線、帶角色', { head: q.system.slice(0, 30), p: q.prompt.slice(0, 60) });
  const to = +/第 1～(\d+) 句/.exec(q.prompt)[1];
  ok(to > 20 && to < 60, '分次：這次整理到第 ' + to + ' 句');
  T.waits[0].res({ text: '經歷：你們在雨裡走了很久，沈硯答應陪你找到那間舊書店。\n關係：並肩避雨的旅伴，慢慢熟起來' }); await flush();
  const d = byId(JSON.parse(ls.getItem('warmth.dream.v1'))).d1;
  ok(d.saga && d.saga.by === 'ai' && d.saga.upto === to && /舊書店/.test(d.saga.text) && d.rel.text === '並肩避雨的旅伴，慢慢熟起來', '存成這條線的經歷（AI 生成、寫到第幾句）', d.saga);
  ok(/AI 生成/.test(T.sheet.innerHTML) && /寫到第 \d+ 句/.test(T.sheet.innerHTML), '整理好：抽屜標「AI 生成」、寫到第幾句');
  T.sheetClick('gen');
  ok(new RegExp('第 ' + (to + 1) + '～').test(T.sheet.innerHTML), '再整理：從上次整理到的下一句接著');
  T.sheetClick('x');
  // 分支在經歷寫到的句子前面：分支不帶經歷，原本那條還在
  T.click('msg', { 'data-i': '4' }); T.sheetClick('branch'); await flush();
  const all = JSON.parse(ls.getItem('warmth.dream.v1')).dreams, br = all.find((x) => x.from && x.from.id === 'd1');
  ok(br && !br.saga && !br.rel && !br.mhist && byId({ dreams: all }).d1.saga, '分支在第 5 句：不帶寫到後面的經歷，原本那條的還在');
  ok(/沒有帶過來/.test(T.toast.textContent), '分支：照實說經歷沒帶過來', T.toast.textContent);
  if (T.waits.length > 1) { T.waits[T.waits.length - 1].res({ text: '分支的回覆' }); await flush(); }
  // 從這句重來：經歷移到舊版本（不刪）
  T.click('open', { 'data-id': 'd1' });
  T.click('msg', { 'data-i': '9' }); T.sheetClick('rewind');
  ok(/移到「之前的版本」/.test(T.sheet.innerHTML), '重來的確認：寫明經歷會移到之前的版本');
  T.sheetClick('ok'); await flush();
  const d1 = byId(JSON.parse(ls.getItem('warmth.dream.v1'))).d1;
  ok(d1.msgs.length === 10 && !d1.saga && !d1.rel && d1.mhist && d1.mhist[0].saga && /舊書店/.test(d1.mhist[0].saga.text), '重來：經歷移到之前的版本，沒有刪', d1.mhist);
}
{
  // 自己寫：存成「作者設定」；超過上限照實說不存；示範模式沒有「讓 AI 整理」
  const ls = makeLS();
  seed(ls, [dream(1, { demo: true, msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }, { id: 'a1', r: 'a', t: '示範句', at: 2, demo: true }] })]);
  const T = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: { providers: [], defaultId: '' }, ls });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  T.click('memo');
  ok(T.sheet.innerHTML.indexOf('data-s="gen"') < 0 && /示範模式/.test(T.sheet.innerHTML) && T.sheet.innerHTML.indexOf('data-s="ai"') >= 0, '示範模式：沒有「讓 AI 整理」、照實說、給 AI 服務');
  T.sheetClick('edit');
  T.get('drsaga').value = '字'.repeat(601); T.get('drrel').value = '室友';
  T.sheetClick('ok');
  ok(/經歷最多 600 字，現在 601 字/.test(T.toast.textContent) && !byId(JSON.parse(ls.getItem('warmth.dream.v1'))).d1.saga, '超過 600 字：照實說、什麼都沒存', T.toast.textContent);
  T.get('drsaga').value = '我們在雨夜的旅館裡認識。';
  T.sheetClick('ok');
  const d = byId(JSON.parse(ls.getItem('warmth.dream.v1'))).d1;
  ok(d.saga.by === 'user' && d.saga.upto === 2 && d.rel.text === '室友' && /作者設定/.test(T.view.innerHTML), '自己寫的：存成作者設定、畫面標「作者設定」', d.saga);
  ok(T.waits.length === 0, '示範模式：沒有送任何請求');
}

// ---------- 9. 世界書：只帶綁了這條線的詞條（2026-12-17） ----------
// 假的後端：照 index.app.js 的 /api/world-studio/dream，用真的 os/world-engine.js 判斷
const { select: wbSelect } = await import('../../os/world-engine.js');
function wbRoute(books, log) {
  return (q) => {
    log.push(JSON.parse(JSON.stringify(q)));
    const tied = (e) => e.enabled && !e.deleted && (e.dream || e.dreamKind);
    const own = books.flatMap((b) => b.entries.filter((e) => tied(e) && (e.dream ? e.dream === q.dreamId : e.dreamKind === q.kind)));
    const out = { bound: own.length, titles: own.map((e) => e.title), entries: [], next: {} };
    if (q.peek) return out;
    const r = wbSelect({ books }, { character: q.characterId, dream: { id: q.dreamId, kind: q.kind }, messages: q.messages.map((m) => ({ source: m.r === 'u' ? '使用者' : 'AI', text: m.t })) }, q.state || {});
    out.entries = r.active.map((x) => { const e = own.find((y) => y.id === x.id); return { id: x.id, title: e.title, content: e.content }; });
    out.next = r.next;
    return out;
  };
}
const wbE = (id, extra) => Object.assign({ id, title: id, keys: '', content: id + ' 的內容', enabled: true, constant: true }, extra || {});
{
  // 校園線（d1）綁了一條、每一條校園夢一條；奇幻線（d3）一條都沒綁：送給模型的只有自己那條線的
  const ls = makeLS(), log = [];
  const ds = three(); ds[2] = dream(3, { world: W3('fantasy', '公會委託'), upd: 1000, msgs: [{ id: 'f1', r: 'u', t: '奇幻線的第一句', at: 1 }] });
  seed(ls, ds);
  const books = [{ enabled: true, entries: [wbE('校園線的社團教室', { dream: 'd1', content: '社團教室在舊大樓三樓，窗戶關不緊' }), wbE('校園夢的宿舍門禁', { dreamKind: 'campus', content: '宿舍晚上十二點鎖門' }),
    wbE('奇幻線沒綁的主線設定', { content: '主線的城市叫新霓市' }), wbE('黏著的設定', { dream: 'd1', constant: false, keys: '圖書館', sticky: 2, content: '圖書館的鑰匙在 TA 那裡' })] }];
  const T = boot({ chars: cast2, gate: gate2, provider: real, ls, wb: wbRoute(books, log) });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  await flush();
  ok(log.length === 1 && log[0].peek === true && log[0].dreamId === 'd1' && log[0].kind === 'campus', '打開校園線：先數一下綁了幾條（peek，不判斷觸發）', log[0]);
  T.click('reply'); await flush();
  const q1 = log[log.length - 1];
  ok(!q1.peek && q1.dreamId === 'd1' && q1.characterId === 'c1' && q1.messages.length === 1 && q1.messages[0].t === '校園線的第一句', '回覆前問世界書：帶這條線的 id、種類、對話', q1);
  const sys1 = T.waits[0].body.system;
  ok(sys1.startsWith('【分級】\n') && sys1.indexOf('社團教室在舊大樓三樓') > 0 && sys1.indexOf('宿舍晚上十二點鎖門') > 0, '校園線送出去的：【分級】第一段、帶綁了這條線和校園的詞條', sys1.slice(0, 60));
  ok(sys1.indexOf('新霓市') < 0 && sys1.indexOf('圖書館的鑰匙') < 0, '沒綁的詞條不帶；沒觸發的不帶');
  ok(sys1.indexOf('【這場夢的世界】') < sys1.indexOf('【世界書：這條世界線的背景設定'), '世界書接在世界設定後面');
  T.waits[0].res({ text: '校園線 TA 的回覆' }); await flush(); await new Promise((r) => setTimeout(r, 20));
  ok(/世界書・這條線/.test(T.view.innerHTML) && /綁了 3 條/.test(T.view.innerHTML) && /上一句帶了 2 條/.test(T.view.innerHTML) && /作者設定/.test(T.view.innerHTML), '夢的開頭照實寫：綁了幾條、上一句帶了幾條、標作者設定');
  // 觸發「圖書館」：黏著的設定這輪帶、下一輪還在（持續輪數照 next）；換一個回覆用同一輪的 state
  await sendIn(T, 'd1', '我們去圖書館吧');
  const q2 = log[log.length - 1];
  ok(JSON.stringify(q2.state) === '{}' && T.waits[1].body.system.indexOf('圖書館的鑰匙在 TA 那裡') > 0, '說到「圖書館」：這輪帶上', q2.state);
  T.waits[1].res({ text: '好' }); await flush(); await new Promise((r) => setTimeout(r, 20));
  T.click('regen'); await flush();
  const q3 = log[log.length - 1];
  ok(JSON.stringify(q3.state) === JSON.stringify(q2.state) && q3.messages.length === q2.messages.length, '換一個回覆：同一輪，用同一份持續／冷卻狀態', q3.state);
  T.waits[2].res({ text: '好呀' }); await flush(); await new Promise((r) => setTimeout(r, 20));
  await sendIn(T, 'd1', '然後呢');
  const q4 = log[log.length - 1];
  ok(q4.state['黏著的設定'] && q4.state['黏著的設定'].left === 1 && T.waits[3].body.system.indexOf('圖書館的鑰匙在 TA 那裡') > 0, '下一輪：持續輪數接著算（沒提到也還在）', q4.state);
  T.waits[3].res({ text: '嗯' }); await flush(); await new Promise((r) => setTimeout(r, 20));
  // 換到奇幻線：一條都不帶
  T.click('back');
  await sendIn(T, 'd3', '奇幻線新的一句');
  const fq = T.waits[4].body.system;
  ok(fq.startsWith('【分級】') && fq.indexOf('【世界書') < 0 && !/社團教室|宿舍|新霓市|圖書館的鑰匙/.test(fq + T.waits[4].body.prompt), '奇幻線送出去的：沒有校園線的世界書、也沒有沒綁的主線設定');
  ok(!/世界書・這條線/.test(T.view.innerHTML), '奇幻線沒有綁：夢的開頭不放世界書那張卡');
  T.waits[4].res({ text: '出發' }); await flush();
  ok(JSON.stringify(JSON.parse(ls.getItem('warmth.dream.v1')).mem) === '{}' && T.D.note('c1') === '', '主線聊天的提示沒有世界書（記憶沒動）');
  ok(!/社團教室|宿舍晚上/.test(ls.getItem('warmth.dream.v1')), '世界書的內容沒有寫進夢的存檔');
}
{
  // 預算：9 千字設定＋經歷＋關係＋很長的人格調配＋世界書，【分級】照樣第一段、整段；世界書比人格調配先讓出空間，畫面照實寫
  const ls = makeLS(), log = [];
  seed(ls, [dream(1, { world: { tpl: 'campus', name: '長長的夢', desc: '設'.repeat(2000), me: '我', ta: 'T', open: '開'.repeat(300), style: 'warm' }, persona: { ver: 'chat', mix: 'big' },
    saga: { text: '經'.repeat(600), upto: 1, at: 1, by: 'ai' }, rel: { text: '關'.repeat(120), upto: 1, at: 1, by: 'user' }, msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }] })]);
  const books = [{ enabled: true, budget: 8192, entries: [wbE('長設定', { dream: 'd1', content: '書'.repeat(600), limit: 8192 }), wbE('第二條', { dream: 'd1', content: '冊'.repeat(600), limit: 8192 })] }];
  const full = { id: 'c1', name: '沈硯', data: { age: '28' } };
  ['gender', 'occupation', 'tagline', 'personality', 'tags', 'persona', 'speech', 'likes', 'dislikes', 'relation', 'meetStory', 'background', 'story', 'about', 'secrets', 'neverDo'].forEach((k) => { full.data[k] = longText(400); });
  const T = boot({ chars: [full], gate, provider: real, ls, wb: wbRoute(books, log), top: fakeTop([{ id: 'big', name: '超長調配', recipe: { say: '很長', big: 3000 } }], 'big') });
  await flush();
  T.click('open', { 'data-id': 'd1' });
  T.click('reply'); await flush();
  const sys = T.waits[0].body.system;
  ok(sys.startsWith('【分級】\n') && sys.indexOf('界線不變：只有成年人之間才寫戀愛或親密內容') > 0 && sys.indexOf('使用者如果要的內容超出上面的分級') > 0 && sys.length <= 7900, '擠在預算上限：【分級】第一段、整段、≤7900', sys.length);
  ok(sys.indexOf('冊'.repeat(600)) < 0 && sys.indexOf('書'.repeat(600)) < 0, '世界書最先讓出空間：只放得下開頭一小段', sys.length);
  ok(sys.indexOf('【這條世界線的你：人格調配「超長調配」】') > 0 && sys.indexOf('調'.repeat(1000)) > 0 && sys.indexOf('經'.repeat(600)) > 0 && sys.indexOf('關'.repeat(120)) > 0, '人格調配、經歷、關係都比世界書先放進去');
  T.waits[0].res({ text: '回覆' }); await flush(); await new Promise((r) => setTimeout(r, 20));
  ok(/部分設定因長度未送出/.test(T.view.innerHTML) && /世界書/.test(T.view.innerHTML.slice(T.view.innerHTML.indexOf('部分設定因長度未送出'))), '畫面照實寫「部分設定因長度未送出」（含世界書）');
  // 比較短的設定：人格調配整段放得下，世界書放得下的那條也送出
  const ls2 = makeLS();
  seed(ls2, [dream(1, { world: W3('campus', '短的夢'), persona: { ver: 'chat', mix: 's2' }, msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }] })]);
  const T2 = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: real, ls: ls2, wb: wbRoute(books, []), top: fakeTop(twoSlots, 's1') });
  await flush();
  T2.click('open', { 'data-id': 'd1' }); T2.click('reply'); await flush();
  const s2 = T2.waits[0].body.system;
  ok(s2.indexOf('書'.repeat(600)) > 0 && s2.indexOf('冊'.repeat(600)) > 0 && s2.indexOf('說話很輕') > 0, '放得下時：世界書兩條、人格調配都送出');
}
{
  // 世界書讀不到：這句照樣回、不帶世界書，照實說
  const ls = makeLS();
  seed(ls, [dream(1, { msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }] })]);
  const T = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: real, ls, wb: (q) => { if (q.peek) return { bound: 1, titles: ['壞掉的'] }; throw new Error('正則運算逾時，請簡化規則'); } });
  await flush();
  T.click('open', { 'data-id': 'd1' }); await flush();
  T.click('reply'); await flush();
  ok(T.waits.length === 1 && T.waits[0].body.system.indexOf('【世界書') < 0, '世界書讀不到：照樣送出回覆，不帶世界書');
  ok(/這句沒有帶世界書：正則運算逾時/.test(T.toast.textContent), '照實提示這句沒帶世界書', T.toast.textContent);
  T.waits[0].res({ text: '回覆' }); await flush(); await new Promise((r) => setTimeout(r, 20));
  ok(/讀不到世界書：正則運算逾時/.test(T.view.innerHTML), '夢的開頭也寫著讀不到');
  T.click('wb');
  ok(/世界書・「/.test(T.sheet.innerHTML) && /主線聊天、群聊和沈硯的別條世界線都不會帶/.test(T.sheet.innerHTML) && /data-s="wbgo"/.test(T.sheet.innerHTML), '世界書抽屜：照實說只在這條線、可以打開世界書');
}
{
  // 示範模式：不問世界書（回覆是內建句，不送給模型）
  const ls = makeLS(), log = [];
  seed(ls, [dream(1, { msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }] })]);
  const T = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: { providers: [], defaultId: '' }, ls, wb: wbRoute([{ enabled: true, entries: [wbE('x', { dream: 'd1' })] }], log) });
  await flush();
  T.click('open', { 'data-id': 'd1' }); T.click('reply'); await flush(); await new Promise((r) => setTimeout(r, 30));
  ok(T.waits.length === 0 && log.every((q) => q.peek), '示範模式：只數綁了幾條，不判斷觸發、不送模型', log.map((q) => !!q.peek));
}
// 世界書的抽屜：沒有綁的時候照實教怎麼綁（選單也找得到）
{
  const ls = makeLS();
  seed(ls, [dream(1, { world: W3('campus', '校園'), msgs: [{ id: 'u1', r: 'u', t: '你好', at: 1 }] })]);
  const T = boot({ chars: [{ id: 'c1', name: '沈硯', data: { age: '28' } }], gate, provider: real, ls });
  await flush();
  T.click('open', { 'data-id': 'd1' }); await flush();
  T.click('menu');
  ok(/世界書（這條線）/.test(T.sheet.innerHTML), '夢的選單有「世界書（這條線）」');
  T.sheetClick('wb');
  ok(/還沒有。到世界書打開一個詞條 ›「進階設定」›「只用在夢境的世界線」，選這一條或「校園」/.test(T.sheet.innerHTML), '沒有綁：照實教怎麼綁', T.sheet.innerHTML.slice(0, 400));
}

console.log('dream-store：' + pass + ' 項通過');
