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

const {settings} = await import(root+'core/settings.mjs');
const {textOf,mergeNotes} = await import(root+'modules/notes/data.mjs');
const {today} = await import(root+'core/time.mjs');
const confirm = fn => ({...local,confirm:fn});
const grants = Object.fromEntries(['merge_notes','delete_note','update_note','append_note','edit_note','tidy_note','file_note'].map(name => [name,'ask']));
settings.set('perm.tool',grants);

test('合併不漏選、不重複、不跨類別，唯讀或上鎖時一篇都不移動',async () => {
  const a=note('兩頁之一'), b=note('兩頁之二'), before=[a.id,b.id];
  const deleted = note('已刪除');
  store.remove(deleted.id);
  for (const id of [note('私有金色標題',{secret:true}).id, note('唯讀金色標題',{locked:true}).id,
    deleted.id, store.create('task',{title:'其他類型'}).id,'不存在的筆記',a.id]) {
    const ids = [...before,id];
    assert.equal(mergeNotes(ids),null);
    for (const ctx of [direct,confirm(()=>true),{...remote,confirm:()=>true}]) {
      for (const tool of ['merge_notes','delete_note','update_note']) {
        await assert.rejects(call(tool,tool==='update_note'?{ids,addTags:['不套用']}:{ids},ctx),e=> !e.message.includes('金色標題'));
      }
    }
    assert.equal(store.peek(a.id),a);
    assert.equal(store.peek(b.id),b);
  }
});

test('合併沿用標題、別名和兩個方向的外部關聯，復原一次恢復全部原稿',async () => {
  const a=note('甲冊',{aliases:['第一冊'],tags:['紙張']}), b=note('乙冊',{tags:['紙張','出版']});
  const incoming=note('目錄'),outgoing=note('附錄');
  store.link(incoming.id,a.id);
  store.link(b.id,outgoing.id);
  store.link(b.id,a.id);
  const ids = [b.id,a.id];
  const result=await call('merge_notes',{ids,title:'合訂本'},confirm(({preview})=>{
    assert.deepEqual(preview.items,ids);
    return true;
  }));
  const n=store.peek(result.ids[0]);
  assert.ok(textOf(n).indexOf('乙冊 的段落') < textOf(n).indexOf('甲冊 的段落'));
  assert.deepEqual(n.aliases,['乙冊','甲冊','第一冊']);
  assert.deepEqual(n.tags,['紙張','出版']);
  assert.deepEqual(n.links.map(l=>l.to).sort(),[incoming.id,outgoing.id].sort());
  assert.ok(ids.every(id=>store.peek(id).deletedAt));
  assert.ok(store.undo().includes('合併'));
  assert.ok(ids.every(id=>!store.peek(id).deletedAt));
  assert.equal(store.has(n.id),false);
  assert.deepEqual(store.linksOf(incoming.id).map(i=>i.id),[a.id]);
});

test('確認時改標題、改唯讀、換同名原稿或改目標，不能套用舊預覽',async () => {
  for (const name of ['edit_note','tidy_note','append_note','update_note','delete_note','merge_notes','file_note']) {
    const a=note('修改前 '+name), b=note('第二篇 '+name);
    const args = name==='merge_notes' ? {ids:[a.id,b.id]} : name==='update_note' ? {ids:[a.id,b.id],pinned:true}
      : ['edit_note','append_note'].includes(name) ? {id:a.id,markdown:'不寫入'} : {id:a.id};
    let asked=0;
    await assert.rejects(call(name,args,confirm((_,valid)=>{
      asked++;
      assert.equal(valid(),true);
      store.update(a.id,{title:'他頁修改',locked:true});
      assert.equal(valid(),false);
      return true;
    })),/變動/);
    assert.equal(asked,1,name);
    assert.equal(store.peek(a.id).title,'他頁修改');
    assert.ok(!store.peek(a.id).deletedAt);
    assert.doesNotMatch(textOf(store.peek(a.id)),/不寫入/);
    assert.equal(store.peek(b.id),b);
  }
  const a=note('海邊的故事');
  let replacement;
  await assert.rejects(call('delete_note',{query:a.title},confirm(()=>{
    store.remove(a.id);
    replacement=note(a.title);
    return true;
  })),/變動/);
  assert.equal(store.peek(replacement.id),replacement);
  const other=note('另一篇書評');
  await assert.rejects(call('delete_note',{id:replacement.id},confirm(()=>({id:other.id}))),/變動/);
  assert.equal(store.peek(other.id),other);
});

