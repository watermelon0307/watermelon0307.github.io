// Real local database and vector index. All rows are synthetic.
// MEMORY_STRICT_ROWS=12000 node tools/perf-test/recall-strict.e2e.mjs
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const size=Number(process.env.MEMORY_STRICT_ROWS||3200);
assert.ok(Number.isSafeInteger(size) && size>=800 && size<=100000);
const {browser,page,srv,base}=await localBrowser();
const errors=[],requests=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{if(/\/embeddings(?:[?#]|$)/.test(r.url()))requests.push(r.method());});
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for (const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_local_strict',login:'local-strict',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMem?._app(),null,{timeout:45000});
  const result=await page.evaluate(async size=>{
    const V=YWVecMem, {db}=V._app();
    V.setCfg({mode:'local'});
    const cid='strict-owner',room='strict-chat',stamp=Date.now()-86400000;
    db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
      cid,'測試',JSON.stringify({proactiveOff:true}),stamp,stamp);
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
      room,JSON.stringify([cid]),stamp,stamp,stamp);
    const rows=[
      '記得先跟我說一聲。我們在圖書館的門口見面，一起討論這本書的藍色封面。',
      '今天和朋友一起去書店，然後去公園打球。喵星人會讓我們睡回籠覺嗎？',
      '昨天騎單車走了六公里，明天早上我想要試試新的路線。',
      'ｓｅｐｔｅｍｂｅｒ 和 Janet，裡面還有最喜歡的粉紅色手帳。不開心嗎？',
      '上個星期去海邊旅行，晚上坐在沙灘看星星，想到好久以前的事。',
      '今天很開心！早餐吃蘋果，午餐想換義大利麵，可以嗎？',
      'Remember the park near the library? 編號在紅色索引卡上，記得帶 ＪＡＮＥＴ 去看看。',
      '今天下雨了，去朋友家吃飯了嗎？最近還好嗎？覺得有點累，好想休息。',
      '這裡記錄了工作和學業的規劃以及其中的重點，詳細內容看附件。',
      '跟小黑一起去了公園看花，牠一下子跑出去了，突然找不到了。',
      '不想做什麼，今晚想一個人在房間裏靜靜地讀書。',
      '今天還好嗎？什麼時候能再見面？可以傳張旅行的照片給我看看嗎？'
    ];
    db.run(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<?)
      INSERT INTO messages(id,conversation_id,sender,content,created_at)
      SELECT 's'||n,?,'user','第'||n||'頁。'||json_extract(?, '$['||(n%?)||']'),?+n FROM seq`,
      size,room,JSON.stringify(rows),rows.length,stamp);
    const start=performance.now();
    const indexed=await V.rebuild(cid);
    const build=Math.round(performance.now()-start);
    const queries=['你說今天還好嗎？要一起去圖書館？','貓咪在公園玩球嗎？','上星期和janet一起去吃飯',
      '你看到小黑嗎？','還記得我上次說的旅行計畫嗎','讀書的時候不開心怎麼辦','沙灘的星星','今天最近還好嗎今天又晴天了'];
    const opts={strict:true,conversation:room,limit:5,localOnly:true};
    const results=[],durations=[],details=queries.map(()=>[]);
    for (let round=0;round<4;round++) {
      const selected=[];
      for(const [i,q] of queries.entries()) {
        const t=performance.now();
        const hits=await V.search(cid,q,opts);
        if(round) {
          const ms=+(performance.now()-t).toFixed(1);
          durations.push(ms);
          details[i].push(ms);
        }
        if (hits.some(h=>h.conv!==room || h.type!=='msg' || h.via!=='local')) throw Error('unexpected source');
        selected.push(hits.map(h=>[h.id,h.score]));
      }
      results.push(JSON.stringify(selected));
    }
    const stop=new AbortController();
    const pending=V.search(cid,queries[0],{...opts,signal:stop.signal});
    stop.abort();
    const cancelled=(await pending).length;
    const canonical=JSON.parse(results[0]), id=canonical.flat()[0][0];
    db.run('UPDATE messages SET deleted_at=? WHERE id=?',stamp+size+1,id);
    const hits=await V.search(cid,queries[canonical.findIndex(items=>items.length)],opts);
    const hidden=!hits.some(h=>h.id===id);
    V.setEnabled(cid,false);
    const disabled=(await V.search(cid,queries[0],opts)).length;
    const sorted=durations.sort((a,b)=>a-b);
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(results[0]));
    return {size,indexed:indexed.msg,build,n:sorted.length,p50:sorted[11],p75:sorted[17],p95:sorted[22],
      byQuery:details.map(a=>a.sort((x,y)=>x-y)[1]),count:canonical.map(a=>a.length),
      signature:[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join(''),
      stable:results.every(s=>s===results[0]),cancelled,hidden,disabled};
  },size);
  console.log('Strict recall',JSON.stringify(result));
  // Archived v1.8.74 ranking for this fixture. Keep the same ordered IDs
  // and rounded scores for all eight queries in both browser engines.
  if (size===12000) assert.equal(result.signature,
    '8bc7adf49be7c561d374624594b8ae452d760f68382a6548b000428d4018eecd');
  assert.equal(result.indexed,size);
  assert.ok(result.count.filter(n=>n>0).length>=5);
  assert.ok(result.stable && result.hidden);
  assert.equal(result.cancelled,0);
  assert.equal(result.disabled,0);
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  srv.close();
}
