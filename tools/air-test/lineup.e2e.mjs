// A real local library, user gesture and Web Audio in a disposable profile.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from '../check/angel-fixture.mjs';
import {station} from './library-data.mjs';
const width=Number(process.env.AIR_WIDTH||390);
await withAngel(async page=>{
  const data=await station(page);
  const refs=await page.evaluate(async({id,path,episodes})=>{
    const db=YWVecMemApp.db,studio=path+'/studio',lib=path+'/library';
    window.readShelf=()=>api(lib);
    const request=async body=>api(lib,{...body,rev:(await readShelf()).rev});
    window.moveLater=r=>request({op:'remove',...r});
    const enqueue=ref=>request({...ref,op:'later'});
    await request({op:'remember',on:false});
    const make=async(title,parts)=>{
      const {rev,stationAt}=await api(studio);
      const saved=await api(studio,{op:'save',v:1,stationAt,rev,draft:{title,parts}});
      const ready=await api(studio,{op:'finish',rev:saved.rev,stationAt,v:1});
      const show=await api(path+'/episode/'+ready.episode);
      return {at:show.at,id:show.id,i:0};
    };
    const first=await make('卷一 · 抵達海岸',[{text:'潮水來了。',score:''}]);
    const mid={id:'harbor',at:sim.now-75000,i:0};
    const special=[{caption:'潮間帶的小路，只有退潮時才能看見。',score:'pool'},{caption:'明天見。',score:''}]
      .map(p=>({...p,gen:'ai',who:'piano'}));
    db.run('INSERT INTO an_shows(id,room,host,title,segs,basis,gen,created_at) VALUES(?,?,?,?,?,?,?,?)',
      mid.id,id,'piano','卷二 · 潮間帶',JSON.stringify(special),JSON.stringify({kind:'special',format:'walk',v:1,facts:['音樂']}),'ai',mid.at);
    const last=await make('卷三 · 海邊的夜車',[{text:'列車開出月台。',score:'sunrise'}]);
    for(const row of [first,episodes[23],mid,episodes[29],last])await enqueue(row);
    return {first,mid,last};
  },data);
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const frame=page.frameLocator('iframe[src*="Angel.html"]').last();
  const q=sel=>frame.locator(sel);
  const run=op=>q('[data-lineup="'+op+'"]');
  const button=op=>q('.an-fm [data-a="fm-'+op+'"]').first();
  const status=q('[data-run-status]');
  const song=q('[data-songst=playing]');
  const inspect=async label=>{
    const sizes=await q('.an-fm').evaluate(root=>{
      const list=[...root.querySelectorAll('[data-lineup],[data-a=fm-lineup],[data-lineup-panel],[data-lineup-strip]')];
      return list.filter(el=>el.clientWidth&&(el.scrollWidth>el.clientWidth+2||el.matches('button')&&el.offsetHeight<44))
        .map(el=>[el.tagName,el.dataset.lineup,el.clientWidth,el.scrollWidth,el.offsetHeight]);
    });
    assert.deepEqual(sizes,[],label);
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'run-'+width+'-'+label+'.png'),scale:'css'});
  };
  const stage=async title=>{
    try{await q('[data-player] .an-fm-ttl b').filter({hasText:title}).waitFor({timeout:11200});}
    catch(e){console.log('stage',await q('[data-lineup-strip]').innerText().catch(()=>'-'),await q('[data-lineup-panel]').innerText().catch(()=>'-'));throw e;}
  };
  const preview=async()=>{
    await button('lineup').tap();
    await run('start').waitFor();
  };
  const launch=async()=>{
    await preview();
    await run('start').tap();
    await stage('卷一');
  };
  const state=()=>q('.an-fm').evaluate(()=>AN.fm.state());
  await q('#annav [data-tab=live]').tap();
  await q('#anmain [data-sub=fm]').tap();
  await q('#anmain [data-a=fm-open][data-id="'+data.id+'"]').tap();
  await q('[data-fm-op=tab][data-tab=later]').tap();
  await preview();
  assert.match(await q('[data-lineup-panel]').innerText(),/略過 2 集/);
  assert.equal(await q('[data-lineup-panel] li').count(),3);
  assert.equal((await state()).show,null);
  await inspect('preview');
  await run('cancel').tap();
  assert.equal((await state()).show,null);
  await launch();
  // Let the actual clock advance from silent text to the next episode.
  await stage('卷二');await song.filter({hasText:'潮池倒影'}).waitFor();
  assert.match(await status.innerText(),/2 \/ 3/);
  await inspect('middle');
  await button('toggle').tap();
  await q('[data-songst=paused]').waitFor();
  await button('toggle').tap();
  await song.waitFor();
  await run('next').tap();await stage('卷三');await song.waitFor();
  await run('previous').tap();await stage('卷二');
  await button('next').tap();
  await q('.an-fm-now').filter({hasText:'明天見'}).waitFor();
  await button('next').tap();
  await stage('卷三');await song.filter({hasText:'第一班晨車'}).waitFor();
  await button('next').tap();
  await status.filter({hasText:'已播完'}).waitFor();
  assert(!(await state()).playing);
  const saved=await page.evaluate(()=>readShelf());
  assert.equal(saved.later.length,5);assert.equal(saved.history.length,0);
  assert.equal(saved.remember,false);
  await launch();
  await run('next').tap();await song.waitFor();
  await run('stop').tap();
  assert.equal((await state()).show,null);
  // Hold the completed local response, then stop before it reaches the player.
  await preview();
  await q('.an-fm').evaluate(()=>{
    const api=AN.api;
    AN.api=async function(...args){
      const row=await api.apply(AN,args);
      if(args[0].endsWith('/fm/lineup')&&args[1]?.op==='episode'){
        AN.api=api;
        await new Promise(resolve=>{window.letThrough=resolve;});
      }
      return row;
    };
  });
  await run('start').tap();
  await run('stop').waitFor();
  await q('.an-fm').evaluate(()=>new Promise(resolve=>{
    const wait=()=>window.letThrough?resolve():requestAnimationFrame(wait);
    wait();
  }));
  await run('stop').tap();
  await q('.an-fm').evaluate(()=>{window.letThrough();delete window.letThrough;});
  assert.equal((await state()).show,null);
  await launch();
  await q('.an-fm').evaluate(()=>{
    document.documentElement.classList.add('wos-covered');
    document.dispatchEvent(new Event('wos:covered'));
    document.documentElement.classList.remove('wos-covered');
    document.dispatchEvent(new Event('wos:uncovered'));
  });
  assert(!(await state()).playing);
  assert.equal(await run('next').count(),0);
  await button('stop').tap();
  await q('.an-fm').evaluate(()=>AN.fm.T.minute=170);
  await button('night').tap();
  await q('#ansheet [data-sleep="15"]').tap();
  await q('#ansheet .an-sh-h button').first().tap();
  await launch();
  await q('[data-player]').filter({hasText:'睡眠定時到了'}).waitFor();
  assert(!(await state()).playing);
  assert.equal(await run('next').count(),0);
  await launch();
  await page.evaluate(r=>moveLater(r),refs.mid);
  await button('next').tap();
  await status.filter({hasText:'重新預覽'}).waitFor();
  assert(!(await state()).playing);
  assert.equal((await page.evaluate(()=>readShelf())).later.length,4);
  assert.deepEqual(await page.evaluate(()=>[sim.calls,...outside]),[0]);
  assert((await q('.an-fm').evaluate(()=>AN.fm.state().show))===refs.first.id);
  console.log('Original queue',width,'timed handoff, pause, reverse, manual skip, finish, no history, cover, sleep, stale and no external audio');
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
