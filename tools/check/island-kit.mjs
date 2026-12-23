// 靈動島測試共用：開真的外殼、叫出每一種狀態、疊上假的挖孔、量文字對比。
// 用在 island-skins.e2e.mjs；做造型時的截圖工具也用它。計時、音樂、通話、訊息走的都是外殼真正的入口。
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {localBrowser} from './browser-fixture.mjs';

const ROOT=fileURLToPath(new URL('../../',import.meta.url));
export const HOLE={w:126,h:37,top:11};
/** real：假裝是主畫面 App 模式、有真動態島的 iPhone；rev：靈動島的檔案改用某個 git 版本（做前後比對） */
export async function openShell({width=390,height=844,store={},real=false,rev='',serve}={}) {
  const env=await localBrowser({width,height},[],{mobileTouch:true,serve:async(q,r,path,type)=>{
    if (serve && await serve(q,r,path,type)) return true;
    if (!rev || !/^os\/island(-skins)?\.(css|js)$/.test(path)) return false;
    let body=null;
    try { body=execFileSync('git',['show',rev+':'+path],{cwd:ROOT,stdio:['ignore','pipe','ignore']}); } catch { /* 那個版本還沒有這個檔 */ }
    if (body) r.writeHead(200,{'content-type':type}).end(body); else r.writeHead(404).end();
    return true;
  }});
  const {page}=env;
  env.errors=[];
  page.on('pageerror',e=>env.errors.push(e.message));
  if (real) {
    env.cdp=await env.context.newCDPSession(page);
    await env.cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:59,bottom:34}});
  }
  await page.addInitScript(([store,real])=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    if (real) Object.defineProperty(navigator,'standalone',{value:true});
    sessionStorage.setItem('warmth.intro.session','1');
    if (localStorage.getItem('isl.test')) return;
    for (const [key,value] of Object.entries({
      'isl.test':'1','warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off','warmth.livewall':'off','warmth.install.hint':'1',
      yowen_session:JSON.stringify({id:'u_isl',login:'tester',nick:'測試'}),...store
    })) localStorage.setItem(key,value);
  },[store,real]);
  await page.goto(env.base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible && window.WarmthIsland,null,{timeout:60000});
  await page.evaluate(async()=>{
    const {db,now}=YWVecMemApp,at=now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.run("INSERT OR IGNORE INTO characters(id,name,kind,data,created_at,updated_at) VALUES('isl_yan','沈硯','custom','{\"proactiveOff\":true}',?,?)",at,at);
    db.run("INSERT OR IGNORE INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES('isl_cv','direct','','[\"isl_yan\"]','{}',?,?)",at,at);
    db.run("INSERT OR IGNORE INTO messages(id,conversation_id,variant,sender,kind,content,meta,created_at) VALUES('isl_m0','isl_cv',0,'isl_yan','text','我到了，在二樓靠窗的位置。','{}',?)",at);
    await __yuwenLocal.flush();
  });
  return env;
}
/** 等膠囊的彈跳停下來 */
export const settle=page=>page.evaluate(async()=>{
  const box=()=>{const r=document.querySelector('#wos-island .isl').getBoundingClientRect();return [r.left,r.top,r.width,r.height].join();};
  let last='',same=0;
  for (let n=0;n<300&&same<14;n++) { const b=box(); same=b===last&&!document.querySelector('.isk-old,#wos-island .isl-v.out')&&!document.getElementById('wos-island').getAnimations({subtree:true}).some(a=>a instanceof CSSTransition)?same+1:0; last=b; await new Promise(requestAnimationFrame); }
});
export const states={
  timer:p=>p.evaluate(()=>WarmthIsland.timer.sync({paused:true,total:300000,left:204000})),
  music:p=>p.evaluate(()=>WarmthOS.music.carry({remote:{toggle(){},next(){},prev(){},stop(){}},song:{name:'海面之下',artist:'小夜'},at:72,duration:215,playing:true})),
  mic:p=>p.evaluate(async()=>{
    const track=Object.assign(new EventTarget(),{kind:'audio',readyState:'live'}), w={navigator:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[track]})}}};
    WarmthIsland.wrapMedia(w,'Main'); await w.navigator.mediaDevices.getUserMedia({audio:true}); window.__islTrack=track;
  }),
  cam:p=>p.evaluate(async()=>{
    const track=Object.assign(new EventTarget(),{kind:'video',readyState:'live'}), w={navigator:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[track]})}}};
    WarmthIsland.wrapMedia(w,'Camera'); await w.navigator.mediaDevices.getUserMedia({video:true}); window.__islCam=track;
  }),
  call:async p=>{
    await p.evaluate(async()=>{const x=await fetch('/api/characters/isl_yan/call-me',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});if(!x.ok)throw Error('call '+x.status);});
    await p.locator('#wos-island .isl-v:not(.out) [data-a="answer"]').waitFor({timeout:15000});
  },
  alert:async p=>{
    await p.evaluate(()=>YWVecMemApp.bus.publish({type:'message',message:{id:'isl_m'+Date.now(),conversationId:'isl_cv',turnId:null,variant:0,sender:'isl_yan',kind:'text',content:'下班了嗎？我在樓下的書店等你，順便幫你留了靠窗的位子。',meta:{sub:'下班了嗎？我在樓下的書店等你，順便幫你留了靠窗的位子。'},createdAt:Date.now()}}));
    await p.locator('#wos-island .isl-v:not(.out) .isl-nm').waitFor();
  },
  exp:async p=>{
    const isl=p.locator('#wos-island .isl:not(.gone)');
    await isl.waitFor(); await isl.press('ArrowDown');
    await p.locator('#wos-island .isl-v.isl-e:not(.out)').waitFor();
  },
};
/** 全部收乾淨 */
export async function clear(page) {
  await page.evaluate(async()=>{
    for (const b of document.querySelectorAll('#wos-island [data-a="decline"]')) b.click();
    WarmthIsland.timer.sync({run:false});
    WarmthOS.music.stopCarry();
    for (const k of ['__islTrack','__islCam']) if (window[k]) { window[k].readyState='ended'; window[k].dispatchEvent(new Event('ended')); delete window[k]; }
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
    if (document.querySelector('#wos-island .isl-nm')) WarmthIsland.hush();
  });
  await page.waitForFunction(()=>document.getElementById('wos-island').hidden,null,{timeout:9000});
}
/** 換造型並等它真的換好 */
export async function wear(page,id,night) {
  await page.evaluate(async([id,night])=>{
    if (night!==undefined) { document.documentElement.classList.toggle('wk-night',night); for (const f of document.querySelectorAll('.wos-win iframe')) try { f.contentDocument.documentElement.classList.toggle('wk-night',night); } catch { /* 略過 */ } }
    if (WarmthIslandSkins.name && id!=='classic') await WarmthIslandSkins.load(id);
    WarmthIslandSkins.set(id);
  },[id,night]);
  await page.waitForFunction(id=>(document.getElementById('wos-island').dataset.skin||'classic')===id && !document.querySelector('.isk-old'),id,{timeout:5000});
}
/** 疊上／拿掉假挖孔 */
export const hole=(page,on)=>page.evaluate(([on,H])=>{
  document.getElementById('isl-hole')?.remove();
  if (!on) return;
  const d=document.createElement('div'); d.id='isl-hole';
  d.style.cssText=`position:fixed;z-index:99999;left:50%;top:${H.top}px;width:${H.w}px;height:${H.h}px;margin-left:${-H.w/2}px;border-radius:20px;background:#000;pointer-events:none`;
  document.body.append(d);
},[on,HOLE]);
/** 有沒有字、圖示、按鈕被挖孔擋到 */
export const covered=page=>page.evaluate(H=>{
  const L=innerWidth/2-H.w/2,R=L+H.w,B=H.top+H.h,out=[];
  for (const el of document.querySelectorAll('#wos-island .isl-v:not(.out) *, #wos-island .isl-b, #wos-island .isl-pdot')) {
    if (getComputedStyle(el).visibility==='hidden') continue;
    const leaf=/^(svg|IMG|BUTTON)$/i.test(el.tagName)||[...el.childNodes].some(n=>n.nodeType===3&&n.data.trim())||el.matches('.isl-av,.isl-eq,.isl-bar,.isl-b,.isl-pdot');
    if (!leaf) continue;
    let r=el.getBoundingClientRect();
    if (el.childNodes.length===1&&el.firstChild.nodeType===3) { const g=document.createRange(); g.selectNodeContents(el); r=g.getBoundingClientRect(); }
    if (r.width&&r.height&&r.right>L+.5&&r.left<R-.5&&r.top<B-.5) out.push((el.className.baseVal??el.className)+'「'+el.textContent.trim()+'」'+[r.left,r.top,r.right,r.bottom].map(Math.round));
  }
  return out;
},HOLE);
/** 量現在這個狀態的對比：字 4.5（大字 3）、圖示與圓環 3。先把字和圖示藏起來拍底色，再逐點比，取最差的一成 */
export async function contrast(page) {
  const items=await page.evaluate(()=>{
    const out=[], push=(el,r,color,need,what)=>{ if (r.width>1&&r.height>1) out.push({x:r.left,y:r.top,w:r.width,h:r.height,color,need,what}); };
    for (const el of document.querySelectorAll('#wos-island .isl-v:not(.out) *, #wos-island .isl-b *')) {
      const cs=getComputedStyle(el);
      if (cs.visibility==='hidden'||el.closest('.isl-use')) continue;
      const text=[...el.childNodes].filter(n=>n.nodeType===3&&n.data.trim());
      if (text.length) {
        const g=document.createRange(); g.selectNodeContents(el);
        const r=g.getBoundingClientRect(), b=el.getBoundingClientRect(), s=parseFloat(cs.fontSize), left=Math.max(r.left,b.left), right=Math.min(r.right,b.right);
        push(el,{left,top:Math.max(r.top,b.top),width:right-left,height:Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)},cs.color,s>=24||(s>=18.66&&+cs.fontWeight>=700)?3:4.5,el.textContent.trim().slice(0,14));
      } else if (el.matches('.isl-ring')) push(el,el.getBoundingClientRect(),getComputedStyle(el.querySelector('.fg')).stroke,3,'圓環');
      else if (el.tagName==='svg') push(el,el.getBoundingClientRect(),cs.color,3,'圖示 '+(el.closest('[data-a]')?.dataset.a||''));
      else if (el.matches('.isl-eq')) push(el,el.getBoundingClientRect(),cs.color,3,'等化器');
    }
    return out;
  });
  const tag=await page.addStyleTag({content:'#wos-island .isl-v *,#wos-island .isl-b *{-webkit-text-fill-color:transparent!important;text-shadow:none!important}#wos-island svg,#wos-island .isl-eq i{opacity:0!important}'});
  const shot=(await page.screenshot({scale:'css',clip:{x:0,y:0,width:page.viewportSize().width,height:320}})).toString('base64');
  await tag.evaluate(n=>n.remove());
  return page.evaluate(async([items,shot])=>{
    const img=new Image(); img.src='data:image/png;base64,'+shot; await img.decode();
    const c=document.createElement('canvas'); c.width=img.width; c.height=img.height;
    const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(img,0,0);
    const one=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const lum=(r,g,b)=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
    return items.map(o=>{
      one.canvas.width=1; one.fillStyle=o.color; one.fillRect(0,0,1,1);
      const [r,gg,b,a]=one.getImageData(0,0,1,1).data, k=a/255;
      const d=g.getImageData(Math.floor(o.x),Math.floor(o.y),Math.max(1,Math.ceil(o.w)),Math.max(1,Math.ceil(o.h))).data, all=[];
      for (let i=0;i<d.length;i+=4) { const mix=(f,q)=>f*k+q*(1-k), A=lum(mix(r,d[i]),mix(gg,d[i+1]),mix(b,d[i+2])), B=lum(d[i],d[i+1],d[i+2]); all.push((Math.max(A,B)+.05)/(Math.min(A,B)+.05)); }
      all.sort((x,y)=>x-y);
      return {what:o.what,need:o.need,got:+all[Math.floor(all.length*.1)].toFixed(2)};
    });
  },[items,shot]);
}
export const poor=list=>list.filter(x=>x.got<x.need).map(x=>`${x.what} ${x.got}＜${x.need}`);
