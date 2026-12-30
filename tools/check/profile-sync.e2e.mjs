// Real local engine and identity, disposable account. Only the remote profile
// service is held so an older response can be delivered after a local edit.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const app=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
const {browser,page,srv,base}=await localBrowser({width:390,height:844},[],{mobileTouch:true,
  serve:async(req,res,path,type)=>{
    if (path!=='index.app.js') return;
    // Private hooks are available only inside this test document.
    res.writeHead(200,{'Content-Type':type});
    res.end(app+'\nwindow.__profileTest={api:_A};\n');
    return true;
  }});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  page.setDefaultTimeout(40000);
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v]of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_profile',login:'local',nick:'測試'})
    }))localStorage.setItem(k,v);
    const remote=window.remote={updates:[],reads:0};
    window.YWProfile={
      pull(){
        remote.reads++;
        return remote.wait?new Promise(resolve=>{remote.finish=resolve;}):Promise.resolve(null);
      },
      push(value){remote.updates.push(value.name);}
    };
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok &&
    window.__profileTest?.api.get().boot?.user?.onboarded);
  const result=await page.evaluate(async()=>{
    const {api}=__profileTest;
    const put=async(fields,query='')=>{
      const r=await fetch('/api/user'+query,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(fields)});
      return r.status;
    };
    const local=()=>YWVecMemApp.db.getSetting('user').name;
    const read=async(value)=>{
      remote.wait=false;
      await put({name:'本機',onboarded:false});
      remote.wait=true;
      remote.finish=null;
      const work=api.load();
      for(let n=0;!remote.finish && n<150;n++)await new Promise(resolve=>setTimeout(resolve,25));
      if(!remote.finish)throw Error('profile restore not requested');
      remote.wait=false;
      if(value)await put({name:value,onboarded:true});
      remote.finish({name:'雲端'});
      await work;
      return [local(),api.get().boot.user.name];
    };
    const restored=await read();
    const edited=await read('新名字');
    const stale=await put({name:'過期'},'?prefill=-1');
    const retained=local();
    const original=window.fetch;
    let hold,release;
    const sent=new Promise(resolve=>{hold=resolve;});
    const wait=new Promise(resolve=>{release=resolve;});
    window.fetch=async(path,opts)=>{
      const r=await original(path,opts);
      if(path==='/api/user' && opts?.method==='PUT' && hold){
        hold();hold=null;await wait;
      }
      return r;
    };
    try{
      remote.updates.length=0;
      const older=api.saveUser({name:'較早'});
      await Promise.race([sent,new Promise((_,reject)=>setTimeout(()=>reject(Error('save did not start')),6000))]);
      await api.saveUser({name:'較新'});
      release();await older;
    }finally{window.fetch=original;release();}
    await __yuwenLocal.flush();
    return {restored,edited,stale,retained,final:[local(),api.get().boot.user.name],sent:remote.updates};
  });
  assert.deepEqual(result,{restored:['雲端','雲端'],edited:['新名字','新名字'],stale:409,
    retained:'新名字',final:['較新','較新'],sent:['較新']});
  assert.deepEqual(errors,[]);
  console.log('✓ 首次帶入、等待時本機編輯、舊版本拒寫與反序回覆都保留最新資料');
}finally{await browser.close();srv.close();}
