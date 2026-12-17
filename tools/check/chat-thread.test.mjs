// 聊天列表的資料層（os/adapters.js 的 Main 轉接器）：用假的後端和假的畫面物件直接跑，不開瀏覽器。
// 1. 重新讀取歷史的同時往上翻、或跳到引用：補進來的更早一頁要留在最上面，之後還能繼續往上翻。
// 2. 送出失敗後重送成功、或事件證實其實已送達：「未確認送達」的提示跟著拿掉，重新讀取後也不再冒出來；還沒送到的照樣留著。
// 3. 訊息免打擾的聊天，即時收到訊息也不算未讀數。
// 4. 一輪回覆結束後，「正在輸入」不會卡著。
// 用 CHAT_ONLY=reload,arrive,jump,notice,mute,typing 可以只跑其中幾項。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../../os/adapters.js', import.meta.url), 'utf8');
const sleep = ms => new Promise(ok => setTimeout(ok, ms));

function setup({count = 400, rel = {}, other = false} = {}) {
  const store = () => { const m = new Map(); return {getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), get length() { return m.size; }, key: i => [...m.keys()][i]}; };
  const el = () => ({style: {setProperty() {}}, setAttribute() {}, appendChild() {}, addEventListener() {}, classList: {toggle() {}, add() {}, remove() {}, contains() { return false; }}, querySelector() { return null; }, querySelectorAll() { return []; }, remove() {}});
  const document = {addEventListener() {}, removeEventListener() {}, getElementById() { return null; }, querySelector() { return null; }, querySelectorAll() { return []; },
    createElement() { const e = el(); setTimeout(() => e.onload && e.onload(), 0); return e; }, head: el(), body: el(), documentElement: el(), hidden: false};
  const adapters = [], held = [], backend = {msgs: [], convs: [], chars: []};
  let handler = null, hold = null;
  for (let i = 1; i <= count; i++) backend.msgs.push({id: 'm_' + i, conversationId: 'c1', sender: i % 2 ? 'ch1' : 'user', kind: 'text', content: 'msg ' + i, meta: {}, createdAt: 1000 + i, turnId: 't' + i});
  // other：前面多一段別的聊天。列表載入時只會先讀第一段，c1 在打開之前只有最後一則的預覽。
  if (other) {
    backend.chars.push({id: 'ch0', name: '另一位', data: {}, avatar: ''});
    backend.convs.push({id: 'c0', type: 'direct', members: ['ch0'], settings: {}, unread: 0, lastMessageAt: 99000});
    backend.msgs.push({id: 'm_99001', conversationId: 'c0', sender: 'ch0', kind: 'text', content: 'hi', meta: {}, createdAt: 99000, turnId: 'x'});
  }
  backend.chars.push({id: 'ch1', name: '沈硯', data: {rel}, avatar: ''});
  backend.convs.push({id: 'c1', type: 'direct', members: ['ch1'], settings: {}, unread: 0, lastMessageAt: 1000 + count});
  function serve(path) {
    if (path === '/api/characters') return backend.chars;
    if (path.startsWith('/api/conversations?')) return backend.convs.map(c => ({...c, latest: backend.msgs.filter(r => r.conversationId === c.id).at(-1) || null}));
    if (path === '/api/conversations') return backend.convs;
    const m = /\/messages\?limit=(\d+)(?:&before=(\d+)&beforeId=([^&]+))?/.exec(path);
    if (m) {
      const id = decodeURIComponent(/conversations\/([^/]+)\/messages/.exec(path)[1]);
      let rows = backend.msgs.filter(r => r.conversationId === id);
      if (m[2]) { const i = rows.findIndex(r => r.id === decodeURIComponent(m[3])); rows = i >= 0 ? rows.slice(0, i) : rows.filter(r => r.createdAt < +m[2]); }
      return rows.slice(-(+m[1]));
    }
    if (/\/days\?/.test(path)) return {characterId: 'ch1', conversationId: 'c1', days: [], today: 0, day: '', untilMidnight: 1e6};
    return {};
  }
  const W = {
    live: true, page: 'Main', host: null, adapt(page, fn) { if (page === 'Main') adapters.push(fn); },
    draftOwner: () => 'u1', onOwnerChange: () => () => {}, onVisibility: fn => { fn(true); return () => {}; }, isCurrentProfile: () => true,
    draftStore: () => ({get: () => '', set() {}}), beginMessage: () => 'op_' + Math.random().toString(36).slice(2), confirmMessage() {},
    api(path, opts) {
      if (W.post && opts?.body && /\/messages$/.test(path)) return W.post(path, opts);
      return new Promise((ok, no) => {
        const run = () => { try { ok(JSON.parse(JSON.stringify(serve(path)))); } catch (error) { no(error); } };
        if (hold && hold(path)) held.push(run); else setTimeout(run, 0);
      });
    },
    on(fn) { handler = fn; return () => {}; }, refresh() {}, toast() {}, root: () => null, bindHost() { return () => {}; }, hold() {}, planNested() {},
  };
  const window = {WOS: W, addEventListener() {}, removeEventListener() {}, location: {href: 'http://x/os/Main.dc.html', hash: '', pathname: '/os/Main.dc.html', search: ''}};
  window.top = window; window.parent = window;
  vm.runInNewContext(src, {window, document, localStorage: store(), sessionStorage: store(), location: window.location, navigator: {onLine: true}, console, setTimeout, clearTimeout, setInterval, clearInterval,
    queueMicrotask, URL, AbortController, requestAnimationFrame: fn => setTimeout(fn, 0), CustomEvent: function () {}, history: {replaceState() {}}, matchMedia: () => ({matches: false})}, {filename: 'adapters.js'});
  const tpl = () => ({name: '', mark: '', bg: '', ink: '', av: [], nicks: [''], sigs: ['']});
  const inst = {
    state: {who: 'yan', view: 'inbox', threads: {}, unread: {}, npc: {}, aff: {}, alog: {}, listens: {}, today: {}, seq: 40, draft: '', typing: null, side: false},
    CH: {yan: Object.assign(tpl(), {name: '沈硯'}), bai: tpl(), zhou: tpl()},
    setState(part) { if (part && typeof part === 'object') this.state = Object.assign({}, this.state, part); },
    // 跟 os/Main.dc.html 的 push 同一條規則：不在畫面上的聊天收到對方訊息就加未讀數。
    push(who, list) {
      const s = this.state, th = Object.assign({}, s.threads);
      let id = s.seq;
      const add = list.map(m => Object.assign({id: id++, ts: Date.now()}, m));
      th[who] = (th[who] || []).concat(add);
      const seen = s.view === 'chat' && s.who === who, npc = add.filter(m => m.from === 'npc').length;
      this.setState({threads: th, seq: id, unread: seen || !npc ? s.unread : Object.assign({}, s.unread, {[who]: (s.unread[who] || 0) + npc})});
      return add;
    },
    send() {}, stkSend() {}, bump() {}, invite() {}, renderVals() { return {}; }, now: () => Date.now(), LV: [],
    openChat(who) { this.setState({view: 'chat', who}); },
  };
  adapters.find(fn => String(fn).includes('__loadOlder'))(inst, W);
  // c1 排在哪一格由列表決定：用「哪一格的訊息屬於 c1」找。
  const key = () => Object.keys(inst.state.threads).find(k => (inst.state.threads[k] || []).some(m => /^m_\d{1,3}$/.test(m.sid || ''))) || 'yan';
  return {inst, W, backend, key, emit: event => handler(event), sids: () => Array.from(inst.state.threads[key()] || [], m => m.sid),
    hold(test) { hold = test; }, release() { hold = null; held.splice(0).forEach(run => run()); }};
}
const only = new Set((process.env.CHAT_ONLY || 'reload,arrive,jump,notice,mute,typing').split(','));
const inOrder = list => list.every((sid, i) => !i || +sid.slice(2) > +list[i - 1].slice(2));

