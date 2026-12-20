// Cross-station browsing never turns on the player. Exercise old episodes,
// ownership changes and stale picks against the actual local HTTP routes.
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {station} from './library-data.mjs';
const width=Number(process.env.AIR_WIDTH||390);
await withAngel(async page=>{
  const st=await station(page);
  const initial=await page.evaluate(async({path,episodes,id,other,otherEp})=>{
    const db=YWVecMemApp.db;
    const add=async(room,ref,op,i=0)=>{
      const url='an/rooms/'+room+'/fm/library';
      const {rev}=await api(url);
      return api(url,{op,rev,...ref,i,...(op==='progress'?{done:false}:{})});
    };
    const title='風經過碼頭的時候';
    const parts=[{text:'風從第一座橋吹過來。',score:'sunrise'},
      {text:'遠處有人把燈塔的燈點亮了。',score:'rain'},{text:'末班船開了。',score:''}];
    const studio=path+'/studio';
    const {rev,stationAt}=await api(studio);
    const saved=await api(studio,{v:1,stationAt,op:'save',rev,draft:{title,parts}});
    const {episode}=await api(studio,{op:'finish',v:1,stationAt,rev:saved.rev});
    const ref={id:episode,at:sim.now};
    await add(id,ref,'progress',1);
    await add(id,episodes[29],'mark',2);
    await add(id,episodes[29],'mark',1);
    await add(other,otherEp,'later');
    await add(id,ref,'later');
    await add(id,episodes[27],'later');
    db.run("UPDATE an_rooms SET state='closed' WHERE id=?",other);
    window.libraryState=()=>JSON.stringify(db.all("SELECT key,value FROM settings WHERE key LIKE 'an:fm.listen.%' ORDER BY key"));
    return {ref,title,state:libraryState()};
  },st);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const q=sel=>page.frameLocator('iframe[src*="Angel.html"]').last().locator(sel);
  const action=q('[data-a=fm-shelf]'),s=q('[data-fm-shelf]');
  const wait=()=>s.locator('[data-fm-result]').filter({hasText:/已顯示|找不到|沒有|請輸入|就能/}).waitFor();
  const tab=async key=>{await s.locator('[data-fm-tabs] [data-tab="'+key+'"]').tap();await wait();};
  const kind=async key=>{await s.locator('select').selectOption(key);await wait();};
  const query=async text=>{
    await s.locator('input').fill(text);
    await s.locator('form button').tap();await wait();
  };
  const cards=s.locator('article');
  const inspect=async stage=>{
    if(stage==='open')await q('[data-player]').evaluate(root=>Promise.all(root.closest('#ansheet')?.getAnimations().map(a=>a.finished.catch(()=>{}))||[]));
    const bad=await q('.fm-shelf').evaluate(root=>[root,...root.querySelectorAll('button,select,input,article')]
      .filter(n=>n.clientWidth&&(n.scrollWidth>n.clientWidth+2||n.getBoundingClientRect().right>innerWidth+1||
        n.getBoundingClientRect().left< -1||n.matches('button,select,input')&&(n.clientWidth<44||n.offsetHeight<44)))
      .map(n=>[n.nodeName,n.className,n.clientWidth,n.scrollWidth,n.offsetHeight]));
    assert.deepEqual(bad,[],stage);
    if(stage==='resume'){
      const top=await action.evaluate(el=>el.getBoundingClientRect().top);
      assert(top<350,'expanded controls remain below fold');
    }
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'shelf-'+width+'-'+stage+'.png'),scale:'css'});
  };
  const stage=q('[data-player] [data-a=fm-shelf-play]');
  const close=async()=>{
    await q('.an-sh-h [data-a=close]').filter({visible:true}).last().tap();
    await q('[data-player]').waitFor({state:'detached'});
  };
  const privateUntouched=async()=>{
    assert.equal(await page.evaluate(()=>libraryState()),initial.state);
    assert.deepEqual(await page.evaluate(()=>[sim.calls,...outside]),[0]);
  };
  await q('#annav [data-tab=live]').tap();await q('#anmain [data-sub=fm]').tap();
  assert.equal(await action.getAttribute('aria-expanded'),'false');
  await action.tap();await wait();assert.equal(await cards.count(),1);
  assert.match(await cards.innerText(),/風經過碼頭的時候[\s\S]*第 2 \/ 3 段/);
  await inspect('resume');
  await tab('marks');assert.equal(await cards.count(),2);
  assert.match(await cards.first().innerText(),/第 2 \/ 3 段/);
  assert.match(await cards.nth(1).innerText(),/第 3 \/ 3 段/);
  await cards.nth(1).locator('button').tap();await stage.waitFor();
  assert.equal(await stage.innerText(),'從第 3 段播放');
  await privateUntouched();
  await close();
  await tab('later');assert.equal(await cards.count(),3);
  assert.equal(await cards.locator('em').count(),0);
  assert.equal(await cards.filter({hasText:'十點散步'}).count(),1);
  await kind('user');assert.equal(await cards.count(),1);
  await tab('search');await query('燈塔');assert.equal(await cards.count(),1);
  await kind('all');assert.equal(await cards.count(),2);
  await inspect('search');
  await query('木棉');assert.match(await cards.innerText(),/第 2 \/ 3 段/);
  await query('海邊讀書店');assert.equal(await cards.count(),8);
  await s.locator('[data-fm-more]').tap();
  await s.locator('[data-fm-result]').filter({hasText:'16 筆'}).waitFor();
  assert.equal(await cards.count(),16);
  await query('未出現過的字');assert.equal(await cards.count(),0);
  await query('遠處有人');assert.equal(await cards.count(),1);
  await cards.first().locator('button').tap();await stage.waitFor();
  await privateUntouched();
  assert.equal(await stage.innerText(),'從第 2 段播放');
  assert(await q('.an-fm-voice').isHidden());
  await inspect('open');
  await stage.tap();
  await q('[data-player] [data-a=fm-toggle][aria-label="暫停"]').waitFor();
  assert.match(await q('[data-player] .an-fm-pos').innerText(),/第 2\/3 段/);
  await q('[data-player] [data-a=fm-toggle]').tap();
  await close();
  await s.locator('[data-reload]').tap();await wait();
  await cards.first().locator('button').tap();await stage.waitFor();
  await page.evaluate(id=>YWVecMemApp.db.run('UPDATE an_shows SET deleted_at=? WHERE id=?',sim.now,id),initial.ref.id);
  await stage.tap();await stage.waitFor({state:'detached'});
  assert.equal(await q('[data-player] [data-a=fm-toggle]').count(),0);
  await close();
  await cards.first().locator('button').tap();
  await s.locator('[data-fm-result]').filter({hasText:'無法開啟'}).waitFor();
  assert.equal(await cards.count(),0);
  await action.tap();
  assert(await s.isHidden());
  await action.tap();await wait();
  await tab('search');assert.equal(await s.locator('input').inputValue(),'');
  await query('燈塔');assert.equal(await cards.count(),1);
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
  await s.waitFor({state:'hidden'});assert.equal(await cards.count(),0);
  assert.deepEqual(await page.evaluate(()=>[sim.calls,...outside]),[0]);
  console.log('Cross-station search and continue',width,'px, old stories, closed station, no autoplay, stale reference rejected.');
},{width,height:844},page=>page.addInitScript(()=>{
  if(window!==top)return;
  window.outside=[];
  const request=window.fetch;
  window.fetch=function(input,...rest){
    const url=typeof input==='string'?input:input.url;
    if(/\/api\/(tts|ncm)|\/functions\/v1\/llm/.test(url))outside.push('remote');
    return request.call(this,input,...rest);
  };
}),{mobileTouch:true});
