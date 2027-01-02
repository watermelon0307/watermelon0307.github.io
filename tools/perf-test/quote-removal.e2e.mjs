// Check real WASM SQLite, not a query count estimate. No requests to remote services.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
try {
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  const start='e.scheduler.start(5e3)';
  assert.equal(source.split(start).length,2);
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source.replace(start,'(window.bootFixture=e)')+
      '\nwindow.quoteLab={ywCatchups,ywQuoteFind,tnA,rRA};'}));
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'quoted_fixture',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.quoteLab&&window.bootFixture&&window.WarmthOS?.homeReady&&window.WarmthTasks?.run,null,{timeout:45000});
  const count=Number(process.env.QUOTE_ROWS||8192);
  assert.ok(Number.isInteger(count)&&count>=1000&&count<=100000);
  const result=await page.evaluate(async rows=>{
    const e=YWVecMemApp,{db}=e,p=quoteLab;
    await p.ywCatchups.get(db)?.result;
    const now=Date.now()-rows-2000;
    for (const id of ['archive','other'])db.run(
      "INSERT INTO conversations(id,type,members,settings,created_at) VALUES (?,'direct','[\"speaker\"]','{}',1)",id);
    db.run('WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<?) '+
      'INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) '+
      "SELECT 'm_old'||i,'archive','speaker','text','無關的訊息',"+
      "CASE WHEN i%293=0 THEN '{\"quote\":{\"id\":\"m_else\"}}' ELSE '{}' END,?+i FROM seq",rows,now);
    const write=(id,meta={},sender='speaker',conv='archive',deleted=null,kind='text',content='保留這句')=>db.run(
      "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at,deleted_at) VALUES (?,?,?,?,?,?,?,?)",
      id,conv,sender,kind,content,typeof meta==='string'?meta:JSON.stringify(meta),now+rows+10,deleted);
    const target={id:'m_source',text:'要清掉',part:'要清',type:'partial',sender:'user'};
    const other={id:'m_else',text:'這一則要留下',sender:'user'};
    write('m_source',{},'user');
    write('m_one',{quote:target});
    write('m_many',{quote:other,quotes:[other,target]});
    write('m_oldkey',JSON.stringify({quote:target}).replace('quote','\\u0071uote'));
    write('m_other',{quote:target},'speaker','other');
    write('m_removed',{quote:target},'speaker','archive',now+1);
    write('m_ignored',{msg:target});
    write('m_image',{screen:true,ocr:'PRIVATE_OCR',caption:'私人畫面'},'user','archive',null,'image');
    write('m_text',{screen:true},'user','archive',null,'text','畫面上的測試字串');
    write('m_regular',{},'user','archive',null,'text','普通訊息的字串');
    const oldAll=db.all;
    let lookup;
    db.all=function(sql,...params) {
      if(sql.includes('instr(meta, ?')&&params.some(x=>String(x).includes('m_source')))lookup=[sql,params];
      return oldAll.apply(this,arguments);
    };
    const events=[];
    const off=e.bus.subscribe(evt=>{if(evt.type==='message_update')events.push(evt.message.id);});
    try{
      const res=await fetch('/api/messages/m_source',{method:'DELETE'});
      if(!res.ok || !(await res.json()).ok)throw Error('delete failed '+res.status);
    }finally{off();db.all=oldAll;}
    if(!lookup)throw Error('missing quote lookup');
    const [sql,params]=lookup;
    const plan=db.all('EXPLAIN QUERY PLAN '+sql,...params).map(x=>x.detail).join(' ');
    const laps=[];
    for(let i=0;i<13;++i){
      const t=performance.now();
      db.all(sql,...params);
      laps.push(performance.now()-t);
    }
    const get=id=>JSON.parse(db.get('SELECT meta FROM messages WHERE id=?',id).meta);
    const auto=p.rRA([{},...['ordinary','screen','recalled','visit','noMem'].map(k=>({
      kind:'text',id:k,sender:'user',meta:{[k]:true}
    }))]);
    return {
      rows,plan,median:laps.sort((a,b)=>a-b)[6],events:events.sort(),
      cleared:[get('m_one').quote,get('m_many').quotes[1],get('m_oldkey').quote].every(q=>q.gone==='deleted'&&q.text===''&&!q.part),
      kept:[get('m_many').quotes[0].text,get('m_other').quote.text,get('m_removed').quote.text,get('m_ignored').msg.text],
      auto:auto.map(x=>x.id),
      typed:p.tnA(e,'archive','m_image','PRIVATE_OCR'),
      hidden:p.ywQuoteFind(e,'archive','畫面上的測試字串'),
      regular:p.ywQuoteFind(e,'archive','普通訊息的字串')?.id
    };
  },count);
  assert.deepEqual(errors,[]);
  console.log('Quote lookup',result.rows,result.plan,'median ms',result.median);
  assert.deepEqual(result.events,['m_many','m_oldkey','m_one']);
  assert.equal(result.cleared,true);
  assert.deepEqual(result.kept,['這一則要留下','要清掉','要清掉','要清掉']);
  assert.deepEqual(result.auto,['ordinary']);
  assert.equal(result.typed.text,'[畫面分享]');
  assert.ok(!result.typed.part);
  assert.equal(result.hidden,null);
  assert.equal(result.regular,'m_regular');
  assert.match(result.plan,/idx_messages_quotes/);
} finally {await browser.close();srv.close()}