// 1a. 往上翻過兩頁之後刪一則：重新讀取還沒回來時又往上翻一頁。
if (only.has('reload')) {
  const t = setup();
  await sleep(30);
  t.inst.openChat('yan');
  await sleep(30);
  await t.inst.__loadOlder('yan');
  await t.inst.__loadOlder('yan');
  assert.equal(t.sids().length, 140);
  let n = 0;
  t.hold(path => /limit=100/.test(path) && n++ === 0);
  t.emit({type: 'messages_removed', conversationId: 'c1', ids: []});
  await sleep(20);
  assert.equal(await t.inst.__loadOlder('yan'), 40);
  t.release();
  await sleep(40);
  const list = t.sids();
  assert.ok(inOrder(list), '重新讀取後的順序要照時間');
  assert.equal(list[0], 'm_221');
  assert.equal(list.at(-1), 'm_400');
  assert.deepEqual([await t.inst.__loadOlder('yan'), await t.inst.__loadOlder('yan')], [40, 40], '之後還能繼續往上翻');
  assert.ok(inOrder(t.sids()));
  console.log('✓ 重新讀取期間往上翻：更早的一頁留在最上面，之後還能繼續翻');
}
// 1a'. 重新讀取還沒回來時剛好收到一則新訊息、又送出一則還沒送到的：就算時間比快照裡的還早，也排在最後面。
if (only.has('arrive')) {
  const t = setup();
  await sleep(30);
  t.inst.openChat('yan');
  await sleep(30);
  assert.equal(t.sids().length, 60);
  let n = 0;
  t.hold(path => /c1\/messages\?limit=60/.test(path) && n++ === 0);
  t.emit({type: 'messages_removed', conversationId: 'c1', ids: []});
  await sleep(20);
  t.inst.push('yan', [{from: 'npc', srv: true, sid: 'x_arrival', text: '剛到', ts: 900}, {from: 'me', text: '待重送', failed: true, ts: 901}]);
  t.release();
  await sleep(40);
  const rows = t.inst.state.threads.yan.map(m => m.sid || m.text);
  assert.equal(rows.length, 62);
  assert.deepEqual(rows.slice(-2), ['x_arrival', '待重送'], '剛收到的、還沒送到的都留在最後面：' + rows.slice(0, 2).concat(rows.slice(-2)).join(','));
  assert.equal(rows[0], 'm_341');
  console.log('✓ 重新讀取期間剛收到的訊息留在最後面，不會被排到最上面');
}
// 1b. 從搜尋結果跳到很久以前的一則：第一頁還在路上。
if (only.has('jump')) {
  const t = setup({other: true});
  await sleep(40);
  const key = t.key();
  assert.deepEqual(t.sids(), ['m_400'], '打開之前只有預覽那一則');
  t.hold(path => /c1\/messages\?limit=60/.test(path));
  t.inst.openChat(key);
  await sleep(10);
  assert.equal(await t.inst.__loadUntil(key, 'm_330', 40, () => true), true);
  t.release();
  await sleep(30);
  const list = t.sids();
  assert.ok(inOrder(list), '第一頁回來後的順序要照時間');
  assert.ok(list.includes('m_330') && list.indexOf('m_330') < list.indexOf('m_400'));
  assert.deepEqual([await t.inst.__loadOlder(key), await t.inst.__loadOlder(key)], [40, 40]);
  assert.ok(inOrder(t.sids()));
  console.log('✓ 第一頁還沒到就跳到舊訊息：順序正確，之後還能繼續往上翻');
}
// 2. 「未確認送達」的提示。
if (only.has('notice')) {
  const t = setup();
  await sleep(30);
  t.inst.openChat('yan');
  await sleep(30);
  const notices = () => t.inst.state.threads.yan.filter(m => m.from === 'sys' && m.failed).length;
  const bubble = text => t.inst.state.threads.yan.find(m => m.from === 'me' && m.text === text);
  let fail = true, next = 900;
  t.W.post = () => fail ? Promise.reject(new Error('HTTP 500')) : Promise.resolve({id: 'm_' + next++, meta: {}});
  t.inst.setState({draft: '第一則'});
  t.inst.send();
  await sleep(20);
  assert.equal(bubble('第一則').failed, true);
  assert.equal(notices(), 1);
  // 另一則也失敗，而且一直沒送到：它的提示要留著。
  t.inst.setState({draft: '第二則'});
  t.inst.send();
  await sleep(20);
  assert.equal(notices(), 2);
  fail = false;
  const first = bubble('第一則');
  await t.inst.__resend('yan', first.id);
  await sleep(10);
  assert.equal(bubble('第一則').failed, false);
  assert.equal(bubble('第一則').sid, 'm_900');
  assert.equal(notices(), 1, '重送成功的那一則不再留提示');
  t.backend.msgs.push({id: 'm_900', conversationId: 'c1', sender: 'user', kind: 'text', content: '第一則', meta: {operationId: first.operationId}, createdAt: 9000, turnId: null});
  t.backend.msgs.push({id: 'm_901', conversationId: 'c1', sender: 'ch1', kind: 'text', content: '收到', meta: {}, createdAt: 9001, turnId: 'r1'});
  t.emit({type: 'message', message: t.backend.msgs.at(-1)});
  await sleep(5);
  await t.inst.__loadThread('yan');
  await sleep(10);
  assert.equal(notices(), 1, '重新讀取後，已送達那一則的提示不再冒出來');
  assert.equal(bubble('第二則').failed, true, '還沒送到的那一則照樣留著');
  // 第二則其實已經送到（事件比回應先確認）：失敗標記與提示一起拿掉。
  const second = bubble('第二則');
  t.emit({type: 'message', message: {id: 'm_950', conversationId: 'c1', sender: 'user', kind: 'text', content: '第二則', meta: {operationId: second.operationId}, createdAt: 9100, turnId: null}});
  await sleep(5);
  assert.equal(bubble('第二則').failed, false);
  assert.equal(bubble('第二則').sid, 'm_950');
  assert.equal(notices(), 0);
  console.log('✓ 「未確認送達」：重送成功或確認送達後拿掉，重新讀取不再出現；還沒送到的保留');
}
// 3. 訊息免打擾。
if (only.has('mute')) for (const mute of [true, false]) {
  const t = setup({count: 20, rel: mute ? {mute: true} : {}});
  await sleep(30);
  for (const id of ['m_801', 'm_802']) t.emit({type: 'message', message: {id, conversationId: 'c1', sender: 'ch1', kind: 'text', content: '在嗎', meta: {}, createdAt: 9000 + +id.slice(2), turnId: 'p' + id}});
  await sleep(5);
  assert.equal(t.inst.state.unread.yan || 0, mute ? 0 : 2);
  assert.equal(t.sids().includes('m_802'), true, '訊息照常收');
}
if (only.has('mute')) console.log('✓ 訊息免打擾的聊天即時收到訊息不算未讀數，沒開的照常累計');
// 4. 正在輸入。
if (only.has('typing')) {
  const t = setup({count: 20});
  await sleep(30);
  t.inst.openChat('yan');
  await sleep(30);
  const typing = (extra = {}) => t.emit({type: 'typing', conversationId: 'c1', sender: 'ch1', ...extra});
  typing({generation: 'gen_a', on: true});
  typing({on: true});
  t.emit({type: 'message', message: {id: 'm_701', conversationId: 'c1', sender: 'ch1', kind: 'text', content: '第一句', meta: {}, createdAt: 9701, turnId: 'T'}});
  typing({on: true});          // 第二句預告了但沒有送出
  assert.equal(t.inst.__isTyping('yan'), true);
  typing({generation: 'gen_a', on: false});
  assert.equal(t.inst.__isTyping('yan'), false, '這一輪結束後不再顯示正在輸入');
  assert.equal(t.inst.state.typing, null);
  // 別輪的結束訊號不能把還在進行的那一輪關掉。
  typing({generation: 'gen_b', on: true});
  typing({generation: 'gen_a', on: false});
  assert.equal(t.inst.__isTyping('yan'), true);
  typing({generation: 'gen_b', on: false});
  assert.equal(t.inst.__isTyping('yan'), false);
  console.log('✓ 一輪回覆結束後「正在輸入」會關掉，別輪的結束訊號不影響');
}
// 轉接器會留著計時器（定時整理、重連）：測完直接結束。
process.exit(0);
