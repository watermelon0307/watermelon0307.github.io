// 本機 SQLite、群聊視窗化、復原與操作去重。只允許本站請求。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({viewport:{width:1440,height:960},serviceWorkers:'block'});
  const errors = [];
  page.on('response', r => {
    if (r.url().includes('/os/world-') && !r.ok()) errors.push(r.url());
  });
  page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
  await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.addInitScript(() => {
    if (window !== top || !location.protocol.startsWith('http')) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.intro.v3','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'gothic'}));
    localStorage.setItem('warmth.intro.seen','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:sessionStorage.getItem('testAccount')||'u_test',login:'tester',nick:'測試'}));
    if(location.search.includes('opening_test')){
      sessionStorage.removeItem('warmth.intro.session');
      localStorage.setItem('warmth.intro.pick','1');
      localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme:'christmas',intro:'short'}));
    }else sessionStorage.setItem('warmth.intro.session','1');

    Object.defineProperty(navigator,'deviceMemory',{value:8});
    Object.defineProperty(navigator,'connection',{value:null});
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthOS && document.querySelector('.wos-win.ready'));
  page.setDefaultTimeout(40000);
  await page.waitForFunction(()=>window.YWVecMem?._app());
  assert.ok(!await page.evaluate(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/theme-studio/studio.mjs'))));
  const report=await page.evaluate(async()=>{
    async function api(path,body,method='POST',expected=200){
      const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const data=await r.json();
      if(r.status!==expected)throw Error(path+' '+r.status+' '+JSON.stringify(data));
      return data;
    }
    const create=name=>api('characters',{name,data:{age:25,persona:'喜歡閱讀',background:'住在海邊',relation:'同學'}});
    const {character:{id},conversationId}=await create('小晴'), other=(await create('小海')).character.id;
    window.testConversation=conversationId;
    const mem=await api('characters/'+id+'/memories',{kind:'event',content:'星期三去圖書館'});
    const path='memories/'+mem.id;
    const update={characterId:id,original:{content:mem.content,state:mem.state||''},content:'星期四去圖書館',pinned:true};
    await api(path,{...update,characterId:other},'PUT',404);
    await api(path,{...update,original:{content:'不同'}},'PUT',409);
    const fixed=await api(path,update,'PUT');
    await api(path,update,'PUT',409);
    const direct='conversations/'+conversationId;
    const config={data:{speech:{callUser:'小夏'}},chatSettings:{id:conversationId,patch:{burst:'manual',compactHistory:true}}};
    const result=await api('characters/'+id,config,'PUT');
    if(!result.settings.compactHistory||result.character.data.speech.callUser!=='小夏') throw Error('缺少角色設定');
    await api('characters/'+other,config,'PUT',409);
    for (const patch of [{compactHistory:'false'},{mode:'unknown'},{contextSize:-1},{burst:''}]) {
      await api('characters/'+id,{chatSettings:{id:conversationId,patch}},'PUT',400);
    }
    await api('characters/'+id,{data:{speech:{callUser:'舊稱呼'}},
      chatSettings:{id:conversationId,patch:{compactHistory:false},previousCharacter:{speech:{callUser:'另一人'}}}},'PUT',409);
    if(!(await api(direct,undefined,'GET')).settings.compactHistory) throw Error('角色衝突時應保留對話設定');
    config.chatSettings.previous={compactHistory:false};
    config.data.speech.callUser='舊名字';
    await api('characters/'+id,config,'PUT',409);
    if((await api('characters/'+id,undefined,'GET')).data.speech.callUser!=='小夏') throw Error('舊版覆蓋新資料');
    const body={text:'請幫我記得帶書',operationId:'op_test_12345678'};
    const messages=direct+'/messages';
    const [a,b]=await Promise.all([api(messages,body),api(messages,body)]);
    await api(messages,{...body,text:'另外一句'},'POST',409);
    await api(messages,{...body,operationId:'x'},'POST',400);
    const oldFormat=await api(messages,{text:body.text,cid:body.operationId});
    if (!oldFormat.dup || oldFormat.id!==a.id) throw Error('無法核對新舊版送出編號');
    await api(messages,{...body,cid:'another_id_01234'},'POST',409);
    const legacy={text:'舊版重試',cid:'test_legacy_1'};
    const l1=await api(messages,legacy),l2=await api(messages,legacy);
    if (!l2.dup || l2.id!==l1.id) throw Error('舊版重試重複發送');
    const l3=await api(messages,{...legacy,operationId:legacy.cid});
    if (!l3.dup || l3.id!==l1.id) throw Error('新版無法識別舊訊息');
    await api('stickers/test/off',{off:true},'PUT');
    const disabled=await api('stickers/off',undefined,'GET');
    await api('stickers/test/off',{off:false},'PUT');
    await api('stickers/test/describe',{},'POST',404);
    await api('stickers/test/edit',{},'PUT',404);
    const db=YWVecMem._app().db;
    db.tx(()=>{
      db.run("INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?, 'group',?,?, '{}', ?, ?)",'c_fixture','讀書會',JSON.stringify([id,other]),100,101);
      for(let i=0;i<245;i++)db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at,meta) VALUES(?,?,?,?,?,?)",
        'm_test'+i,'c_fixture','user','讀書會訊息 '+i,101,'{}');
    });
    return {same:a.id===b.id,count:db.get('SELECT COUNT(*) AS n FROM messages WHERE id=? OR id=?',a.id,b.id).n,
      revised:fixed.content, pinned:!!fixed.pinned,disabled:disabled.includes('test')};
  });
  assert.deepEqual(report,{same:true,count:1,revised:'星期四去圖書館',pinned:true,disabled:true});
  await page.evaluate(()=>WarmthOS.nav('Group.html'));
  const windowFrame=page.locator('.wos-win.top.ready iframe[src*="Group.html"]');
  await windowFrame.waitFor();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
  const frame=await (await windowFrame.elementHandle()).contentFrame();
  await frame.waitForFunction(()=>window.GR?.S.groups.some(g=>g.id==='c_fixture'));
  await frame.evaluate(()=>GR.openGroup('c_fixture'));
  const input=frame.locator('#gdraft');
  await input.fill('/');
  await input.press('ArrowDown');
  assert.equal(await frame.evaluate(()=>document.activeElement.closest('#yw-commands')?.id),'yw-commands');
  await page.keyboard.press('Escape');
  assert.equal(await frame.evaluate(()=>document.activeElement.id),'gdraft');
  await input.fill('');
  const earlier=frame.locator('[data-g="earlier"]');
  await earlier.waitFor();
  assert.equal(await frame.evaluate(()=>GR.S.msgs.length),100);
  await frame.locator('#gmsgs').focus();
  await page.keyboard.press('Home');
  await frame.waitForFunction(()=>document.querySelector('#gmsgs').scrollTop===0);
  // 第一頁用鍵盤，第二頁用點擊。分開驗證取得訊息與畫面外的批次卸載。
  async function checkPage(count) {
    try {
      await frame.waitForFunction(n=>GR.S.msgs.length===n,count);
      await frame.waitForFunction(()=>document.querySelector('#gmsgs .g-batch[data-empty]'));
    } catch (error) {
      console.error('群聊分頁',await frame.evaluate(()=>{
        const box=document.getElementById('gmsgs');
        return {messages:GR.S.msgs.length, batches:box?.querySelectorAll('.g-batch').length,
          detached:box?.querySelectorAll('.g-batch[data-empty]').length,
          height:box?.clientHeight, scrollHeight:box?.scrollHeight, scrollTop:box?.scrollTop,
          visible:document.visibilityState, loading:box?.querySelector('[data-g="earlier"]')?.disabled};
      }));
      throw error;
    }
  }
  await earlier.press('Enter');
  await checkPage(200);
  await frame.locator('#gmsgs').focus();
  await page.keyboard.press('Home');
  await frame.waitForFunction(()=>document.querySelector('#gmsgs').scrollTop===0);
  await earlier.click();
  await checkPage(245);
  assert.equal(await earlier.count(),0);
  assert.deepEqual(await frame.evaluate(()=>[...new Set(GR.S.msgs.map(m=>m.id))]),Array.from({length:245},(_,i)=>'m_test'+i));
  await frame.evaluate(()=>GR.findRow('m_test0').scrollIntoView());
  const bubble=frame.locator('.g-bub[data-mid="m_test0"]');
  await bubble.focus();
  await page.keyboard.press('Shift+F10');
  const menu=frame.locator('dialog.warmth-context[open]');
  await menu.waitFor();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  assert.match(await menu.innerText(),/返回/);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Escape');
  await menu.waitFor({state:'hidden'});
  const nextBubble=frame.locator('.g-bub[data-mid="m_test1"]');
  await nextBubble.scrollIntoViewIfNeeded();
  await frame.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  await nextBubble.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:6,clientX:2,clientY:2,isPrimary:true,button:0});
  await menu.waitFor();
  assert.ok(await menu.evaluate(m=>{
    const rect=m.getBoundingClientRect();
    return rect.left>=0 && rect.top>=0 && rect.right<=innerWidth+1 && rect.bottom<=innerHeight+1;
  }));
  await page.keyboard.press('Escape');
  await menu.waitFor({state:'hidden'});
  await bubble.click({button:'right'});
  await menu.waitFor();
  await page.keyboard.press('Enter');
  assert.equal(await frame.evaluate(()=>GR.S.reply?.id),'m_test0');
  const history=await frame.evaluate(()=>{
    WOS.localDrafts(true);
    const store=WOS.draftStore('group',2000);
    store.saveNow('c_fixture','第一版');
    store.saveNow('c_fixture','第二版');
    const row=WOS.draftRecovery().items.find(i=>i.kind==='group');
    const old=row.snapshot();
    row.restorePrevious();
    let stale=false;
    try{row.restorePrevious()}catch{stale=true}
    const id=WOS.beginMessage('待核對');
    const pending=()=>WOS.draftRecovery().items.filter(i=>i.kind==='outgoing').length;
    const count=pending();
    WOS.confirmMessage(id,'other');
    const wrong=pending();
    WOS.confirmMessage(id,WOS.draftOwner());
    return [old,stale,store.get('c_fixture'),count,wrong,pending()];
  });
  assert.deepEqual(history,['第一版',true,'第一版',1,1,0]);
  const intents=await frame.evaluate(()=>{
    const bridge=WOS.conversationIntent;
    bridge.send('c_fixture',{set:1});
    const first=bridge.take(), empty=bridge.take();
    sessionStorage.setItem(bridge.key,JSON.stringify({...first,owner:'another-account'}));
    const other=bridge.take();
    localStorage.setItem(bridge.key,JSON.stringify({t:Date.now(),id:'c_legacy'}));
    return [first.id,first.set,empty,other,bridge.take()?.id];
  });
  assert.deepEqual(intents,['c_fixture',true,null,null,'c_legacy']);
  // 同一天重開或回應遺失，只寫入一則定時事件。
  const events=await page.evaluate(async()=>{
    const id='c_fixture', path='/api/conversations/'+id;
    const send=async(suffix,payload,method='POST')=>{
      const response=await fetch(path+suffix,{method,headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
      return response.json();
    };
    await send('',{settings:{activity:{enabled:true,time:'00:00'}}},'PUT');
    const scheduledAt=new Date().setHours(0,0,0,0);
    const event={scheduledAt,operationId:'scheduled_'+scheduledAt,system:'固定活動開始',note:'讀書會'};
    const [first,second]=await Promise.all([send('/event',event),send('/event',event)]);
    const saved=await (await fetch(path)).json();
    const db=YWVecMem._app().db;
    return [first.ok,second.duplicate,saved.settings.activity.lastDay===new Date().toDateString(),
      db.get('SELECT COUNT(*) AS n FROM messages WHERE conversation_id=? AND sender=? AND content=?',id,'system',event.system).n];
  });
  assert.deepEqual(events,[true,true,true,1]);
  await frame.evaluate(id=>WOS.conversationIntent.send(id,{set:1}),await page.evaluate(()=>testConversation));
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  const chat=page.frameLocator('.wos-win.top.ready iframe[src*="Main.dc.html"]');
  const field=chat.locator('[data-nickname] input');
  await field.waitFor();
  assert.equal(await field.inputValue(),'小夏');
  await field.fill('夏天');
  await chat.locator('[data-xm="set"][data-k="compact"][data-v="off"]').click();
  assert.equal(await field.inputValue(),'夏天');
  await chat.locator('.xm-sheet [data-xm="save"]').click();
  await field.waitFor({state:'detached'});
  const edited=await page.evaluate(async()=>{
    const conv=await (await fetch('/api/conversations/'+testConversation)).json();
    const role=await (await fetch('/api/characters/'+conv.members[0])).json();
    return [role.data.speech.callUser,conv.settings.compactHistory];
  });
  assert.deepEqual(edited,['夏天',false]);
  await page.evaluate(async()=>{
    const conv=await (await fetch('/api/conversations/'+testConversation)).json();
    sessionStorage.setItem('warmth.charset.open',JSON.stringify({id:conv.members[0],t:Date.now()}));
    WarmthOS.nav('Create.html');
  });
  const create=page.frameLocator('.wos-win.top.ready iframe[src*="Create.html"]');
  const section=create.locator('[data-act="csec"][data-v="basic"]');
  await section.waitFor();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
  await section.click();
  const name=create.locator('[data-f="name"]');
  await name.fill('新名字');
  const saved=create.locator('[data-saved]');
  await create.getByText(/本機草稿已保留/).waitFor();
  const draft=await saved.evaluate(()=>{
    const {id,owner}=YWCreate.S.edit;
    const src=JSON.parse(localStorage.getItem('warmth.char.src')), rec=src[id];
    const value=rec.wip.name;
    const valid=WOS.draftChecksum([id,owner],rec.wipAt,rec.wip)===rec.wipCheck;
    rec.wip.name='另一分頁';
    ++rec.wipAt;
    rec.wipCheck=WOS.draftChecksum([id,owner],rec.wipAt,rec.wip);
    localStorage.setItem('warmth.char.src',JSON.stringify(src));
    return [value,valid];
  });
  assert.deepEqual(draft,['新名字',true]);
  await name.fill('本分頁');
  await create.locator('[data-saved]').filter({hasText:'另一個視窗'}).waitFor();
  assert.equal(await name.evaluate(()=>JSON.parse(localStorage.getItem('warmth.char.src'))[YWCreate.S.edit.id].wip.name),'另一分頁');
  page.once('dialog',d=>d.accept());
  const getDraft=page.waitForEvent('download');
  await create.locator('[data-act="draft-download"]').click();
  const file=await getDraft;
  const exported=JSON.parse(await readFile(await file.path(),'utf8'));
  assert.equal(exported.draft.name,'本分頁');
  assert.ok(!('memories' in exported.draft));
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#device'));
  const settings=page.frameLocator('.wos-win.top.ready iframe[src*="Settings.dc.html"]');
  const recovery=settings.locator('[data-wos="recovery"]');
  await recovery.waitFor();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving'));
  await recovery.click();
  await settings.getByRole('button',{name:'開啟主題草稿'}).click();
  await page.waitForFunction(()=>window.__warmthThemeStudio?.draft);
  await page.evaluate(()=>{location.hash='#/me'});
  await page.waitForFunction(()=>!window.__warmthThemeStudio);
  assert.deepEqual(errors,[]);
  console.log('✓ 去重、記憶更正、表情包、群聊同毫秒分頁、虛擬列表、選單與復原');
} finally {
  await browser.close();
  srv.close();
}
