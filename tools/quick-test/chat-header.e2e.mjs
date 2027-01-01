// A returning chat can paint while the optional shortcut panels are
// still downloading. Verify the actual header, not only the settings API.
import assert from 'node:assert/strict';
import {start,LLM} from '../look-test/rig.mjs';
// Keep independent memory indexing local during fixture creation.
const r=await start({seed:{'warmth.vec.cfg':'{"mode":"local"}'}}), {page,ids:[a,b]}=r;
const core=Promise.withResolvers(), panel=Promise.withResolvers();
const held=[];
const header=frame=>frame.evaluate(()=>({
  name:document.querySelector('.cr-who-n')?.textContent.trim(),
  line:document.querySelector('.cr-who-s')?.textContent.trim(),
  menu:!!window.YWQuickChat,
  ph:WOS.instance().renderVals().ph
}));
try{
  await page.waitForFunction(()=>!!window.YWQuick);
  const entry=await page.evaluate(([a,b])=>{
    const s=YWQuick;
    if(!s.setChar(a.id,{rk:'小雪花',emoji:'🌿',sig:{t:'庭院飄雪',deco:'🌙'}}) ||
       !s.setChar(b.id,{nick:'樹影',sig:{t:'不上畫面',show:false}}))throw Error('cannot save shortcuts');
    return localStorage.getItem(s.KEYS.chars);
  },[a,b]);
  const persona=async()=>JSON.stringify((await r.api('/api/characters/'+a.id)).body);
  const before=await persona();
  await page.route(/\/(yw-quick-core|quick-chat)\.js(?:\?|$)/,async route=>{
    const req=route.request();
    if(req.frame()!==page.mainFrame()){
      const isCore=req.url().includes('yw-quick-core');
      held.push(isCore?'core':'panel');
      await (isCore?core:panel).promise;
    }
    await route.fallback();
  });
  await r.boot();
  await r.nav('Main.dc.html',0);
  const frame=await r.chatWith(0);
  await frame.locator('.cr-who-n').first().waitFor();
  const early=await header(frame);
  console.log('Before chat shortcuts',held,early);
  assert.ok(held.includes('core'));
  assert.equal(early.menu,false);
  assert.equal(early.name,'小雪花 🌿');
  assert.match(early.line,/庭院飄雪/);
  assert.doesNotMatch(early.ph||'',/小雪(?!花)/);
  core.resolve();
  await frame.waitForFunction(()=>!!window.YWQuick);
  await r.chatWith(1);
  const second=await header(frame);
  assert.ok(held.includes('panel'));
  assert.equal(second.menu,false);
  assert.equal(second.name,'樹影');
  assert.doesNotMatch(second.line,/庭院飄雪|不上畫面/);
  await r.chatWith(0);
  assert.equal((await header(frame)).name,early.name);
  panel.resolve();
  await frame.waitForFunction(()=>!!window.YWQuickChat);
  const ready=await header(frame);
  assert.equal(ready.name,early.name);
  assert.match(ready.line,/庭院飄雪/);
  assert.equal(await persona(),before);
  assert.equal(await page.evaluate(()=>localStorage.getItem(YWQuick.KEYS.chars)),entry);
  assert.equal(LLM.calls.length,0);
  const guard=await frame.evaluate(()=>{
    const app=WOS.instance(), old=app.state.typing;
    try {
      app.state.typing=app.state.who;
      const busy=app.renderVals();
      const fallback={npc:{name:'原名',line:'原始內容'}};
      const active=WOS.isCurrentProfile;
      try {
        WOS.isCurrentProfile=()=>false;
        app.__quickHeader(fallback,true);
      } finally { WOS.isCurrentProfile=active; }
      return [busy.npc.line,fallback];
    }finally{app.state.typing=old;}
  });
  assert.doesNotMatch(guard[0],/庭院飄雪/);
  assert.deepEqual(guard[1],{npc:{name:'原名',line:'原始內容'}});
  assert.deepEqual(r.errs,[]);
  console.log('✓ 初次顯示、換房、延後載入、隱藏簽名及人設隔離',ready);
}finally{
  core.resolve();panel.resolve();
  await r.close();
}
