// PERF_ONLY=group node tools/perf-test/perf.mjs
// Exercise real group routes and the provider parser in a disposable DB.
import assert from 'node:assert/strict';
export async function verifyGroup({p,ch,api,page,errs}) {
  const root='/api/conversations/perf_group';
  const names=['樺','栩','杏','澄','朔','穗'];
  const seed=await p.evaluate(({names,source})=>{
    const {db,data,llm,now:time}=window.YWVecMemApp;
    const day=time(),pad=n=>String(n).padStart(2,'0');
    const date=[day.getFullYear(),pad(day.getMonth()+1),pad(day.getDate())].join('-');
    const ids=names.map((_,i)=>'perf_actor_'+i);
    const now=Date.now()-5000;
    db.tx(()=>{
      for(const [i,name] of names.entries()){
        db.run("INSERT INTO characters(id,name,data,created_at,updated_at) SELECT ?,?,json_set(data,'$.persona',?,'$.speech.callUser',?,'$.speech.notes',?,'$.growth.enabled',json('false'),'$.timezone',null),?,? FROM characters WHERE id=?",
          ids[i],name,'角色專屬標記_'+i,'只叫同學_'+i,'個別說話習慣_'+i,now,now,source);
      }
      db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",date,ids[1],
        JSON.stringify([{time:'00:00',activity:'整理相片',place:'底片店',inner:'不能讀出內心話'}]));
      const settings={speakMode:'mention',muted:[ids[5]],sharedMemory:true,
        groupMemory:[{text:'共同的綠色書籤'},{id:'summary',kind:'shared',text:'窗邊的風鈴',src:'ai',pending:true,at:now},{text:'私人的藍色書籤',private:true}]};
      db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,created_at) VALUES('perf_group','group','風向研究會',?,?,?,?)",
        JSON.stringify(ids),JSON.stringify(settings),now,now);
    });
    const get=llm.get.bind(llm);
    window.__groupCalls=[];
    llm.get=(...args)=>{
      const provider=get(...args);
      return new Proxy(provider,{get(target,key){
        if(key!=='stream')return Reflect.get(target,key,target);
        return (opts,...rest)=>{
          const kind=opts.mock?.kind;
          if(kind==='group'||kind==='schedule')__groupCalls.push([kind,!!opts.fast]);
          return target.stream(opts,...rest);
        };
      }});
    };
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
  const firstModel=await p.evaluate(()=>({calls:__groupCalls,days:YWVecMemApp.db.get("SELECT count(*) AS n FROM daily WHERE kind='schedule' AND ref='perf_actor_0'").n}));
  console.log(JSON.stringify({firstModel}));
  assert.deepEqual(firstModel,{calls:[['group',true]],days:0},'日程缺失直接開始群聊，不呼叫行程模型或寫入新資料');
  assert.match(prompt,/個別說話習慣_0/);
  assert.match(prompt,/只叫同學_0/);
  assert.doesNotMatch(prompt,/窗邊的風鈴|整理相片|不能讀出內心話/);
  assert.equal((await send('@樺 單獨回答','one')).id,first.id);
  assert.equal(await count(),1);
  const idle=async()=>{
    const until=Date.now()+12000;
    while((await api(p,'/api/generation?conversationId=perf_group')).body.active){
      assert(Date.now()<until,'群組回覆在時限內結束');
      await p.waitForTimeout(40);
    }
  };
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
  // The sheet is inserted before its entrance transition starts. Wait for
  // the real, fully open dialog before aiming a pointer at the accept button.
  await room.waitForFunction(()=>{
    const card=document.querySelector('#gsheet.in .g-scard');
    return card&&getComputedStyle(card).transform==='none';
  });
  await room.click('#gsheet.in [data-sx="accept-memory"][data-id=summary]');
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
  assert.match(await requestText(2),/整理相片（底片店）/);
  assert.doesNotMatch(await requestText(2),/不能讀出內心話|只叫同學_0|個別說話習慣_0/);
  assert.doesNotMatch(await requestText(1),/底片店|只叫同學_1|個別說話習慣_1/);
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
  assert.deepEqual(await p.evaluate(()=>__groupCalls),Array.from({length:6},()=>['group',true]));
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
  const n0=await count();
  await send('@樺 調整角色關係','relationship');
  await stream(n0+1);
  await p.evaluate(id=>YWVecMemApp.db.run("UPDATE characters SET data=json_set(data,'$.relation','新關係','$.speech.callUser','新稱呼') WHERE id=?",id),ids[0]);
  await emit(n0,'【樺】不應沿用舊稱呼');
  await idle();
  assert.ok(!(await all()).some(m=>m.content==='不應沿用舊稱呼'));
  await send('@樺 麻煩再回覆','updated');
  await stream(n0+2);
  const fresh=await requestText(n0+1);
  assert.ok(fresh.includes('新稱呼')&&fresh.includes('新關係')&&!fresh.includes('只叫同學_0'));
  await emit(n0+1,'【樺】我看到更新了');
  await idle();
  assert.ok((await all()).some(m=>m.content==='我看到更新了'));
  console.log('✓ 角色關係或稱呼更改後丟棄舊草稿，下一句帶入新的設定');
  const adjust=async(index,op,edit,drop=true)=>{
    await send('@樺 更新檢查',op);
    await stream(index+1);
    await p.evaluate(edit,ids);
    const response='回應_'+op;
    await emit(index,'【樺】'+response);
    await idle();
    assert.equal((await all()).some(m=>m.content===response),!drop,op);
  };
  await adjust(n0+2,'graph',([a,b])=>YWVecMemApp.db.run("INSERT OR REPLACE INTO relations(a,b,description) VALUES(?,?,'合唱團的學妹')",a,b));
  await adjust(n0+3,'correction',([a])=>YWVecMemApp.db.run(`INSERT INTO rules
    (id,character_id,content,created_at,source,ooc_room,ooc_message,ooc_tip)
    SELECT 'ooc_change',sender,'語氣不對',?,'ooc',conversation_id,id,'避免提到旅行' FROM messages
    WHERE conversation_id='perf_group' AND sender=? AND content='我看到更新了' AND deleted_at IS NULL LIMIT 1`,Date.now(),a));
  assert.match(await requestText(n0+3),/合唱團的學妹/);
  await adjust(n0+4,'unrelated',([,b,c])=>YWVecMemApp.db.run("INSERT OR REPLACE INTO relations(a,b,description) VALUES(?,?,'社團朋友')",b,c),false);
  assert.match(await requestText(n0+4),/避免提到旅行/);
  assert.doesNotMatch(await requestText(n0+4),/社團朋友/);
  await adjust(n0+5,'world',()=>YWVecMemApp.db.run("UPDATE conversations SET settings=json_set(settings,'$.world','新的世界設定') WHERE id='perf_group'"));
  await adjust(n0+6,'old_feedback',([a])=>YWVecMemApp.db.run(
    "INSERT INTO rules(id,character_id,content,created_at,source) VALUES('old_feedback',?,'舊版私下原句',?,'ooc')",a,Date.now()),false);
  await adjust(n0+7,'retired_source',()=>YWVecMemApp.db.run(
    "UPDATE messages SET deleted_at=? WHERE id=(SELECT ooc_message FROM rules WHERE id='ooc_change')",Date.now()));
  assert.doesNotMatch(await requestText(n0+7),/舊版私下原句/);
  assert.match(await requestText(n0+7),/避免提到旅行/);
  await adjust(n0+8,'unrelated_cleanup',()=>YWVecMemApp.db.run("DELETE FROM rules WHERE id='old_feedback'"),false);
  assert.doesNotMatch(await requestText(n0+8),/舊版私下原句|避免提到旅行/);
  console.log('✓ 群員關係、本群回饋、回饋來源刪除與世界改動會淘汰舊答案，無關關係與舊回饋不會中斷發言');
  await verifyActivity({p,api,room,stream,emit,idle,all,requestText,count});
  assert.deepEqual(errs,[]);
}

