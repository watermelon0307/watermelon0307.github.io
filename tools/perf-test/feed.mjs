// Real local SQLite feed with synthetic data in a disposable Chromium profile.
// No provider, network, existing profile or production data is required.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const result=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    db.setSetting('angel:sim',false);
    db.setSetting('yw:initMode','none');
    const cfg=JSON.parse(localStorage.getItem('warmth.moments')||'{}');
    localStorage.setItem('warmth.moments',JSON.stringify({...cfg,cfg:{...cfg.cfg,bg:false}}));
    window.YWMomentsFeed?.reconcile();
    const n=500, N=2000, first=Date.now()+10000;
    db.tx(()=>{
      for(let i=0;i<n;i++){
        const data={persona:'測試角色'+i+'字'.repeat(640),proactiveOff:true,
          rel:i<40?{hidden:true}:{}};
        db.run("INSERT INTO characters(id,name,avatar,kind,pinned,data,created_at,updated_at) VALUES(?,?,?,'custom',0,?,?,?)",
          'feedrole_'+i,'測試夥伴'+i,'',JSON.stringify(data),first-i,first-i);
      }
      for(let i=0;i<N;i++){
        // Forty hidden posts precede visible ones. The first visible post
        // quotes a hidden original. Another one quotes a visible original.
        const role=i<40?i:40+i%5;
        db.run("INSERT INTO posts(id,author_type,author_id,content,likes,repost_of,created_at) VALUES(?,'character',?,?,?,?,?)",
          'probe_'+i,'feedrole_'+role,'動態 '+i,JSON.stringify(['feedrole_5','feedrole_45']),
          i===40?'probe_1':i===41?'probe_42':null,first-i);
        if(i>=100)continue;
        for(let j=0;j<2;j++)db.run("INSERT INTO comments(id,post_id,author_type,author_id,content,reply_to,created_at) VALUES(?,?,'character',?,?,?,?)",
          'msg_'+i+'_'+j,'probe_'+i,j?'feedrole_46':'feedrole_2','留言 '+j,j?'msg_'+i+'_0':null,first+i+j);
      }
    });
    const read=async(suffix='')=>{
      const resp=await fetch('/api/feed'+suffix);
      if(!resp.ok)throw Error('feed failed '+resp.status);
      return resp.json();
    };
    const warmup=[];
    let start;
    for(let i=0;i<4;i++){
      const t=performance.now();
      start=await read();
      warmup.push(Number((performance.now()-t).toFixed(2)));
      await new Promise(requestAnimationFrame);
    }
    const metrics=[];
    const all=db.all;
    let meter;
    db.all=function(sql,...args){
      const rows=all.call(this,sql,...args);
      if(meter){
        if(/\bFROM characters\b/i.test(sql))meter.characters+=rows.length;
        if(/\bFROM comments\b/i.test(sql))meter.commentQueries++;
        meter.allQueries++;
      }
      return rows;
    };
    try {
      for(let i=0;i<25;i++){
        meter={characters:0,commentQueries:0,allQueries:0};
        const t=performance.now(), posts=await read();
        meter.ms=Number((performance.now()-t).toFixed(2));
        if(JSON.stringify(posts)!==JSON.stringify(start))throw Error('unstable page '+i);
        metrics.push(meter);meter=null;
        await new Promise(requestAnimationFrame);
      }
    } finally {db.all=all;}
    const more=await read('?before='+start.at(-1).createdAt);
    const blocked=await read('?author=feedrole_1');
    // A relation can change without reopening the app. Test both directions.
    const update=hidden=>db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify({proactiveOff:true,rel:{hidden}}),'feedrole_40');
    update(true);
    const changed=await read();
    update(false);
    const reset=await read();
    const ids=Array.from({length:95},(_,i)=>'tie_'+String(i).padStart(3,'0')).reverse();
    db.tx(()=>{
      for(const id of [...ids].reverse())db.run(
        "INSERT INTO posts(id,author_type,author_id,content,created_at,saved) VALUES(?,'user','user',?,?,1)",
        id,'同一毫秒 '+id,first+5000);
    });
    async function ties(path){
      const hits=[];
      let last;
      for(let i=0;i<4;i++){
        const url=new URL(path,location.href);
        if(last) {
          url.searchParams.set('before',last.createdAt);
          url.searchParams.set('beforeId',last.id);
        }
        const r=await fetch(url.pathname+url.search);
        if(!r.ok)throw Error('cursor '+r.status);
        const rows=await r.json();
        hits.push(...rows.map(p=>p.id).filter(id=>id.startsWith('tie_')));
        last=rows.at(-1);
        if(!last)break;
      }
      return {returned:hits.length,unique:new Set(hits).size,ordered:hits.join(',')===ids.join(',')};
    }
    const cursors={feed:await ties('/api/feed'),angel:await ties('/api/angel/posts?tab=saved')};
    const times=metrics.map(x=>x.ms).sort((a,b)=>a-b);
    const at=p=>times[Math.ceil(times.length*p/100)-1];
    return {seed:{n,N},cursors,warmup,p50:at(50),p95:at(95),p99:at(99),metrics,visible:{
      count:start.length,first:start[0]?.id,last:start.at(-1)?.id,next:more[0]?.id,
      likes:start[0].likes,comments:start[0].comments.map(c=>[c.authorId,c.replyTo]),
      repost:start[0].repost,allowedRepost:start[1].repost?.id,blocked:blocked.length,
      afterHide:changed[0]?.id,restored:reset[0]?.id}};
  });
  result.errors=errors;
  const {metrics,...summary}=result;
  console.log(JSON.stringify({...summary,sample:metrics[0]}));
  if(process.env.FEED_OUT)writeFileSync(process.env.FEED_OUT,JSON.stringify(result,null,2)+'\n');
  assert.deepEqual(errors,[]);
  assert.deepEqual(result.visible,{count:30,first:'probe_40',last:'probe_69',next:'probe_70',
    likes:['feedrole_45'],comments:[['feedrole_46',null]],repost:null,allowedRepost:'probe_42',
    blocked:0,afterHide:'probe_41',restored:'probe_40'});
  if(process.env.FEED_BASELINE!=='1'){
    for(const cursor of Object.values(result.cursors))assert.deepEqual(cursor,{returned:95,unique:95,ordered:true});
    assert.ok(metrics.every(m=>m.commentQueries===1));
    assert.ok(metrics.every(m=>m.characters<=50));
  }
} finally {await context.close();await browser.close();srv.close();}
