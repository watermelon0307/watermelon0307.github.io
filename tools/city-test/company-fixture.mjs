import assert from 'node:assert/strict';
import {join} from 'node:path';
import {openPeer,account,running,sleep} from '../link-test/isolated.mjs';
export {sleep};
export const dir=process.env.FRIEND_SHOTS;
export const wk=process.env.TABLE_WEBKIT==='1';
export const until=async(fn,msg,deadline=17000)=>{
  const end=Date.now()+deadline;
  while(Date.now()<end){if(await fn())return;await sleep(100);}
  throw Error(msg);
};
async function open(u,width,room,useLink){
  const page=u.p=await openPeer(u,width);
  await page.emulateMedia({reducedMotion:'reduce'});
  u.logs=[];u.ops=[];
  page.on('request',req=>{
    if(req.method()!=='POST')return;
    const m=req.url().match(/\/rpc\/warmth_link_(\w+)$/);
    if(!m)return;
    u.ops.push(m[1]);
    if(m[1].startsWith('coast_'))u.logs.push({op:m[1].slice(6),args:req.postDataJSON()});
  });
  u.f=page.frameLocator('iframe[src*="Voyage.html"]').last();
  const get=u.get=s=>u.f.locator(s);
  u.root=get('#coast');
  u.cmd=(op,id,from='')=>get(from+'[data-city="'+op+'"]'+(id==null?'':'[data-key="'+id+'"]'));
  u.tap=(op,id,from)=>u.cmd(op,id,from).first().tap({timeout:8000});
  u.panel=(op,id)=>u.tap(op,id,'#city-sheet ');
  u.dock=op=>u.tap(op,null,'.ct-dock ');
  u.count=n=>get('#coast[data-peers="'+n+'"]').waitFor();
  u.at=n=>get('#coast[data-at="'+n+'"]').waitFor();
  u.shot=async name=>{
    const overflow=await u.root.evaluate(el=>[el,...el.querySelectorAll('dialog[open],.ct-body,.ct-room,.ct-dock,.ct-chip,.ct-actions,.ct-keys,.ct-heading,.ct-status,.ct-row,.ct-item,.ct-list')]
      .filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+2).map(x=>[x.className||x.id,x.clientWidth,x.scrollWidth]));
    if(dir)await page.screenshot({path:join(dir,(wk?'wk':'ch')+name+'.png'),scale:'css'});
    assert.deepEqual(overflow,[],name);
  };
  u.enter=async(limit=8)=>{
    await u.panel('style',room);
    await u.panel('trait-group',2);
    await get('#city-sheet [data-feature="9"][data-key="'+(width===390?4:3)+'"]').tap();
    await u.panel('review');
    const roomInfo=(await u.rpc('coast_list')).rooms.find(r=>r.room===room);
    assert.equal(await get('#city-label').textContent(),roomInfo.outing.asName);
    if(limit===16){
      assert.equal(roomInfo.outing.capacity,16);
      assert.match(await get('#city-sheet').innerText(),/16/);
      await u.shot('review-'+width);
    }
    await u.panel('go');
    await get('#coast[data-shared="inside"]:is([data-mode="3d"],[data-mode="flat"])').waitFor({timeout:11000});
    assert.equal(u.logs.filter(x=>x.op==='enter').at(-1)?.args.p_capacity,limit===16?16:undefined);
  };
  u.state=async()=>{
    const seat=u.logs.filter(x=>x.op==='enter').at(-1)?.args;assert(seat);
    return u.rpc('coast_state',{p_id:seat.p_id,p_sid:seat.p_sid,p_generation:seat.p_generation+1});
  };
  u.info=async()=>get('#voyage').innerText({timeout:1500}).catch(()=>'no frame');
  u.show=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Voyage.html',{}));
    const b=get('[data-act="meet"]');
    await b.tap();
    try{await get('#city-sheet').waitFor({timeout:4000});}
    catch(e){
      if(!await b.isVisible()||!await page.evaluate(()=>localStorage.getItem('warmth.notice.seen')))throw e;
      await b.tap();
    }
  };
  if(useLink){
    await page.evaluate(()=>WarmthOS.nav('Link.html',{}));
    const chat=u.chat=page.frameLocator('iframe[src*="Link.html"]').last();
    const row=chat.locator('#lk-home .lk-row.room[data-id="'+room+'"]');
    await row.tap();
    const input=u.input=chat.locator('#lk-in');
    try{await input.waitFor({timeout:5000});}catch(e){
      if(e.name!=='TimeoutError'||!await row.isVisible()||!await page.evaluate(()=>localStorage.getItem('warmth.notice.seen')))throw e;
      await row.tap();await input.waitFor();
    }
    await input.fill('DO_NOT_SEND_MY_DRAFT');
    await chat.locator('#lkroot [data-p=plus]').tap();
    await chat.locator('[data-a=group-coast]').tap();
    await get('#city-sheet [data-selected=true]').waitFor({timeout:14500});
  }else await u.show();
  await get('#city-sheet .ct-room').waitFor({timeout:13500});
  assert(!u.logs.some(x=>x.op==='enter'||x.op==='create'));
}
export async function tour(fn,{link=true,extra=0,before,limit=8,mobileHost=false,inspect}={}){
  const pair=[];
  try{
    const a=await account('輕舟'),b=await account('岸邊');
    pair.push(a,b);
    const guests=[];
    for(let i=0;i<extra;i++)guests.push(await account('同行測試 '+(i+1)));
    for(const u of [b,...guests]){
      await u.rpc('request',{p_code:a.me.code});
      const from=(await a.rpc('requests')).incoming[0];
      await a.rpc('respond',{p_id:from.id,p_accept:true});
    }
    const {room}=await a.rpc('group_create',{p_name:'黃昏小隊',p_ids:[b,...guests].map(u=>u.me.id)});
    await Promise.all([open(a,mobileHost?390:1024,room,link),open(b,mobileHost?1024:390,room,false)]);
    if(before)await before(a,b,room,guests);
    assert.equal(await b.cmd('organize').count(),0);
    await a.panel('organize',room);
    assert(!a.logs.some(x=>x.op==='create'));
    if(limit===16){
      assert.equal(await a.cmd('capacity',8).getAttribute('aria-pressed'),'true');
      await a.panel('capacity',16);
      await a.panel('return');
      await a.panel('organize',room);
      assert.equal(await a.cmd('capacity',8).getAttribute('aria-pressed'),'true');
      await a.shot('choose');
      await a.panel('capacity',16);
      assert.equal(await a.cmd('capacity',16).getAttribute('aria-pressed'),'true');
      if(inspect)await inspect(a,'organize');
      await a.shot('party');
      assert(!a.logs.some(x=>x.op==='create'));
    }
    await a.panel('new');
    await Promise.all(pair.map(u=>u.cmd('style',room).waitFor({timeout:18000})));
    const party=(await b.rpc('coast_list')).rooms.find(r=>r.room===room);
    assert(!party.outing.inside);
    assert.equal(party.outing.capacity??8,limit);
    assert.equal(a.logs.filter(x=>x.op==='create').at(-1)?.args.p_capacity,limit===16?16:undefined);
    if(limit===16){
      assert.match(await a.get('#city-sheet').innerText(),/16/);
      await a.shot('opened');
      if(inspect)await inspect(b,'lobby');
    }
    console.log('actual group and outing created. No presence until each reviewed');
    await b.shot('lobby');
    await a.enter(limit);await b.enter(limit);
    await Promise.all(pair.map(u=>u.count(2)));
    await fn(a,b,room,guests);
    for(const u of pair){
      assert(!u.ops.includes('send'));
      assert.doesNotMatch(JSON.stringify(u.logs),/DO_NOT_SEND|journal|latitude|longitude|deviceId|avatar/);
      assert.equal(u.errors,0);
    }
  }catch(e){
    for(const u of pair){
      console.log('trace',u.logs?.slice(-9).map(x=>x.op).join(' '));
      console.log((await u.info?.())?.slice(-470));
      if(dir)await u.p?.screenshot({path:join(dir,'failed-'+pair.indexOf(u)+'.png')}).catch(()=>{});
    }
    throw e;
  }finally{await Promise.allSettled(running.map(b=>b.close()));}
}
