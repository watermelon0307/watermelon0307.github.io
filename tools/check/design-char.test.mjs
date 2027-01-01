// /api/ai/design 的 characterId（夢境、小劇場用）：跑 index.app.js 裡真的路由、真的模型選擇（LdA.get／#select）、
// 真的親情鎖包裝，資料放在 node:sqlite 的資料庫。服務商的連線換成假的，記下每次請求落在哪個服務、哪個模型、帶了哪些計價標記。
// 斷言：帶 characterId 用那位角色綁定的模型；沒帶、找不到、格式不對、角色刪掉了，都跟以前一樣用預設；計價標記（ywK／ywLen）兩邊一樣；
// 綁定的模型沒用上時 route 照實寫原因；GET 只回 route、不叫模型。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import vm from 'node:vm';

const app = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
function section(start, stop) {
  const i = app.indexOf(start), j = app.indexOf(stop, i + start.length);
  assert.ok(i >= 0 && j > i, '找不到 ' + start);
  return app.slice(i, j);
}
function line(start) {
  const i = app.indexOf(start), j = app.indexOf('\n', i);
  assert.ok(i >= 0, '找不到 ' + start);
  return app.slice(i, j);
}

let passed = 0;
const ok = (cond, name, extra) => { assert.ok(cond, name + (extra !== undefined ? '：' + JSON.stringify(extra) : '')); passed++; };
const plain = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));   // vm 裡的物件換成這邊的，才能 deepEqual
const eq = (a, b, name) => { assert.deepEqual(plain(a), plain(b), name); passed++; };

// ---------- 資料庫 ----------
const sql = new DatabaseSync(':memory:');
sql.exec(`CREATE TABLE characters(id TEXT PRIMARY KEY, kind TEXT DEFAULT 'custom', name TEXT, data TEXT, pinned INT DEFAULT 0, created_at INT DEFAULT 0);
  CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT);`);
const db = {
  get: (q, ...a) => sql.prepare(q).get(...a),
  all: (q, ...a) => sql.prepare(q).all(...a),
  run: (q, ...a) => sql.prepare(q).run(...a),
  getSetting(k, d) { const r = sql.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; },
  setSetting(k, v) { sql.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v)); }
};
const addChar = (id, name, data) => sql.prepare('INSERT INTO characters(id, name, data) VALUES(?, ?, ?)').run(id, name, JSON.stringify(data));

// ---------- 假的服務商連線：記下每一次請求 ----------
const calls = [];
class Fake {
  constructor(cfg, model) { this.name = cfg.kind === 'anthropic' ? 'anthropic' : 'openai'; this.model = model; this.vision = cfg.vision !== false; this.tools = true; this.pid = cfg.id; }
  async stream(opts) { calls.push({ pid: this.pid, model: this.model, opts }); return '好的，' + this.pid + ' 寫的。'; }
}
class MockLLM {   // index.app.js 的 wdA（離線示範）：這裡只要名字對、不連網
  constructor() { this.name = 'mock'; this.model = 'offline-demo'; this.vision = true; this.tools = true; }
  async stream(opts) { calls.push({ pid: 'mock', model: 'offline-demo', opts }); return '（示範）'; }
}
class AJ extends Error {}

