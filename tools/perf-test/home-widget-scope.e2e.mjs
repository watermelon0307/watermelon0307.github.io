// Exercise Home's real widget list, selected reads and cross-frame storage events.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
const errors=[];
page.setDefaultTimeout(40000);
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.home.widgets',JSON.stringify({v:1,seq:1,list:[]}));
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_widget',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  await home.waitForFunction(()=>!!window.WOS?.instance()?.tick);
  await home.waitForFunction(()=>WOS.instance().homeVisible());
  const data=await home.evaluate(async()=>{
    const i=WOS.instance(),ls=localStorage;
    const spin=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const until=async fn=>{
      const start=performance.now();
      while(!fn()){if(performance.now()-start>8000)throw Error('Home did not settle');await spin()}
    };
    const data={
      'warmth.msg':JSON.stringify({convs:{
        active:{msgs:[{text:'OLD'.repeat(80000),at:1},{text:'river',at:400}]},
        hidden:{block:true,msgs:[{text:'PRIVATE',at:800}]},
        archive:{arch:true,msgs:[{text:'HIDDEN',at:1200}]},
        other:{msgs:[{text:'a'.repeat(100),at:200}]}
      }}),
      'warmth.coins':'243',
      'warmth.coinlog':JSON.stringify([{n:'first',amt:3},{n:'long'.repeat(16000),amt:4}]),
      'warmth.neon.save':JSON.stringify({v:1,day:12,min:333,coin:678,other:'city'.repeat(32000)}),
      'warmth.neon.citizen':JSON.stringify({name:'local'}),
      'warmth.listen':JSON.stringify({at:Date.now(),who:'lo'})
    };
    for(const [key,value] of Object.entries(data))ls.setItem(key,value);
    const get=Storage.prototype.getItem, parse=JSON.parse;
    const probe=fn=>{
      const reads=[],parsed=[];
      Storage.prototype.getItem=function(k){if(k in data)reads.push(k);return get.apply(this,arguments)};
      JSON.parse=function(v){if(typeof v==='string' && v.length>40000)parsed.push(v.length);return parse.apply(this,arguments)};
      try{fn();return {reads,parsed}}finally{Storage.prototype.getItem=get;JSON.parse=parse}
    };
    const reader=()=>i._readWidgets();
    const empty=probe(()=>{for(let n=0;n<12;n++)reader()});
    const sms=()=>i.smsRows(5);
    const changed=()=>i.state.wl.some(w=>w.k==='sms');
    i.wAdd('sms','m');
    await until(changed);
    await spin();await spin();
    const automatic=sms()[0]?.text==='river';
    reader();await spin();
    const list=sms().map(r=>r.k);
    const retained=JSON.stringify(i.state.ext||{}).length;
    const idle=probe(reader);
    const event=probe(()=>i._onSt({key:'warmth.unrelated'}));
    ls.setItem('warmth.msg',data['warmth.msg'].replace('river','ocean'));
    const edit=probe(()=>i._onSt({key:'warmth.msg'}));
    await spin();await spin();
    const revised=sms()[0]?.text;
    i.wAdd('wallet','s');
    await until(()=>i.state.wl.some(w=>w.k==='wallet'));
    await spin();reader();await spin();
    const wallet=i.state.ext?.coins;
    const log=probe(()=>{
      ls.setItem('warmth.coinlog',data['warmth.coinlog'].replace('first','later'));
      reader();
    });
    await spin();await spin();
    const latest=i.state.ext?.clog?.[0]?.n;
    for(const k of ['sms','wallet']){
      i.wRm(i.state.wl.find(w=>w.k===k).id);
      await until(()=>!i.state.wl.some(w=>w.k===k));
    }
    await spin();
    const removed=probe(reader);
    await spin();
    const cleared=!sms().length && i.state.ext?.coins==null;
    const preserved=ls.getItem('warmth.msg')===data['warmth.msg'].replace('river','ocean');
    return {empty:empty.reads.length,parseBytes:empty.parsed.reduce((a,b)=>a+b,0),automatic,list,retained,
      idle:idle.reads,idleParses:idle.parsed.length,unrelated:event.reads.length,edit:edit.parsed.length,
      revised,wallet,log:log.parsed.length,latest,removed:removed.reads.length,cleared,preserved};
  });
  console.log('Widget inputs',data);
  const {retained,...rest}=data;
  assert.deepEqual(rest,{empty:0,parseBytes:0,automatic:true,list:['active','other'],
    idle:['warmth.msg'],idleParses:0,unrelated:0,edit:1,revised:'ocean',wallet:243,log:1,
    latest:'later',removed:0,cleared:true,preserved:true});
  assert.ok(retained<4096);
  const sources=await home.evaluate(async()=>{
    const i=WOS.instance(), ls=localStorage;
    const until=async fn=>{
      const start=performance.now();
      while(!fn()){
        if(performance.now()-start>12000)throw Error('Widget update not delivered');
        await new Promise(resolve=>setTimeout(resolve,20));
      }
    };
    const snapshot=()=>{
      const get=Storage.prototype.getItem, calls=[];
      Storage.prototype.getItem=function(k){
        if(['warmth.neon.save','warmth.neon.citizen','warmth.bottle.wx','warmth.local.locate.v1','warmth.listen'].includes(k))calls.push(k);
        return get.apply(this,arguments);
      };
      try{i._readWidgets();return calls.sort()}finally{Storage.prototype.getItem=get}
    };
    const weather=src=>ls.setItem('warmth.bottle.v1',JSON.stringify({v:1,src,city:{name:'測試市',lat:25.03,lon:121.57}}));
    weather('real');
    i.wAdd('wx','s');
    await until(()=>window.WBCore && i.state.wxv?.src==='real');
    const real=snapshot();
    weather('neon');
    const city=snapshot();
    await until(()=>i.state.wxv?.src==='neon');
    i.wAdd('neon','s');
    await until(()=>i.state.ext?.ns?.day===12 && i.state.ext?.cz?.name==='local');
    const common=snapshot();
    const nativeParse=JSON.parse;
    let changedCityParses=0;
    const save=ls.getItem('warmth.neon.save');
    try{
      JSON.parse=function(raw){if(typeof raw==='string' && raw.length>80000)changedCityParses++;return nativeParse.apply(this,arguments)};
      ls.setItem('warmth.neon.save',save.replace('"min":333','"min":334'));
      snapshot();
    }finally{JSON.parse=nativeParse}
    await until(()=>i.state.ext?.ns?.min===334 && i.state.wxv?.sub?.includes('05:34'));
    // A real storage notification from another browsing context.
    const old=ls.getItem('warmth.neon.save');
    window.top.localStorage.setItem('warmth.neon.save',old.replace('"day":12','"day":13'));
    await until(()=>i.state.ext?.ns?.day===13);
    i.wAdd('listen','s');
    await until(()=>i.state.ext?.listen?.who==='lo');
    const active=snapshot();
    for(const k of ['listen','wx','neon']){
      i.wRm(i.state.wl.find(w=>w.k===k).id);
      await until(()=>!i.state.wl.some(w=>w.k===k));
    }
    await until(()=>!i.state.ext?.listen && !i.state.ext?.ns);
    const cleared=snapshot();
    return {real,city,common,active,cleared,changedCityParses};
  });
  console.log('Weather and city',sources);
  assert.deepEqual(sources,{
    real:['warmth.bottle.wx','warmth.local.locate.v1'],
    city:['warmth.neon.save'],
    common:['warmth.neon.citizen','warmth.neon.save'],
    active:['warmth.listen','warmth.neon.citizen','warmth.neon.save'],
    cleared:[],changedCityParses:1
  });
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