// 群活動（K2）：發起時可以寫開始時間、改時間只在群裡通知一次（同一版的 operationId 後端只記一次）、有開始時間的排進行事曆。
// 成員要不要來是 TA 們真的回覆的群聊訊息（這裡用串流替身回一句）。手機 390×844、平板 820×1180 截圖；按鈕、輸入框至少 44px，沒有他／她。
async function verifyActivity({p,api,room,stream,emit,idle,all,requestText,count}) {
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const dir=process.env.CHAT_SHOTS, snap=async n=>{ if(dir){ await wait(350); await p.screenshot({path:dir.replace(/\/$/,'')+'/group-'+n+'.png'}); } };
  const p2=n=>String(n).padStart(2,'0');
  const local=t=>{ const d=new Date(t); return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())+'T'+p2(d.getHours())+':'+p2(d.getMinutes()); };
  const day=t=>{ const d=new Date(t); return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()); };
  const fit=()=>room.evaluate(()=>{
    const b=document.querySelector('#gsheet'), d=document.documentElement;
    const small=[...b.querySelectorAll('button, input, textarea')].filter(x=>x.offsetParent && x.offsetHeight<44 && !x.closest('.g-shead'))
      .map(x=>(x.textContent||x.getAttribute('data-in')||'').trim().slice(0,16)+' '+x.offsetHeight);
    return {small,page:d.scrollWidth>d.clientWidth+1,he:/[他她]/.test(b.innerText.replace(/其他/g,''))};
  });
  const ok=async label=>{ const m=await fit(); assert.deepEqual(m.small,[],label+'：按鈕、輸入框至少 44px'); assert.ok(!m.page,label+'：沒有橫向捲動'); assert.ok(!m.he,label+'：沒有他／她'); };
  const acts=()=>room.evaluate(()=>GR.S.conv.settings.activities||[]), vp0=p.viewportSize();
  await p.setViewportSize({width:390,height:844}); await wait(500);
  await room.click('.g-title[data-g=info]');
  await room.click('.g-iquick [data-g=i-acts]');
  await room.click('#gsheet [data-sx=new]');
  await room.waitForSelector('#gsheet [data-in=ac-at]');
  const at=new Date(); at.setDate(at.getDate()+2); at.setHours(20,0,0,0);
  await room.click('#gsheet [data-sx=kind][data-v=桌遊之夜]');
  await room.fill('#gsheet [data-in=ac-at]',local(at.getTime()));
  await room.fill('#gsheet [data-in=ac-d]','帶一盒新的');
  await ok('發起群活動');
  await snap('activity-new');
  const n0=await count();
  await room.click('#gsheet [data-sx=go]');
  await room.waitForFunction(()=>(GR.S.conv.settings.activities||[]).some(a=>a.title==='桌遊之夜'));
  const [a1]=(await acts()).filter(a=>a.title==='桌遊之夜');
  assert.ok(a1.startsAt===at.getTime() && a1.ver===1 && a1.told===1,'存了開始時間：'+JSON.stringify(a1));
  await stream(n0+1);
  assert.match(await requestText(n0),/桌遊之夜」，時間是 /,'發起的群事件帶開始時間');
  await emit(n0,'【樺】好，我那天晚上可以');
  await idle();
  // 行事曆
  const cal=await api(p,'/api/life/calendar?from='+day(at)+'&to='+day(at)+'&src=event');
  const it=(cal.body.items||[]).find(x=>x.id==='event:group:perf_group:'+a1.id);
  assert.ok(it && it.at===at.getTime() && /群聊「風向研究會」/.test(it.note||''),'群活動排進行事曆：'+JSON.stringify(cal.body.items));
  // 改時間：晚一小時 → 第 2 版、群裡一則改期通知
  await room.click('.g-iquick [data-g=i-acts]');
  await room.waitForSelector('#gsheet [data-sx=time][data-id="'+a1.id+'"]');
  assert.match(await room.evaluate(()=>document.querySelector('#gsheet').innerText),/20:00 開始/);
  await ok('群活動列表');
  await snap('activity-list');
  await room.click('#gsheet [data-sx=time][data-id="'+a1.id+'"]');
  await room.waitForSelector('#gsheet [data-sx=ok]');
  assert.equal(await room.inputValue('#gsheet [data-in=ac-at]'),local(at.getTime()));
  await room.fill('#gsheet [data-in=ac-at]',local(at.getTime()+3600e3));
  await ok('群活動改時間');
  await snap('activity-time');
  const n1=await count();
  await room.click('#gsheet [data-sx=ok]');
  await room.waitForFunction(id=>(GR.S.conv.settings.activities||[]).some(a=>a.id===id&&a.ver===2&&a.told===2),a1.id);
  await stream(n1+1);
  assert.match(await requestText(n1),/改成 .*21:00（原本是 .*20:00）/,'改期通知帶新舊時間');
  await emit(n1,'【栩】九點也可以');
  await idle();
  const notes=()=>all().then(ms=>ms.filter(m=>m.kind==='system' && /你把「桌遊之夜」改到/.test(m.content)).length);
  assert.equal(await notes(),1,'群裡一則改期通知');
  // 同一版重送（例如網路斷了再按一次）：後端只記一次，不再叫模型
  const op='act-'+a1.id+'-v2';
  const again=await api(p,'/api/conversations/perf_group/event',{body:{note:'重送',system:'你把「桌遊之夜」改到 重送',operationId:op}});
  assert.ok(again.status===200 && again.body.duplicate,'同一版重送：'+JSON.stringify(again.body));
  assert.equal(await notes(),1,'重送不會多一則');
  assert.equal(await count(),n1+1,'重送不叫模型');
  // 平板
  await p.setViewportSize({width:820,height:1180}); await wait(700);
  if (!(await room.isVisible('#gsheet [data-sx=time]'))) await room.click('.g-iquick [data-g=i-acts]');   // 改完時間後列表會自己重開
  await room.evaluate(()=>document.querySelectorAll('.g-toast,.toast').forEach(t=>t.remove())).catch(()=>{});
  await room.waitForSelector('#gsheet [data-sx=time]');
  assert.match(await room.evaluate(()=>document.querySelector('#gsheet').innerText),/21:00 開始 · 改過時間/);
  await ok('平板群活動列表');
  await snap('activity-list-tablet');
  await room.click('#gsheet [data-sx=new]');
  await room.waitForSelector('#gsheet [data-in=ac-at]');
  await ok('平板發起群活動');
  await snap('activity-new-tablet');
  await room.click('#gsheet .g-shead button[data-sx=close]');
  if (vp0) await p.setViewportSize(vp0); await wait(400);
  console.log('✓ 群活動：開始時間存進設定、排進行事曆；改時間第 2 版只在群裡通知一次，重送不多一則；手機和平板 44px');
}