const ctx = {
  ywFileEpoch:0,
  console, JSON, Math, Date, Object, Array, String, Number, Set, Map, Error, TypeError, Promise, RegExp, AbortController, setTimeout, clearTimeout,
  performance: { now: () => Date.now() },
  st: (s, d) => { try { return JSON.parse(s); } catch { return d; } },
  Ze: (p) => p + Math.random().toString(36).slice(2, 8),
  kf: (k) => (k ? '••••' : ''),
  En: (dbx) => dbx.all('SELECT * FROM characters').map((r) => ({ id: r.id, kind: r.kind, name: r.name, data: JSON.parse(r.data || '{}') })),
  ot: () => ({}),
  wdA: MockLLM, AJ, EdA: (c) => String(c), d3: (v, d) => v || d, ywSx: (x) => x,
  ywStopServiceWork() {}, ywSaveServiceKey: (b, old, v) => v ?? old
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext([
  line('const ywKinOff = '),
  section('function ywSandboxFor(', 'class wdA {'),
  section('function ywKinHits(', 'function ywKinMeta('),
  section('function ywKinNote(', 'function ywKinGrpGen('),
  section('function ywKinOn(', 'function ywKinShort('),
  section('function ywKinBlock(', 'function ywHistoryPlan('),
  section('function ywLabProviders(', 'function ywKinGrp('),
  section('function ywBlkOn(', '// ───────── 關係管理'),
  section('function ywRegion()', 'function ywNoMbti('),
  section('class LdA {', 'const NdA = '),
  'this.LdA = LdA; this.ywKinTag = ywKinTag;'
].join('\n'), ctx);

// Load the same factory, model policy and routes as the browser. Keep the
// per-test VM's live provider and role switches visible during a response.
const editor=readFileSync(new URL('../../yw-editor-routes.mjs',import.meta.url),'utf8');
const factory=vm.runInContext('('+editor.slice(editor.indexOf('export function create(')+7)+')',ctx);
const routes = {};
const fakeApp = { get(p, h) { routes['GET ' + p] = h; return fakeApp; }, post(p, h) { routes['POST ' + p] = h; return fakeApp; } };
const routeSrc=section('i.get("/api/ai/design"', ', /* 內容分級：')+';';
ok(routeSrc.indexOf('i.post("/api/ai/design"') > 0, '原文裡 GET 和 POST 兩段都在');
const box = { encrypt: (x) => x, decrypt: (x) => x };
const cfg = { llm: { provider: 'anthropic', anthropicModel: 'a-def', openaiModel: 'o-def', openaiBaseUrl: 'https://o.invalid/v1', effortChat: 'low', effortTask: 'medium' } };
const llm = new ctx.LdA(db, cfg, box);
llm.create = (c, model) => new Fake(c, model);
const A = { db, llm, cfg };
const handlers=factory(A,vm.runInContext(`({
  AJ, ywBlkOn, ywDesignRoute, ywRoutingRole, ywKinHits, ywKinTag,
  readFileEpoch:()=>ywFileEpoch, ywStageRole:(...args)=>ywStageRole(...args)
})`,ctx));
vm.runInContext('(function (i, editorHandler) {\n' + routeSrc + '\n})', ctx)(fakeApp, key=>handlers[key]);
ok(typeof routes['POST /api/ai/design'] === 'function' && typeof routes['GET /api/ai/design'] === 'function', '兩條路由都註冊了');

const post = async (body) => {
  const headers = new Map();
  const c = { req: { json: async () => body, raw: {}, query: () => undefined },
    header: (k,v)=>headers.set(k.toLowerCase(),v), json: (o, status) => ({ status: status || 200, body: o, headers }) };
  return routes['POST /api/ai/design'](c);
};
const probe = async (q) => {
  const c = { req: { query: (k) => q[k], raw: {} }, json: (o, status) => ({ status: status || 200, body: o }) };
  return routes['GET /api/ai/design'](c);
};
const last = () => calls[calls.length - 1];

// ---------- 設定：兩個服務商＋各種角色 ----------
db.setSetting('providers', [
  { id: 'p1', preset: 'custom', name: '預設服務', kind: 'openai', baseUrl: 'https://p1.invalid/v1', model: 'm-default', apiKey: 'k1' },
  { id: 'p2', preset: 'custom', name: '角色服務', kind: 'openai', baseUrl: 'https://p2.invalid/v1', model: 'm-p2', apiKey: 'k2', vision: false },
  { id: 'p3', preset: 'custom', name: '沒金鑰', kind: 'openai', baseUrl: 'https://p3.invalid/v1', model: 'm-p3', apiKey: '' }
]);
db.setSetting('default_provider', 'p1');
addChar('c_bound', '沈硯', { age: '28', model: { providerId: 'p2', model: 'm-bound' } });
addChar('c_prov', '林澈', { age: '26', model: { providerId: 'p2' } });
addChar('c_plain', '小雨', { age: '25' });
addChar('c_gone', '阿默', { age: '30', model: { providerId: 'p_deleted', model: 'm-x' } });
addChar('c_nokey', '小白', { age: '22', model: { providerId: 'p3' } });
addChar('c_kin', '哥哥', { age: '30', familyLock: true, model: { providerId: 'p2', model: 'm-bound' } });
addChar('c_sand', '教學', { sandbox: true });

const base = { system: '你是夢裡的 TA。', prompt: '你好', maxTokens: 700, timeoutMs: 180000, len: 'daily' };
// 以前（沒帶 characterId）送給模型的選項：比對的時候拿掉 signal（每次都是新的）
const strip = (o) => { const x = { ...o }; delete x.signal; return x; };

{
  // 無角色的人工核准編排只需共用保護，不要由選單文字推斷私人關係。
  const expectedRoute=(await probe({})).body.route;
  const q=await post({system:'安排節目。',prompt:'哥哥',distinctRoutes:true,expectedRoute});
  ok(q.status===200&&last().opts.ywDistinct,'人工確認後可以限制每條路線只試一次');
  ok(!String(last().opts.system).includes('哥哥')&&String(last().opts.system).includes('本場所有角色')&&
    String(last().opts.system).includes(ctx.ywKinTag),'保留所有角色的親情保護，不送出同名私人角色和親屬關係');
  const cid='c_kin',route=(await probe({characterId:cid})).body.route;
  await post({...base,distinctRoutes:true,characterId:cid,expectedRoute:route});
  ok(!last().opts.ywDistinct&&String(last().opts.system).includes(ctx.ywKinTag),'原有指定角色走既有保護');

  // A reviewed character segment keeps its typed route and the all-roles
  // family guard or the character's existing fixed family protection.
  ctx.ywStageRole=(_,id)=>id===cid?{createdAt:71,name:'哥哥'}:null;
  const radio={system:'介紹一首曲子。',prompt:'海邊的紙飛機',distinctRoutes:true,characterId:cid,
    expectedRoleName:'哥哥',stageActor:{created:71},expectedRoute:route};
  const before=calls.length;
  ok((await post({...radio,stageActor:{created:72}})).status===409&&calls.length===before,'角色變動不能重用已核准的電台請求');
  ok((await post({...radio,expectedRoleName:'小雨'})).status===409&&calls.length===before,'人設不符不送出');
  ok((await post(radio)).status===200&&last().opts.ywDistinct&&calls.length===before+1,'電台角色稿同一路線只試一次');
  ok(last().model==='m-bound'&&String(last().opts.system).includes(ctx.ywKinTag+'（固定設定'),'電台使用角色綁定模型並保留該角色的親情鎖');
  const plainId='c_plain',expected=(await probe({characterId:plainId})).body.route;
  ctx.ywStageRole=(_,id)=>[cid,plainId].includes(id)?{createdAt:71,name:id===cid?'哥哥':'小雨'}:null;
  const ordinary=await post({...radio,characterId:plainId,expectedRoleName:'小雨',expectedRoute:expected,prompt:'哥哥'});
  ok(ordinary.status===200&&last().opts.ywDistinct&&String(last().opts.system).includes(ctx.ywKinTag)&&
    String(last().opts.system).includes('本場所有角色')&&!String(last().opts.system).includes('哥哥'),
    '一般電台角色保護全場，不會帶入同名的私人角色');
  await post({...radio,distinctRoutes:false});
  ok(!last().opts.ywDistinct,'未選擇限制的原有舞台稿沿用原本策略');
  // Even the same character id and name are insufficient after a database reload.
  const stream=Fake.prototype.stream;
  try {
    Fake.prototype.stream=async function(opts){
      const text=await stream.call(this,opts);
      ctx.ywFileEpoch++;
      return text;
    };
    const stale=await post(radio);
    ok(stale.status===409&&stale.body.why==='role_permission'&&!('text' in stale.body),'切換存檔時不顯示舊演員的回覆');
    ok(stale.headers.get('cache-control')==='private, no-store','演員核對失敗不能快取');
  } finally {
    Fake.prototype.stream=stream;
  }
  delete ctx.ywStageRole;

  // 沒帶 characterId：預設服務、預設模型，計價標記照舊
  const r = await post({ ...base });
  ok(r.status === 200 && /p1 寫的/.test(r.body.text), '沒帶 characterId：回覆來自預設服務', r);
  eq({ pid: last().pid, model: last().model }, { pid: 'p1', model: 'm-default' }, '沒帶 characterId：用預設服務的預設模型');
  const o = strip(last().opts);
  eq(Object.keys(o).sort(), ['fast', 'maxTokens', 'messages', 'mock', 'priority', 'purpose', 'system', 'ywK', 'ywLen'].sort(), '沒帶 characterId：送給模型的選項跟以前一樣（沒有多出別的欄位）');
  ok(o.purpose === 'task' && o.ywK === 'chat' && o.ywLen === 'daily' && o.maxTokens === 700 && o.priority === true && o.fast === false, '沒帶 characterId：計價照聊天（ywK=chat、ywLen=daily）', o);
  eq(r.body.route, { mode: 'own', provider: '預設服務', model: 'm-default', bound: false }, '沒帶 characterId：route 寫預設服務，沒有 char 欄位');
}
const plainOpts = strip(last().opts);
{
  // 帶綁定了模型的角色：落在那個服務、那個模型；計價標記跟沒帶時一模一樣
  const r = await post({ ...base, characterId: 'c_bound' });
  eq({ pid: last().pid, model: last().model }, { pid: 'p2', model: 'm-bound' }, '帶 characterId：用角色綁定的服務和模型');
  const o = strip(last().opts);
  eq({ ...o, system: '', mock: null }, { ...plainOpts, system: '', mock: null }, '帶 characterId：計價、長度、字數上限、優先順序都跟沒帶時一樣');
  ok(r.body.route.mode === 'own' && r.body.route.provider === '角色服務' && r.body.route.model === 'm-bound' && r.body.route.bound === true && r.body.route.honoured === true && r.body.route.char === 'ok' && !r.body.route.fallback, 'route：綁定的模型用上了', r.body.route);
}
{
  // 只綁服務沒指定模型：用那個服務自己的模型
  await post({ ...base, characterId: 'c_prov' });
  eq({ pid: last().pid, model: last().model }, { pid: 'p2', model: 'm-p2' }, '只綁服務：用那個服務設定的模型');
}
{
  // 沒帶 len：不帶聊天計價標記（跟以前一樣），帶角色也一樣
  await post({ system: 's', prompt: 'p', characterId: 'c_bound' });
  ok(!('ywK' in last().opts) && !('ywLen' in last().opts) && last().pid === 'p2', '沒帶 len：不加計價標記，帶角色時也一樣', strip(last().opts));
}
{
  // 沒綁定模型的角色：預設服務；route 寫 char ok、bound false
  const r = await post({ ...base, characterId: 'c_plain' });
  eq({ pid: last().pid, model: last().model }, { pid: 'p1', model: 'm-default' }, '沒綁定模型的角色：預設服務');
  ok(r.body.route.bound === false && r.body.route.char === 'ok' && r.body.route.honoured === undefined, 'route：沒綁定', r.body.route);
}
for (const [bad, why] of [['nope', '不存在的 id'], ["' OR 1=1 --", '想塞 SQL 的 id'], ['ch_' + 'x'.repeat(80), '超過 64 字'], [42, '數字'], [{ id: 'c_bound' }, '物件'], [['c_bound'], '陣列'], ['', '空字串'], [null, 'null']]) {
  const r = await post({ ...base, characterId: bad });
  ok(r.status === 200 && last().pid === 'p1' && last().model === 'm-default', why + '：當成沒帶，用預設服務', { pid: last().pid, status: r.status });
  eq(strip(last().opts).ywK, 'chat', why + '：計價標記照舊');
  const gone = typeof bad === 'string' && bad.length > 0 && bad.length <= 64;
  ok(gone ? r.body.route.char === 'gone' : r.body.route.char === undefined, why + '：route ' + (gone ? '寫找不到這位角色' : '當成沒帶'), r.body.route);
}
{
  // 綁定的服務已經刪掉：用預設，route 照實寫
  const r = await post({ ...base, characterId: 'c_gone' });
  ok(last().pid === 'p1', '綁定的服務刪掉了：改用預設服務');
  eq(r.body.route.fallback, { why: 'gone', provider: '', model: 'm-x' }, 'route.fallback：寫「綁定的服務已經刪掉」');
  ok(r.body.route.honoured === false && r.body.route.provider === '預設服務', 'route：沒用上，實際用的是預設服務', r.body.route);
  // 聊天的選擇（#select）會把綁定的模型名稱帶到預設服務上；route 寫的一定是實際送出的那個，不會寫錯
  ok(r.body.route.model === last().model, 'route.model 就是實際送出的模型', { route: r.body.route.model, sent: last().model });
}
{
  // 綁定的服務沒填金鑰：跟聊天一樣變成示範（不連網），route 照實寫
  const r = await post({ ...base, characterId: 'c_nokey' });
  ok(last().pid === 'mock' && r.body.route.mode === 'demo' && r.body.route.fallback.why === 'nokey' && r.body.route.fallback.provider === '沒金鑰', '綁定的服務沒有金鑰：示範模式，route 寫 nokey', r.body.route);
}
{
  // 親情鎖的角色：帶 characterId 會走確定的 ywKinWrap（固定設定那段一定在）
  await post({ ...base, characterId: 'c_kin', system: '你是夢裡的哥哥。' });
  const sys = String(last().opts.system);
  ok(last().pid === 'p2' && sys.indexOf(ctx.ywKinTag + '（固定設定') >= 0, '親情鎖角色：系統提示有親情固定設定，也用綁定的模型', sys.slice(-120));
  await post({ ...base, system: '你是夢裡的哥哥。' });
  ok(last().pid === 'p1' && String(last().opts.system).indexOf(ctx.ywKinTag) >= 0, '沒帶 characterId 時照舊靠名字掃描加上親情規則（行為不變）');
}
{
  // 新手教學角色：跟聊天一樣不叫真的模型、不計費
  const r = await post({ ...base, characterId: 'c_sand' });
  ok(last().pid === 'mock' && r.body.route.mode === 'demo' && !r.body.route.fallback, '新手教學角色：不連網（示範）', r.body.route);
}
{
  // 圖片：看綁定的模型能不能看圖
  const img = { mime: 'image/png', data: 'AAAA' };
  const r1 = await post({ ...base, characterId: 'c_bound', image: img });
  ok(r1.body.noImage === true && typeof last().opts.messages[0].content === 'string', '綁定的模型不能看圖：不送圖、回 noImage');
  const r2 = await post({ ...base, image: img });
  ok(!r2.body.noImage && Array.isArray(last().opts.messages[0].content) && last().opts.messages[0].content[0].type === 'image', '預設模型能看圖：照舊送圖');
}
{
  // GET：只回 route，不叫模型、不計費
  const n = calls.length;
  const r = await probe({ characterId: 'c_bound' });
  ok(calls.length === n, 'GET：沒有叫模型');
  ok(r.body.route.mode === 'own' && r.body.route.provider === '角色服務' && r.body.route.model === 'm-bound' && r.body.route.honoured === true, 'GET：route 跟 POST 一樣', r.body.route);
  const r0 = await probe({});
  eq(r0.body.route, { mode: 'own', provider: '預設服務', model: 'm-default', bound: false }, 'GET 沒帶 characterId：預設服務');
  const rg = await probe({ characterId: 'nope' });
  ok(rg.body.route.char === 'gone' && rg.body.route.provider === '預設服務' && calls.length === n, 'GET 找不到角色：寫 gone，不叫模型');
}
{
  // 方案只能用餘溫官方（YWOfficial.locked）：綁定的自己的服務不會用到，改走官方、照聊天計價；route 寫 locked
  db.setSetting('providers', [...db.getSetting('providers', []), { id: 'pw', preset: 'warmth', name: '餘溫官方', kind: 'openai', baseUrl: 'https://official.invalid/v1', model: 'warmth-auto', apiKey: 'kw' }]);
  llm.reset();
  ctx.YWOfficial = { locked: () => true, v1: 'https://official.invalid/v1', is: (u) => u === 'https://official.invalid/v1' };
  const r = await post({ ...base, characterId: 'c_bound' });
  ok(last().pid === 'pw' && strip(last().opts).ywK === 'chat' && strip(last().opts).ywLen === 'daily', '只能用官方：改走官方，計價照聊天');
  ok(r.body.route.mode === 'official' && r.body.route.fallback && r.body.route.fallback.why === 'locked' && r.body.route.fallback.provider === '角色服務', 'route：寫 locked（綁定的沒用上，改用官方）', r.body.route);
  const r2 = await post({ ...base });
  ok(last().pid === 'pw' && r2.body.route.mode === 'official' && !r2.body.route.fallback, '只能用官方、沒帶角色：照舊走官方', r2.body.route);
  // 只綁了模型名稱（沒綁服務）：官方自己安排模型，route 寫 official
  addChar('c_monly', '只綁模型', { age: '28', model: { model: 'm-only' } });
  const r3 = await post({ ...base, characterId: 'c_monly' });
  ok(last().pid === 'pw' && last().model === 'warmth-auto' && r3.body.route.fallback && r3.body.route.fallback.why === 'official' && r3.body.route.fallback.model === 'm-only', '只能用官方、角色只綁模型名稱：route 寫「官方安排模型」', r3.body.route);
  delete ctx.YWOfficial;
  llm.reset();
}
{
  // 綁定的是官方、又指定了模型（方案沒被鎖）：跟聊天一樣照綁定的模型
  addChar('c_off', '官方', { age: '28', model: { providerId: 'pw', model: 'm-want' } });
  const r = await post({ ...base, characterId: 'c_off' });
  ok(last().pid === 'pw' && r.body.route.mode === 'official', '綁定官方：走官方');
  ok(last().model === 'm-want' && r.body.route.honoured === true, '綁定官方又指定模型（沒有被鎖）：照綁定的模型', r.body.route);
}
{
  // 角色刪掉了（夢還在）：跟沒帶一樣，不會壞掉
  sql.prepare('DELETE FROM characters WHERE id = ?').run('c_bound');
  const r = await post({ ...base, characterId: 'c_bound' });
  ok(r.status === 200 && last().pid === 'p1' && r.body.route.char === 'gone' && r.body.route.bound === false, '角色刪掉了：用預設服務，route 寫 gone', r.body.route);
  const g = await probe({ characterId: 'c_bound' });
  ok(g.status === 200 && g.body.route.char === 'gone', '角色刪掉了：GET 也照實寫');
}
{
  // 模型出錯：錯誤也帶 route（畫面才說得出是哪個模型出錯）
  addChar('c_err', '出錯', { model: { providerId: 'p2', model: 'm-bound' } });
  const orig = llm.create;
  llm.reset();
  llm.create = (c, model) => { const f = new Fake(c, model); f.stream = async () => { const e = new Error('上游 500'); e.status = 500; throw e; }; return f; };
  const r = await post({ ...base, characterId: 'c_err' });
  ok(r.status === 502 && r.body.route && r.body.route.provider === '角色服務', '模型出錯：502 也帶 route', r.body);
  llm.create = orig; llm.reset();
}

console.log('design-char：' + passed + ' 項通過');
