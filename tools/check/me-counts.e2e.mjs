/* 站內「我的」統計。真實的 SQLite、角色與瀏覽器 Storage 事件，只有一次性測試資料。 */
import assert from 'node:assert/strict';
import { localBrowser } from './browser-fixture.mjs';
const sample=Number(process.env.ME_POSTS)||120;
const [w,h]=[390,844];
const {browser,page:p,base:url,srv}=await localBrowser({width:w,height:h},[],{mobileTouch:true});
try{
  const errs=[]; p.setDefaultTimeout(15000); p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{if(window!==top)return;Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});try{sessionStorage.setItem('warmth.intro.session','1');for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.create.auto':'off','warmth.guide.offer.v1':'1','warmth.beta.welcome.v1':'1','warmth.intro.v3':'1',yowen_session:JSON.stringify({id:'me_test',login:'fixture',nick:'小滿'})}))localStorage.setItem(k,v);}catch{}});
  await p.addInitScript(()=>{
    // WebKit 的同一個 iframe 初始化時可能執行兩次 preload。
    if (window===top || JSON.parse.meCounted) return;
    const decode=JSON.parse;
    window.localReads={posts:0,stars:0};
    JSON.parse=function(s,...args){
      if (typeof s==='string') {
        if(s.startsWith('{"posts":[{"id":7100,')) localReads.posts++;
        if(s.startsWith('[{"title":"fixture-bookmark"')) localReads.stars++;
      }
      return decode.call(this,s,...args);
    };
    JSON.parse.meCounted=true;
  });
  await p.goto(url+'/index.html?from=intro',{waitUntil:'domcontentloaded',timeout:30000});
  await p.waitForFunction(()=>window.WarmthOS?.homeReady&&window.YWVecMemApp?.db,null,{timeout:30000});
  for(const name of ['林語晨','周以安'])await p.evaluate(async name=>{await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,data:{age:27,relation:'朋友',persona:'愛拍照的插畫師',growth:{enabled:false}}})});},name);

  const keys=await p.evaluate(async n=>{
    const roles=await(await fetch('/api/characters')).json();
    const keys=roles.filter(r=>r.name==='林語晨'||r.name==='周以安').map(r=>'c'+String(r.id).replace(/[^\w]/g,'').slice(-12));
    const posts=Array.from({length:n},(_,i)=>({id:7100+i,by:'me',body:'今天的日記 '+i,likes:[keys[0],keys[0]],comments:[{by:keys[1]}],seen:[keys[1],'removed','me']}));
    posts.push({id:9,by:'me'}, {id:55,by:keys[0]});
    localStorage.setItem('warmth.moments',JSON.stringify({posts}));
    localStorage.setItem('warmth.favorites.v1',JSON.stringify([{title:'fixture-bookmark'},{title:'b'}]));
    return keys;
  },sample);
  assert.equal(keys.length,2);
  await p.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  const f=await (await p.waitForSelector('.wos-win.top.ready[data-page="Settings"] iframe')).contentFrame();
  const waitCounts=expected=>f.waitForFunction(xs=>[...document.querySelectorAll('.me-nums b')].map(e=>e.textContent).join()===xs.join(),expected);
  await waitCounts(['2',sample<=9999?String(sample):'9999+','2','2']);
  await f.waitForFunction(()=>document.querySelector('#sthub .me-id small')?.textContent.startsWith('@'));
  const measure=async()=>f.evaluate(()=>{
    const start=performance.now();
    for(let i=0;i<8;i++)dispatchEvent(new Event('warmth-badge'));
    return {ms:performance.now()-start,...localReads};
  });
  const before=await measure();
  console.log(sample,'badge',before);
  await p.evaluate(()=>localStorage.setItem('warmth.favorites.v1',JSON.stringify([{title:'fixture-bookmark'}])));
  await waitCounts(['2',sample>9999?'9999+':String(sample),'2','1']);
  assert.match(await f.locator('[data-wos="fav"] .rs').textContent(),/1/);
  const after=await f.evaluate(()=>localReads);
  console.log('bookmark',after);
  await p.evaluate(k=>localStorage.setItem('warmth.moments',JSON.stringify({posts:[{id:7100,by:'me',seen:[k,'removed'],comments:[],likes:[]}]})),keys[0]);
  await waitCounts(['2','1','1','1']);
  const updated=await f.evaluate(()=>localReads);
  console.log('update',updated);
  await f.locator('#sthub [data-a="n-visits"]').click();
  await f.waitForFunction(()=>document.querySelectorAll('[data-c="visits"] .me-frow').length===1);
  await f.locator('.sh-back').click();
  await p.evaluate(()=>{localStorage.removeItem('warmth.moments');localStorage.removeItem('warmth.favorites.v1');});
  await waitCounts(['2','0','0','0']);
  assert.doesNotMatch(await f.locator('[data-wos="fav"] .rs').textContent(),/1/);
  assert.deepEqual([before.posts,before.stars],[1,1],'讀取首頁後收到多次重畫，仍然只解析一次');
  assert.deepEqual(after,{posts:1,stars:2});
  assert.deepEqual(updated,{posts:2,stars:2});
  // 舊的分頁還未卸載時，切換登入也不能讓一次重畫帶回上一個帳號的數字。
  await p.evaluate(()=>localStorage.setItem('warmth.favorites.v1',JSON.stringify([{title:'fixture-bookmark'}])));
  await waitCounts(['2','0','0','1']);
  // 留住本機後端已完成的查詢，換帳號後才讓右欄拿到回覆。
  await p.evaluate(()=>{
    const request=window.fetch;
    const gate=new Promise(resolve=>{window.releaseCard=resolve});
    window.fetch=async function(input,...args){
      const response=await request.call(this,input,...args);
      const u=new URL(input.url||input,location.href);
      if(u.pathname==='/api/an/space'&&u.searchParams.get('view')==='card'){
        window.fetch=request;
        window.holdingCard=true;
        await gate;
      }
      return response;
    };
  });
  await f.locator('#sthub .me-id').click();
  await p.waitForFunction(()=>window.holdingCard);
  const retired=await f.evaluate(async()=>{
    top.document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'another_account'}}));
    dispatchEvent(new Event('warmth-badge'));
    dispatchEvent(new StorageEvent('storage',{key:'warmth.favorites.v1'}));
    top.releaseCard();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return {counts:[...document.querySelectorAll('.me-nums b')].map(e=>e.textContent),
      profile:document.querySelector('.me-pane[data-pane="profile"]').textContent,
      name:document.querySelector('#sthub .me-name').textContent};
  });
  assert.deepEqual(retired,{counts:['—','—','—','—'],profile:'',name:''});
  assert.deepEqual(errs,[]);
  console.log('✓ 動態、收藏與訪客去重，分別更新、清除與切換帳號');
}finally{await browser.close();srv.close();}
