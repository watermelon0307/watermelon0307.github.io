// 桌面目錄（os/desk.js）：分類、排版的加入與移除、改名、應用中心的 App、自己做的 App。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const code = readFileSync(new URL('../../os/desk.js', import.meta.url), 'utf8');
const APPS = { dream: 'M1 1', diary: 'M2 2', chat: 'M3 3', notes: 'M4 4', mood: 'M5 5', store: 'M6 6', hop: 'M7 7', buddy: 'M6 7', couple: 'M8 8', angel: 'M9 9', mail: 'M1 2', phone: 'M1 3' };
function desk(store = {}) {
  const icons = { APPS: Object.fromEntries(Object.entries(APPS).map(([k, d]) => [k, { n: k + '名', c: ['#ffffff', '#000000'], d }])), NAME2ID: {} };
  const ctx = { window: { WarmthIcons: icons }, localStorage: { getItem: (k) => store[k] ?? null } };
  vm.runInNewContext(code, ctx);
  return ctx.window;
}
const plain = (v) => JSON.parse(JSON.stringify(v));
{
  const w = desk(), D = w.WarmthDesk;
  // 每個捷徑都有名字、網址、線稿，也登記成圖示引擎認得的 App
  for (const id of Object.keys(D.SC)) {
    assert.match(id, /^sc_[a-z]{2,20}$/);
    const own = !D.SC[id].of || APPS[D.SC[id].of];
    if (own) { const a = D.app(id); assert.ok(a.n && a.d && a.g && /^rgba\(/.test(a.glow)); assert.match(a.href, /^[A-Za-z]+(\.dc)?\.html(#\S+)?$/); assert.equal(w.WarmthIcons.APPS[id].d, a.d); }
  }
  assert.equal(D.app('chat'), null);
  assert.equal(D.app('sc_focus').href, 'Chizu.html#/focus');
  // 使用者點名的捷徑都在第一類
  assert.deepEqual(plain(D.groups()[0][2]), ['dream', 'sc_focus', 'sc_ledger', 'sc_habits', 'sc_pets', 'diary']);
  // 沒取得的應用中心 App 不列
  assert.ok(!D.groups().some((g) => g[2].includes('hop')));
}
{
  const D = desk({ 'warmth.market.builtin': '["hop","festival","drawparty","phone","buddy"]', 'warmth.home.labels.v1': '{"sc_focus":" 番茄 ","dream":""}', 'warmth.myapps': JSON.stringify({ list: [{ id: 'abcd', name: '我的小工具', home: true }, { id: 'zzzz', name: '沒放', home: false }, { id: '../x', name: '壞', home: true }] }) }).WarmthDesk;
  assert.ok(D.groups().some((g) => g[2].includes('buddy')));
  assert.deepEqual(plain(D.got()), ['buddy']);
  for (const id of ['hop', 'drawparty', 'festival', 'sc_kitchen', 'sms']) {
    assert.equal(D.item(id), null);
    assert.ok(!D.groups().some(g=>g[2].includes(id)));
    assert.ok(D.off(D.VER).includes(id));
  }
  assert.ok(D.groups().find(g=>g[0]==='chizu')[2].includes('notes'));
  const widgets = [{id:'w1',k:'wx'}, {id:'w3',k:'bottle'}, {id:'w2',k:'mail'}, {id:'w4',k:'bottle'}, {id:'w5',k:'mail'}, {id:'w6',k:'sms'}];
  assert.deepEqual(plain(D.visibleWidgets(widgets)).map(w=>w.id), ['w1','w4']);
  const unlocked = desk({ 'warmth.market.builtin': '["talkpack"]' }).WarmthDesk;
  assert.deepEqual(plain(unlocked.visibleWidgets(widgets)).map(w=>w.id), ['w1','w4','w5','w6']);
  assert.deepEqual(plain(D.groups().at(-1)), ['mine', '我的 App', ['my_abcd']]);
  assert.equal(D.item('sc_focus').n, '番茄'); assert.equal(D.item('sc_focus').n0, '專注番茄鐘'); assert.equal(D.app('sc_focus').n, '番茄');
  assert.equal(D.item('dream').n, 'dream名'); assert.equal(D.item('my_zzzz'), null);
}
{
  const D = desk().WarmthDesk, lay = { L: { pages: [['chat', 'f1'], ['notes']], dock: ['mood'] }, F: { f1: { n: '資料夾', apps: ['dream', 'diary'] } }, lib: ['store'] }, was = JSON.stringify(lay);
  assert.deepEqual(plain(D.ids(lay)), ['chat', 'dream', 'diary', 'notes', 'mood']);
  assert.ok(D.has(lay, 'diary')); assert.ok(!D.has(lay, 'store'));
  // 加：放到指定頁最後；已經在桌面上的不會變兩個；從「已移除」拿掉
  let r = D.change(lay, ['sc_focus', 'store', 'chat'], [], 0);
  assert.deepEqual(plain(r.L), { pages: [['chat', 'f1', 'sc_focus', 'store'], ['notes']], dock: ['mood'] }); assert.deepEqual(plain(r.lib), []);
  // 移除：資料夾剩一個就解散、放回原位；捷徑不進「已移除」（目錄裡永遠找得到）
  r = D.change(r, [], ['dream', 'sc_focus', 'mood']);
  assert.deepEqual(plain(r), { L: { pages: [['chat', 'diary', 'store'], ['notes']], dock: [] }, F: {}, lib: ['dream', 'mood'] });
  assert.equal(JSON.stringify(lay), was, '不改到傳進來的排版');
}
{
  assert.equal(desk({ 'warmth.home.layout': '{"v":1,"L":{"pages":[]}}' }).WarmthDesk.stored(), null);
  assert.ok(desk({ 'warmth.home.layout': '{"v":1,"L":{"pages":[],"dock":[]}}' }).WarmthDesk.stored());
}
{
  // 聊天組合包：取得一次就有三個 App；沒取得就挑不到
  let D = desk().WarmthDesk;
  assert.deepEqual(plain(D.PACKS), { talkpack: ['couple', 'mail', 'phone'] });
  for (const id of D.PACKS.talkpack) { assert.ok(D.gated().includes(id), id); assert.ok(!D.groups().some((g) => g[2].includes(id)), id); }
  D = desk({ 'warmth.market.builtin': '["talkpack"]' }).WarmthDesk;
  assert.deepEqual(plain(D.got()).filter((id) => id !== 'talkpack').sort(), ['couple', 'mail', 'phone']);
  for (const id of D.PACKS.talkpack) assert.ok(D.groups().some((g) => g[2].includes(id)), id);
  // An installed pack, previously renamed folder, custom dock or hidden
  // icon must never reinstall ANGEL.NET as a separate launcher.
  assert.equal(D.unlocked('angel'), false);
  assert.equal(D.item('angel'), null);
  assert.equal(D.groups().some(g => g[2].includes('angel')), false);
  const migrated = D.tidy({v:1, sc:2, L:{pages:[['chat','f1','music']], dock:['f2','notes']},
    F:{f1:{n:'朋友',apps:['angel','couple','mail']}, f2:{n:'日常',apps:['angel','phone']}},lib:['mood']});
  assert.deepEqual(plain(migrated), {v:1, sc:2, L:{pages:[['chat','f1','music']], dock:['phone','notes']},
    F:{f1:{n:'朋友',apps:['couple','mail']}},lib:['mood']});
  assert.deepEqual(plain(D.tidy({sc:2, L:{pages:[['angel','chat']],dock:[]}, F:{unused:null}, lib:[]})),
    {sc:2, L:{pages:[['chat']],dock:[]}, F:{unused:null}, lib:[]});
  const again = structuredClone(migrated);
  assert.deepEqual(plain(D.tidy(again)), plain(migrated));
  assert.deepEqual(plain(D.tidy({L:{pages:[['chat']],dock:['angel','camera']},lib:['angel','store'],sc:2})),
    {L:{pages:[['chat']],dock:['camera']},lib:['store'],F:{},sc:2});
  // 舊排版：組合包的 App 離開桌面；舊預設的 Dock 用相簿、音樂補滿；自己排過的 Dock 不補
  const old = (dock) => ({ v: 1, sc: 1, L: { pages: [['forum'], ['photos', 'angel', 'music', 'games']], dock }, F: { f1: { n: '聊', apps: ['couple', 'mood'] } }, lib: ['mail', 'store'] });
  assert.deepEqual(plain(D.tidy(old(['chat', 'moments', 'phone', 'mail']))), { v: 1, sc: 1, L: { pages: [['forum'], ['games']], dock: ['chat', 'moments', 'photos', 'music'] }, F: { f1: { n: '聊', apps: ['mood'] } }, lib: ['store'] });
  assert.deepEqual(plain(D.tidy(old(['chat', 'phone', 'mood'])).L), { pages: [['forum'], ['photos', 'music', 'games']], dock: ['chat', 'mood'] });
  const now = { v: 1, sc: 2, L: { pages: [['phone']], dock: ['mail'] }, F: {}, lib: [] };
  assert.deepEqual(plain(D.tidy(structuredClone(now))), now, '新版排版不動');
  // 主畫面不再預設放備忘錄、時鐘、相機、記憶館、天氣瓶：只有從舊版升上來那一次收起來
  for (const id of ['notes', 'clock', 'camera', 'memory', 'weather']) { assert.ok(D.off(1).includes(id), id); assert.ok(!D.off(2).includes(id), id); }
}
console.log('✓ 桌面目錄');
