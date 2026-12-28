import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open,browser})=>{
  const p=await open({path:'/chizu/#/agents/services',size:'phone'});
  p.setDefaultTimeout(28000);
  const btn=name=>p.getByRole('button',{name,exact:true});
  const text=s=>p.getByText(s,{exact:true});
  await p.waitForSelector('.cs-page');
  // 這一版的 Chromium 會在從 IndexedDB 重開測試用的 OPFS 根目錄時中止。
  // 只在該版沿用已開啟的目錄，其他版本仍實測存取。讀寫、衝突和撤權都走原流程。
  const keepOpen=browser.browserType().name()==='chromium'&&browser.version()==='153.0.8010.12';
  assert.equal(await p.evaluate(async keepOpen=>{
    const {makeNote}=await import('/chizu/modules/notes/data.mjs'),{newBlock}=await import('/chizu/fmt/blocks.mjs');
    const {addConnection,handle}=await import('/chizu/connect/index.mjs');
    const folder=await navigator.storage.getDirectory();
    const conn=await addConnection('folder',{name:'課堂',folder:keepOpen?undefined:folder,allow:['read','update'],test:false});
    if(keepOpen)conn.handle=folder;
    const note=makeNote({title:'物理練習',blocks:[newBlock('paragraph',{content:'速度'})]});
    window.fixture={conn,note,folder};
    return (await handle(conn).folder()).isSameEntry(folder);
  },keepOpen),true);
  await btn('對照筆記').click();await text('物理練習').click();
  await btn('新增到目錄').click();await btn('確認執行').click();
  await text('已完成對照').first().waitFor();
  const read=()=>p.evaluate(async()=>await (await (await fixture.folder.getFileHandle('物理練習.md')).getFile()).text());
  assert.match(await read(),/速度/);
  const write=t=>p.evaluate(async text=>{
    const file=await fixture.folder.getFileHandle('物理練習.md'),w=await file.createWritable();
    await w.write('# 物理練習\n\n'+text+'\n');await w.close();
  },t);
  await write('速度與加速度');
  await btn('讀取目錄').click();await text('物理練習.md').click();
  await btn('用外部版本更新芝芝').click();await btn('確認執行').click();
  await text('物理練習').waitFor();
  assert.equal(await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return store.peek(fixture.note.id).blocks[0].content;
  }),'速度與加速度');
  await p.evaluate(async()=>{
    const {setBlocks}=await import('/chizu/modules/notes/data.mjs');
    const {newBlock}=await import('/chizu/fmt/blocks.mjs');
    setBlocks(fixture.note.id,[newBlock('paragraph',{content:'向量'})]);
  });
  await write('新公式');
  await text('物理練習').click();await text('兩邊的內容不同').waitFor();
  await btn('用芝芝版本更新檔案').click();
  await write('預覽後的另一個修改');await btn('確認執行').click();
  await p.getByText(/預覽後有新變更/).waitFor();
  assert.match(await read(),/預覽後的另一個修改/);
  await btn('重新挑選').click();await text('物理練習').click();
  await btn('另存新筆記').click();await btn('確認執行').click();
  await text('物理練習 · 副本').waitFor();
  const blocked=await p.evaluate(async()=>{
    const {conn,note}=fixture,{store}=await import('/chizu/core/store.mjs');
    const {compare,apply,browse}=await import('/chizu/modules/notes/exchange-data.mjs');
    const {updateConnection}=await import('/chizu/connect/index.mjs');
    const plan=await compare(conn,{id:note.id});
    await updateConnection(conn.id,{allow:['read']});
    let offline=false;
    try{await apply(conn,plan,'push');}catch(e){offline=e.message.includes('權限');}
    store.update(note.id,{secret:true,blocks:[]});
    const {connection}=await import('/chizu/connect/index.mjs');
    return [offline,(await browse(connection(conn.id))).items.length];
  });
  assert.deepEqual(blocked,[true,0]);assert.match(await read(),/預覽後/);
  assert.deepEqual(await overflow(p),[]);
  await btn('管理連線').click();await btn('權限與設定').click();
  await btn('中斷連線').click();await btn('中斷連線').last().click();
  await p.waitForSelector('.cs-setup',{state:'detached'});
  assert.equal(await p.evaluate(async()=>{
    const {db}=await import('/chizu/core/db.mjs');
    return !!await db.kvGet('notes.exchange.'+fixture.conn.id);
  }),false);
  await text('Memos').first().click();await p.waitForSelector('.cs-setup');
  await p.locator('.cs-setup input[type=url]').fill('https://private.example.invalid');
  await p.locator('.cs-setup input[type=password]').fill('privileged-FIXTURE');
  await btn('加入連線').click();
  await p.waitForSelector('.cs-setup',{state:'detached'});
  const result=await p.evaluate(async()=>{
    const {connections,runAction,addConnection,updateConnection,dropConnection}=await import('/chizu/connect/index.mjs');
    const {settings}=await import('/chizu/core/settings.mjs');
    const c=connections.value[0],calls=[];
    const original=window.fetch;
    window.fetch=async(raw,o)=>{
      const u=new URL(raw);
      calls.push([u.hostname,u.pathname.split('/')[1],o.method,o.redirect,o.headers.Authorization===('Bearer privileged-FIXTURE'),JSON.parse(o.body||'{}').visibility||null]);
      const row={name:'memos/Xo20',content:'memo',visibility:'PRIVATE'};
      const data=u.hostname==='flomoapp.com'?{code:0}:o.method==='GET'?{memos:[row,{...row,visibility:'PUBLIC'}],nextPageToken:'n'}:row;
      return new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
    };
    try{
      const page=await runAction(c.id,'list');
      let denied=false;
      try{await runAction(c.id,'create',{content:'hello'});}catch(e){denied=e.code==='denied';}
      await updateConnection(c.id,{allow:['create','read']});
      await runAction(c.id,'create',{content:'hello'});
      const f=await addConnection('flomo',{secrets:{link:'https://flomoapp.com/iwh/TEST/fixture-only/'},allow:['external'],test:false});
      await runAction(f.id,'send',{content:'hello'});
      const clean=!/privileged-FIXTURE|fixture-only/.test(JSON.stringify(settings.dump()));
      await dropConnection(f.id);await dropConnection(c.id);
      return [page.items.length,page.cursor,denied,calls,clean];
    }finally{window.fetch=original;}
  });
  assert.deepEqual(result,[1,'n',true,[
    ['private.example.invalid','api','GET','error',true,null],
    ['private.example.invalid','api','POST','error',true,'PRIVATE'],
    ['flomoapp.com','iwh','POST','error',false,null]
  ],true]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 本機資料夾雙向對照、衝突、撤權、上鎖、斷線與 Memos、Flomo 模擬服務');
});
