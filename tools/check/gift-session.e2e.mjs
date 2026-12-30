// Browser-only fixture. Controlled credential turn-over, list and acknowledgement
// delays, fake server at the same loopback origin. No live tokens or entitlements.
import {strict as assert} from 'node:assert';
import {localBrowser} from './browser-fixture.mjs';
const {base,page,browser,srv}=await localBrowser(undefined,[],{serve(req,res){
  if(req.url!=='/test-gifts')return false;
  res.writeHead(200,{'content-type':'text/html;charset=UTF-8'});
  res.end('<!doctype html><html lang="zh-Hant"><title>test</title><body></body></html>');
  return true;
}});
const errors=[];
page.on('pageerror',error=>errors.push(error.name));
try {
  await page.goto(base+'/test-gifts');
  await page.evaluate(base=>{
    const one={id:11,coins:1,message:'A'},two={id:12,member_tier:'plus',member_days:1,message:'B'};
    const api=window.fixture={
      user:'tester',writer:true,token:'test-local',list:[one,two],gets:0,tokens:0,posts:[],events:[],
      signedIn:true,scope:'origin',status:410,receipt:null,
      gate(key){
        let enter,release;
        const ready=new Promise(ok=>{enter=ok;});
        const done=new Promise(ok=>{release=ok;});
        this[key]=async()=>{delete this[key];enter();await done;};
        return {ready,release};
      }
    };
    window.YOWEN_AUTH_CONFIG={supabaseUrl:base,provider:'supabase'};
    window.YWIdn={account:api.user,isCurrent:()=>api.signedIn&&api.user===YWIdn.account};
    window.ywLock={ready:()=>api.writer,writable:()=>api.writer};
    window.YowenID={
      mode:'supabase',session:()=>api.signedIn?{id:api.user}:null,
      async accessToken(options){
        api.tokens++;
        if(options?.profileOwner!==api.user)api.unbound=true;
        await api.awaitToken?.();
        return api.token;
      }
    };
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:'tester'},access_token:'stale'}));
    addEventListener('yw-gift-claimed',e=>api.events.push(e.detail.gift.id));
    const prefix=base+'/functions/v1/llm/gifts';
    window.fetch=async(url,opt)=>{
      if(opt.headers.authorization!=='Bearer test-local')api.wrongSession=true;
      if(url===prefix&&opt.method==='GET'){
        api.gets++;
        await api.awaitList?.();
        return new Response(JSON.stringify({list:api.list}));
      }
      if(url===prefix+'/claim'&&opt.method==='POST'){
        api.posts.push(JSON.parse(opt.body).id);
        await api.awaitClaim?.();
        return new Response(api.receipt||'{}',{status:api.status});
      }
      api.wrongSession=true;
      throw Error('unexpected request');
    };
  },base);
  await page.addScriptTag({url:base+'/yw-gift.js'});
  const run=await page.evaluate(async()=>{
    const steps=[],a=fixture,card=()=>document.getElementById('ywgift');
    const button=()=>card()?.querySelector('[data-g="claim"]');
    const close=()=>card()?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
    const next=()=>new Promise(ok=>setTimeout(ok,0));
    async function drawn(selector){
      const start=performance.now();
      while(!card()?.querySelector(selector)){
        if(performance.now()-start>4000)throw Error('missing acknowledgement '+selector);
        await new Promise(ok=>setTimeout(ok,15));
      }
    }
    const signal=key=>document.dispatchEvent(new Event(key));
    const ensure=(v,label)=>{if(!v)throw Error(label);steps.push(label);};
    a.signedIn=false;
    await YWGift.check(true);
    ensure(!a.gets&&!a.tokens&&!card(),'signed out with a leftover local credential');
    a.signedIn=true;
    window.WarmthOS={current:'FirstChat'};
    await YWGift.check(true);
    ensure(!a.gets&&!a.tokens&&!card(),'no gift traffic or overlays during the fixed tutorial');
    YWGift.open(a.list);
    ensure(!card(),'direct open cannot interrupt the lesson');
    const front=(page)=>{
      Object.assign(WarmthOS,{homePage:'Home',visible:true,current:page,depth:Number(page!=='Home')});
      dispatchEvent(new Event('wos:front'));
    };
    front('Main');
    await YWGift.check(true);
    ensure(!a.gets&&!a.tokens&&!card(),'the active conversation stays uninterrupted');
    front('Home');
    a.token='';
    await YWGift.check(true);
    ensure(!a.gets&&!card(),'empty credential is final');
    a.token='test-local';a.writer=false;
    await YWGift.check(true);
    ensure(!a.gets&&!card(),'a retired tab cannot reopen the card');
    a.writer=true;
    let gate=a.gate('awaitToken');
    const early=YWGift.check(true);
    await gate.ready;
    a.signedIn=false;signal('yowen:logout');gate.release();
    await early;await next();
    ensure(!a.gets&&!card(),'a late token cannot start a request');
    a.signedIn=true;
    gate=a.gate('awaitList');
    const waiting=Promise.all([YWGift.check(true),YWGift.check(true),YWGift.check(false)]);
    await gate.ready;
    a.signedIn=false;signal('yowen:logout');gate.release();
    await waiting;await next();
    ensure(a.gets===1&&!card(),'coalesced checks, no stale list after logout');
    a.signedIn=true;
    await YWGift.check(true);
    ensure(button()&&a.gets===2,'returned to the original account');
    button().click();button()?.click();
    await drawn('.err');
    ensure(card().querySelector('.err')&&button().disabled,'expired gift is locked while the error is visible');
    button().click();await next();
    ensure(a.posts.join()==='11','no accidental claim of the next unseen item');
    close();
    a.status=200;a.receipt='<html>not a confirmation</html>';
    await YWGift.check(true);
    button().click();await drawn('.err');
    ensure(card().querySelector('.err')&&!a.events.length,'a 200 error document never confirms credit');
    a.receipt=JSON.stringify({ok:true,gift:{id:12}});
    button().click();await drawn('.err');
    ensure(card().querySelector('.err')&&!a.events.length,'a mismatched receipt never confirms credit');
    a.receipt=JSON.stringify({ok:true,gift:{id:11}});
    gate=a.gate('awaitClaim');
    button().click();
    await gate.ready;close();
    await YWGift.check(true);
    ensure(!card(),'cannot submit again while confirmation is pending');
    a.signedIn=false;signal('yowen:logout');gate.release();await next();
    ensure(!card()&&!a.events.length,'late acknowledgement cannot notify a new account');
    a.signedIn=true;
    gate=a.gate('awaitList');
    const leaving=YWGift.check(true);
    await gate.ready;
    front('Main');gate.release();await leaving;await next();
    ensure(!card(),'list received after opening chat was discarded');
    front('Home');
    const cover=document.createElement('div');
    cover.className='wos-inst-wrap';document.body.appendChild(cover);
    await YWGift.check(true);
    ensure(!card(),'the desktop sheet keeps a single active dialog');
    front('FirstChat');cover.remove();
    await new Promise(ok=>setTimeout(ok,1100));
    ensure(!card(),'waiting list cannot open over the lesson');
    front('Home');
    await YWGift.check(true);
    ensure(button(),'the card can appear after returning to the desktop');
    front('FirstChat');
    ensure(!card(),'no already visible gift survives the lesson transition');
    front('Home');
    document.documentElement.classList.add('wos-boot');
    await YWGift.check(true);
    signal('yw:owner-leaving');
    document.documentElement.classList.remove('wos-boot');
    await new Promise(ok=>setTimeout(ok,1100));
    ensure(!card(),'overlay pending behind the boot screen was cancelled');
    await YWGift.check(true);
    button().click();await drawn('.done');
    ensure(a.events.join()==='11'&&!!card().querySelector('.done'),'verified receipt delivered once');
    a.writer=false;signal('yw:writer-paused');
    ensure(!card()&&!a.unbound&&!a.wrongSession,'no card survives handoff, all requests bound to owner');
    return steps;
  });
  assert.deepEqual(errors,[]);
  for(const step of run)console.log('✓',step);
}finally{await browser.close();srv.close();}
