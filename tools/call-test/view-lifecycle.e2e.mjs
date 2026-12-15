// Real call controller and both view adapters, controlled character responses
// and a renderer ownership probe. No live model, mic or cloud connection.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const baseline=process.env.CALL_VIEW_BASELINE==='1';
const {browser,context,page,base,srv}=await localBrowser();
const errors=[];
try{
  page.on('pageerror',err=>errors.push(err.message));
  await page.route(base+'/__calls.html',route=>route.fulfill({contentType:'text/html',body:'<main id="root"></main>'}));
  // The iframe uses a local stage probe. No model or personal file is loaded.
  await page.route('**/os/avatar-stage.html?mode=call',route=>route.fulfill({
    contentType:'text/html',body:`<!DOCTYPE html><script>
      const q=parent.qa;
      window.YWAvatars={update(id){q.moves.push(id);}};
      window.YWAvatarStage={
        expressions:[],pause(v){q.pauses.push(v);},emotion(){},level(){},talk(){},quiet(){},
        react(){},config(){},inset(){},destroy(){q.disposals++;},
        open(id){
          q.opens.push(id);
          q.move=this.onmove;
          q.ready=this.onstate;
          if(id==='bad')return Promise.reject(Error('controlled loading failure'));
          this.onstate({state:'ready'});
          return Promise.resolve(true);
        }
      };
    </script>`
  }));
  await page.goto(base+'/__calls.html');
  await page.evaluate(()=>{
    localStorage.setItem('yw_call_hum','off');
    localStorage.setItem('yw_call_idle','off');
    const root=document.getElementById('root');
    const q=window.qa={reads:0,version:1,urls:[],renders:[],open:new Set(),pending:new Map(),stopped:[],levels:0};
    const select=document.querySelector.bind(document);
    document.querySelector=s=>{if(s==='.call')q.reads++;return select(s);};
    const actor=id=>({id,name:'角色',data:{stage:{type:'live2d',model:'version-'+q.version},voice:{provider:'browser'}}});
    q.change=()=>{
      const el=document.createElement('span');
      el.textContent='通知';
      root.append(el);
      el.remove();
    };
    q.begin=(id,who='role')=>{
      let el=root.querySelector('.call');
      if(!el){
        el=document.createElement('div');el.className='call';
        el.innerHTML='<div class="blur-bg"></div><div class="top"><h2>通話</h2></div>';
        root.append(el);
        window.YWCall.view?.(el);
      }
      const x={id,ch:{id:who,data:{voice:{provider:'browser'}}},line(){},mine(){},toast(){},typing(){},mic(){}};
      window.YWCall.speak(x,'');
      q.change();
    };
    window.fetch=async(url,options={})=>{
      const path=String(url);
      q.urls.push(path);
      if(path==='/api/characters')return Response.json([actor('role')]);
      if(!path.startsWith('/api/characters/'))throw Error('Unexpected route: '+path);
      const id=decodeURIComponent(path.slice('/api/characters/'.length));
      if(id==='slow')await new Promise(resolve=>q.pending.set(id,{resolve,signal:options.signal}));
      return Response.json(actor(id));
    };
    window.YWLive2D={
      supported:()=>true,isLive2D:()=>true,
      mount(el,opts){
        if(!el.isConnected)throw Error('Detached host');
        const key=q.renders.length;
        q.renders.push(opts.stage.model);q.open.add(key);
        const h={state:'ready',_visible:true,opts,setBaseEmotion(){},resize(){},speakLevel(){q.levels++;},
          speakEnd(){},react(){},pause(){h._visible=false;},resume(){h._visible=true;},
          destroy(){if(!q.open.delete(key))throw Error('double free');q.stopped.push(key);}};
        queueMicrotask(()=>opts.onState({state:'ready'}));
        return h;
      }
    };
  });
  for(const src of ['yw-call-monitor.js','yw-call-l2d.js','yw-call-avatar.js'])await page.addScriptTag({url:base+'/'+src});
  await page.waitForTimeout(400); // Let the legacy observer settle before counting unrelated mutations.
  const report=await page.evaluate(async baseline=>{
    const q=window.qa,C=window.YWCall;
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const until=async f=>{
      const t=Date.now();
      while(!f()){
        if(Date.now()-t>5000)throw Error('Timeout '+f+' '+JSON.stringify({reads:q.reads,urls:q.urls,renders:q.renders}));
        await wait(15);
      }
    };
    q.reads=0;
    for(let n=0;n<4;n++){q.change();await wait(370);}
    const idleReads=q.reads;
    q.begin('a');
    await until(()=>q.open.size===1);
    const firstReads=q.urls.slice();
    C.stop('wrong-id');
    const unrelatedStop=q.open.size;
    C.stop('a');
    await wait(25);
    const liveAfterHangup=q.open.size;
    q.version=2;
    q.begin('b');
    await wait(440);
    const afterEdit=q.renders.slice(),during=q.open.size;
    C.stop('b');
    q.begin('c','slow');
    await until(()=>q.pending.has('slow'));
    C.stop('c');
    const pending=q.pending.get('slow'),aborted=!!pending.signal?.aborted;
    pending.resolve();
    await wait(80);
    const lateMount=q.renders.length-afterEdit.length;
    q.begin('d');
    await wait(520);
    const node=document.querySelector('.call');
    node.remove();
    C.view?.(null);
    await wait(50);
    const afterRemoval=[C.state.id,q.open.size];
    await wait(650);
    q.begin('e');
    await until(()=>q.open.size===1);
    let transitions;
    if (!baseline) {
      const bind=model=>{
        localStorage.setItem('warmth.avatar.bind',JSON.stringify(model?{role:{kind:'vrm',model}}:{}));
        window.dispatchEvent(new StorageEvent('storage',{key:'warmth.avatar.bind'}));
      };
      Object.assign(q,{opens:[],disposals:0,moves:[],pauses:[]});
      const el=document.querySelector('.call');
      const handle=window.YWCallL2D.handle;
      el.hidden=true;
      await until(()=>C.viewHidden && !handle._visible);
      const hidden=[C.state.id,q.open.size,window.__ywCallMonitor.rafActive];
      el.hidden=false;
      await until(()=>!C.viewHidden && handle._visible);
      bind('a');
      await until(()=>q.opens.length===1 && q.open.size===0);
      const prevMove=q.move,prevReady=q.ready;
      q.move({});
      document.getElementById('root').style.display='none';
      await until(()=>q.pauses.at(-1)===true);
      document.getElementById('root').style.display='';
      await until(()=>q.pauses.at(-1)===false);
      bind('b');
      await until(()=>q.opens.length===2 && q.disposals===1);
      prevMove({});prevReady({state:'error'});
      const custom=[C.state.id,q.opens.slice(),q.moves.slice(),q.disposals,document.querySelectorAll('.ycl-stage').length];
      bind(null);
      await until(()=>q.open.size===1 && q.disposals===2);
      const builtin=[q.open.size,document.querySelectorAll('.ycl-stage').length];
      bind('bad');
      await until(()=>q.open.size===1 && q.disposals===3);
      const recovered=[C.state.id,q.open.size,document.querySelectorAll('.ycl-stage').length];
      bind(null);
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      const suspended=[C.state.id,q.open.size,document.querySelectorAll('.ycl-stage,.ycl-chip').length];
      q.begin('closed');
      await wait(25);
      const stillClosed=[C.state.id,q.open.size];
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
      q.begin('fresh');
      await until(()=>q.open.size===1);
      transitions={hidden,custom,builtin,recovered,suspended,stillClosed,resumed:C.state.id};
    }
    document.dispatchEvent(new CustomEvent('yw:owner-leaving'));
    q.change();
    await wait(430);
    const afterOwnerExit=[C.state.id,q.open.size,document.querySelectorAll('.ycl-stage,.ycl-chip').length];
    return {idleReads,firstReads,unrelatedStop,liveAfterHangup,afterEdit,during,aborted,lateMount,
      afterRemoval,afterOwnerExit,transitions,urls:q.urls,created:q.renders.length,destroyed:q.stopped.length};
  },baseline);
  console.log(JSON.stringify(report));
  if(process.env.CALL_VIEW_OUT)writeFileSync(process.env.CALL_VIEW_OUT,JSON.stringify(report,null,2)+'\n');
  assert.deepEqual(errors,[]);
  if(!baseline){
    assert.equal(report.idleReads,0);
    assert.deepEqual(report.firstReads,['/api/characters/role']);
    assert.equal(report.unrelatedStop,1);
    assert.equal(report.liveAfterHangup,0);
    assert.deepEqual(report.afterEdit,['version-1','version-2']);
    assert.equal(report.during,1);
    assert.equal(report.aborted,true);
    assert.equal(report.lateMount,0);
    assert.deepEqual(report.afterRemoval,['',0]);
    assert.deepEqual(report.afterOwnerExit,['',0,0]);
    assert.equal(report.created,report.destroyed);
    assert.deepEqual(report.transitions,{
      hidden:['e',1,false],custom:['e',['a','b'],['role'],1,1],builtin:[1,1],
      recovered:['e',1,1],suspended:['',0,0],stillClosed:['',0],resumed:'fresh'
    });
  }
}finally{await context.close();await browser.close();srv.close();}
