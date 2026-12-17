// Isolated local account with deterministic notes. No user storage or providers.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

export async function withNotes({count,privacy=false,width=390,beforeLaunch},test) {
  const {browser,page,base,srv}=await localBrowser({width,height:844});
  const errors=[];
  try {
    page.setDefaultTimeout(30000);
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack||e.message);});
    await page.addInitScript(()=>{
      if (top!==window || !location.protocol.startsWith('http')) return;
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
      for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
        localStorage.setItem(k,'1');
      sessionStorage.setItem('warmth.intro.session','1');
      localStorage.setItem('warmth.create.auto','off');
      localStorage.setItem('yowen_session',JSON.stringify({id:'u_notes',login:'fixture',nick:'備忘錄測試'}));
    });
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady);
    await page.evaluate(({count,privacy})=>{
      const at=Date.now()-60000;
      const notes=Array.from({length:count},(_,i)=>({
        id:'probe_'+i,title:'筆記樣本 '+String(i+1).padStart(4,'0'),folder:'',smart:'',
        pin:false,arch:false,lock:false,del:0,tags:[],at:at-i,made:at-i,order:i,paper:'cream',remind:0,
        blocks:[{id:'p_'+i,t:'p',v:'測試內文 '+i}],decos:[],share:{},cmts:[],sugs:[]
      }));
      if(privacy) {
        for(const i of [1,2]){
          Object.assign(notes[i],{lock:true,del:i===2 ? at : 0,title:'僅限本人 '+i});
          notes[i].blocks[0].v='不出現在預覽 '+i;
        }
        notes[0].blocks.push({id:'l1',t:'link',v:'',kind:'note',ref:'probe_1'});
      }
      localStorage.setItem('warmth.notes',JSON.stringify({v:2,folders:[],tags:[],notes,tpls:[],sort:{},view:'grid',pass:'',budget:6000}));
    },{count,privacy});
    async function launch() {
      await page.evaluate(()=>{
        window.notesStart=performance.now();
        WarmthOS.nav('Notes.dc.html');
      });
      const initial=await (await page.waitForFunction(()=>{
        const fe=document.querySelector('.wos-win.top.ready[data-page="Notes"] iframe');
        if (!fe || fe.closest('[inert]')) return false;
        const win=fe.contentWindow,d=fe.contentDocument;
        const screen=win.WOS?.instance()?.state.scr;
        const action={lib:'button[aria-label="搜尋筆記"]',list:'.layer button[aria-label="返回"]',edit:'#ntitle'}[screen];
        const t=action && d?.querySelector(action);
        if(!t)return false;
        const r=t.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,f=fe.getBoundingClientRect();
        if(!r.width || !r.height || !t.contains(d.elementFromPoint(x,y)))return false;
        if(document.elementFromPoint(f.x+x*f.width/fe.clientWidth,f.y+y*f.height/fe.clientHeight)!==fe)return false;
        return {screen,ms:Math.round(performance.now()-notesStart),nodes:win.WOS.root().querySelectorAll('*').length,
          count:win.WOS.instance().state.db.notes.length, cards:d.querySelectorAll('button[aria-label^="筆記樣本"]').length};
      })).jsonValue();

      const frame=await (await page.locator('.wos-win.top.ready iframe').elementHandle()).contentFrame();
      return {initial,frame};
    }
    async function home(){
      await page.evaluate(()=>WarmthOS.home());
      await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving,.wos-slash'));
      await page.waitForFunction(()=>document.querySelector('.wos-win.warm[data-page="Notes"]'));
    }
    if(beforeLaunch)await beforeLaunch(page);
    const {initial,frame}=await launch();
    assert.equal(initial.count,count);
    const result=await test({page,frame,launch,home,initial,engine:browser.version()});
    assert.deepEqual(errors,[]);
    return result;
  } catch(error) {
    const notes=page.frames().find(f=>f.url().includes('Notes.dc.html'));
    console.error('Notes state',await notes?.evaluate(()=>{
      const s=window.WOS?.instance()?.state;
      return s && {screen:s.scr,dialog:s.sheet,open:s.unlocked,view:s.db.view,page:s.listPage,
        pinPhase:s.lock?.ph,total:s.db.notes.length};
    }).catch(()=>null));
    if(process.env.NOTE_SHOTS)await page.screenshot({path:process.env.NOTE_SHOTS+'/error.png',timeout:4000}).catch(()=>{});
    throw error;
  } finally {
    await browser.close();
    srv.close();
  }
}
