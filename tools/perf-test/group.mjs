// PERF_ONLY=group node tools/perf-test/perf.mjs
// Exercise real group routes and the provider parser in a disposable DB.
import assert from 'node:assert/strict';
export async function verifyGroup({p,ch,api,page,errs}) {
  const root='/api/conversations/perf_group';
  const names=['樺','栩','杏','澄','朔','穗'];
  const seed=await p.evaluate(({names,source})=>{
    const {db,data}=window.YWVecMemApp;
    const ids=names.map((_,i)=>'perf_actor_'+i);
    const now=Date.now()-5000;
    db.tx(()=>{
      for(const [i,name] of names.entries()){
        db.run("INSERT INTO characters(id,name,data,created_at,updated_at) SELECT ?,?,json_set(data,'$.persona',?),?,? FROM characters WHERE id=?",
          ids[i],name,'角色專屬標記_'+i,now,now,source);
      }
      const settings={speakMode:'mention',muted:[ids[5]],sharedMemory:true,
        groupMemory:[{text:'共同的綠色書籤'},{id:'summary',kind:'shared',text:'窗邊的風鈴',src:'ai',pending:true,at:now},{text:'私人的藍色書籤',private:true}]};
      db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,created_at) VALUES('perf_group','group','風向研究會',?,?,?,?)",
        JSON.stringify(ids),JSON.stringify(settings),now,now);
    });
    return {ids,max:data.tuning.group.maxResponders,lines:data.tuning.group.maxLines};
  },{names,source:ch.id});
  const {ids}=seed;
  const settings=async patch=>{
    const r=await api(p,root,{method:'PUT',body:{settings:patch}});
    assert.equal(r.status,200);
    return r.body.settings;
  };
  const send=async(text,op,extra={})=>{
    const r=await api(p,root+'/messages',{body:{text:'測試海風 '+text,operationId:'group_tests_'+op,...extra}});
    assert.equal(r.status,200);return r.body;
  };
  const stream=async n=>p.waitForFunction(n=>__chunks.length>=n,n,{timeout:14000});
  const count=()=>p.evaluate(()=>__chunks.length);
  const emit=(i,chunk,finish=true)=>p.evaluate(({i,chunk,finish})=>{
    const step=__chunks[i];step.data(chunk);
    if(finish)step.end();
  },{i,chunk,finish});
  const all=async()=> (await api(p,root+'/messages?limit=100')).body;
  const generated=async()=> (await all()).filter(m=>ids.includes(m.sender));
  const waitAnswer=async content=>p.waitForFunction(content=>!!YWVecMemApp.db.get(
    "SELECT 1 AS ok FROM messages WHERE conversation_id='perf_group' AND content=? AND deleted_at IS NULL",content),content,{timeout:20000});
  const first=await send('@樺 單獨回答','one');
  await stream(1);
  const prompt=await p.evaluate(()=>JSON.stringify(__chunks[0].messages));
  await emit(0,'【穗】已禁言\n【栩】沒有點名\n【樺】相同回答\n【樺】相同回答\n【樺】第一輪結束');
  await waitAnswer('第一輪結束');
  const result=await generated();
  const metrics={...seed,ids:undefined,count:result.length,muted:result.filter(m=>m.sender===ids[5]).length,
    outside:result.filter(m=>m.sender!==ids[0]).length,duplicate:result.filter(m=>m.content==='相同回答').length-1,
    exposed:names.filter((_,i)=>i>0&&prompt.includes('角色專屬標記_'+i)).length,
    shared:prompt.includes('共同的綠色書籤'),private:prompt.includes('私人的藍色書籤')};
  console.log(JSON.stringify(metrics));
  if(process.env.GROUP_BASELINE)return;
  assert.deepEqual(result.map(m=>[m.sender,m.content]),[[ids[0],'相同回答'],[ids[0],'第一輪結束']]);
  assert.ok(metrics.shared&&!metrics.private&&!metrics.exposed);
  assert.doesNotMatch(prompt,/窗邊的風鈴/);
  assert.equal((await send('@樺 單獨回答','one')).id,first.id);
  assert.equal(await count(),1);
  const idle=async()=>p.waitForFunction(async()=>{
    const r=await fetch('/api/generation?conversationId=perf_group');
    return (await r.json()).active===0;
  },null,{timeout:12000});
  const requestText=i=>p.evaluate(i=>JSON.stringify(__chunks[i].messages),i);
  const assigned=async(i,n)=>{
    const raw=await requestText(i);
    for(let k=0;k<names.length;k++)
      assert.equal(raw.includes('角色專屬標記_'+k),n===k,'request '+i+', member '+k);
  };
  await p.evaluate(()=>sessionStorage.setItem('warmth.group.open','perf_group'));
  const room=await page(p,'Group.html');
  await room.waitForSelector('#gdraft');
  await room.click('.g-title[data-g=info]');
  await room.click('[data-g=mem]');
  await room.click('#gsheet [data-sx="accept-memory"][data-id=summary]');
  await room.waitForFunction(()=>GR.S.conv.settings.groupMemory.some(m=>m.id==='summary'&&m.confirmed&&!m.pending));
  await room.click('#gsheet .g-shead button[data-sx=close]');
  await room.click('[data-g=i-ai]');
  await room.click('[data-sx=order][data-v=parallel]');
  await room.click('[data-sx=limit][data-v="2"]');
  await room.click('#gsheet [data-sx=ok]');
  await room.waitForFunction(()=>GR.S.conv.settings.speakerOrder==='parallel');
  await room.click('[data-g=i-back]');
  await room.waitForSelector('#gdraft');
  const q=await send('@所有人 依照圖例','five',{quoteId:result[0].id});
  await stream(3);
  assert.equal(await count(),3);
  assert.match(await requestText(1),/窗邊的風鈴/);
  assert.match(await requestText(1),/引用 樺「相同回答」/);
  await room.waitForSelector('.g-stop:visible');
  await room.locator('#gdraft').fill('我的草稿，保留輸入位置');
  await room.evaluate(()=>{window.__firstRow=document.querySelector('.g-msg');});
  await assigned(1,0);await assigned(2,1);
  await emit(2,'【樺】冒名不通過\n【栩】第二位先完成');
  await stream(4);await assigned(3,2);
  await waitAnswer('第二位先完成');
  assert.ok(!(await generated()).some(m=>m.content==='冒名不通過'));
  await emit(1,'【樺】第一位隨後回來');
  await stream(5);await assigned(4,3);
  await emit(3,'【杏】第三位完成');
  await stream(6);await assigned(5,4);
  await emit(5,'【朔】第五位完成');
  await emit(4,'【澄】第四位完成');
  await idle();
  assert.deepEqual((await generated()).slice(-5).map(m=>m.sender).sort(),ids.slice(0,5));
  await room.waitForFunction(()=>!GR.S.generating&&GR.S.msgs.some(m=>m.content==='第四位完成'));
  assert.equal(await room.inputValue('#gdraft'),'我的草稿，保留輸入位置');
  assert.ok(await room.evaluate(()=>__firstRow===document.querySelector('.g-msg')&&document.activeElement.id==='gdraft'));
  assert.equal((await send('@所有人 依照圖例','five',{quoteId:result[0].id})).id,q.id);
  assert.equal(await count(),6);
  console.log('✓ 五人限兩路並行，各自的角色設定、引用、逐人顯示、草稿及既有對話節點');
  await settings({speakerOrder:'chain'});
  await send('@杏 @樺 依序回應','chain');
  await stream(7);await assigned(6,2);
  assert.equal(await count(),7);
  await emit(6,'【杏】請接下一個線索黃鈴');
  await stream(8);await assigned(7,0);
  assert.match(await requestText(7),/【杏】請接下一個線索黃鈴/);
  await emit(7,'【樺】我找到黃鈴了');
  await idle();
  console.log('✓ 依點名順序接話，第二位讀到第一位的新回覆');
  await settings({speakerOrder:'parallel'});
  await send('@所有人 先停止','cancel');
  await stream(10);
  await emit(8,'【樺】停止前保留',false);
  await room.click('.g-stop');
  await idle();
  assert.equal(await count(),10);
  assert.deepEqual(await p.evaluate(()=>__chunks.slice(8).map(r=>!!r.aborted)),[true,true]);
  assert.equal((await generated()).filter(m=>m.content==='停止前保留').length,1);
  assert.equal((await generated()).at(-1).meta.partial,true);
  console.log('✓ 同時停止兩個串流與尚未開始的三人，保留已收到的片段');
  await send('@樺 @栩 模擬部分中斷','partial');
  await stream(12);
  await emit(10,'【樺】已完成不再送');
  await emit(11,'【栩】已經收到半行',false);
  await p.evaluate(()=>__chunks[11].cut());
  await idle();
  const partial=(await all()).at(-1);
  assert.equal(partial.kind,'system');
  assert.deepEqual(partial.meta.groupRetry.ids,[ids[1]]);
  const retry=()=>api(p,'/api/turns/'+partial.turnId+'/retry-group',{body:{messageId:partial.id}});
  assert.equal((await retry()).status,200);
  await stream(13);await assigned(12,1);
  assert.equal((await retry()).status,409);
  await emit(12,'【栩】重試後完成');
  await idle();
  const recovered=await all();
  assert.equal(recovered.filter(m=>m.content==='已完成不再送').length,1);
  assert.ok(recovered.some(m=>m.content==='重試後完成'));
  assert.ok(!recovered.some(m=>m.id===partial.id));
  assert.equal((await retry()).status,404);
  assert.equal(await count(),13);
  console.log('✓ 單一路斷線只重試失敗的角色，連按或舊卡無效');
  await send('@樺 切換成員權限','mute');
  await stream(14);
  await settings({muted:[ids[5],ids[0]]});
  await emit(13,'【樺】禁言後到達的發言');
  await idle();
  assert.ok(!(await all()).some(m=>m.content==='禁言後到達的發言'));
  await settings({muted:[ids[5]]});
  const late=await send('@樺 收回這一句','late');
  await stream(15);
  await api(p,'/api/messages/'+late.id,{method:'DELETE'});
  await emit(14,'【樺】撤回後不要寫入');
  await idle();
  assert.ok(!(await all()).some(m=>m.content==='撤回後不要寫入'));
  console.log('✓ 生成期間修改權限與刪除原訊息，過時結果無法寫回');
  await send('@樺 這次停用群組記憶','disabled');
  await stream(16);
  await settings({sharedMemory:false});
  await emit(15,'【樺】記憶已停用的舊回覆');
  await idle();
  assert.ok(!(await all()).some(m=>m.content==='記憶已停用的舊回覆'));
  console.log('✓ 群組記憶停用後舊請求無法寫回');
  assert.deepEqual(errs,[]);
}
