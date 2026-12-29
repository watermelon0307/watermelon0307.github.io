import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.BroadcastChannel = undefined;
const root = '../../chizu/';
const { store, ready } = await import(root+'core/store.mjs');
const { defineKind, defineModule, runTool } = await import(root+'core/registry.mjs');
const { setKind, setRead, areaOf } = await import(root+'core/privacy.mjs');
const { makeNote } = await import(root+'modules/notes/data.mjs');
const { noteTools } = await import(root+'modules/notes/tools.mjs');
const { newBlock } = await import(root+'fmt/blocks.mjs');
await ready;
for (const kind of ['note','folder']) defineKind({kind, name:kind, text:o => o.title+' '+(o.excerpt||'')});
defineModule({id:'notes', name:'筆記', tools:noteTools});
const note = (title, props) => makeNote({ title, blocks:[newBlock('paragraph',{ content:title+' 的段落' })], ...props });
const local = { source:'ai', local:true };
const remote = { source:'ai', local:false, grants:new Set(['know']) };
const direct = {source:'user'};
const call = (name, args, ctx=local) => runTool(name,args,ctx);

test('本機助手和取得授權的對話都只能看開放的筆記，隱藏標題、標籤和篇數', async () => {
  const folder = store.create('folder', { title:'藍染練習' });
  const visible = note('藍染公開範例', {folderId:folder.id, tags:['手作']});
  const secret = note('藍染密封範例', {folderId:folder.id, tags:['只限自己'], secret:true});
  const locked = note('藍染唯讀範例', {folderId:folder.id, tags:['校樣'], locked:true});
  note('藍染舊版', {folderId:folder.id, archived:true});
  const deleted = note('藍染刪除範例', {folderId:folder.id});
  store.remove(deleted.id);
  for (const ctx of [local,remote]) {
    for (const args of [{}, {query:'藍染'}, {folder:folder.title}, {days:7}]) {
      const results = await call('list_notes', args, ctx);
      assert.deepEqual(results.ids, [visible.id]);
      assert.doesNotMatch(JSON.stringify(results), /密封|只限自己|校樣|唯讀|舊版|刪除範例/);
    }
    assert.deepEqual((await call('list_notes',{tag:'校樣'},ctx)).ids, []);
    const folders = await call('list_folders',{},ctx);
    assert.equal(folders.data.find(f => f.id === folder.id).篇數, 1);
    assert.deepEqual((await call('read_note',{id:visible.id},ctx)).ids, [visible.id]);
    for (const o of [secret,locked,deleted]) {
      for (const tool of ['read_note','summarize_note','export_note']) {
        await assert.rejects(call(tool, {id:o.id},ctx), err => !err.message.includes(o.title));
      }
    }
  }
  assert.match((await call('read_note',{id:locked.id},direct)).message, /唯讀範例/);
  assert.deepEqual((await call('list_notes',{tag:'校樣'},direct)).ids, [locked.id]);
});

test('以連結讀筆記時，不把其他未開放資料的標題展開給芝芝', async () => {
  const closed = note('封存檔案的私密名稱', {secret:true});
  const open = note('紙張規格表');
  const index = makeNote({title:'規格目錄',blocks:[
    newBlock('ref',{to:closed.id}),newBlock('ref',{to:open.id})
  ]});
  const result = await call('read_note',{id:index.id},remote);
  assert.match(result.message,/紙張規格表/);
  assert.doesNotMatch(result.message,/封存檔案的私密名稱/);
  assert.ok(!result.message.includes(closed.id));
});

test('關閉筆記單項權限時，清單、摘要與標題查詢皆沿用相同選擇', async () => {
  const item = note('霧藍書籤');
  setKind('note', false);
  try {
    for (const ctx of [local,remote]) {
      for (const args of [{},{query:'霧藍'}]) assert.deepEqual((await call('list_notes',args,ctx)).ids,[]);
      for (const tool of ['read_note','summarize_note']) await assert.rejects(call(tool,{id:item.id},ctx), /找不到|開放/);
    }
    assert.deepEqual((await call('read_note',{id:item.id},direct)).ids,[item.id]);
  } finally { setKind('note',true); }
  assert.deepEqual((await call('read_note',{id:item.id},local)).ids,[item.id]);
});

test('取消或拒絕讀取時不回傳舊的清單，個人檢視保持可用', async () => {
  const item = note('畫布材料試算');
  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(call('list_notes',{}, {...local,signal:ctrl.signal}));
  setRead(areaOf('know'),'off');
  try {
    await assert.rejects(call('list_notes',{},remote));
    assert.match((await call('read_note',{id:item.id},direct)).message, /畫布材料/);
  } finally { setRead(areaOf('know'),'ask'); }
});

test('更新日期含首尾兩天，以當地午夜為界，跨日光節約時間也不多收一天', async () => {
  const {localTz} = await import(root+'core/time.mjs');
  const {zonedToISO} = await import(root+'cal/tz.mjs');
  const id = (date,time) => store.create('note',{ title:'初春畫冊 '+date+' '+time, tags:['初春畫冊'],updatedAt:zonedToISO(date,time,localTz()) }).id;
  id('2026-03-07','23:59');
  const start = id('2026-03-08','00:00'), end = id('2026-03-08','23:59');
  id('2026-03-09','00:00');
  const filter = { tag:'初春畫冊',from:'2026-03-08',to:'2026-03-08' };
  assert.deepEqual((await call('list_notes',filter)).ids,[end,start]);
  assert.deepEqual((await call('list_notes',{...filter,query:'初春畫冊'})).ids.sort(),[end,start].sort());
  assert.equal((await call('list_notes',{...filter,from:'2026-03-07'})).ids.length,3);
  await assert.rejects(call('list_notes',{...filter,from:'2026-03-13'}),/日期/);
  await assert.rejects(call('list_notes',{...filter,to:'2026-02-30'}),/日期/);
});
