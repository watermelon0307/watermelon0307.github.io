// Exercise the real desktop, ANGEL API, draft store and profile SQLite.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
const wide=process.env.THREAD_WIDE==='1', n=Number(process.env.THREAD_ROWS||1200);
assert.ok(Number.isSafeInteger(n)&&n>=150);
await withAngel(async page=>{
  page.setDefaultTimeout(22000);
  const {id,other}=await page.evaluate(async n=>{
    await api('an/tick',{syncOnly:true,sync:true});
    const {id:other}=await api('an/post',{text:'另一串',vis:'private'});
    const {id}=await api('an/post',{text:'屋頂的貓',vis:'private'});
    const t=sim.now-10000,db=YWVecMemApp.db;
    db.tx(()=>{
      db.run(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<300)
        INSERT INTO an_accounts(id,kind,name,handle,created_at,updated_at)
        SELECT 'actor'||i,'char','鄰居'||i,'handle'||i,?,? FROM seq`,t,t);
      db.run("INSERT INTO an_blocks(target,kind,created_at) VALUES('actor9','block',?),('actor6','mute',?)",t,t);
      db.run("INSERT INTO an_comments(id,post,author,text,gen,created_at) VALUES('foreign',?,'actor8','另一串的內容','ai',?)",other,t);
      db.run(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<?)
        INSERT INTO an_comments(id,post,author,reply_to,text,gen,deleted,created_at)
        SELECT 'note'||i,?,CASE WHEN i%17=0 THEN 'actor9' WHEN i=1 THEN 'actor7' ELSE 'actor6' END,
          CASE WHEN i=? THEN 'note1' WHEN i=? THEN 'note17' WHEN i=? THEN 'foreign' END,
          CASE WHEN i%17=0 THEN '不公開' ELSE '貓咪在看月亮 '||i END,'ai',i%23=0,
          ?+CASE WHEN i<40 THEN i ELSE 40 END FROM seq`,n,id,n,n-1,n-2,t);
    });
    WarmthOS.nav('Angel.html',{});
    return {id,other};
  },n);
  const frame=page.locator('iframe[src*="Angel.html"]').last();
  const f=await (await frame.elementHandle()).contentFrame();
  const button=f.locator('article:not([data-full])[data-post="'+id+'"] .an-act[data-a="open"]').first();
  const text=f.locator('.an-reply textarea');
  await button.waitFor();
  await page.evaluate(()=>{
    const db=YWVecMemApp.db, read=db.all;
    const info=window.threadReads={comments:0,accounts:0};
    db.all=function(sql,...args){
      const rows=read.call(this,sql,...args);
      if(/SELECT (?:\w+\.)?\* FROM an_comments\b/i.test(sql)) info.comments=Math.max(rows.length,info.comments);
      if(/SELECT (?:\w+\.)?\* FROM an_accounts\b/i.test(sql)) info.accounts=Math.max(rows.length,info.accounts);
      return rows;
    };
  });
  await button.click();
  await text.waitFor();
  const report=await f.evaluate(()=>{
    const el=document.querySelector('.an-thread');
    return {mounted:el.querySelectorAll('.an-c').length,nodes:el.querySelectorAll('*').length,
      count:el.querySelector('.an-sec small').textContent,private:el.textContent.includes('不公開')};
  });
  const reads=await page.evaluate(()=>threadReads);
  console.log(JSON.stringify({wide,n,reads,report}));
  const expected=Array.from({length:n},(_,i)=>i+1).filter(i=>i%17&&i%23).map(i=>'note'+i);
  const ids=()=>f.locator('.an-thread .an-c').evaluateAll(list=>list.map(c=>c.dataset.cid));
  assert.equal(report.private,false);
  assert.equal(report.count,String(expected.length));
  assert.deepEqual(report.mounted,30);
  assert.ok(reads.comments<=31&&reads.accounts<90,'one page should read only related profiles and visible comments');
  assert.deepEqual(await ids(),expected.slice(-30));
  assert.ok(report.nodes<=500);
  assert.equal(await f.locator('[data-cid="note'+n+'"] .an-sub').textContent(),'回覆 鄰居7');
  for(const key of [n-1,n-2])assert.equal(await f.locator('[data-cid="note'+key+'"] .an-sub').count(),0);
  assert.ok(await f.evaluate(id=>!AN.POSTS.get(id)?.thread,id),'thread retained by feed');
  const audit=await page.evaluate(async({id,other})=>{
    const read=async (params,post=id)=>{
      const r=await fetch('/api/an/post/'+post+'?'+new URLSearchParams(params));
      if(!r.ok)return {status:r.status};
      if(!r.headers.get('Cache-Control')?.includes('no-store'))throw Error('cacheable detail');
      return r.json();
    };
    const summary=await read({thread:'summary'});
    const recent=await read({thread:'recent',reply:'note1'});
    const failures=[];
    for(const q of [{thread:'unknown'},{thread:'older'},{thread:'recent',cursor:'note1'},
        {thread:'newer',cursor:'note17'},{thread:'newer',cursor:'note23'},
        {thread:'older',cursor:'foreign'},{thread:'older',cursor:'note1'}])failures.push((await read(q)).status);
    failures.push((await read({thread:'older',cursor:'note1'},other)).status);
    const denied=await read({thread:'recent',reply:'note17'});
    const walk=async (p,dir)=>{
      let keys=[];
      for(let i=0;i<200;++i){
        const ids=p.thread.map(c=>c.id);
        if(ids.length>30 || !ids.length)throw Error('wrong batch');
        keys=dir==='older'?ids.concat(keys):keys.concat(ids);
        const cursor=p.threadPage[dir];
        if(!cursor)return {p,keys};
        p=await read({thread:dir,cursor});
      }
      throw Error('non-advancing cursor');
    };
    const back=await walk(recent,'older');
    const next=await walk(back.p,'newer');
    const legacy=await read({});
    return {summary:[summary.thread.length,summary.comments],all:legacy.thread.map(c=>c.id),
      blocked:denied.threadPage.target,reply:recent.threadPage.target,
      refs:denied.thread.slice(-3,-1).map(c=>c.replyTo),failures,back:back.keys,next:next.keys};
  },{id,other});
  assert.deepEqual(audit.summary,[0,expected.length]);
  assert.deepEqual(audit.failures,[400,400,400,409,409,409,409,409]);
  assert.equal(audit.reply,'鄰居7');
  assert.equal(audit.blocked,null);
  assert.deepEqual(audit.refs,[null,null]);
  assert.deepEqual(audit.back,expected);
  assert.deepEqual(audit.next,expected);
  assert.deepEqual(audit.all,expected);

  const older=f.locator('[data-thread="older"]');
  const newer=f.locator('[data-thread="newer"]');
  await f.evaluate(()=>{
    const api=AN.api;
    window.olderReads=0;
    AN.api=async function(path){
      const page=new URL(path,location.href).searchParams.get('thread');
      if(page==='older')++window.olderReads;
      if(page==='older'&&window.offlineOnce){
        window.offlineOnce=false;
        throw Object.assign(Error('暫時連不上'),{status:503,kind:'busy'});
      }
      return api.apply(this,arguments);
    };
  });
  await older.evaluate(b=>{b.click();b.click();});
  await newer.waitFor();
  assert.deepEqual(await ids(),expected.slice(-60,-30));
  const offsets=await newer.evaluate(b=>{
    const box=b.getBoundingClientRect(), form=document.querySelector('.an-reply').getBoundingClientRect();
    return {bottom:Math.round(box.bottom-form.top),height:Math.round(box.height),visible:b.matches(':enabled')};
  });
  console.log(JSON.stringify({offsets}));
  assert.ok(offsets.bottom<=0&&offsets.height>=40&&offsets.visible,'paging control hidden by reply editor');
  assert.equal(await f.evaluate(()=>window.olderReads),1);
  const target=expected.at(-45);
  await f.locator('[data-reply="'+target+'"]').click();
  await text.fill('晚一點還會來嗎？');
  await text.evaluate(t=>{t.setSelectionRange(1,4);window.draft=t;});
  await newer.click();
  await newer.waitFor({state:'hidden'});
  assert.deepEqual(await ids(),expected.slice(-30));
  const readEditor=()=>text.evaluate(t=>[t===window.draft,t.value,t.placeholder,t.selectionStart,t.selectionEnd]);
  const writing=[true,'晚一點還會來嗎？','回覆 鄰居6…',1,4];
  assert.deepEqual(await readEditor(),writing);
  await f.evaluate(()=>{window.offlineOnce=true;});
  await older.click();
  const retry=f.locator('[data-a="retry-post"]');
  await retry.waitFor();
  assert.deepEqual(await readEditor(),writing);
  await retry.click();
  await newer.waitFor();
  assert.deepEqual(await ids(),expected.slice(-60,-30));
  assert.deepEqual(await readEditor(),writing);
  const panel=wide?'#anaside':'#ansheet';
  await f.locator(panel+' [data-a="close"]').first().click();
  await text.waitFor({state:'hidden'});
  await button.click();
  await text.waitFor();
  assert.deepEqual((await readEditor()).slice(1,3),writing.slice(1,3));
  assert.deepEqual(await ids(),expected.slice(-30));
  await f.locator('.an-reply [type="submit"]').click();
  await f.waitForFunction(()=>document.querySelector('.an-reply textarea')?.value==='' &&
    document.querySelector('.an-c:last-of-type .an-txt')?.textContent==='晚一點還會來嗎？');
  assert.equal(await f.locator('.an-c').count(),30);
  assert.equal(await page.evaluate(id=>YWVecMemApp.db.get("SELECT reply_to FROM an_comments WHERE post=? AND text='晚一點還會來嗎？'",id).reply_to,id),target);
  const edge=await older.getAttribute('data-cursor');
  await page.evaluate(edge=>YWVecMemApp.db.run("UPDATE an_comments SET deleted=1 WHERE id=?",edge),edge);
  await text.fill('要保留這個草稿');
  await older.click();
  await retry.waitFor();
  assert.equal(await text.inputValue(),'要保留這個草稿');
  await retry.click();
  await older.waitFor();
  assert.equal(await text.inputValue(),'要保留這個草稿');
  assert.ok(!(await ids()).includes(edge));
  console.log('✓ 全串雙向走訪、引用可見性、重複點擊、斷線重試、跨頁草稿與送出後回到最新留言');
  // An old export can contain a clock beyond JavaScript's Date range.
  // Keep the original record, and don't lose the editor or the rest of the page.
  await page.evaluate(({id,other})=>{
    const {db}=YWVecMemApp;
    db.run("UPDATE an_posts SET created_at=9000000000000000 WHERE id=?",id);
    db.run("UPDATE an_comments SET created_at=9000000000000000 WHERE id='note1'");
  },{id,other});
  await f.locator(panel+' [data-a="close"]').first().click();
  await text.waitFor({state:'hidden'});
  await button.click();
  await text.waitFor();
  assert.equal(await text.inputValue(),'要保留這個草稿');
  assert.equal(await f.locator('[data-cid="note1"] .an-who .an-sub').textContent(),'時間不明');
  assert.equal(await f.locator('.an-thread .an-c').count(),30);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get("SELECT created_at FROM an_comments WHERE id='note1'").created_at),9000000000000000);
  assert.equal(await page.evaluate(()=>sim.calls),0);
},wide?{width:1320,height:850}:process.env.THREAD_NARROW?{width:320,height:568}:
    process.env.THREAD_SHORT?{width:812,height:375}:{width:390,height:844});
