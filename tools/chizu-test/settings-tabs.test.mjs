// 模擬同帳號的兩頁。只推送已提交的儲存事件，明確控制與延後寫入、關閉、還原的相對次序。
import test from 'node:test';
import assert from 'node:assert/strict';

const key = 'chizu.settings';
let raw = '{}', writes = 0;
globalThis.localStorage = {
  getItem(k) { return k === key ? raw : null; },
  setItem(k, value) { if (k === key) { raw=value; writes++; } }
};
async function tab(name) {
  const handlers = new Map();
  globalThis.addEventListener = (type, fn) => handlers.set(type, fn);
  const {settings} = await import('../../chizu/core/settings.mjs?tab='+name);
  return {
    s:settings,
    receive: (value = raw) => handlers.get('storage')({key,newValue:value,storageArea:globalThis.localStorage}),
    leave: () => handlers.get('pagehide')({}),
    returnTo: () => handlers.get('pageshow')?.({persisted:true})
  };
}
const disk = () => JSON.parse(raw);
async function setup(id) {
  raw='{}';
  const a=await tab(id+'-chat'), b=await tab(id+'-wallet');
  return {a,b};
}

test('收到別頁儲存通知，不會吃掉尚未寫出的金額遮蔽或輸入草稿', async () => {
  const {a,b} = await setup('pending');
  a.s.set('cap.draft','圖書清單');
  b.s.set('ledger.veil',true);
  a.leave();
  b.receive();
  assert.equal(b.s.peek('ledger.veil'),true);
  b.leave(); a.receive();
  assert.deepEqual(disk(),{'cap.draft':'圖書清單','ledger.veil':true});
  assert.equal(a.s.get('ledger.veil'),true);
  assert.equal(b.s.get('cap.draft'),'圖書清單');
});

test('另一頁先寫入但通知還在路上，離開時只合併本頁改過的鍵', async () => {
  const {a,b} = await setup('leave');
  a.s.set('cap.draft','散步');
  b.s.load({'ledger.veil':true,'ai.kinds':{note:false}});
  a.leave();
  assert.deepEqual(disk(),{'cap.draft':'散步','ledger.veil':true,'ai.kinds':{note:false}});
  b.receive();
  const n = writes;
  b.leave(); a.leave();
  assert.equal(writes,n,'沒有修改時不得把舊值蓋回去');
});

test('舊事件不反轉最新遮蔽，刪除值不會在下次儲存復活', async () => {
  const {a,b} = await setup('late');
  a.s.load({'cap.draft':'過期的草稿','ledger.veil':false});
  const old=raw;
  a.s.load({'cap.draft':undefined,'ledger.veil':true});
  b.receive(); b.receive(old);
  assert.equal(b.s.get('ledger.veil'),true);
  assert.equal(b.s.get('cap.draft'),undefined);
  b.s.set('size',16); b.leave();
  assert.deepEqual(disk(),{'ledger.veil':true,size:16});
});

test('隱私設定立即寫入，從上一頁快取恢復時重查最新權限', async () => {
  const {a,b} = await setup('restore');
  a.s.set('ledger.veil',true);
  assert.equal(disk()['ledger.veil'],true);
  a.s.set('ai.read',{know:'off'});
  assert.equal(disk()['ai.read'].know,'off');
  b.returnTo();
  assert.equal(b.s.peek('ledger.veil'),true);
  assert.equal(b.s.get('ai.read').know,'off');
  b.s.set('ledger.veil',undefined);
  a.returnTo();
  assert.equal(a.s.peek('ledger.veil'),undefined);
});

test('尚未收到另一頁的權限通知時，修改不同類別仍保留先前的關閉選項', async () => {
  const {a,b} = await setup('kinds');
  a.s.set('ai.kinds',(v={})=>({...v,note:false}));
  b.s.set('ai.kinds',(v={})=>({...v,task:false}));
  a.receive();
  assert.deepEqual(a.s.get('ai.kinds'),{note:false,task:false});
  assert.deepEqual(a.s.get('ai.kinds'),b.s.get('ai.kinds'));
});

test('頁面繼續使用相同的資料格式，舊簡報不從通知、備份或舊頁面帶回', async () => {
  const {a,b} = await setup('brief');
  a.s.load({'today.brief':'無授權的舊內容',size:16});
  assert.deepEqual(disk(),{size:16});
  raw=JSON.stringify({'today.brief':'舊的快取',size:18});
  b.receive();
  assert.deepEqual(b.s.dump(),{size:18});
  b.s.set('size',20); b.leave();
  assert.deepEqual(disk(),{size:20});
});

test('損壞的外部分頁通知不能解除原有遮蔽，下次主動儲存可以恢復', async () => {
  const {a} = await setup('malformed');
  a.s.set('ledger.veil',true);
  for (const broken of ['[','[]','null','"文字"']) {
    raw=broken;
    a.receive();
    assert.equal(a.s.peek('ledger.veil'),true);
  }
  a.s.set('size',18);
  a.leave();
  assert.deepEqual(disk(),{'ledger.veil':true,size:18});
});

test('儲存空間無法保留設定時，本頁的隱私權限與草稿仍有效', async () => {
  const {a} = await setup('blocked');
  const previous = globalThis.localStorage;
  try {
    globalThis.localStorage = {getItem:()=>null,setItem(){}};
    a.s.set('ai.read',{know:'off'});
    a.s.set('ledger.veil',true);
    a.s.set('cap.draft','暫存');
    a.s.set('ai.read', v=>({...v,money:'off'}));
    a.returnTo();
    assert.deepEqual(a.s.peek('ai.read'),{know:'off',money:'off'});
    assert.equal(a.s.get('ledger.veil'),true);
    assert.equal(a.s.peek('cap.draft'),'暫存');
  } finally {globalThis.localStorage = previous;}
});
