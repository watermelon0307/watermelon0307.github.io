// Use the production decoder, sql.js and current embedded catalog on a loopback origin.
// Only the test response exposes these private functions. No user data or profile is used.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readFileSync,writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const legacy=process.env.CATALOG_BASELINE==='1', runs=Number(process.env.CATALOG_RUNS||20);
assert.ok(Number.isInteger(runs) && runs>=1 && runs<=100);
const source=readFileSync(fileURLToPath(new URL('../../index.app.js',import.meta.url)),'utf8');
import {readLibrary} from '../roles/library.mjs';
const {bytes,cards}=readLibrary(source);
const digest=createHash('sha256').update(JSON.stringify(cards)).digest('hex');
const report={runs,legacy,bytes:bytes.length,cards:cards.length,sha256:digest};
const {page,base,browser,srv}=await localBrowser();
const errors=[],templateErrors=[];
page.on('pageerror',error=>{errors.push(error.message);console.error(error.message.slice(0,130));});
page.on('console',msg=>{
  if (msg.type()!=='error' || msg.text().includes('Failed to load resource')) return;
  // WebKit logs this Chromium keyboard hint as a console error before any
  // app script runs. Keep all other console and page errors fatal.
  if (process.env.CHECK_WEBKIT==='1'&&msg.text()==='Viewport argument key "interactive-widget" not recognized and ignored.') return;
  if (/attribute .*\{\{/.test(msg.text())) templateErrors.push(msg.text());
  else errors.push(msg.text().slice(0,150));
});
try {
  await page.route(/\/index\.app\.js(?:\?.*)?$/,route=>route.fulfill({status:200,contentType:'text/javascript',
    body:source+'\n;window.__catalogQa={load:()=>Bn("official-characters.json"), init:()=>wosAddOfficials(YWVecMemApp,false), get pairs(){return typeof ywRosterRelations==="function" ? ywRosterRelations(YWVecMemApp) : wosLibRel}, edit:uf};\n'}));
  await page.addInitScript(base=>{
    if (location.origin!==base) return;
    // Match the existing localhost fixture in perf.mjs. All remote services
    // are disabled. This exercise only loads the application's local database.
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}), set(){}});
    if(top!==window) return;
    sessionStorage.setItem('warmth.intro.session','1');
    // This check inserts previously uninstalled pairs directly into SQLite.
    localStorage.setItem('warmth.roles.preload','1');
    for(const [key,value] of Object.entries({'warmth.intro.v2':1,'warmth.intro.seen':1,'warmth.beta.welcome.v1':1,
      'warmth.guide.offer.v1':1,'warmth.create.auto':'off',yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})}))localStorage.setItem(key,String(value));
  },base);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>window.__catalogQa && window.YWVecMemApp?.db && window.WarmthFluid && window.WarmthOS?.visible,
    null,{timeout:45000}).catch(async error=>{
      console.log(await page.evaluate(()=>({url:location.protocol+' '+location.pathname,qa:!!window.__catalogQa,local:!!window.__yuwenLocal, db:!!window.YWVecMemApp?.db,app:!!window.WarmthOS,fluid:!!window.WarmthFluid,boot:document.getElementById('boot')?.textContent?.slice(0,80)})));
      throw error;
    });
  report.equivalence=await page.evaluate(async legacy=>{
    const api=window.__catalogQa;
    async function signature(result) {
      const rows=await result;
      const data=new TextEncoder().encode(JSON.stringify(rows));
      const sum=await crypto.subtle.digest('SHA-256',data);
      return Array.from(new Uint8Array(sum),v=>v.toString(16).padStart(2,'0')).join('');
    }
    const hashes={normal:await signature(api.load())};
    if(!legacy) {
      const decoder=Object.getOwnPropertyDescriptor(Uint8Array,'fromBase64'), atob=window.atob;
      try {
        Object.defineProperty(Uint8Array,'fromBase64',{value:undefined,configurable:true});
        hashes.webview=await signature(api.load());
        window.atob=undefined;
        hashes.fallback=await signature(api.load());
      } finally {
        window.atob=atob;
        if(decoder) Object.defineProperty(Uint8Array,'fromBase64',decoder);
        else delete Uint8Array.fromBase64;
      }
    }
    const isolated=await api.load();isolated[0].name='test-only change';
    hashes.next=await signature(api.load());
    return hashes;
  },legacy);
  for(const hash of Object.values(report.equivalence)) assert.equal(hash,digest);
  report.reads=await page.evaluate(()=>{
    const qa=window.__catalogQa, db=YWVecMemApp.db;
    const before=db.get('SELECT COUNT(*) n FROM characters').n;
    const stats={before,get:0,all:0,full:0,queries:0};
    const saved={get:db.get,all:db.all};
    try {
      for(const type of ['get','all'])db[type]=function(sql,...args){
        if(/\bcharacters\b/i.test(sql)) {
          stats[type]++;stats.queries++;
          if(/SELECT\s+\*\s+FROM\s+characters/i.test(sql))stats.full++;
        }
        return saved[type].call(this,sql,...args);
      };
      qa.init();
    }finally{Object.assign(db,saved);}
    stats.after=db.get('SELECT COUNT(*) n FROM characters').n;
    return stats;
  });
  assert.equal(report.reads.before,report.reads.after);
  if(legacy) assert.ok(report.reads.full>1);
  else {assert.equal(report.reads.full,0);assert.equal(report.reads.queries,1);}
  report.timings=await page.evaluate(async runs=>{
    const qa=window.__catalogQa;
    const measure=async fn=>{
      const ms=[];
      await fn();
      for(let i=0;i<runs;i++){
        await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
        const t=performance.now();
        await fn();
        ms.push(+(performance.now()-t).toFixed(1));
      }
      const sorted=ms.toSorted((a,b)=>a-b),p=n=>sorted[Math.ceil(n*ms.length)-1];
      return {p50:p(.5),p95:p(.95),p99:p(.99),ms};
    };
    return {decode:await measure(qa.load),links:await measure(qa.init)};
  },runs);
  report.relations=await page.evaluate(()=>{
    const app=YWVecMemApp, db=app.db, qa=window.__catalogQa;
    const [a,b,label]=qa.pairs.find(([a,b,label,back])=>a!==b && label && back &&
      !db.get('SELECT id FROM characters WHERE id IN (?,?)',a,b));
    const insert=id=>db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'official','{}',1,1)",id,'本機驗證');
    const get=(a,b)=>db.get("SELECT description v FROM relations WHERE a=? AND b=?",a,b)?.v;
    const count=()=>db.get("SELECT COUNT(*) n FROM relations WHERE a IN (?,?) AND b IN (?,?)",a,b,a,b).n;
    insert(a);qa.init();
    const missing=count()===0;
    insert(b);
    db.run("INSERT INTO relations(a,b,description) VALUES(?,?,?)",b,a,'我寫的介紹');
    qa.init();
    const forward=get(a,b)===label.slice(0,200),reverse=get(b,a)==='我寫的介紹';
    qa.init();
    const once=count()===2;
    qa.edit(app,a,b,'圖書館同事','校刊編輯');
    qa.init();
    const edited=get(a,b)==='圖書館同事' && get(b,a)==='校刊編輯';
    qa.edit(app,a,b,'','');
    const removed=count()===0;
    return {missing,forward,reverse,once,edited,removed};
  });
  assert.deepEqual(report.relations,{missing:true,forward:true,reverse:!legacy,once:true,edited:true,removed:true});
  if (!legacy) {
    report.diagnostics=await page.evaluate(()=>{
      const data=WarmthFluid.snapshot();
      return [data.catalog?.n,data['catalog-links']?.n];
    });
    assert.ok(report.diagnostics.every(count=>count>=runs));
  }
  await page.waitForFunction(()=>document.querySelector('.wos-win.ready iframe[src*="Home.dc"]')?.contentWindow?.WOS?.instance?.(),null,{timeout:30000});
  report.svg=await page.evaluate(()=>{
    const doc=document.querySelector('.wos-win.ready iframe[src*="Home.dc"]').contentDocument;
    const all=[...doc.querySelectorAll('svg path[d]')].map(node=>node.getAttribute('d'));
    return {paths:all.length,invalid:all.filter(d=>d.includes('{{')).length};
  });
  // Switch the actual clock face and verify SVG transforms on the rendered
  // hands. Removing invalid early bindings must not remove the dynamic paths.
  const home=page.frames().find(f=>new URL(f.url()||'about:blank').pathname.endsWith('/Home.dc.html'));
  assert.ok(home);
  await home.evaluate(()=>{
    const instance=WOS.instance(), clock=instance.state.wl.find(w=>w.k==='clock');
    if (!clock) instance.wAdd('clock','s');
  });
  await home.waitForFunction(()=>WOS.instance().state.wl.some(w=>w.k==='clock'));
  await home.evaluate(()=>{
    const instance=WOS.instance();
    instance.setState({wl:instance.state.wl.map(w=>w.k==='clock'?{...w,c:{...w.c,face:'analog',sec:true}}:w)});
  });
  await home.waitForFunction(()=>document.querySelectorAll('.cka path[transform^="rotate("]').length>=3);
  report.hands=await home.evaluate(()=> {
    const hands=[...document.querySelectorAll('.cka path[transform]')].filter(el=>el.getAttribute('transform').startsWith('rotate('));
    return hands.filter(el=>el.transform.baseVal.numberOfItems===1 &&
      Number.isFinite(el.transform.baseVal.getItem(0).angle) && el.getTotalLength()>0).length;
  });
  assert.ok(report.hands>=3);
  report.svg.warnings=templateErrors.length;
  assert.ok(report.svg.paths>0 && report.svg.invalid===0);
  if (!legacy) assert.deepEqual(templateErrors,[]);
  assert.deepEqual(errors,[]);
  if(process.env.CATALOG_OUT) writeFileSync(process.env.CATALOG_OUT,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({cards:report.cards,reads:report.reads,relations:report.relations,
    p95:[report.timings.decode.p95,report.timings.links.p95]}));
}finally{await browser.close();srv.close();}