test('撤回工具或筆記權限、離開角色範圍都不會寫入，仍可手動編輯',async () => {
  const a=note('允許內容'),b=note('未允許內容');
  const who=store.create('persona',{title:'小幫手',tools:{mode:'all'},scope:{mode:'pick',ids:[a.id]}});
  const args = {id:b.id,markdown:'測試改動'};
  await assert.rejects(call('append_note',args,{...local,personaId:who.id,confirm:()=>true}));
  await assert.rejects(call('append_note',args,{...remote,grants:new Set(),confirm:()=>true}));
  try {
    await assert.rejects(call('append_note',args,confirm(()=>{
      settings.set('perm.tool',{...grants,append_note:'deny'});return true;
    })),/權限/);
  } finally {settings.set('perm.tool',grants);}
  try {
    await assert.rejects(call('append_note',args,confirm(()=>{setKind('note',false);return true;})),/變動/);
  } finally {setKind('note',true);}
  assert.equal(store.peek(b.id),b);
  await call('append_note',args,direct);
  assert.match(textOf(store.peek(b.id)),/測試改動/);
  await call('append_note',{...args,id:a.id},{...local,personaId:who.id,confirm:()=>true});
  assert.match(textOf(store.peek(a.id)),/測試改動/);
});

test('每日筆記和別名連結不改動唯讀、上鎖內容',async () => {
  const frozen=note('只讀日誌',{type:'journal',date:today(),locked:true});
  await assert.rejects(call('open_daily_note',{text:'禁止附加'},local));
  await assert.rejects(call('create_note',{type:'journal',markdown:'禁止附加'},local));
  assert.equal(store.peek(frozen.id),frozen);
  const a=note('秋天手帳');
  const refer=opts=>note('參考頁',{blocks:[newBlock('paragraph',{content:'[[秋天手帳]]'})],...opts});
  const locked=refer({locked:true}),secret=refer({secret:true}),ok=refer({});
  await call('update_note',{id:a.id,title:'秋日手帳'},direct);
  assert.equal(store.peek(locked.id),locked);
  assert.equal(store.peek(secret.id),secret);
  assert.match(store.peek(ok.id).blocks[0].content,/秋日手帳/);
});

test('建立巢狀資料夾和移動筆記可以一次復原，已有的上層原封不動',async () => {
  const parent = store.create('folder',{title:'裝幀課程'});
  const a = note('線裝筆記'),b = note('裝訂索引');
  const move = { ids:[a.id,b.id], folder:'裝幀課程/第二週/線裝' };
  const count = store.count('folder');
  await call('update_note',move,confirm(({preview}) => {
    assert.deepEqual(preview.changes.map(c=>c.to),[move.folder,move.folder]);
    assert.equal(store.count('folder'),count);
    return true;
  }));
  const to=store.peek(a.id).folderId;
  assert.equal(store.peek(b.id).folderId,to);
  assert.equal(store.peek(to).title,'線裝');
  assert.equal(store.peek(store.peek(to).parentId).parentId,parent.id);
  assert.equal(store.count('folder'),count+2);
  assert.match(store.undo(),/整理/);
  assert.equal(store.count('folder'),count);
  assert.equal(store.peek(parent.id),parent);
  for (const n of [a,b]) assert.equal(store.peek(n.id).folderId,n.folderId);
  const r = await call('create_note',{title:'小冊製作',folder:'裝幀課程/第一週/摺紙'},direct);
  assert.equal(store.count('folder'),count+2);
  assert.equal(store.has(r.ids[0]),true);
  assert.match(store.undo(),/新增/);
  assert.equal(store.count('folder'),count);
  assert.equal(store.has(r.ids[0]),false);
});

test('核對後目的地被重新命名、補建或改為唯讀，都不移動也不建立其他資料夾',async () => {
  const n=note('待整理的圖鑑');
  for (const mode of ['rename','create','lock']) {
    const title = '插圖課'+mode, dest = store.create('folder',{title});
    const folder = title+'/第二堂';
    let count;
    await assert.rejects(call('update_note',{id:n.id,folder},confirm(async ({preview},valid)=>{
      assert.equal(preview.changes[0].to,folder);
      assert.equal(valid(),true);
      if (mode==='create') store.create('folder',{title:'第二堂',parentId:dest.id});
      else store.update(dest.id,mode==='rename'?{title:'搬到新學期'}:{locked:true});
      count = store.count('folder');
      assert.equal(valid(),false);
      return true;
    })));
    assert.ok(count);
    assert.equal(store.count('folder'),count);
    assert.equal(store.peek(n.id),n);
  }
});

test('同名資料夾只接受完整路徑或編號，錯誤的筆記編號不能改找同名內容',async () => {
  for (const title of ['第一組','第二組']) {
    const parent = store.create('folder',{title});
    store.create('folder',{title:'參考圖',parentId:parent.id});
  }
  const t = store.create('task',{title:'其他物件'}), n = note(t.id);
  await assert.rejects(call('read_note',{id:t.id,query:t.id},direct));
  await assert.rejects(call('update_note',{id:t.id,query:t.id,title:'不應變更'},direct));
  await assert.rejects(call('update_note',{id:n.id,folder:'參考圖'},direct),/同名/);
  assert.equal(store.peek(n.id),n);
  await call('update_note',{id:n.id,folder:'第二組/參考圖'},direct);
  const moved = store.peek(store.peek(n.id).folderId);
  assert.equal(store.peek(moved.parentId).title,'第二組');
});
