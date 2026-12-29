// Calendar and local reminders are deliberately separate data sources.
// All application data lives inside the fixture's temporary browser profile.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  page.setDefaultTimeout(23000);
  const dates=await page.evaluate(()=>{
    const db=YWVecMemApp.db, d=new Date(sim.now);
    const ymd=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    db.setSetting('yw:lifeDays',{v:1,items:Array.from({length:47},(_,i)=>({
      id:'old'+i,kind:'anniversary',date:'2020-01-01',title:'小組討論'+i,yearly:false,at:sim.now+i
    }))});
    const next=new Date(d);
    if (d.getDate()>26) { d.setDate(24); next.setDate(25); }
    else next.setDate(d.getDate()+1);
    const local=new Date(sim.now); local.setHours(9,0,0,0);
    localStorage.setItem('warmth.local.daybook',JSON.stringify({notes:true}));
    localStorage.setItem('warmth.notes',JSON.stringify({notes:[
      {id:'early',title:'僅存於這台裝置',remind:+local},
      {id:'locked',title:'上鎖備註',remind:+local,lock:true}
    ]}));
    db.run("WITH RECURSIVE seq(i) AS (VALUES(0) UNION ALL SELECT i+1 FROM seq WHERE i < 512) "+
      "INSERT INTO todos(id,title,note,created_by,created_at,due_at) SELECT 'td_book_'||printf('%04d',i),"+
      "'讀書 '||printf('%04d',i),'筆記'||i,'user',?+i,? FROM seq",sim.now,+d);
    db.run("INSERT INTO todos(id,title,created_by,created_at,due_at) VALUES('td_next_day','第五百筆以後','user',?,?)",sim.now,+next);
    WarmthOS.nav('Settings.dc.html');
    return [ymd(d),ymd(next),ymd(local)];
  });
  const f=await (await page.waitForSelector('.wos-win.top.ready[data-page="Settings"] iframe')).contentFrame();
  await f.waitForFunction(()=>window.WOS?.instance?.()?.push);
  await f.evaluate(()=>{
    const original=WOS.api;
    window.reader={calls:[]};
    WOS.api=async function(path,...args){
      if(!path.includes('view=daybook')) return original.call(this,path,...args);
      if(reader.legacy){
        const url=new URL(path,location.href);
        url.searchParams.delete('view'); url.searchParams.delete('offset');
        return original.call(this,url.pathname+url.search,...args);
      }
      if(reader.forbid){reader.forbid=false;throw Object.assign(Error('Unavailable'),{status:403});}
      if(reader.fail){reader.fail=false;throw Object.assign(Error('offline'),{status:503});}
      const out=await original.call(this,path,...args);
      reader.calls.push({path,size:out.items.length,total:out.total,private:/僅存於|上鎖備註/.test(JSON.stringify(out))});
      if(reader.defer){reader.defer=false;await new Promise(done=>{reader.resume=done;});}
      return out;
    };
    WOS.instance().push('todo');
  });
  const list=f.locator('[data-daybook="list"]');
  const action=k=>list.locator('[data-a="'+k+'"]');
  const row=list.locator('.db-row');
  const day=s=>list.locator('[data-d="'+s+'"]');
  const first=async text=>row.first().filter({hasText:text}).waitFor();
  const localFirst=dates[0]===dates[2];
  await action('all').waitFor();
  assert.equal(await row.count(),8);
  assert.doesNotMatch(await list.innerText(),/上鎖備註/);
  await action('past').click();
  const past=list.locator('.db-earlier .db-row');
  assert.equal(await past.count(),20);
  const visible=await past.allTextContents();
  await action('past-next').click();
  assert.ok((await past.allTextContents()).every(title=>!visible.includes(title)));
  await action('past-next').click();
  assert.equal(await past.count(),7);
  await action('past').click();
  await action('all').click();
  assert.equal(await row.count(),20);
  await first(localFirst?'僅存於這台裝置':'讀書 0000');
  await f.evaluate(()=>{reader.fail=true;});
  await action('forward').click();
  await action('retry').waitFor();
  assert.equal(await row.count(),20);
  await action('retry').click();
  await first(localFirst?'讀書 0019':'讀書 0020');
  await action('back').click();
  await first(localFirst?'僅存於這台裝置':'讀書 0000');
  await f.evaluate(()=>{reader.defer=true;});
  await action('forward').click();
  await f.waitForFunction(()=>!!reader.resume);
  assert.equal(await action('forward').isDisabled(),true);
  await list.locator('[data-a="kind"][data-k="memo"]').click();
  await first('僅存於這台裝置');
  await f.evaluate(()=>reader.resume());
  await f.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  assert.equal(await row.count(),1);
  assert.doesNotMatch(await list.innerText(),/讀書|上鎖備註/);
  await f.evaluate(()=>{
    const get=Storage.prototype.getItem;
    reader.noteReads=0;
    Storage.prototype.getItem=function(key){
      if(key==='warmth.notes')reader.noteReads++;
      return get.call(this,key);
    };
  });
  await list.locator('[data-a="kind"][data-k="plan"]').click();
  await action('all').waitFor();
  await f.evaluate(()=>{reader.legacy=true;});
  await action('view').click();
  await list.getByText(/舊版日程/).waitFor();
  await f.evaluate(()=>{reader.legacy=false;});
  await action('view').click();
  await action('all').waitFor();
  await action('view').click();
  await day(dates[1]).locator('em[data-k="plan"]').waitFor();
  assert.match(await day(dates[0]).getAttribute('aria-label'),/513/);
  await day(dates[1]).click();
  await first('第五百筆以後');
  assert.equal(await row.count(),1);
  await day(dates[0]).click();
  await first('讀書 0000');
  for(let i=1;i<=3;i++){
    await action('forward').press('Enter');
    await first('讀書 00'+(i*20));
    assert.equal(await row.first().evaluate(el=>el===document.activeElement),true);
    assert.ok(await list.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.equal(await row.count(),20);
  }
  await f.evaluate(()=>{reader.forbid=true;});
  await action('forward').click();
  await action('retry').waitFor();
  assert.equal(await row.count(),0);
  await action('retry').click();
  await first('讀書 0000');
  await page.evaluate(()=>{YWVecMemApp.db.run("DELETE FROM todos WHERE id LIKE 'td_book_%' AND id > 'td_book_0013'");});
  await action('forward').click();
  await first('讀書 0000');
  assert.equal(await row.count(),14);
  assert.equal(await action('forward').count(),0);
  const calls=await f.evaluate(()=>reader.calls);
  assert.ok(calls.every(r=>!r.private && r.size<=20));
  assert.ok(calls.some(r=>r.path.includes('offset=60')));
  assert.ok(calls.every(r=>!r.path.includes('notes')&&!r.path.includes('cycle')));
  assert.equal(await f.evaluate(()=>reader.noteReads),0);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓ Daybook, 514 tasks, private note overlay, retry, delayed filter, month, 4 pages and deletion');
},{width:390,height:844},undefined,{mobileTouch:true});
