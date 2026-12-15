// Exercise the real local API, home widgets and letter rack in an isolated profile.
import assert from 'node:assert/strict';

export async function verifyMail({p,api,page,errs}) {
  const before=process.env.MAIL_BASELINE==='1';
  const n=Number(process.env.MAIL_ROLES)||300, count=Number(process.env.MAIL_COUNT)||500;
  const report={roles:n,letters:count,checks:[]};
  const check=async(name,run)=>{
    try { await run(); }
    catch (e) {
      console.log('失敗',name);
      if (process.env.MAIL_SHOTS) await p.screenshot({path:process.env.MAIL_SHOTS+'-failed.png'}).catch(()=>{});
      throw e;
    }
    report.checks.push(name);
    console.log('✓',name);
  };
  const home=p.frames().find(f=>f.url().includes('/os/Home.dc.html'));
  assert.ok(home,'Home iframe');
  await home.waitForFunction(()=>window.WOS?.instance?.()?.A?.mail);
  await home.waitForFunction(()=>!!WOS.instance().wosMail);
  // Let initial widget subscriptions finish before measuring a single inbox event.
  await p.waitForTimeout(600);
  const expected=await p.evaluate(({n,count})=>{
    const {db,now}=YWVecMemApp;
    const at=now().getTime();
    let unread=0;
    function seed() {
      for(let i=0;i<n;i++) {
        const id='post_'+i;
        const data={persona:'信箱資料測試'+i+'文字'.repeat(250),growth:{enabled:false},tagline:'今日散步'+i,
          rel:i===1?{mute:true}:i===2?{hidden:true}:i===3?{unfriend:true}:{}};
        db.run("insert into characters(id,name,kind,data,created_at,updated_at) values(?,?,'custom',?,?,?)",
          id,'信友'+i,JSON.stringify(data),at-i,at);
        if(i>=5)continue;
        const cid='direct_'+i;
        db.run("insert into conversations(id,type,members,last_message_at,created_at) values(?,'direct',?,?,?)",
          cid,JSON.stringify([id]),at+i+1,at-i);
        db.run("insert into messages(id,conversation_id,sender,kind,content,created_at) values(?,?,?,'text',?,?)",
          'letter_msg'+i,cid,id,'訊息'+i,at+i+1);
      }
      db.run("insert into conversations(id,type,members,last_message_at,created_at) values('mail_group','group',?,?,?)",
        '["post_0","post_1"]',at+10,at);
      db.run("insert into messages(id,conversation_id,sender,kind,content,created_at) values('gmsg','mail_group','post_1','text','群組訊息',?)",at+10);
      db.run("insert into messages(id,conversation_id,sender,kind,content,created_at) values('gt','mail_group','post_1','tool','不可計入',?)",at+11);
      db.run("insert into messages(id,conversation_id,sender,kind,content,created_at,deleted_at) values('gd','mail_group','post_0','text','已刪除',?,?)",at+12,at+13);
      for (let i=0;i<count;i++) {
        const receiver=i===count-1?'post_0':'post_'+(i%n);
        const user=i%4===0 && i!==count-1, read=!user && i%5===0 && i!==count-1;
        db.run("insert into letters(id,character_id,from_id,title,body,locked,read_at,created_at) values(?,?,?,?,?,?,?,?)",
          'postmark_'+i,receiver,user?'user':receiver,'第'+i+'封','保密信件內容'+i+'紙'.repeat(144),Number(i===count-2),read?at:null,at-Math.floor((count-1-i)/3));
        if(!user && !read)unread++;
      }
      // Orphaned rows from legacy profiles must not be visible.
      db.run("insert into letters(id,character_id,from_id,title,body,created_at) values('old_orphan','gone','gone','舊信','不顯示',?)",at+100);
    }
    db.tx(seed);
    return {unread,at};
  },{n,count});
  const oldSummary=await p.evaluate(async n=>{
    const all=await fetch('/api/conversations').then(r=>r.json());
    const chars=await fetch('/api/characters').then(r=>r.json());
    const quiet=new Set(chars.filter(c=>c.data?.rel?.mute||c.data?.rel?.unfriend||c.data?.rel?.hidden).map(c=>c.id));
    return {
      chat:all.filter(c=>!(c.members.length===1 && quiet.has(c.members[0]))).reduce((x,c)=>x+c.unread,0),
      roles:chars.filter(c=>c.kind!=='npc').length
    };
  },n);
  assert.equal(oldSummary.roles,n);
  assert.equal(oldSummary.chat,3);
  await home.evaluate(()=>{
    const api=WOS.api;
    window.warmHomeCalls=[];
    WOS.api=async(url,opts)=>{
      const data=await api(url,opts);
      if (/^\/api\/(home\/|characters|bootstrap|conversations)/.test(url)) {
        const text=JSON.stringify(data);
        warmHomeCalls.push({url,size:new TextEncoder().encode(text).length,
          body:text.includes('保密信件內容'),persona:text.includes('信箱資料測試')});
      }
      return data;
    };
  });
  const measureHome=async scope=>{
    const t=await home.evaluate(()=>{
      warmHomeCalls.length=0;
      return performance.now();
    });
    await p.evaluate(scope=>YWVecMemApp.bus.publish({type:'refresh',scope}),scope);
    await home.waitForFunction(n=>WOS.instance().A.mail.badge===n,expected.unread,{timeout:30000});
    const duration=await home.evaluate(t=>+(performance.now()-t).toFixed(1),t);
    await p.waitForTimeout(500);
    return await home.evaluate(duration=>{
      const i=WOS.instance(),calls=warmHomeCalls;
      return {duration,paths:[...new Set(calls.map(c=>c.url.split("?")[0].replace(/post_\d+/,"id")))],calls:calls.length,letters:calls.filter(x=>x.url.includes('/letters?peek=1')).length,
        chars:calls.filter(x=>x.url==='/api/characters').length,
        bytes:calls.reduce((a,b)=>a+b.size,0),private:calls.some(x=>x.body||x.persona),
        chat:i.A.chat.badge,mail:i.A.mail.badge,title:i.wosMail?.t};
    },duration);
  };
  report.home=await measureHome('letters:post_0');
  console.log(JSON.stringify(report.home));
  assert.equal(report.home.chat,oldSummary.chat);
  assert.equal(report.home.mail,expected.unread);
  assert.match(report.home.title,/信友/);
  const ready=p.waitForEvent('framenavigated',{predicate:f=>f.url().includes('/os/Letters.dc.html')});
  const start=performance.now();
  await p.evaluate(()=>WarmthOS.nav('Letters.dc.html',{}));
  const f=await ready;
  const wait=(fn,arg)=>f.waitForFunction(fn,arg,{timeout:18000});
  await f.waitForFunction(()=>window.WOS?.instance?.()?.state?.letters?.some(x=>x.sid?.startsWith('postmark_')) &&
    document.querySelectorAll('#rack .lrow').length===WOS.instance().rackList().length,undefined,{timeout:60000});
  await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const elapsed=+(performance.now()-start).toFixed(1);
  report.rack=await f.evaluate(()=>{
    const i=WOS.instance();
    return {loaded:i.state.letters.length,visible:i.rackList().length,nodes:document.querySelectorAll('*').length,
      recipients:Object.keys(i.WHO).length,privateBodies:i.state.letters.filter(l=>String(l.body).includes('保密信件內容')).length};
  });
  report.rack.toReady=elapsed;
  console.log(JSON.stringify(report.rack));
  if (process.env.MAIL_SHOTS) await p.screenshot({path:process.env.MAIL_SHOTS+'-rack.png'});
  if(before || process.env.MAIL_BENCH_ONLY) return report;
  const get=async(path,status=200,opt)=>{
    const result=await api(p,path,opt);
    assert.equal(result.status,status, path+' '+JSON.stringify(result.body).slice(0,180));
    return result.body;
  };
  await check('read events coalesce while the home screen is covered',async()=>{
    await home.waitForFunction(()=>document.documentElement.matches('.wos-covered,.wos-parked'),undefined,{timeout:6000});
    await home.evaluate(()=>{warmHomeCalls.length=0;});
    await get('/api/conversations/direct_4/read',200,{body:{}});
    await get('/api/conversations/direct_4/read',200,{body:{}});
    assert.equal((await get('/api/home/badges')).chat,2);
    await p.waitForTimeout(175);
    assert.equal(await home.evaluate(()=>warmHomeCalls.filter(x=>x.url==='/api/home/badges').length),0);
    await home.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:uncover')));
    await home.waitForFunction(()=>WOS.instance().A.chat.badge===2,undefined,{timeout:6000});
    assert.equal(await home.evaluate(()=>warmHomeCalls.filter(x=>x.url==='/api/home/badges').length),1);
    await home.evaluate(()=>window.dispatchEvent(new CustomEvent('wos:cover')));
  });
  await check('private fields excluded, pinned and recent selections distinct',async()=>{
    const pair=await get('/api/home/pair?who=post_1');
    assert.equal(pair.character.id,'post_1');
    assert.equal(pair.recent.id,'post_4');
    assert.equal(pair.character.data.tagline,'今日散步1');
    assert.equal(pair.recent.data.familyLock,false);
    assert.ok(!JSON.stringify(pair).includes('信箱資料測試'));
    assert.equal((await get('/api/home/pair?who=gone')).character.id,'post_4');
    for(const view of ['contacts','duo','phone']) {
      const list=await get('/api/characters?view='+view);
      assert.equal(list.length,n);
      assert.ok(!list.some(c=>c.data || c.persona));
    }
  });
  await check('keyset in both directions, all filters, no body prefetch',async()=>{
    const path='/api/letters?filter=all&limit=16';
    const first=await get(path);
    assert.equal(first.rows.length,16);
    assert.equal(first.unread,expected.unread-1);
    assert.equal(first.newer,null);
    assert.equal(first.rows[0].id,'postmark_'+(count-1));
    assert.ok(first.rows.every(x=>!Object.hasOwn(x,'body') && !Object.hasOwn(x,'photo')));
    const second=await get(path+'&older='+encodeURIComponent(first.older));
    const back=await get(path+'&newer='+encodeURIComponent(second.newer));
    assert.deepEqual(first.rows,back.rows);
    assert.equal(back.newer,null);
    const ids=new Set(first.rows.concat(second.rows).map(x=>x.id));
    assert.equal(ids.size,32);
    let cursor=second.older;
    while(cursor) {
      const next=await get(path+'&older='+encodeURIComponent(cursor));
      next.rows.forEach(x=>{assert.ok(!ids.has(x.id));ids.add(x.id);});
      cursor=next.older;
    }
    assert.equal(ids.size,count);
    for (const dir of ['out','in']) {
      const selected=await get('/api/letters?filter='+dir);
      assert.equal(selected.rows.length,16);
      assert.ok(selected.rows.every(x=>x.dir===dir));
    }
    assert.equal((await get('/api/letters?filter=draft')).rows.length,0);
    for(const query of ['older=bad','newer=1','limit=200','limit=-4','filter=unknown'])
      await get('/api/letters?'+query,400);
    await get('/api/letters/old_orphan',404);
    await get('/api/letters/postmark_'+(count-2),409);
    assert.match((await get('/api/letters/postmark_'+(count-1))).body,/保密信件內容/);
  });
  await check('draft conflict, missing recipient, duplicate dispatch, cancellation and retry',async()=>{
    const save=(body,status=200)=>get('/api/letters',status,{body});
    const burn=(item,status=200)=>get('/api/letters/'+item.id+(item.revision?'?revision='+item.revision:''),status,{method:'DELETE'});
    const draft={characterId:'post_0',status:'draft',style:1,body:'今天下雨了。',title:'雨天',requestId:'mail_test_draft_1'};
    await save({...draft,characterId:'gone'},404);
    await save({...draft,photo:'blob:private'},400);
    await save({...draft,body:''},400);
    const a=await save(draft);
    assert.deepEqual(await save(draft),a);
    assert.equal((await get('/api/letters?filter=draft')).rows.length,1);
    const b=await save({...draft,id:a.id,revision:a.revision,requestId:'mail_test_draft_2',body:'今天放晴了。'});
    await save({...draft,id:a.id,revision:a.revision,requestId:'mail_test_draft_3'},409);
    await burn(a,409);
    assert.equal((await get('/api/letters/'+a.id)).body,'今天放晴了。');
    const payload={...draft,id:a.id,revision:b.revision,requestId:'mail_test_pending_1',status:'pending',dueAt:Date.now()+3600000};
    const [x,y]=await Promise.all([save(payload),save(payload)]);
    assert.equal(y.id,x.id);
    await save({...payload,body:'更改後不能直接重送'},409);
    const state=()=>p.evaluate(id=>{
      const db=YWVecMemApp.db;
      return [db.get('SELECT COUNT(*) n FROM letters WHERE id=?',id).n,
        db.get("SELECT COUNT(*) n FROM jobs WHERE type='letter_delivery' AND json_extract(payload,'$.letter')=? AND status='pending'",id).n];
    },x.id);
    assert.deepEqual(await state(),[0,1]);
    assert.equal((await get('/api/letters?filter=out')).rows[0].status,'pending');
    const deliver=()=>get('/api/letters/'+x.id+'/deliver',200,{body:{revision:x.revision}});
    await Promise.all([deliver(),deliver()]);
    assert.deepEqual(await state(),[1,0]);
    assert.equal((await save(payload)).status,'done');
    await burn(x,409);
    await burn({id:x.id});
    await save(payload,409);
    assert.deepEqual(await state(),[0,0]);
    const pending=await save({...draft,status:'pending',requestId:'mail_test_pending_2',dueAt:Date.now()+60000});
    await burn(pending);
    await get('/api/letters/'+pending.id+'/deliver',409,{body:{}});
    assert.equal((await get('/api/letters?filter=out')).rows[0].status,'done');
  });
  assert.equal(report.home.calls,1);
  assert.equal(report.home.private,false);
  assert.equal(report.rack.recipients,n);
  assert.equal(report.rack.visible,16);
  assert.equal(report.rack.privateBodies,0);
  const tap=(locator)=>locator.first().click({timeout:8500});
  const button=name=>f.getByRole('button',{name,exact:true});
  const click=name=>tap(button(name));
  const filter=name=>tap(f.locator('[data-wk-capsule="letters-rack"] button').filter({hasText:name}));
  const letter=index=>f.locator('#rack .lrow button').nth(index);
  const waitList=async name=>{
    await wait(name=>WOS.instance().state.view==='list' && WOS.instance().state.filter===name &&
      document.querySelector('#rack').getAttribute('aria-busy')==='false',name);
  };
  const proof=async name=>{
    if (process.env.MAIL_SHOTS) await p.screenshot({path:process.env.MAIL_SHOTS+'-'+name+'.png'});
  };
  p.setDefaultTimeout(12000);
  await p.emulateMedia({reducedMotion:'reduce'});
  await check('older and newer controls, latest-filter wins, retry banner',async()=>{
    // Wait for the final database event from the API-only dispatch test above.
    await wait(id=>WOS.instance().state.letters[0]?.sid===id &&
      document.querySelector('#rack').getAttribute('aria-busy')==='false','postmark_'+(count-1));
    const first=await f.evaluate(()=>WOS.instance().state.letters[0].sid);
    await click('較早');
    await wait(()=>document.querySelector('.mail-label').textContent==='第 2 頁');
    assert.notEqual(await f.evaluate(()=>WOS.instance().state.letters[0].sid),first);
    await click('較新');
    await wait(()=>document.querySelector('.mail-label').textContent==='第 1 頁');
    assert.equal(await f.evaluate(()=>WOS.instance().state.letters[0].sid),first);
    await f.evaluate(()=>{
      const api=WOS.api;
      window.mailHooks={api};
      WOS.api=async(path,opts)=>{
        if (path.startsWith('/api/letters?filter=out')) {
          const data=await api(path,opts);
          mailHooks.held=opts.signal;
          await new Promise(r=>mailHooks.release=r);
          return data;
        }
        return api(path,opts);
      };
      WOS.instance().setFilter('out');
    });
    await wait(()=>mailHooks.release);
    await filter('收到');
    await waitList('in');
    await f.evaluate(()=>{mailHooks.release();WOS.api=mailHooks.api;});
    assert.ok(await f.evaluate(()=>mailHooks.held.aborted &&
      WOS.instance().state.letters.every(l=>l.dir==='in')));
    await f.evaluate(()=>{
      WOS.api=async(path,opts)=>{
        if (path.startsWith('/api/letters?filter=draft')) {
          WOS.api=mailHooks.api;
          throw Error('連線暫停');
        }
        return mailHooks.api(path,opts);
      };
    });
    await filter('抽屜');
    await tap(f.locator('.mail-state:enabled'));
    await waitList('draft');
    await wait(()=>document.querySelector('.mail-state').textContent.includes('草稿'));
    await filter('全部');
    await waitList('all');
  });
  await check('locked bypass blocked, confirmed open updates exactly one unread',async()=>{
    await f.evaluate(()=>WOS.instance().openLetter(WOS.instance().state.letters.find(l=>l.locked).id));
    const badge=()=>get('/api/home/badges').then(r=>r.unread);
    assert.equal(await badge(),expected.unread);
    await tap(letter(0));
    await click('拆開');
    await wait(()=>WOS.instance().state.view==='read' && WOS.instance().state.step===9);
    assert.equal(await f.evaluate(()=>WOS.instance().get(WOS.instance().state.readId).body),
      '保密信件內容'+(count-1)+'紙'.repeat(144));
    assert.equal(await badge(),expected.unread-1);
    await proof('read');
    await click('收藏');
    await wait(()=>WOS.instance().get(WOS.instance().state.readId)?.fav && !WOS.root().hasAttribute('aria-busy'));
    await click('收起這封信');
    await waitList('all');
    await wait(()=>WOS.instance().state.letters[0].read);
    await wait(()=>WOS.instance().state.letters.every(l=>!l.body));
    assert.equal((await get('/api/letters?filter=in')).unread,expected.unread-2);
  });
  await check('star persists and filter reads no bodies',async()=>{
    const path='/api/letters?filter=in&saved=1';
    const {rows}=await get(path);
    assert.equal(rows.length,1);
    assert.equal(rows[0].id,'postmark_'+(count-1));
    assert.equal(rows[0].body,undefined);
    await click('只看收藏的來信');
    await waitList('in');
    assert.equal(await f.locator('#rack .lrow').count(),1);
    await filter('全部');
    await waitList('all');
  });
  await check('search recipients, attach photo, recover a failed draft write, reopen after reload',async()=>{
    await click('寫一封信');
    await click('用這套寫信');
    await tap(f.locator('[aria-label^="更換收件人"]'));
    await f.locator('.mail-search').fill('信友'+(n-1));
    await tap(f.locator('.mail-contact').filter({hasText:'信友'+(n-1)}));
    await wait(id=>WOS.instance().state.to==='mail:post_'+id,n-1);
    await f.locator('#lbody').fill('雨停了，一起看彩虹。');
    const png=await f.evaluate(()=>{
      const c=document.createElement('canvas');
      c.width=1400;c.height=800;
      const ctx=c.getContext('2d');
      ctx.fillStyle='#957575';ctx.fillRect(0,0,c.width,c.height);
      return c.toDataURL().split(',')[1];
    });
    await f.locator('#lphoto').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await wait(()=>WOS.instance().state.photo?.startsWith('data:image/jpeg;'));
    await wait(()=>document.querySelector('img[alt="信裡附上的照片"]')?.naturalWidth>0);
    await click('明天');
    await proof('write');
    await click('折好，封進信封');
    await f.evaluate(()=>{
      WOS.api=async(path,opts)=>{
        if(path==='/api/letters' && opts?.body) {
          WOS.api=mailHooks.api;
          const receipt=await mailHooks.api(path,opts);
          mailHooks.persisted=receipt;
          throw Error('回應中斷');
        }
        return mailHooks.api(path,opts);
      };
    });
    await click('先收著');
    await wait(()=>mailHooks.persisted && !WOS.root().hasAttribute('aria-busy'));
    assert.equal(await f.evaluate(()=>WOS.instance().state.view),'seal');
    assert.equal(await f.evaluate(()=>WOS.instance().state.draft),'雨停了，一起看彩虹。');
    await click('先收著');
    await waitList('draft');
    const rows=(await get('/api/letters?filter=draft')).rows;
    assert.equal(rows.length,1);
    assert.equal(rows[0].id,await f.evaluate(()=>mailHooks.persisted.id));
    const loaded=f.waitForNavigation({waitUntil:'domcontentloaded'});
    await f.evaluate(()=>location.reload());
    await loaded;
    await wait(()=>window.WOS?.instance?.()?.state?.letters.some(l=>l.sid?.startsWith('lt_')));
    await click('只看收藏的來信');
    await waitList('in');
    await tap(letter(0));
    await click('打開');
    await click('已收藏');
    await wait(()=>!WOS.instance().get(WOS.instance().state.readId)?.fav && !WOS.root().hasAttribute('aria-busy'));
    assert.equal((await get('/api/letters?filter=in&saved=1')).rows.length,0);
    await click('收起這封信');
    await filter('抽屜');
    await waitList('draft');
    await tap(letter(0));
    await click('繼續寫');
    await wait(()=>WOS.instance().state.view==='write');
    assert.deepEqual(await f.evaluate(()=>{
      const s=WOS.instance().state;
      return [s.draft,s.to,s.when,s.photo?.slice(0,15)];
    }),['雨停了，一起看彩虹。','mail:post_'+(n-1),1,'data:image/jpeg']);
  });
  await check('recall a letter and preserve the edited draft, reject an old delivery action',async()=>{
    await click('折好，封進信封');
    await click('寄出去');
    await wait(()=>WOS.instance().state.view==='track');
    const old=await f.evaluate(()=>WOS.instance().get(WOS.instance().state.trackId));
    await click('再讀一次你寫的信');
    await click('收回抽屜');
    await waitList('draft');
    await tap(letter(0));
    await click('繼續寫');
    await wait(()=>WOS.instance().state.view==='write');
    assert.equal(await f.locator('#lbody').inputValue(),'雨停了，一起看彩虹。');
    await get('/api/letters/'+old.sid+'/recall',200,{body:{revision:old.revision}});
    await get('/api/letters/'+old.sid+'/deliver',409,{body:{revision:old.revision}});
  });
  await check('one dispatch through the editor and duplicate receipt after delivery',async()=>{
    await click('折好，封進信封');
    await click('寄出去');
    await wait(()=>WOS.instance().state.view==='track');
    const current=await f.evaluate(()=>WOS.instance().get(WOS.instance().state.trackId));
    assert.equal(current.state,'transit');
    await get('/api/letters/'+current.sid+'/deliver',409,{body:{revision:current.revision-2}});
    assert.equal(current.who,'mail:post_'+(n-1));
    assert.ok(current.eta-Date.now()>20*3600000);
    assert.equal((await get('/api/letters?filter=draft')).rows.length,0);
    const list=async()=> (await get('/api/characters/post_'+(n-1)+'/letters?peek=1')).letters.filter(l=>l.id===current.sid);
    assert.equal((await list()).length,0);
    await click('快轉時間');
    await wait(()=>WOS.instance().get(WOS.instance().state.trackId)?.state==='delivered');
    await get('/api/letters/'+current.sid+'/deliver',200,{body:{revision:current.revision}});
    assert.equal((await list()).length,1);
    assert.equal((await list())[0].body,'雨停了，一起看彩虹。');
    assert.equal((await list())[0].photo,undefined);
    await click('回到信櫃');
    await waitList('all');
    await wait(()=>WOS.instance().state.letters.length===16);
    await tap(letter(0));
    await click('打開');
    await wait(()=>WOS.instance().state.view==='read');
    await wait(()=>document.querySelector('img[alt="信裡附上的照片"]')?.naturalWidth>0);
    assert.ok(await f.evaluate(()=>WOS.instance().get(WOS.instance().state.readId).photo.startsWith('data:image/jpeg;')));
  });
  await check('failed burn keeps the original, successful burn clears attachment and body',async()=>{
    await f.evaluate(()=>{
      const api=WOS.api;
      WOS.api=async(path,opts)=>{
        if (opts?.method==='DELETE') {
          WOS.api=api;
          window.deleteFailed=true;
          throw Error('無法刪除');
        }
        return api(path,opts);
      };
    });
    await click('燒掉');
    await wait(()=>WOS.instance().state.confirm);
    const confirmBurn=()=>tap(f.getByRole('alertdialog').getByRole('button',{name:'燒掉',exact:true}));
    await confirmBurn();
    await wait(()=>window.deleteFailed && !WOS.root().hasAttribute('aria-busy'));
    const sid=await f.evaluate(()=>WOS.instance().get(WOS.instance().state.readId).sid);
    assert.equal((await get('/api/letters/'+sid)).body,'雨停了，一起看彩虹。');
    await confirmBurn();
    await waitList('all');
    await get('/api/letters/'+sid,404);
    assert.deepEqual(await p.evaluate(sid=>YWVecMemApp.db.get(
      'SELECT status,title,body,photo FROM letter_dispatch WHERE id=?',sid),sid),
      {status:'cancelled',title:'',body:'',photo:null});
  });
  await check('scheduler delivers once, rechecks contact permissions and returns blocked mail as a draft',async()=>{
    const post=(req,cid,dueAt,status=200)=>get('/api/letters',status,{body:{
      characterId:cid,requestId:req,dueAt,status:'pending',body:'排程測試',style:0}});
    await post('mail_test_blocked','post_3',Date.now()+60000,403);
    const delayed=await post('mail_test_revoked','post_0',Date.now()+60000);
    const block=on=>p.evaluate(on=>{
      const db=YWVecMemApp.db;
      db.run("UPDATE characters SET data=json_set(data,'$.rel.unfriend',json(?)) WHERE id='post_0'",String(on));
    },on);
    await block(true);
    const r=await get('/api/letters/'+delayed.id+'/deliver',200,{body:{revision:delayed.revision}});
    assert.equal(r.delivered,false);
    assert.equal(r.draft,true);
    await block(false);
    const draft=await get('/api/letters/'+delayed.id);
    assert.equal(draft.body,'排程測試');
    await get('/api/letters/'+delayed.id+'?revision='+draft.revision,200,{method:'DELETE'});
    const soon=await post('mail_test_due_now','post_0',Date.now()+500);
    await p.waitForFunction(id=>YWVecMemApp.db.get('SELECT status FROM letter_dispatch WHERE id=?',id)?.status==='done',
      soon.id,{polling:350,timeout:16000});
    assert.equal((await get('/api/letters/'+soon.id)).body,'排程測試');
    assert.equal(await p.evaluate(id=>YWVecMemApp.db.get('SELECT COUNT(*) n FROM letters WHERE id=?',id).n,soon.id),1);
    await get('/api/letters/'+soon.id,200,{method:'DELETE'});
  });
  await check('a new contact event during a slow read cannot be lost',async()=>{
    await f.evaluate(()=>{
      const api=WOS.api;
      window.rosterTest={api,count:0};
      WOS.api=async(path,opts)=>{
        const data=await api(path,opts);
        if (path==='/api/characters?view=contacts' && !rosterTest.count++)
          await new Promise(resolve=>rosterTest.release=resolve);
        return data;
      };
    });
    await p.evaluate(()=>YWVecMemApp.bus.publish({type:'refresh',scope:'characters'}));
    await wait(()=>!!window.rosterTest.release);
    await p.evaluate(()=>{
      YWVecMemApp.db.run("UPDATE characters SET name='信友改名' WHERE id='post_0'");
      YWVecMemApp.bus.publish({type:'refresh',scope:'characters:post_0'});
    });
    await f.evaluate(()=>rosterTest.release());
    await wait(()=>WOS.instance().WHO['mail:post_0'].name==='信友改名');
    assert.ok(await f.evaluate(()=>{WOS.api=rosterTest.api;return rosterTest.count>=2;}));
  });
  await check('profile switch discards private UI and late reads',async()=>{
    await f.evaluate(()=>{
      const api=WOS.api;
      WOS.api=async(path,opts)=>{
        if (path.includes('/api/letters?')) {
          window.reader=opts.signal;
          const data=await api(path,opts);
          await new Promise(r=>window.lateRead=r);
          return data;
        }
        return api(path,opts);
      };
      WOS.instance().setFilter('out');
    });
    await wait(()=>!!window.lateRead);
    await p.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'next'}})));
    await wait(()=>window.reader.aborted);
    await f.evaluate(()=>lateRead());
    await wait(()=>WOS.instance().state.letters.length===0);
    assert.equal(await f.evaluate(()=>Object.keys(WOS.instance().WHO).length),0);
    assert.equal(await f.evaluate(()=>WOS.instance().state.draft),'');
    assert.equal(await f.evaluate(()=>WOS.root().inert),true);
    assert.equal(await home.evaluate(()=>WOS.instance().A.mail.badge),0);
  });
  assert.equal(await f.evaluate(()=>performance.getEntriesByType('resource')
    .some(r=>decodeURIComponent(r.name).includes('{{pp.photo}}'))),false);
  assert.deepEqual(errs,[]);
  return report;
}
