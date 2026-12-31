// The profile tile needs a count and the existing visitor keys, never 500 biographies.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const {page,srv,base,browser}=await localBrowser({width:370,height:740},[],{
  serve(req,res,path){
    if(/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(path)){res.writeHead(410);res.end();return true;}
  }
});
page.setDefaultTimeout(75000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,96)));
try{
  await page.addInitScript(theme=>{
    if(top!==window||location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme,quality:'low',sound:false}));
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_live',login:'live',nick:'測試'}));
    Object.defineProperty(navigator,'deviceMemory',{value:8});
  },'abyss');
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const expected=await page.evaluate(async()=>{
    const db=YWVecMemApp.db,at=Date.now();
    for(let i=0;i<500;i++){
      const id=i===7?'u_abcdefgh1234':i===8?'v_abcdefgh1234':'artist'+i;
      const name=i===2 || i===4?'沈硯':'角色'+i;
      const blocked=i%7===0?{at:1,reason:'no-reasons-in-the-index'}:i===1?{at:'0'}:undefined;
      db.run("insert into characters(id,name,kind,data,created_at,updated_at) values(?,?,?,?,?,?)",
        id,name,i===3?'npc':'custom',JSON.stringify({persona:'繪圖'.repeat(250),growth:{enabled:false},blocked}),at+i,at);
    }
    localStorage.setItem('warmth.moments',JSON.stringify({posts:[
      {id:77,by:'me',seen:['yan','cartist0','cartist1','cartist3','no-entry','me'],likes:['yan'],comments:[{by:'cabcdefgh1234'}]}
    ]}));
    const real=window.fetch.bind(window),full=await (await real('/api/characters')).text();
    const q=window.meReads={init:0,full:0,rows:[],holds:[],saved:real};
    window.fetch=async function(input,init) {
      const url=new URL(input?.url||input,location.href);
      if(url.pathname==='/api/proactive')q.init++;
      if(url.pathname!=='/api/characters')return real(input,init);
      if(!url.search)q.full++;
      if(url.searchParams.get('view')!=='friend-index')return real(input,init);
      const record={id:url.searchParams.get('since')};
      q.rows.push(record);
      if(q.fail){q.fail=false;return new Response('{}',{status:503});}
      const resp=await real(q.legacy?'/api/characters':input,init);
      const clone=await resp.clone().text();
      record.size=new TextEncoder().encode(clone).length;
      record.headers=resp.headers.get('Cache-Control');
      if(q.legacy)record.legacy=true;
      else record.value=JSON.parse(clone);
      if(q.pause){
        q.pause=false;
        await new Promise(resolve=>q.holds.push({resolve,signal:init.signal}));
      }
      return resp;
    };
    // Independent oracle from the complete, live character endpoint.
    const seen=new Set();
    let count=0;
    for(const row of JSON.parse(full)){
      if(!row?.id || !row.name || row.kind==='npc')continue;
      const key={'沈硯':'yan','江逾白':'bai','顧聞舟':'zhou'}[row.name]||'c'+row.id.replace(/[^\w]/g,'').slice(-12);
      if(seen.has(key))continue;
      seen.add(key);
      if(!row.data?.blocked)count++;
    }
    return {keys:[...seen],count,bytes:new TextEncoder().encode(full).length};
  });
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready iframe[src*="Settings.dc.html"]')?.contentDocument?.querySelector('.sh-search input'));
  const f=page.frames().find(f=>f.url().includes('Settings.dc.html'));
  const counts=async(friends,visits)=>f.waitForFunction(([friends,visits])=>
    document.querySelector('[data-a="n-friends"] b')?.textContent===String(friends) &&
    document.querySelector('[data-a="n-visits"] b')?.textContent===String(visits),[friends,visits],{timeout:9000});
  const update=(key='characters')=>page.evaluate(scope=>YWVecMemApp.bus.publish({type:'refresh',scope}),key);
  const waitForRows=(n)=>page.waitForFunction(n=>meReads.rows.length>=n,n,{timeout:6500});
  const size=()=>page.evaluate(()=>meReads.rows.length);
  await counts(expected.count,4);
  const start=await page.evaluate(()=>({full:meReads.full,rows:meReads.rows}));
  assert.equal(start.full,0,'settings must not load the complete roster');
  const first=start.rows[0];
  assert.match(first.headers,/no-store/);
  assert.deepEqual(Object.keys(first.value).sort(),['friends','keys','revision']);
  assert.equal(first.value.friends,expected.count);
  assert.deepEqual(first.value.keys,expected.keys);
  assert.ok(first.size<expected.bytes/50);
  assert.ok(!JSON.stringify(first).includes('no-reasons'));
  await page.waitForTimeout(440);
  const at=await size(),init=await page.evaluate(()=>meReads.init);
  await page.evaluate(()=>{
    for(let i=0;i<12;i++)YWVecMemApp.bus.publish({type:'refresh',scope:'characters:artist1'});
  });
  await waitForRows(at+1);
  await page.waitForTimeout(440);
  assert.equal(await size(),at+1,'coalesce per-role notifications');
  assert.equal(await page.evaluate(()=>meReads.init),init+1);
  const unchanged=await page.evaluate(()=>meReads.rows.at(-1));
  assert.equal(unchanged.id,first.value.revision);
  assert.deepEqual(unchanged.value,{revision:first.value.revision,unchanged:true});
  await page.evaluate(()=>{
    YWVecMemApp.db.run('DELETE FROM characters WHERE id=?','artist1');
    meReads.pause=true;
  });
  await update();
  await page.waitForFunction(()=>meReads.holds.length===1);
  await page.evaluate(()=>YWVecMemApp.db.run('DELETE FROM characters WHERE id=?','artist5'));
  await update('characters:artist5');
  await counts(expected.count-2,3);
  assert.equal(await page.evaluate(()=>{const h=meReads.holds[0];h.resolve();return h.signal.aborted;}),true);
  await page.waitForTimeout(150);
  await counts(expected.count-2,3);
  await page.evaluate(()=>{YWVecMemApp.db.run('DELETE FROM characters WHERE id=?','artist6');meReads.fail=true;});
  const failed=await size();
  await update();
  await waitForRows(failed+1);
  await page.waitForTimeout(430);
  await counts(expected.count-2,3);
  await update();
  await counts(expected.count-3,3);
  // Drive the runtime's native cover event. A real second app can also read
  // its own roster, so don't attribute that unrelated traffic to this frame.
  await f.evaluate(()=>dispatchEvent(new Event('wos:cover')));
  const covered=await size(),visibleReads=await page.evaluate(()=>meReads.init);
  await page.evaluate(()=>{
    YWVecMemApp.db.run('DELETE FROM characters WHERE id=?','artist9');
    for(let i=0;i<8;i++)YWVecMemApp.bus.publish({type:'refresh',scope:'characters'});
  });
  await page.waitForTimeout(570);
  assert.equal(await page.evaluate(()=>meReads.init),visibleReads);
  assert.equal(await size(),covered,'no background profile reads');
  await f.evaluate(()=>dispatchEvent(new Event('wos:uncover')));
  await counts(expected.count-4,3);
  assert.equal(await page.evaluate(()=>meReads.full),0);
  await page.evaluate(()=>{meReads.legacy=true;YWVecMemApp.db.run('DELETE FROM characters WHERE id=?','artist10');});
  await update();
  await counts(expected.count-5,3);
  await page.evaluate(()=>{meReads.legacy=false;meReads.pause=true;});
  await update();
  await page.waitForFunction(()=>meReads.holds.length===2);
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'next'}})));
  await counts('—','—');
  assert.equal(await page.evaluate(()=>{const h=meReads.holds[1];h.resolve();return h.signal.aborted;}),true);
  await page.waitForTimeout(250);
  await counts('—','—');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({full:expected.bytes,index:first.size,unchanged:unchanged.size,burst:1,hidden:0}));
}finally{await browser.close();srv.close()}
