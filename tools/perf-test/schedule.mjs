// PERF_ONLY=schedule node tools/perf-test/perf.mjs
// Real SQLite and app API. Only the model is controlled by the fixture.
import assert from 'node:assert/strict';
export async function verifySchedule({p,api,page,errs}) {
  const before=process.env.SCHEDULE_BASELINE==='1';
  const n=Number(process.env.SCHEDULE_ROLES)||500;
  const base='/api/characters/', actor='sched_0', path=base+actor+'/schedule';
  const {date}=await p.evaluate(n=>{
    const {db,llm,now}=YWVecMemApp;
    const day=now(),pad=v=>String(v).padStart(2,'0');
    const date=day.getFullYear()+'-'+pad(day.getMonth()+1)+'-'+pad(day.getDate());
    const slots=(name)=>['07:00','12:00','18:00','22:00'].map((time,i)=>({
      time,activity:name+' · '+['早餐','圖書館','晚餐','看書'][i],mood:'平靜',
      busy:i===1,inner:'不傳入公開畫面_'+name+'_'+i
    }));
    const put=(id,name,at=date)=>db.run(
      "insert or replace into daily(date,kind,ref,data) values(?,'schedule',?,?)",at,id,JSON.stringify(slots(name)));
    db.tx(()=>{
      for(let i=0;i<n;i++) {
        const name=i===0?'秋原':i===1?'清禾':'行程角色'+i;
        const data={age:24,persona:'角色專屬片段'+i+'文字'.repeat(250),occupation:'設計師',growth:{enabled:i===3}};
        db.run("insert into characters(id,name,kind,data,pinned,created_at,updated_at) values(?,?,?,?,?,?,?)",
          'sched_'+i,name,i===4?'official':'custom',JSON.stringify(data),Number(i<2),i+1,i+1);
        if(i!==2) put('sched_'+i,name);
      }
    });
    const get=llm.get.bind(llm);
    window.schedTest={calls:[],slots,put,day:date,read(id='sched_0',at=date) {
      return db.get("select data from daily where ref=? and date=? and kind='schedule'",id,at)?.data ?? null;
    }};
    llm.get=arg=>String(arg?.characterId).startsWith('sched_')?{
      name:'schedule-test',stream(opts) {
        if(opts.mock?.kind!=='schedule') throw Error('unexpected model task');
        const gate=Promise.withResolvers();
        const call={gate,opts,id:arg.characterId};
        schedTest.calls.push(call);
        const signal=opts.signal;
        if(signal?.aborted)gate.reject(signal.reason);
        else signal?.addEventListener('abort',()=>gate.reject(signal.reason),{once:true});
        if(arg.characterId==='sched_2')gate.resolve(JSON.stringify(slots('行程角色2')));
        return gate.promise;
      }
    }:get(arg);
    sessionStorage.setItem('warmth.schedule.char','sched_0');
    return {date};
  },n);
  const report={n};
  const first=await api(p,path);
  assert.equal(first.status,200);
  assert.equal(first.body.date,date);
  assert.equal(first.body.locked,null);
  assert.match(first.body.today[0].activity,/秋原/);
  const home=await api(p,base+actor+'/home');
  report.privateFieldInHome=JSON.stringify(home.body).includes('不傳入公開畫面');
  const conv=await api(p,base+'sched_2/home'+(before?'':'?view=conversation'));
  assert.ok(conv.body.conversationId);
  report.modelCallsForConversation=await p.evaluate(()=>schedTest.calls.length);
  await p.evaluate(()=>{schedTest.calls.length=0});
  const read=()=>p.evaluate(()=>schedTest.read());
  const old=await read();
  const reply=async(i,name)=>p.evaluate(({i,name})=>{
    const c=schedTest.calls[i];
    c.gate.resolve(name?JSON.stringify(schedTest.slots(name)):'invalid');
  },{i,name});
  const waitModel=i=>p.waitForFunction(i=>schedTest.calls.length>i,i,{timeout:10000});
  const regenerate=(day='today',extra={})=>api(p,path+'/regen',{body:{day,...extra}});
  const fail=regenerate();
  await waitModel(0);
  report.oldPresentDuringGeneration=(await read())===old;
  await reply(0,null);
  const bad=await fail;
  report.invalidStatus=bad.status;
  report.oldPreservedAfterInvalid=(await read())===old;
  if(before) await p.evaluate(()=>schedTest.put('sched_0','秋原'));
  const selector=before?'/api/characters':'/api/characters?view=schedule';
  Object.assign(report,await p.evaluate(async url=>{
    const samples=[];
    let bytes,leaked;
    for(let i=-2;i<15;i++){
      const t=performance.now();
      const r=await fetch(url);
      const data=await r.text();
      if (!r.ok || !Array.isArray(JSON.parse(data))) throw Error('character list');
      if(i>=0)samples.push(+(performance.now()-t).toFixed(2));
      bytes=new TextEncoder().encode(data).length;
      leaked=data.includes('角色專屬片段');
    }
    const sorted=[...samples].sort((a,b)=>a-b);
    return {bytes,leaked,samples,p50:sorted[7],p95:sorted[14]};
  },selector));
  const imageId='sched_'+(n-2);
  const size=before ? 0 : await p.evaluate(id=>{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=120;
      const g=canvas.getContext('2d');
      for(let i=0;i<180;i++){
        g.fillStyle='hsl('+i*2+' 50% 65%)';
        g.fillRect(i%103,(i*13)%111,11,10);
      }
      // Some WebKit PNG encoders compress the rectangles below the 4 KiB
      // threshold. Add a reproducible swatch while preserving that check.
      let data=canvas.toDataURL();
      if(data.length<=4096){
        const tile=g.createImageData(48,48);
        let value=19;
        for(let i=0;i<tile.data.length;i+=4){
          value=(Math.imul(value,1664525)+1013904223)>>>0;
          tile.data[i]=value>>>8&255;
          tile.data[i+1]=value>>>16&255;
          tile.data[i+2]=value>>>24;
          tile.data[i+3]=255;
        }
        g.putImageData(tile,0,0);
        data=canvas.toDataURL();
      }
      YWVecMemApp.db.run('UPDATE characters SET avatar=? WHERE id=?',data,id);
      return data.length;
  },imageId);
  if(!before) assert.ok(size>4096);
  const f=await page(p,'Schedule.html');
  await f.waitForFunction(()=>document.title.includes('秋原'));
  const switchTo=async id=>f.locator('[data-id="'+id+'"]').first().click({timeout:12000});
  await f.locator('#sd-regen').click({timeout:12000});
  await f.locator('[data-k="regen"]').click({timeout:12000});
  await waitModel(1);
  await switchTo('sched_1');
  await f.waitForFunction(()=>document.title.includes('清禾'));
  await reply(1,'晚回來的秋原');
  await p.waitForFunction(()=>schedTest.read()?.includes('晚回來') || schedTest.calls[1]?.opts.signal?.aborted,undefined,{timeout:12000});
  await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
  Object.assign(report,await f.evaluate(()=>({active:document.querySelector('.sd-char.on')?.dataset.id,
    title:document.title,buttons:document.querySelectorAll('.sd-char').length,
    late:document.querySelector('#sd-line').textContent.includes('晚回來')})));
  console.log(JSON.stringify(report));
  if(before)return report;
  assert.equal(report.privateFieldInHome,false);
  assert.equal(report.modelCallsForConversation,0);
  assert.equal(report.oldPresentDuringGeneration,true);
  assert.equal(report.oldPreservedAfterInvalid,true);
  assert.equal(report.invalidStatus,502);
  assert.equal(report.leaked,false);
  assert.equal(report.active,'sched_1');
  assert.equal(report.late,false);
  assert.match(report.title,/清禾/);
  assert.ok(report.buttons<=40);
  const modelCount=()=>p.evaluate(()=>schedTest.calls.length);
  const check=async(name,run)=>{
    await run();
    report.checks.push(name);
    console.log('✓',name);
  };
  report.checks=[];
  const list=await api(p,selector);
  const expected=['avatar','deferred','id','kind','name','pinned'];
  assert.deepEqual(Object.keys(list.body[0]).sort(),expected);
  const setRoutine=(id,routine,previousRoutine=null)=>api(p,base+id,{method:'PUT',body:{data:{routine},previousRoutine}});
  const routine={wake:'07:15',work:'09:10',lunch:'12:10',off:'18:15',sleep:'23:00'};
  await check('partial views and permissions',async()=>{
    assert.deepEqual(Object.keys(conv.body),['conversationId']);
    const settings=await api(p,base+'sched_2/home?view=settings');
    assert.deepEqual(Object.keys(settings.body).sort(),['conversationId','memoryCount']);
    const calls=await modelCount();
    const locked=await api(p,base+'sched_3/schedule');
    assert.ok(locked.body.locked);
    assert.deepEqual(locked.body.today,[]);
    assert.equal(locked.body.routine,null);
    assert.equal((await api(p,base+'sched_3/schedule/regen',{body:{day:'today'}})).status,403);
    assert.equal((await setRoutine('sched_3',routine)).status,403);
    assert.equal((await setRoutine('sched_4',routine)).status,403);
    assert.equal((await setRoutine(actor,{...routine,wake:'24:10'})).status,400);
    assert.equal((await api(p,base+'missing/schedule')).status,404);
    assert.equal((await regenerate('invalid')).status,400);
    assert.equal((await regenerate('today',{date:'2001-01-01'})).status,409);
    assert.equal((await regenerate('today',{date,revision:'stale'})).status,409);
    assert.equal(await modelCount(),calls);
    assert.ok(await p.evaluate(()=>schedTest.calls[1].opts.signal.aborted));
    assert.equal(await read(),old);
  });
  await check('shared generator and detached reader',async()=>{
    const i=await modelCount();
    await p.evaluate(path=>{
      window.subscribers=[0,1].map(()=>{
        const ctrl=new AbortController();
        const res=fetch(path+'/regen',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"day":"today"}',signal:ctrl.signal})
          .then(r=>r.status,()=>499);
        return {ctrl,res};
      });
    },path);
    await waitModel(i);
    const during=await api(p,path);
    assert.equal(during.body.revisions.today,first.body.revisions.today);
    assert.equal(await modelCount(),i+1);
    assert.equal(await p.evaluate(()=>{subscribers[0].ctrl.abort();return subscribers[0].res}),499);
    assert.ok(!await p.evaluate(i=>schedTest.calls[i].opts.signal.aborted,i));
    await reply(i,'已合併的請求');
    assert.equal(await p.evaluate(()=>subscribers[1].res),200);
    assert.match(await read(),/已合併的請求/);
    const view=(await api(p,path)).body;
    assert.doesNotMatch(JSON.stringify(view),/不傳入公開畫面/);
    assert.notEqual(view.revisions.today,first.body.revisions.today);
    assert.equal((await regenerate('today',{date,revision:first.body.revisions.today})).status,409);
  });
  await check('SQL write failure leaves previous row intact',async()=>{
    const raw=await read();
    await p.evaluate(()=>YWVecMemApp.db.raw.exec(`CREATE TRIGGER fail_write BEFORE UPDATE ON daily
      WHEN new.kind='schedule' AND new.ref='sched_0' BEGIN SELECT RAISE(ABORT,'test full'); END`));
    try {
      const i=await modelCount(), pending=regenerate();
      await waitModel(i); await reply(i,'寫入失敗');
      assert.equal((await pending).status,503);
      assert.equal(await read(),raw);
    } finally { await p.evaluate(()=>YWVecMemApp.db.raw.exec('DROP TRIGGER fail_write')); }
  });
  await check('concurrent update wins, duplicate times rejected',async()=>{
    const i=await modelCount(), pending=regenerate();
    await waitModel(i);
    await p.evaluate(()=>schedTest.put('sched_0','先完成的行程'));
    await reply(i,'過時的行程');
    assert.equal((await pending).status,409);
    assert.match(await read(),/先完成的行程/);
    const raw=await read(), attempt=regenerate();
    await waitModel(i+1);
    await p.evaluate(i=>{
      const rows=schedTest.slots('重複時間');
      rows[1].time=rows[0].time;
      schedTest.calls[i].gate.resolve(JSON.stringify(rows));
    },i+1);
    assert.equal((await attempt).status,502);
    assert.equal(await read(),raw);
  });
  await check('routine update invalidates generation and stale saves',async()=>{
    const raw=await read(),i=await modelCount(),pending=regenerate();
    await waitModel(i);
    assert.equal((await setRoutine(actor,routine)).status,200);
    assert.equal((await setRoutine(actor,{...routine,wake:'08:45'})).status,409);
    await reply(i,'舊設定');
    assert.equal((await pending).status,409);
    assert.equal(await read(),raw);
    assert.deepEqual((await api(p,path)).body.routine,routine);
    assert.equal((await setRoutine(actor,null,routine)).status,200);
    assert.equal((await api(p,path)).body.routine,null);
  });
  await check('tomorrow isolation, rejection and unreadable rows',async()=>{
    const raw=await read(),i=await modelCount(),future=first.body.tomorrowDate;
    const pending=regenerate('tomorrow',{date:future,revision:'none'});
    await waitModel(i);
    await reply(i,'隔日');
    const r=await pending;
    assert.equal(r.status,200);
    assert.match(r.body.tomorrow[0].activity,/隔日/);
    assert.equal(await read(),raw);
    const retry=regenerate('tomorrow');
    await waitModel(i+1);
    await p.evaluate(i=>schedTest.calls[i].gate.reject(Error('network unavailable')),i+1);
    assert.equal((await retry).status,502);
    assert.deepEqual((await api(p,path)).body.tomorrow,r.body.tomorrow);
    const damaged='sched_5';
    await p.evaluate(id=>YWVecMemApp.db.run("update daily set data='broken' where kind='schedule' and ref=?",id),damaged);
    const c=await api(p,base+damaged+'/schedule');
    assert.equal(c.body.unreadable.today,true);
    assert.deepEqual(c.body.today,[]);
    assert.equal(await p.evaluate(id=>schedTest.read(id),damaged),'broken');
    assert.equal(await modelCount(),i+2);
  });
  const title=title=>f.waitForFunction(title=>document.title.includes(title),title,{timeout:12000});
  const field=f.locator('#sd-find');
  await check('keyboard navigation, filtered window and IME input',async()=>{
    const i=await modelCount();
    await f.locator('.sd-char.on').focus();
    await p.keyboard.press('End');
    assert.equal(await f.evaluate(()=>document.activeElement.getAttribute('aria-posinset')),String(n));
    assert.equal(await modelCount(),i);
    assert.ok((await f.locator('.sd-char').count())<40);
    await field.fill('無符合結果');
    await f.locator('.sd-none').waitFor({state:'visible',timeout:12000});
    await field.fill('行程角色'+(n-1));
    await field.press('Enter');
    await title('行程角色'+(n-1));
    await field.fill('清禾');
    await field.press('Enter');
    await title('清禾');
    await field.fill('');
    assert.equal(await modelCount(),i);
  });
  await check('stop and late response isolation',async()=>{
    const i=await modelCount();
    const previous=await p.evaluate(()=>schedTest.read('sched_1'));
    await f.locator('#sd-regen').click({timeout:12000});
    await f.locator('[data-k=regen]').click({timeout:12000});
    await waitModel(i);
    await f.locator('#sd-regen').click({timeout:12000});
    await p.waitForFunction(i=>schedTest.calls[i].opts.signal.aborted,i,{timeout:12000});
    await reply(i,'取消後的內容');
    assert.equal(await p.evaluate(()=>schedTest.read('sched_1')),previous);
    assert.match(await f.locator('#sd-line').innerText(),/清禾/);
    assert.match(await f.locator('#sd-error').innerText(),/已停止/);
  });
  const routineButton=f.locator('#sd-routine');
  const wake=f.locator('[name=wake]');
  await check('routine draft, required fields, cancel and save',async()=>{
    await routineButton.click({timeout:12000});
    await f.locator('#sd-rt-on').click({timeout:12000});
    await wake.fill('');
    await f.locator('[data-k=saveRt]').click({timeout:12000});
    assert.match(await f.locator('#sd-form-error').innerText(),/起床/);
    await wake.fill('06:25');
    await f.locator('#sd-sheet-x').click({timeout:12000});
    await routineButton.click({timeout:12000});
    assert.equal(await wake.inputValue(),'06:25');
    assert.equal((await api(p,base+'sched_1/schedule')).body.routine,null);
    await f.locator('[data-k=saveRt]').click({timeout:12000});
    await f.waitForFunction(()=>document.getElementById('sd-sheet-t').textContent==='作息存好了',undefined,{timeout:12000});
    await f.locator('#sd-sheet-x').click({timeout:12000});
    assert.equal((await api(p,base+'sched_1/schedule')).body.routine.wake,'06:25');
  });
  await check('compare and restore without overwriting another window',async()=>{
    await routineButton.click({timeout:12000});
    const stored=(await api(p,base+'sched_1/schedule')).body.routine;
    const newer={...stored,wake:'08:50'};
    await wake.fill('07:35');
    assert.equal((await setRoutine('sched_1',newer,stored)).status,200);
    await f.locator('[data-k=saveRt]').click({timeout:12000});
    await f.waitForFunction(()=>document.getElementById('sd-now').innerText.includes('其他視窗'),undefined,{timeout:8000}).catch(async error=>{
      console.log('conflict state',await f.locator('#sd').innerText());
      throw error;
    });
    assert.deepEqual((await api(p,base+'sched_1/schedule')).body.routine,newer);
    await f.locator('#sd-retry').click({timeout:12000});
    await title('清禾');
    await routineButton.click({timeout:12000});
    assert.equal(await wake.inputValue(),'07:35');
    assert.match(await f.locator('#sd-form-error').innerText(),/核對/);
    p.once('dialog',dialog=>dialog.accept());
    await f.locator('[data-k=resetRt]').click({timeout:12000});
    await title('清禾');
    await routineButton.click({timeout:12000});
    assert.equal(await wake.inputValue(),'08:50');
    await f.locator('#sd-sheet-x').click({timeout:12000});
  });
  await check('hidden views suspend requests and refresh on resume',async()=>{
    await f.evaluate(()=>{
      window.scheduleReads=0;
      const fn=WOS.api;
      WOS.api=(url,options)=>{
        if (/\/schedule$/.test(url)) scheduleReads++;
        return fn(url,options);
      };
      document.dispatchEvent(new CustomEvent('wos:covered'));
    });
    await p.evaluate(()=>{
      const e=YWVecMemApp;
      schedTest.put('sched_1','清禾更新');
      for(let i=0;i<20;i++)e.bus.publish({type:'schedule',characterId:'sched_1'});
    });
    assert.equal(await f.evaluate(()=>scheduleReads),0);
    await f.evaluate(()=>document.dispatchEvent(new CustomEvent('wos:uncovered')));
    await f.waitForFunction(()=>document.querySelector('#sd-line').innerText.includes('清禾更新'),undefined,{timeout:12000});
    assert.equal(await f.evaluate(()=>scheduleReads),1);
    await p.evaluate(()=>{
      schedTest.put('sched_1','清禾');
      YWVecMemApp.bus.publish({type:'schedule',characterId:'sched_1'});
    });
    await f.waitForFunction(()=>document.querySelector('#sd-line').innerText.includes('清禾 · 早餐'),undefined,{timeout:8000});
    const replaced=await f.evaluate(async()=>{
      const prev=document.querySelector('#sd-line li');
      document.dispatchEvent(new CustomEvent('wos:shown'));
      await new Promise(resolve=>setTimeout(resolve,140));
      return prev!==document.querySelector('#sd-line li');
    });
    assert.equal(replaced,false);
  });
  await check('large avatars fetched only near selection',async()=>{
    const id=imageId;
    const meta=(await api(p,selector)).body.find(row=>row.id===id);
    assert.equal(meta.avatar,null);
    assert.equal(meta.deferred,1);
    const images=await api(p,selector+'&avatar='+encodeURIComponent(id));
    assert.equal(images.body[0].avatar.length,size);
    assert.deepEqual(Object.keys(images.body[0]).sort(),['avatar','id']);
    assert.equal((await api(p,selector+'&avatar=x'.repeat(25))).status,400);
    await field.fill('行程角色'+(n-2));
    await f.waitForFunction(()=>document.querySelector('.sd-char img')?.naturalWidth>0,undefined,{timeout:12000});
    await field.fill('');
    await title('清禾');
  });
  report.viewports=[];
  await check('phone, landscape, tablet and desktop',async()=>{
    for (const [width,height] of [[320,568],[390,844],[844,390],[820,1180],[1280,800]]) {
      await p.setViewportSize({width,height});
      await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      await f.evaluate(()=>{document.querySelector('#sd-scroll').scrollTop=0;});
      const layout=await f.evaluate(()=>{
        const q=s=>document.querySelector(s);
        const scroll=q('#sd-scroll'), line=q('#sd-line'), current=q('#sd-now');
        const top=q('.sd-top');
        return {w:innerWidth,h:innerHeight,buttons:document.querySelectorAll('.sd-char').length,
          overflow:Math.max(0,...[scroll,line,top,current].map(node=>node.scrollWidth-node.clientWidth)),
          visible:line.children.length>0 && current.offsetWidth>0 && scroll.clientHeight>0};
      });
      assert.ok(layout.buttons>0 && layout.buttons<40,JSON.stringify(layout));
      assert.ok(layout.visible && layout.overflow<=1,JSON.stringify(layout));
      report.viewports.push({width,height,...layout});
      if (process.env.SCHEDULE_SHOTS)
        await p.screenshot({path:process.env.SCHEDULE_SHOTS+'-'+width+'.png'});
    }
  });
  await check('discard active requests and private UI on account change',async()=>{
    const i=await modelCount();
    await f.locator('#sd-regen').click({timeout:12000});
    await f.locator('[data-k=regen]').click({timeout:12000});
    await waitModel(i);
    await p.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
    await p.waitForFunction(i=>schedTest.calls[i].opts.signal.aborted,i,{timeout:12000});
    await reply(i,'帳號已切換');
    const text=await f.locator('#sd').innerText();
    assert.doesNotMatch(text,/清禾|秋原|行程角色|早餐|圖書館/);
    assert.match(text,/帳號已切換/);
  });

  assert.deepEqual(errs,[]);
  return report;
}
