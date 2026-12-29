// Only the disposable top document loses a scheduler wakeup. Real SQL,
// role loading, renderer, home and offline shell are left intact.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const baseline=process.env.WATCH_BASE==='1';
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_render',login:'probe',nick:'測試'})
    })) localStorage.setItem(k,v);
    const fault=new URL(location.href).searchParams.get('fault');
    const trace=window.trace={fault,ready:0,home:0,sent:0,lost:0};
    window.addEventListener('warmth:startup-ready',()=>{trace.ready++;});
    document.addEventListener('wos:home-ready',()=>{trace.home++;});
    const Base=window.MessageChannel;
    window.MessageChannel=class extends Base {
      constructor(){
        super();
        const send=this.port2.postMessage.bind(this.port2);
        this.port2.postMessage=(value,...args)=>{
          if(value!==null||typeof this.port1.onmessage!=='function')return send(value,...args);
          trace.sent++;
          if(fault==='normal'||(fault!=='silent'&&trace.lost))return send(value,...args);
          trace.lost++;
          if(fault==='throw')throw new DOMException('test port is closed','InvalidStateError');
          if(fault==='late')setTimeout(()=>send(value,...args),1400);
        };
      }
    };
  });
  for(const fault of baseline?['lost']:['normal','lost','silent','late','throw']){
    await page.goto(base+'/index.html?from=intro&fault='+fault,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS&&window.YWVecMemApp?.db,null,{timeout:30000});
    if(baseline)await page.waitForTimeout(2500);
    else {
      await page.waitForFunction(()=>WarmthOS.homeReady&&WarmthOS.visible,null,{timeout:15000});
      if(fault==='late')await page.waitForTimeout(1600);
    }
    const result=await page.evaluate(()=>({
      ...trace,source:typeof window.EventSource,loaded:WarmthOS.homeReady,document:document.readyState,
      children:document.getElementById('root').children.length,
      control:!!document.querySelector('.cy-boot,.ui-boot,.yid-gate'),
      stuck:!!document.querySelector('#wos-stuck,#yw-write-failure'),
      saved:YWVecMemApp.db.getSetting('kept')
    }));
    console.log(result);
    assert.ok(result.sent>=1);
    if(fault!=='normal') assert.ok(result.lost>0);
    if(baseline){
      assert.equal(result.children,0);
      assert.equal(result.loaded,false);
    }else{
      assert.ok(result.loaded&&result.children>0&&!result.control&&!result.stuck);
      assert.equal(result.ready,1);
      assert.equal(result.home,1);
      if(fault==='normal')await page.evaluate(async()=>{
        YWVecMemApp.db.setSetting('kept','unchanged');
        await __yuwenLocal.flush();
      });
      else assert.equal(result.saved,'unchanged');
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
