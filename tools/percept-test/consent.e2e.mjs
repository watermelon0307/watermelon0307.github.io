// Drive the release controls with a local native bridge that only records calls.
// The secondary tab uses the same identity/storage partition and cannot request
// permissions, access real services, or send a message.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{
  serve(req,res,path){
    if(path!=='consent-test.html')return;
    res.writeHead(200,{'content-type':'text/html;charset=utf-8'});
    res.end(`<!doctype html><script src="yw-idn.js"></script><script src="yw-percept.js"></script>
      <script src="yw-device.js"></script><script src="yw-percept-collect.js"></script>
      <iframe src="os/Percept.html"></iframe>`);
    return true;
  }
});
const errors=[];
async function open(target){
  target.on('pageerror',e=>errors.push(e.message));
  await target.goto(base+'/consent-test.html');
  await target.waitForFunction(()=>window.YWPerceptCollect?.native() && window.calls?.sync.length);
}
try {
  await context.addInitScript(()=>{
    if(top!==window)return;
    localStorage.setItem('__warmth_origin_owner_v1','root_fixture');
    localStorage.setItem('yowen_session',JSON.stringify({id:'consent_fixture'}));
    const q=window.calls={sync:[],asks:[],loc:0};
    window.Capacitor={isNativePlatform:()=>true,Plugins:{WarmthPercept:{
      async configure(value){q.sync.push(value);},
      async requestPermissions(value){q.asks.push(value.sources);return {ok:true};},
      async drain(){return {items:[]};},
      addListener(_name,fn){window.pushReading=fn;}
    }}};
    Object.defineProperty(navigator,'geolocation',{value:{
      getCurrentPosition(){q.loc++;throw Error('unexpected real position request');}
    }});
    window.YWPerceptChars=()=>[{id:'alpha',name:'角色 A'},{id:'beta',name:'角色 B'}];
  });
  await open(page);
  const other=await context.newPage();
  await open(other);
  const panel=page.frameLocator('iframe');
  const click=sel=>panel.locator(sel).evaluate(el=>el.click());
  const asks=target=>target.evaluate(()=>calls.asks);
  assert.deepEqual(await page.evaluate(()=>calls.sync.at(-1)),{sources:[],places:[]});
  await click('[data-id="steps"]');
  await click('[data-id="battery"]');
  await panel.locator('#share').selectOption('id:beta');
  assert.deepEqual(await page.evaluate(()=>[YWPercept.settings().on,YWPercept.settings().who]),[false,['beta']]);
  assert.equal((await page.evaluate(()=>YWPerceptCollect.request(['steps']))).code,'off');
  assert.equal((await page.evaluate(()=>YWPerceptCollect.markPlace('測試'))).ok,false);
  assert.deepEqual(await asks(page),[]);
  await click('#master');
  assert.deepEqual(await asks(page),[['steps']]);
  await other.waitForFunction(()=>YWPercept.enabled('steps') && YWPercept.settings().who[0]==='beta');
  assert.deepEqual(await asks(other),[]);
  assert.equal((await page.evaluate(()=>YWPerceptCollect.request(['steps','heart']))).code,'off');
  assert.deepEqual(await asks(page),[['steps']]);
  await page.evaluate(()=>pushReading({source:'battery',value:{level:8,charging:false}}));
  await other.waitForFunction(()=>YWPercept.note('beta').includes('8%'));
  assert.equal(await other.evaluate(()=>YWPercept.note('alpha')),'');
  console.log('✓ source selection while off records preferences only, one explicit request, only designated role can read');
  await other.evaluate(()=>YWDevice.privacy.pauseAll(true));
  await page.waitForFunction(()=>YWPercept.status().paused && !calls.sync.at(-1).sources.length);
  await click('[data-id="heart"]');
  await page.evaluate(()=>pushReading({source:'battery',value:{level:2,charging:false}}));
  assert.equal(await page.evaluate(()=>YWPercept.note('beta')),'');
  assert.equal((await page.evaluate(()=>YWPerceptCollect.request(['heart']))).code,'off');
  assert.deepEqual(await asks(page),[['steps']]);
  await other.waitForFunction(()=>YWPercept.settings().src.heart?.on);
  await other.evaluate(()=>YWDevice.privacy.pauseAll(false));
  await page.waitForFunction(()=>!YWPercept.status().paused&&YWPercept.enabled('heart'));
  assert.match(await page.evaluate(()=>YWPercept.note('beta')),/8%/);
  assert.deepEqual(await asks(other),[]);
  assert.equal(await page.evaluate(()=>calls.loc),0);
  console.log('✓ cross-tab pause cancels collection and ignores late callbacks, resume preserves intentional choices');
  await click('#master');
  await other.waitForFunction(()=>!YWPercept.settings().on && !calls.sync.at(-1).sources.length);
  await page.reload();
  assert.deepEqual(await page.evaluate(()=>[YWPercept.enabled('steps'),YWPercept.settings().who,calls.asks]),[false,['beta'],[]]);
  await other.evaluate(()=>YWPercept.wipe());
  await page.waitForFunction(()=>YWPercept.settings().who==='auto'&&!YWPercept.status().sources.some(s=>s.on));
  assert.deepEqual(await page.evaluate(()=>[YWPercept.status().wakes,YWPercept.status().reads]),[[],[]]);
  assert.deepEqual(errors,[]);
  console.log('✓ reload and remote wipe leave no active sensors or queued notes');
} finally {await browser.close();srv.close();}
