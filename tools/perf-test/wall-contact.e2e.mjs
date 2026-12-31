// Real session, SQLite and welcome script. Isolate the clock and data
// adapter from shader compilation so this also runs on no-GPU builders.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,browser,srv,base}=await localBrowser({width:390,height:844},[],{
  mobileTouch:true, timezoneId:'Asia/Taipei',
  serve(_req,res,path){
    if(path!=='os/amethyst-scene.js')return;
    res.writeHead(200,{'content-type':'text/javascript'});
    res.end('export const APPS=[]; export async function createScene(){return {on(){},resize(){},setBox(){},seek(){},go(){}}}');
    return true;
  }
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
page.setDefaultTimeout(48000);
try{
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_today',login:'clock',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&!!window.YWVecMemApp?.db);
  const init=await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    const today=new Date();
    today.setHours(12,0,0,0);
    const created=today.valueOf()-2*86400000;
    const get=window.fetch.bind(window);
    window.dateRead=async who=>{
      localStorage.setItem('warmth.home.duo.cfg',JSON.stringify({who}));
      const response=await get('/api/home/summary?view=encounter');
      return {status:response.status,cache:response.headers.get('cache-control'),value:await response.json()};
    };
    const initial=await dateRead('recent');
    for(let i=0;i<500;i++){
      db.run("INSERT INTO characters(id,name,kind,avatar,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?,?)",
        'person_'+i,'本地'+i,'never return the portrait',
        JSON.stringify({persona:'private'.repeat(90),rel:{hidden:i===3,unfriend:i===4}}),created,created);
      if(i<2)db.run("INSERT INTO conversations(id,type,members,last_message_at,created_at) VALUES(?, 'direct', ?, ?, ?)",
        'room_'+i,JSON.stringify(['person_'+i]),created+i,created);
    }
    const recent=await dateRead('recent');
    const missing=await dateRead('former');
    const hidden=await dateRead('person_3');
    const removed=await dateRead('person_4');
    const pinned=await dateRead('person_0');
    const pair=await (await get('/api/home/pair?who=person_0')).json();
    window.openingReads=[];
    window.fetch=(path,...args)=>{
      if(typeof path==='string'&&/^\/api\/(home\/summary\?view=encounter|providers|characters|conversations)(?:\?|$)/.test(path))
        openingReads.push(path);
      return get(path,...args);
    };
    return {initial,created,recent,missing,hidden,removed,pinned,
      pair:[pair.character?.id,pair.recent?.id]};
  });
  assert.equal(init.initial.status,200);
  assert.deepEqual(init.initial.value,{character:null});
  assert.match(init.pinned.cache,/no-store/);
  assert.deepEqual(init.pair,['person_0','person_1']);
  const expect=i=>({character:{id:'person_'+i,name:'本地'+i,createdAt:init.created}});
  assert.deepEqual(init.pinned.value,expect(0));
  assert.deepEqual(init.recent.value,expect(1));
  assert.deepEqual(init.missing.value,expect(1));
  for(const entry of [init.hidden,init.removed])assert.deepEqual(entry.value,{character:null});
  async function mount(mode) {
    await page.evaluate(mode=>{
      document.querySelector('#checkScene')?.remove();
      const box=document.createElement('div'),f=document.createElement('iframe');
      box.id='checkScene';
      box.className='wos-opening '+(mode==='welcome'?'front':'wall');
      f.src='/os/Amethyst.html?manual=1&mute=1&play='+mode;
      box.append(f);document.body.append(box);
    },mode);
    const frame=page.frameLocator('#checkScene iframe');
    await frame.locator('#app[data-state="'+(mode==='welcome'?'intro':'desktop')+'"],#app[data-state="'+mode+'"]').first().waitFor({state:'attached'});
    return frame;
  }
  const front=await mount('welcome');
  await front.getByText(/認識 本地0 的第 3 天/).waitFor({state:'attached'});
  assert.equal(await front.locator('#days b').textContent(),'3');
  const count=()=>page.evaluate(()=>openingReads.filter(p=>p.endsWith('view=encounter')).length);
  assert.equal(await count(),1);
  await page.evaluate(()=>{
    const from=new Date(Date.now()-5*86400000);
    localStorage.setItem('warmth.together.person_0',[from.getFullYear(),from.getMonth()+1,from.getDate()].map(x=>String(x).padStart(2,'0')).join('-'));
  });
  const shared=await mount('welcome');
  await shared.getByText(/和 本地0 在一起的第 6 天/).waitFor({state:'attached'});
  assert.equal(await count(),2);
  await mount('desktop');
  await page.waitForTimeout(300);
  assert.equal(await count(),2);
  assert.deepEqual(await page.evaluate(()=>openingReads.filter(p=>!p.includes('?'))),[]);
  assert.deepEqual(errors,[]);
  console.log('✓ welcome with 500 roles, only a single name and date, private roles excluded, no wallpaper reads');
}finally{
  await browser.close();srv.close();
}
