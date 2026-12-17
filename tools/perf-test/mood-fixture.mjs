// 心情日曆、聊天心情月曆的測試共用：真的 SQLite（本機後端）、一個隔離的帳號、三位角色，不連網、不需要 AI 服務。
//   林知夏：顯示心情；周未眠：設定不顯示心情；許星河：關掉情緒引擎。
// 用在 tools/perf-test/mood.e2e.mjs、tools/perf-test/state-history.e2e.mjs。
import {localBrowser} from '../check/browser-fixture.mjs';

export const IDS={a:'md_alpha_0001',b:'md_bravo_0002',c:'md_charl_0003'};
export const NAMES={a:'林知夏',b:'周未眠',c:'許星河'};
export const USER='u_mood_fixture';

/** 狀態快照的 24 項數值（os/state-engine.js 的 DEFS 順序）：key 那一項是 hi，其他基礎情緒偏低 */
export function snapValues(key,hi=82) {
  const order=['delight','sadness','anger','surprise','serenity'];
  const v=Array.from({length:24},(_,i)=>i<5 ? 12+i : 40);
  v[order.indexOf(key)]=hi;
  return v;
}

export async function boot(viewport,{seed=true,pin='a'}={}) {
  const {browser,context,page,base,srv}=await localBrowser(viewport);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({user,origin})=>{
    // 切換測試身分時舊分頁可能回到空白頁，只有本機網站能讀寫這份測試資料。
    if (window!==top || location.origin!==origin) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:user,login:'tester',nick:'測試'})
    })) if (localStorage.getItem(key)==null) localStorage.setItem(key,value);
  },{user:USER,origin:new URL(base).origin});
  const ready=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000})
      .catch(e=>{console.log(errors);throw e;});
  };
  await ready();
  await page.evaluate(async({IDS,NAMES,seed,pin})=>{
    const {db,now}=YWVecMemApp, at=now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    if (seed) db.tx(()=>{
      const add=(k,data,i)=>{
        db.run("INSERT OR IGNORE INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          IDS[k],NAMES[k],JSON.stringify({proactiveOff:true,growth:{enabled:false},...data}),at+i,at+i);
        db.run("INSERT OR IGNORE INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          'conv_'+IDS[k],JSON.stringify([IDS[k]]),at+i,at+i,at+i);
      };
      add('a',{emotion:{showMood:true}},1);
      add('b',{emotion:{showMood:false}},2);
      add('c',{emotion:{off:true}},3);
    });
    // 心情日曆跟主畫面雙人卡一樣，固定的那位一起記心情
    if (pin) localStorage.setItem('warmth.home.duo.cfg',JSON.stringify({cid:IDS[pin]}));
    await __yuwenLocal.flush();
  },{IDS,NAMES,seed,pin});
  await ready();
  return {browser,context,page,base,srv,errors,ready};
}

/** 從外殼打開某個 App，回傳它的 iframe（frame） */
export async function openApp(page,name,file) {
  await page.evaluate(n=>WarmthOS.nav(n),file);
  await page.waitForFunction(f=>[...document.querySelectorAll('iframe')].some(x=>x.src.includes(f) && x.contentWindow?.WOS?.instance?.()),file,{timeout:20000});
  const frame=page.frames().find(f=>f.url().includes(file));
  await frame.waitForFunction(()=>!!WOS.instance(),null,{timeout:15000});
  return frame;
}

/** 在某個 frame 裡寫狀態快照（跟 os/state-engine.js 存的一樣；yw-idn 會換成目前身分的資料庫） */
export async function putSnaps(frame,rows) {
  await frame.evaluate(async rows=>{
    const db=await new Promise((resolve,reject)=>{
      const q=indexedDB.open('warmth-state',1);
      q.onupgradeneeded=()=>q.result.createObjectStore('snaps',{keyPath:'k'}).createIndex('cid','cid');
      q.onsuccess=()=>resolve(q.result); q.onerror=()=>reject(q.error);
    });
    await new Promise((resolve,reject)=>{
      const t=db.transaction('snaps','readwrite');
      t.oncomplete=resolve; t.onabort=()=>reject(t.error);
      for (const r of rows) t.objectStore('snaps').put({k:r.cid+'|'+String(r.at).padStart(14,'0'),cid:r.cid,at:r.at,v:r.v,why:'測試',sv:2});
    });
    db.close();
  },rows);
}
