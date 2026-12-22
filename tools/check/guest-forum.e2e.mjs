// Only local fixtures. Exercise the public forum from the real signed-out login
// screen, without granting access to account data or sending real messages.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';

const {browser,context,page:p,base,srv}=await localBrowser({width:390,height:844},['--enable-unsafe-swiftshader'],{mobileTouch:true});
const errors=[], requests=[], writes=[];
const guest=p.frameLocator('#guestForumView');
const trigger=p.locator('#openGuestForum'), back=p.locator('#closeGuestForum');
const publish=guest.getByRole('button',{name:/^發布到「/});
const plus=guest.locator('[aria-label="發布新貼文"]').first();
const send=guest.locator('[aria-label="送出留言"]');
const content=guest.locator('#atcbody'), comment=guest.locator('#atcin');
let finish,sendPost,post;
const waitPost=new Promise(ok=>{sendPost=ok});
const waitReply=new Promise(ok=>{finish=ok});
const screenshot=async name=>{
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+name+'.png',scale:'css'});
};
const ready=async loc=>{
  await loc.tap({trial:true});
  const ok=await loc.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return r.width>=44 && r.height>=44 && r.left>=-1 && r.top>=-1 && r.right<=innerWidth+1 && r.bottom<=innerHeight+1 &&
      el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  });
  assert.ok(ok,String(loc));
};
const turn=async(width,height)=>{
  await p.setViewportSize({width,height});
  await p.waitForFunction(h=>innerHeight===h,height);
  await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
};
p.on('pageerror',e=>errors.push(e.message));
try{
  await p.addInitScript(url=>{
    window.YOWEN_AUTH_CONFIG={supabaseUrl:url,supabasePublishableKey:'local-only',provider:'supabase',googleOAuthEnabled:true,appleOAuthEnabled:true};
    if(self!==top)return;
    window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{}};
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:2,intro:'short',quality:'low',reduce:true,theme:'abyss',sound:false}));
    for(const k of ['warmth.intro.v2','warmth.intro.v3','warmth.intro.seen'])localStorage.setItem(k,'1');
  },base);
  await p.emulateMedia({reducedMotion:'reduce'});
  await context.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url()), path=url.pathname;
    if(url.origin!==base)return route.abort();
    requests.push(path);
    if(path==='/auth/v1/settings')return route.fulfill({json:{external:{email:true,google:true,apple:true}}});
    if(!path.startsWith('/functions/v1/llm/forum/'))return route.continue();
    const op=path.split('/').pop(),headers=req.headers();
    if(headers.authorization||headers.referer?.includes('intro/'))errors.push('unexpected visitor credentials');
    if(req.method()==='POST'){
      const body=req.postDataJSON(),key=headers['x-warmth-forum-guest'];
      writes.push({op,key,body});
      if(op==='post')post={...body,id:17,author_name:'訪客',author_tag:'guest-test',mine:true,status:'visible',
        created_at:new Date().toISOString(),excerpt:body.body,likes:0,comments:0};
      if(op==='post')await waitPost;
      if(op==='comment')await waitReply;
      if(op==='delete')post=null;
      return route.fulfill({json:{id:17,status:'visible',comments:1}});
    }
    const json=op==='list'?{list:post?[post]:[]}:{post,comments:[]};
    return route.fulfill({json});
  });
  await p.goto(base+'/native/launch.html',{waitUntil:'commit'});
  await p.waitForURL(base+'/intro/index.html?next=%2F');
  await p.locator('#app[data-state=auth] #emailInput').waitFor();
  assert.equal(requests.some(s=>s.includes('Forum.dc.html')||s.includes('/forum/')),false);
  await p.locator('#emailInput').fill('tester@example.test');
  for(const [w,h] of [[568,320],[320,568],[820,1180],[390,844]]){
    await turn(w,h);
    await ready(trigger);
    await ready(p.locator('#authCard [data-l=zh-Hans]'));
    assert.ok(await p.locator('#authCard').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await screenshot('login-'+w);
  }
  // A different tab may have just recovered a session on a shared tablet.
  await p.evaluate(()=>{
    window.YowenID={session:()=>({id:'prior',nick:'previous'}),accessToken:async ()=>'prior-session'};
    localStorage.setItem('warmth.forum.hidden',JSON.stringify({17:true}));
    localStorage.setItem('warmth.forum.blocked',JSON.stringify({'member':'previous'}));
  });
  await trigger.tap();
  await ready(back);
  assert.equal(await guest.locator('#atroot').evaluate(()=>WarmthForum.account()),null);
  await ready(plus);
  await ready(guest.locator('[aria-label="搜尋"]').first());
  await ready(guest.locator('[aria-label="訊息中心"]').first());
  assert.equal(await guest.locator('a[href="Home.dc.html"]').isVisible(),false);
  assert.equal(await guest.locator('body').evaluate(()=>!!window.WOS?.live),false);
  assert.match(await guest.locator('#athero').textContent(),/訪客也可以發文和留言/);
  await plus.tap();
  assert.equal(await guest.getByText('讓 TA 發一篇',{exact:true}).isVisible(),false);
  await guest.locator('#atctitle').fill('週末一起玩');
  await content.fill('週末有人想玩你畫我猜嗎？');
  for(const [w,h] of [[320,568],[390,342],[568,320],[844,390],[820,1180],[390,844]]){
    await turn(w,h);
    await ready(publish);
    await ready(back);
    await content.tap({trial:true});
    assert.equal(await content.inputValue(),'週末有人想玩你畫我猜嗎？');
    assert.ok(await guest.locator('#atcomposer .ns').first().evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await screenshot('compose-'+w);
  }
  const posted=p.waitForRequest(r=>r.url().endsWith('/forum/post') && r.method()==='POST');
  await publish.tap();await posted;
  await content.fill('這是另一篇還沒發出去的草稿');
  const saved=p.waitForResponse(r=>r.url().endsWith('/forum/post'));
  sendPost();await saved;
  await guest.locator('article[data-forum-post="17"]').first().waitFor();
  await publish.waitFor();
  assert.equal(await content.inputValue(),'這是另一篇還沒發出去的草稿');
  assert.equal(writes[0].body.body,'週末有人想玩你畫我猜嗎？');
  await guest.locator('#atcomposer [aria-label="關閉"]').tap();
  assert.equal(writes.length,1);
  await guest.locator('#athero').getByText('週末一起玩',{exact:true}).waitFor();
  if(process.env.SHOTS){
    await guest.locator('[role="status"][style*="opacity: 0"]').filter({hasText:'已發布到'}).waitFor({state:'attached'});
    await screenshot('forum-home');
  }
  await guest.locator('#athero button').first().tap();
  await comment.fill('可以');
  await turn(568,320);
  await ready(send);
  await comment.evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',keyCode:229,isComposing:true,bubbles:true})));
  await comment.evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',repeat:true,bubbles:true})));
  assert.equal(writes.length,1);
  assert.ok(await comment.evaluate(el=>{
    const style=getComputedStyle(el.parentElement);
    const [r,g,b,a=1]=style.backgroundColor.match(/[.0-9]+/g).map(Number);
    const [i,j,k]=getComputedStyle(el).color.match(/[.0-9]+/g).map(Number);
    const linear=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;
    const lum=(x,y,z)=>.2126*linear(x)+.7152*linear(y)+.0722*linear(z);
    const bg=lum(r,g,b),fg=lum(i,j,k);
    return a===1 && (Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)>=4.5;
  }),'the reply bar has a solid background and legible text');
  await screenshot('reply-568');
  const sent=p.waitForRequest(r=>r.url().endsWith('/forum/comment') && r.method()==='POST');
  await send.tap();await sent;
  await comment.fill('下一句還沒送出');
  const done=p.waitForResponse(r=>r.url().endsWith('/forum/comment'));
  finish();await done;
  await guest.locator('#atdetail').evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  assert.equal(await comment.inputValue(),'下一句還沒送出');
  assert.deepEqual(writes.map(item=>item.op),['post','comment']);
  assert.ok(writes.every(x=>x.body.author_name==='' && x.body.kind==='player'));
  assert.match(writes[0].key,/^[a-f0-9]{64}$/);
  assert.equal(writes[0].key,writes[1].key);
  assert.equal(JSON.stringify(writes).includes('tester@'),false);
  await back.tap();
  await p.locator('#guestForumView').waitFor({state:'detached'});
  assert.equal(await p.locator('#emailInput').inputValue(),'tester@example.test');
  assert.equal(await p.locator('#agree').isChecked(),false);
  assert.equal(await p.evaluate(()=>!!window.__ywGLHold||!!localStorage.getItem('yowen_supabase_auth_v1')),false);
  await trigger.tap();
  // The guest can remove the same post after leaving and re-entering.
  await turn(390,844);
  await ready(plus);
  const article=guest.locator('article[data-forum-post="17"]').first();
  const more=article.locator('[aria-label="更多選項"]');
  await ready(more);await more.tap();
  await guest.getByText('刪除這篇',{exact:true}).tap();
  const confirm=guest.getByRole('dialog',{name:'確認刪除'}).getByText('刪除',{exact:true});
  assert.equal(writes.length,2);
  await confirm.tap();
  await article.waitFor({state:'detached'});
  assert.equal(writes.length,3);
  assert.equal(writes[2].op,'delete');
  assert.equal(writes[2].key,writes[0].key);
  assert.deepEqual(writes[2].body,{post:17});
  assert.equal(await p.evaluate(()=>localStorage.getItem('warmth.forum.hidden')),JSON.stringify({17:true}));
  await plus.tap();
  await guest.locator('#atcomposer').getByText('去登入',{exact:true}).tap();
  await p.locator('#guestForumView').waitFor({state:'detached'});
  assert.ok(!requests.some(s=>['/index.html','/os/Home.dc.html','/os/Account.dc.html','/auth/v1/otp'].includes(s)));
  assert.deepEqual(errors,[]);
  console.log('✓ 公開論壇在開啟時才載入，訪客可發文、留言、管理發言和返回登入，旋轉和延遲回覆不清空草稿');
}catch(e){
  await screenshot('forum-error').catch(()=>{});
  console.error('Guest test errors',errors);
  throw e;
}finally{sendPost();finish();await browser.close();srv.close()}
