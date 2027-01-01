// A real local profile, SQL store, router and ANGEL.NET reader. No providers.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  const sample=await page.evaluate(async()=>{
    await api('an/tick',{syncOnly:true,sync:true});
    const db=YWVecMemApp.db,now=sim.now-60000;
    db.tx(()=>{
      const seq=n=>'WITH RECURSIVE s(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM s WHERE i<'+n+') ';
      db.run(seq(600)+`INSERT INTO an_accounts(id,kind,name,handle,avatar,active,created_at,updated_at)
        SELECT 'neighbor'||i,'char','小鄰居'||i,'neighbor'||i,'/faces/'||i,i<>9,?,? FROM s`,now,now);
      db.run("INSERT INTO an_blocks(target,kind,created_at) VALUES('neighbor8','block',?),('neighbor7','mute',?)",now,now);
      for(const actor of ['neighbor2','neighbor3','neighbor4']){
        db.run("INSERT INTO an_ties(a,b,follow,updated_at) VALUES('me',?,1,?),(?,'me',1,?)",actor,now,actor,now);
      }
      db.run(`INSERT INTO an_ties(a,b,follow,updated_at) VALUES('neighbor2','neighbor4',1,?),('neighbor4','neighbor2',1,?)`,now,now);
      db.run(seq(90)+`INSERT INTO an_communities(id,name,topic,owner,created_at)
        SELECT 'circle'||i,'社團'||i,'手帳','me',? FROM s`,now);
      for(const member of ['neighbor6','neighbor9'])db.run(seq(90)+
        "INSERT INTO an_members(community,account,how,created_at) SELECT 'circle'||i,?,'invite',? FROM s",member,now);
      db.run(seq(4)+"INSERT INTO an_members(community,account,how,created_at) SELECT 'circle'||i,'me','owner',? FROM s",now);
      db.run(seq(60)+`INSERT INTO an_posts(id,author,kind,text,community,vis,gen,created_at)
        SELECT 'fav'||i,CASE WHEN i=60 THEN 'neighbor8' WHEN i=59 THEN 'neighbor7' WHEN i=58 THEN 'neighbor2' ELSE 'neighbor5' END,
        'post','紙飛機 '||i,'circle1',CASE WHEN i=58 OR i=57 THEN 'friends' WHEN i=56 THEN 'private' ELSE 'public' END,'ai',?+i FROM s`,now);
      db.run(seq(60)+`INSERT INTO an_reacts(post,actor,kind,created_at) SELECT 'fav'||i,'me','fav',?+i FROM s`,now);
      db.run(seq(30)+`INSERT INTO an_events(id,title,src,ref,created_at) SELECT 'meet'||i,'聚會'||i,'user','mine'||i,?+i FROM s`,now);
      db.run(seq(30)+`INSERT INTO an_posts(id,author,kind,text,gen,deleted,created_at)
        SELECT 'mine'||i,CASE WHEN i=29 THEN 'neighbor9' ELSE 'me' END,'post','野餐'||i,'user',i=28,?+i FROM s`,now);
      db.run(seq(30)+`INSERT INTO an_posts(id,author,kind,text,event,gen,deleted,created_at)
        SELECT 'news'||i,'news','news','野餐報導'||i,'meet'||i,'sys',i=30,?+i FROM s`,now);
      db.run(`INSERT INTO an_posts(id,author,kind,text,ref,gen,vis,created_at) VALUES
        ('ref_user','neighbor2','post','原文限好友',NULL,'ai','friends',?),
        ('pinned_quote','me','quote','想去野餐','ref_user','user','friends',?),
        ('public_note','me','post','要帶點心',NULL,'user','public',?),
        ('role_quote','neighbor1','quote','開心','fav59','ai','public',?)`,now,now+100,now+101,now+102);
      db.run("INSERT INTO an_reacts(post,actor,kind,created_at) VALUES('role_quote','me','like',?)",now);
      db.run("INSERT INTO an_comments(id,post,author,text,gen,created_at) VALUES('still_visible','public_note','neighbor6','採果子','ai',?)",now);
      db.run(seq(27)+"INSERT INTO an_comments(id,post,author,text,gen,created_at) SELECT 'hidden'||i,'public_note','neighbor8','不要顯示','ai',?+i FROM s",now);
      db.run("UPDATE an_events SET created_at=9000000000000000 WHERE id='meet30'");
      db.run("UPDATE an_posts SET basis=? WHERE id='fav59'",JSON.stringify({facts:'old format'}));
      db.setSetting('an:space',{pins:['pinned_quote','public_note']});
    });
    function meter(){
      const calls={queries:0,accountRows:0,maxBatch:0,favBodies:0,memberRows:0}, prev={};
      for (const key of ['all','get']){
        prev[key]=db[key];
        db[key]=function(sql,...params){
          const res=prev[key].call(this,sql,...params);
          const rows=key==='all'?res:res?[res]:[];
          if (/\ban_\w+/i.test(sql))calls.queries++;
          if (/\bFROM an_accounts\b/i.test(sql)){
            calls.accountRows+=rows.length;
            calls.maxBatch=Math.max(calls.maxBatch,rows.length);
          }
          if (/\bFROM an_members\b/i.test(sql))calls.memberRows+=rows.length;
          calls.favBodies+=rows.filter(r=>r.text && /^fav\d+$/.test(r.id)).length;
          return res;
        };
      }
      return ()=>{Object.assign(db,prev);return calls;};
    }
    const stop=meter(), space=await api('an/space'), first=stop();
    const end=meter(), all=await api('an/favs'), fav=end();
    const role=await api('an/account/neighbor1');
    const guest=async as=>{
      const p=await api('an/space/preview?as='+as);
      return [p.pinned,p.feed].map(items=>items.find(x=>x.id==='pinned_quote')?.quote?.author?.name||null);
    };
    return {first,fav,total:space.favs.total,preview:space.favs.items.map(p=>p.id),all:all.posts.map(p=>p.id),
      pins:space.pinned.map(p=>[p.id,p.quote?.author?.id||'']),
      clubs:space.comms.filter(c=>/^circle/.test(c.id)),events:space.events.slice(0,3).map(e=>[e.post,e.news]),
      visible:space.recent.items.map(r=>r.id),source:space.favs.items[0].basis,
      group:await guest('friends'),role:role.prof.featured[0]?.quote?.author?.name,
      outsider:await guest('neighbor3'),member:await guest('neighbor4'),public:await guest('public')};
  });
  console.log(JSON.stringify({...sample,all:sample.all.length,clubs:sample.clubs.length}));
  const expected=Array.from({length:60},(_,i)=>60-i).filter(i=>![60,57,56].includes(i)).map(i=>'fav'+i);
  assert.deepEqual(sample.all,expected);
  assert.deepEqual(sample.total,expected.length);
  assert.deepEqual(sample.preview,expected.slice(0,3));
  assert.deepEqual(sample.pins,[['pinned_quote','neighbor2'],['public_note','']]);
  assert.deepEqual(sample.events,[['mine30',null],[null,'news29'],[null,'news28']]);
  assert.deepEqual(sample.clubs.map(c=>[c.id,c.members,c.posts]),[1,2,3,4].map(i=>['circle'+i,2,i===1?60:0]));
  assert.deepEqual(sample.visible,['still_visible']);
  assert.equal(sample.source,'');
  assert.deepEqual(sample.group,[null,null]);
  assert.deepEqual(sample.public,[null,null]);
  assert.deepEqual(sample.member,['小鄰居2','小鄰居2']);
  assert.deepEqual(sample.outsider,[null,null],'a shared parent does not grant access to the original');
  assert.equal(sample.role,'小鄰居7','featured quote retains original attribution');
  assert.ok(sample.first.accountRows<70 && sample.first.maxBatch<30 && sample.fav.accountRows<6);
  assert.ok(sample.first.queries<95 && sample.fav.queries<14);
  assert.ok(sample.first.favBodies<=3 && sample.first.memberRows<=8);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const f=await (await page.locator('iframe[src*="Angel.html"]').last().elementHandle()).contentFrame();
  await f.waitForFunction(()=>window.AN?.S?.cfg && typeof AN.openSpace==='function');
  await f.evaluate(()=>AN.openSpace());
  const more=f.locator('[data-op="all"][data-blk="favs"]');
  await more.waitFor();
  assert.match(await more.textContent(),/57/);
  assert.ok((await f.locator('#ansheet').textContent()).includes('時間不明'));
  await more.click();
  await f.locator('#ansheet article[data-post="fav1"]').waitFor();
  assert.equal(await f.locator('#ansheet article[data-post^="fav"]').count(),57);
  // Remove the mutual follow. Rechecking the same result must not
  // return the previous cached preview or reveal the hidden quote.
  const revised=await page.evaluate(async()=>{
    YWVecMemApp.db.run("UPDATE an_ties SET follow=0 WHERE a='neighbor2' AND b='me'");
    const f=await api('an/favs'),s=await api('an/space'),visit=await api('an/space/preview?as=neighbor4');
    return [f.posts.some(p=>p.id==='fav58'),s.favs.total,s.pinned[0].quote,visit.pinned[0].quote];
  });
  assert.deepEqual(revised,[false,56,{gone:true},{gone:true}]);
  assert.ok(await f.evaluate(async()=>{
    const box=document.createElement('section');
    await AN.renderEvents(box);
    return box.textContent.includes('聚會30') && box.textContent.includes('時間不明') && box.querySelectorAll('time').length>0;
  }));
  assert.equal(await page.evaluate(()=>sim.calls),0);
});
