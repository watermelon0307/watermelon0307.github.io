// Repeated push acknowledgements must not mark an unchanged SQLite save as
// dirty. Real local API and SQLite, with no notification or external server.
import {strict as assert} from 'node:assert';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.db && window.WarmthOS,null,{timeout:45000});
  const result=await page.evaluate(async()=>{
    const {db}=YWVecMemApp,run=db.run,key='yw_push_promised';
    const data=[],t=Date.now()+86400000;
    const add=(id,cid,kind='proactive')=>db.run(
      'INSERT INTO jobs(id,type,character_id,run_at,created_at) VALUES (?,?,?,?,?)',
      id,kind,cid,t,Date.now());
    add('a1','a');add('a2','a');add('b1','b');add('c1','c','reminder');
    const first={job:'a1',at:t},second={job:'b1',at:t};
    let writes=0;
    db.run=function(sql,...values){
      const r=run.call(this,sql,...values);
      if(/INSERT INTO settings/i.test(sql)&&values[0]===key)writes++;
      return r;
    };
    async function check(label,promise,want,n=1){
      const before=writes,start=performance.now();
      for(let i=0;i<n;i++){
        const r=await fetch('/api/push/promise',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({promise})});
        const j=await r.json();
        if(!r.ok||!j.ok||j.promised!==Object.keys(want).length)throw Error(label+' acknowledgement mismatch');
        const got=db.getSetting(key,{});
        if(Object.keys(got).length!==Object.keys(want).length||
          Object.entries(want).some(([k,x])=>x.job!==got[k]?.job||x.at!==got[k]?.at))throw Error(label+' saved value mismatch');
      }
      data.push({label,requests:n,writes:writes-before,elapsedMs:+(performance.now()-start).toFixed(1)});
    }
    try{
      await check('empty',{}, {},30);
      await check('invalid and wrong role',{z:first,c:{job:'c1'},x:{job:'missing'}},{});
      await check('add two',{a:{job:'a1',at:1},b:second},{a:first,b:second});
      await check('reordered and repeated',{b:second,a:first},{a:first,b:second},30);
      db.run('UPDATE jobs SET run_at=? WHERE id=?',t+30000,'a1');
      await check('same id rescheduled',{b:second,a:first},{a:{...first,at:t+30000},b:second});
      await check('job replaced',{a:{job:'a2'},b:second},{a:{job:'a2',at:t},b:second});
      db.run("UPDATE jobs SET status='cancelled' WHERE id='b1'");
      await check('cancelled job',{a:{job:'a2'},b:second},{a:{job:'a2',at:t}});
      await check('clear',{}, {});
      await check('already clear',{}, {},30);
      return {data,writes,requests:data.reduce((n,d)=>n+d.requests,0)};
    }finally{db.run=run;}
  });
  const baseline=process.env.PUSH_BASELINE==='1';
  assert.deepEqual(errors,[]);
  assert.deepEqual(result.data.map(x=>x.writes),baseline?result.data.map(x=>x.requests):[0,0,1,0,1,1,1,1,0]);
  const report={engine:browser.version(),baseline,...result,errors};
  console.log('push acknowledgement writes',result.writes,'for',result.requests,'requests');
  if(process.env.PUSH_OUT)writeFileSync(process.env.PUSH_OUT,JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();srv.close();}
