// Destructive controls only touch a fresh, temporary profile. No external services.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {base,browser,context,page,srv}=await localBrowser();
const errors=[];
try {
  page.setDefaultTimeout(30000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.assign(localStorage,{
      'warmth.intro.v3':'1','warmth.intro.seen':'1','warmth.create.auto':'off',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    });
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWVecMemApp?.db &&
    window.WarmthExtras?.local);

  const ui=await page.evaluate(async()=>{
    const a=await WarmthExtras.local('/api/characters',{name:'予安',data:{opening:'今天有一場小展覽。'}});
    const b=await WarmthExtras.local('/api/characters',{name:'宛晴',data:{opening:'最近在畫山景。'}});
    const add=(id,room)=>YWVecMemApp.db.run('INSERT INTO messages(id,conversation_id,sender,content,created_at) VALUES (?,?,?,?,?)',
      id,room,'user','請保留我的內容',Date.now());
    add('room_a',a.conversationId);add('room_b',b.conversationId);
    WarmthOS.nav('Main.dc.html',{});
    return {room:a.conversationId,role:a.character.id,other:b.conversationId,second:b.character.id};
  });
  const main=page.frameLocator('iframe[src*="Main.dc.html"]').first();
  await main.locator('.wx-ibody [data-k]').filter({hasText:'予安'}).first().click();
  await main.locator('.cr-inbar').first().waitFor({state:'visible'});
  const frame=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  const sheet=main.locator('.xm-sheet.in');
  const confirm=sheet.locator('[data-xm="ok"]:enabled');
  const choose=async()=>{
    await frame.evaluate(()=>{const instance=WOS.instance();instance.__relSheet(instance.state.who);});
    await sheet.locator('[data-xm="wipe"]').click();
    await confirm.waitFor();
  };
  const kept=id=>page.evaluate(id=>YWVecMemApp.db.get('SELECT content FROM messages WHERE id=?',id)?.content,id);
  await choose();
  await sheet.locator('[data-xm="tg"][data-k="mem"]').click();
  await sheet.locator('[data-xm="tg"][data-k="mem"]').click();
  await page.evaluate(({room})=>YWVecMemApp.db.run("UPDATE messages SET content='新內容' WHERE id='room_a' AND conversation_id=?",room),ui);
  await confirm.click();
  await sheet.waitFor({state:'hidden'});
  await frame.waitForFunction(()=>document.body.textContent.includes('請關閉後重新確認'));
  assert.equal(await kept('room_a'),'新內容');
  await choose();
  await confirm.click();
  await page.waitForFunction(()=>YWVecMemApp.db.get("SELECT content FROM messages WHERE id='room_a'")?.content==='');
  assert.equal(await kept('room_b'),'請保留我的內容');
  console.log('✓ 聊天設定確認期間有修改會退回，重新確認才清空選中的對話');
  const box=page.locator('#yw-toolbox');
  await page.evaluate(({other,second})=>WarmthToolbox.open({role:second,id:other}),ui);
  await box.getByRole('button',{name:'角色對話',exact:true}).click();
  await box.locator('summary').click();
  const erase=box.getByRole('button',{name:'清空這段對話'});
  page.once('dialog',dialog=>dialog.dismiss());
  await erase.click();
  await box.locator('button:enabled').filter({hasText:'清空這段對話'}).waitFor();
  assert.equal(await kept('room_b'),'請保留我的內容');
  page.once('dialog',dialog=>dialog.accept());
  await erase.click();
  await box.getByText('已清空選取的對話',{exact:true}).waitFor();
  assert.equal(await kept('room_b'),'');
  await page.evaluate(()=>WarmthToolbox.close());
  console.log('✓ 擴充工具取消清空保留原文，確認操作只作用於所選角色');
  const cases=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const create=async(name)=>{
      const r=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,data:{opening:'你好。'}})});
      if(!r.ok)throw Error('fixture '+r.status);
      const id=(await r.json()).character.id;
      const row=db.get("SELECT id FROM conversations WHERE type='direct' AND members=?",JSON.stringify([id]));
      if(row)return {id,room:row.id};
      const direct=await fetch('/api/conversations',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({type:'direct',members:[id]})});
      return {id,room:(await direct.json()).id};
    };
    const a=await create('舒晴'),b=await create('若林'),side='remove_room';
    const addRoom=(id,type,settings={})=>db.run('INSERT INTO conversations(id,type,members,settings,created_at) VALUES (?,?,?,?,1)',
      id,type,JSON.stringify([a.id]),JSON.stringify(settings));
    addRoom(side,'direct',{branchOf:a.room});
    let at=Date.now();
    const say=(room,text,meta={},sender=a.id,turn=null,variant=0)=>{
      const id='remove_'+(++at);
      db.run('INSERT INTO messages(id,conversation_id,turn_id,variant,sender,content,meta,created_at) VALUES (?,?,?,?,?,?,?,?)',
        id,room,turn,variant,sender,text,typeof meta==='string'?meta:JSON.stringify(meta),at);
      return id;
    };
    const memory=(name,content,origin=null,scope=null)=>db.run('INSERT INTO memories(id,character_id,content,source_message_id,scope,created_at) VALUES (?,?,?,?,?,1)',
      name,a.id,content,origin,scope);
    const cases=[];
    const ok=(condition,name)=>{
      if(!condition)throw Error(name);
      cases.push(name);
    };
    const api=async(room,action,body,raw=false)=>{
      const url='/api/conversations/'+encodeURIComponent(room)+'/'+action;
      const r=await fetch(url,action.startsWith('removal')?{cache:'no-store'}:
        {method:'POST',headers:{'Content-Type':'application/json'},body:raw?body:JSON.stringify(body)});
      const data=await r.json();
      return {status:r.status,data};
    };
    const prepare=async(room=a.room,drop=false)=>{
      const {status,data}=await api(room,'removal'+(drop?'?drop=1&counts=1':''));
      if(status!==200||!data.check||data.id!==room)throw Error('prepare '+status);
      return data;
    };
    const wipe=(check,room=a.room,forget=false)=>api(room,'wipe',{check,forget});
    const read=id=>db.get('SELECT content FROM messages WHERE id=?',id)?.content;
    const first=say(a.room,'應當保留');
    const other=say(b.room,'另一段',{},b.id);
    const child=say(side,'頻道訊息');
    memory('remember_first','保留這個記憶',first);
    for(const broken of [undefined,'{','[]','{}','0','null','{"forget":1}','{"forget":"false"}']) {
      const r=await api(a.room,'wipe',broken,true);
      if (r.status!==400||read(first)!=='應當保留')throw Error('invalid input '+broken+' '+r.status);
    }
    ok((await api(side,'channel/delete','{',true)).status===400&&read(child)==='頻道訊息','空白、損毀或錯誤型別不能清空對話或頻道');
    let {check}=await prepare();
    ok((await wipe(check,b.room)).status===409&&read(other)==='另一段','確認不可交換對話');
    const arrival=say(a.room,'新收到的訊息');
    ok((await wipe(check)).status===409&&read(arrival)==='新收到的訊息','有新訊息時舊確認失效');
    check=(await prepare()).check;
    db.run('UPDATE messages SET content=? WHERE id=?','已編輯',first);
    ok((await wipe(check)).status===409&&read(first)==='已編輯','時間相同的編輯也必須重看');
    check=(await prepare()).check;
    db.run('UPDATE conversations SET title=? WHERE id=?','已改名',a.room);
    ok((await wipe(check)).status===409&&read(first)==='已編輯','改名後不沿用舊確認');
    check=(await prepare()).check;
    const original=Date.now;
    try {
      const future=original()+121000;
      Date.now=()=>future;
      ok((await wipe(check)).status===409&&read(first)==='已編輯','兩分鐘後過期');
    } finally {Date.now=original;}
    const sideCheck=await prepare(side,true);
    ok(sideCheck.messages===1&&sideCheck.actor===a.id&&sideCheck.branch,'頻道確認使用當下訊息數及角色');
    ok((await wipe(sideCheck.check,side)).status===409&&read(child)==='頻道訊息','刪除頻道與清空對話不能混用');
    check=(await prepare()).check;
    const insert=say(a.room,'確認後又有對話');
    ok((await wipe(check)).status===409&&read(insert)==='確認後又有對話','較晚發出的操作保留新資料');
    check=(await prepare()).check;
    const extra=say(b.room,'另一條對話更新',{},b.id);
    db.run('UPDATE messages SET content=? WHERE id=?','別處修正',extra);
    db.run('INSERT INTO turns(id,conversation_id,created_at) VALUES(?,?,?)','other_turn',b.room,++at);
    const reply=say(b.room,'別處的回覆',{},b.id,'other_turn');
    const result=await Promise.all([wipe(check),wipe(check)]);
    ok(result.some(r=>r.status===200)&&read(extra)==='別處修正'&&read(reply)==='別處的回覆',
      '其他對話正常新增及編輯訊息、建立回合都不打斷確認');
    ok(result.map(r=>r.status).sort().join(',')==='200,409'&&!read(first)&&!read(insert)&&read(other)==='另一段'&&read(child)==='頻道訊息',
      '同時送出只執行一次且不影響其他分支');
    ok(!db.get("SELECT retracted_at FROM memories WHERE id='remember_first'").retracted_at,'選擇保留記憶');
    const after=say(a.room,'清空後的新訊息');
    ok((await wipe(check)).status===409&&read(after)==='清空後的新訊息','遲到的重試不能清除新訊息');
    check=(await prepare()).check;
    db.run("UPDATE messages SET content='批次修改' WHERE conversation_id=?",a.room);
    ok((await wipe(check)).status===409&&read(after)==='批次修改','無法定位單一記錄的修改需重看');
    db.run('UPDATE messages SET content=? WHERE id=?','清空後的新訊息',after);
    check=(await prepare()).check;
    db.run('INSERT INTO turns(id,conversation_id,created_at) VALUES(?,?,?)','new_turn',a.room,++at);
    ok((await wipe(check)).status===409&&read(after),'同一對話剛建立回合不可清空');
    const orphan=say(a.room,'舊存檔的回合',{},a.id,'orphan_turn');
    check=(await prepare()).check;
    db.run('INSERT INTO turns(id,conversation_id,created_at) VALUES(?,?,?)','orphan_turn',b.room,++at);
    ok((await wipe(check)).status===409&&read(orphan),'其他對話匯入的回合若與本段訊息關聯也要重看');
    check=(await prepare()).check;
    try {
      db.tx(()=>{say(b.room,'別處交易回滾',{},b.id);throw Error('rollback');});
    } catch(err) {if(err.message!=='rollback')throw err;}
    ok((await wipe(check)).status===409&&read(after),'交易回滾後重新確認');
    check=(await prepare()).check;
    memory('recent','後來新增的重要記憶',after);
    ok((await wipe(check,a.room,true)).status===409&&read(after),'選擇一併移除記憶時另查記憶修改');
    const staleBranch=(await prepare(side,true)).check;
    db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify({edited:true}),child);
    ok((await api(side,'channel/delete',{check:staleBranch,forget:false})).status===409&&read(child),
      '頻道確認後編輯訊息不可刪除');
    const branch=(await prepare(side,true)).check;
    const independent=say(b.room,'頻道以外的新訊息',{},b.id);
    ok((await api(side,'channel/delete',{check:branch,forget:false})).status===200&&
      !db.get('SELECT id FROM conversations WHERE id=?',side)&&read(after)==='清空後的新訊息'&&read(independent),'刪除所選分支保留主線');
    check=(await prepare()).check;
    localStorage.setItem('yowen_session',JSON.stringify({id:'other_test_profile'}));
    const changed=await wipe(check);
    ok(!changed.data.ok&&changed.status>=400&&read(after)==='清空後的新訊息','換帳號後不可操作舊對話');
    return cases;
  });
  assert.deepEqual(errors,[]);
  for(const name of cases)console.log('✓ '+name);
} finally {
  await context.close();await browser.close();srv.close();
}
