import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withAngel} from './angel-fixture.mjs';
const kit=process.env.CHECK_WEBKIT==='1';
await withAngel(async page=>{
  page.setDefaultTimeout(10000);
  let f,no=false,prompt='轉轍器';
  const tap=async(op,n=0)=>{
    const el=f.locator('[data-op="'+op+'"]').nth(n);
    await el.tap();await ready();
  };
  const ready=()=>f.locator('#desk[aria-busy=false]').waitFor({state:'attached'});
  const select=async(q,v)=>{await f.locator(q).selectOption(v);await ready();};
  const shot=async name=>{
    const problems=await f.evaluate(()=>[...document.querySelectorAll('#studio,#desk,.screen,.story-proof,.row,.plot,.controls,.tabs,.image,dialog[open],button:not(.disabled)')]
      .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(x=>[x.tagName,x.className,x.clientWidth,x.scrollWidth,[...x.children].slice(0,4).map(b=>[b.tagName,b.className,b.clientWidth,b.scrollWidth])]));
    if(process.env.STORY_SHOTS)await page.screenshot({path:process.env.STORY_SHOTS+'/'+(kit?'wk-':'c-')+name+'.png',scale:'css'});
    assert.deepEqual(problems,[],name+' overflow');
  };
  async function home(){
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  }
  const open=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Stage.html',{}));
    f=await (await page.locator('.wos-win.top.ready[data-page=Stage] iframe').elementHandle()).contentFrame();
    await ready();await f.locator('[data-op=sample]').waitFor();
  };
  page.on('dialog',d=>no?d.dismiss():d.type()==='prompt'?d.accept(prompt):d.accept());
  const requests=[];
  page.on('request',r=>{if(/(?:functions\/v1|api\/ai|\/api\/llm|api\/core\/agent)/.test(r.url()))requests.push(r.method());});
  const rows=()=>page.evaluate(()=>api('core/stage'));
  try{
    await open();await shot('shelf');
    assert.equal((await rows()).total,0);
    await tap('sample');await shot('director');
    assert.equal(await f.locator('.route-map button').count(),5);
    await select('select[data-key=proof]','2');
    await f.locator('#person .actor-art').waitFor();
    for(const style of ['cat','post','station']){
      await select('select[data-key=figure][data-i="0"]',style);
      await f.locator('.story-proof').scrollIntoViewIfNeeded();await shot('actor-'+style);
    }
    const person=()=>f.locator('#person .actor-art');
    const keeper=await person().innerHTML();
    await select('select[data-key=proof]','1');await shot('actor-bell');
    assert.notEqual(await person().innerHTML(),keeper);
    await tap('matchFigures');
    await f.locator('.plot').scrollIntoViewIfNeeded();await shot('plot');
    await tap('inspect',2);await ready();
    assert.equal(await f.locator('[data-key=scene]').inputValue(),'sky');
    await select('select[data-key=scene]','zero');
    await select('select[data-key=visual][data-i=frame]','right');
    await select('select[data-key=visual][data-i=air]','glow');
    const activity=()=>f.locator('[data-op=sound]').getAttribute('aria-pressed');
    assert.equal(await activity(),'false');
    await tap('sound');assert.equal(await activity(),'true');
    await tap('sound');assert.equal(await activity(),'false');
    const photos=await f.evaluate(async()=>{
      const add=async(id,priv=false)=>{
        const c=document.createElement('canvas');c.width=240;c.height=125;
        const g=c.getContext('2d');
        g.fillStyle='#246';g.fillRect(0,0,240,125);
        g.fillStyle='#fae4b8';g.beginPath();g.arc(142,52,22,0,Math.PI*2);g.fill();
        const blob=await new Promise(r=>c.toBlob(r));
        return WarmthAlbum.add(blob,{id,priv,name:'FILE_NOT_FOR_EXPORT.png',note:'PRIVATE_NOTE'});
      };
      for(let i=1;i<=13;i++)await add('local-'+String(i).padStart(2,'0'));
      await add('private',true);await add('removed');await WarmthAlbum.trash(['removed']);
      return (await WarmthAlbum.stillPage()).items.map(x=>x.id);
    });
    assert.equal(photos.length,12);
    await tap('art');await shot('album');
    const count=()=>f.locator('[data-op=pick]').count();
    assert.equal(await count(),12);await tap('moreArt');assert.equal(await count(),1);
    await tap('beforeArt');await tap('pick');await shot('review');
    await tap('cancel');assert.equal(await f.locator('.story-photo img').count(),0);
    await tap('art');await tap('pick');await tap('useArt');
    await f.locator('.story-photo img').waitFor();await shot('backdrop');
    const draft=await f.evaluate(()=>sessionStorage[Object.keys(sessionStorage).find(x=>x.startsWith('warmth.stage.draft.'))]||'');
    assert(!/local-|private|removed|FILE_NOT_FOR_EXPORT/.test(draft));
    assert.equal((await rows()).total,0);await tap('save');
    const id=(await rows()).items[0].id;
    const read=()=>page.evaluate(id=>api('core/stage/'+id),id);
    const data=await read();
    assert.equal(data.visual.find(x=>x.id==='zero').art.id,photos[0]);
    assert.equal(data.visual.find(x=>x.id==='zero').air,'glow');
    const dl=page.waitForEvent('download');
    await tap('edition');const file=await dl;
    const bytes=await readFile(await file.path());
    assert(!/local-|FILE_NOT_FOR_EXPORT|PRIVATE_NOTE|cast|slots|data:image/.test(bytes.toString()));
    assert.equal(JSON.parse(bytes).format,'warmth.story/1');
    await tap('run');await tap('begin');await f.locator('.story-photo img').waitFor();
    await tap('advance');await tap('advance');await shot('decision');
    await tap('marks');await tap('mark');assert.equal((await read()).slots[0].name,prompt);
    await tap('marks');await shot('bookmarks');
    no=true;await tap('erase');no=false;assert.equal((await read()).slots.length,1);await tap('cancel');
    await tap('sound');assert.equal(await activity(),'true');
    await tap('choose',1);assert.equal(await activity(),'false');
    await tap('advance');await tap('advance');
    assert.deepEqual((await read()).position.endings,[2]);await shot('end');
    await tap('finish');await tap('back');await home();
    await open();await tap('open');await tap('marks');await tap('recall');
    await f.locator('.story-photo img').waitFor();
    assert.deepEqual((await read()).position.path,[0]);assert.equal((await read()).position.line,2);
    // The album is also open in another same-profile document. An edit in
    // that context must invalidate an already decoded backdrop immediately.
    await page.addScriptTag({url:'/os/album-store.js'});
    assert(await page.evaluate(id=>WarmthAlbum.all().then(list=>list.some(x=>x.id===id)),photos[0]));
    await page.evaluate(id=>WarmthAlbum.patch([id],p=>{p.priv=true;}),photos[0]);
    await f.locator('.story-photo img').waitFor({state:'detached'});
    await f.locator('.art-state').filter({hasText:/變更|change|変更|更改|바뀌/}).waitFor();
    await tap('choose',0);await tap('advance');await tap('choose',0);await tap('advance');await tap('advance');
    assert.deepEqual((await read()).position.endings,[2,3]);
    await tap('finish');await tap('marks');await tap('erase');
    assert.equal((await read()).slots.length,0);await tap('cancel');await tap('back');
    await f.locator('#source').setInputFiles({name:'copy.story.json',mimeType:'application/json',buffer:bytes});
    await f.locator('.story-proof').waitFor();
    assert.equal(await f.locator('.story-photo img').count(),0);
    await select('select[data-key=proof]','2');
    assert.equal(await person().innerHTML(),keeper);
    await tap('save');assert.equal((await rows()).total,2);
    const copy=(await rows()).items.find(x=>x.id!==id);
    const other=await page.evaluate(id=>api('core/stage/'+id),copy.id);
    assert.deepEqual(other.visual,data.visual.map(v=>({...v,art:null})));
    assert.equal(other.cast.length+other.slots.length,0);
    assert.deepEqual(requests,[]);
    console.log('Novel path: draft, map, direction, audio, real private album revocation, bookmarks, endings and import/export passed.');
  }catch(e){
    if(f){
      console.log(await f.evaluate(()=>[document.querySelector('#status')?.innerText,
        document.querySelector('dialog[open]')?.innerText?.slice(0,100),document.querySelector('#desk')?.innerText?.slice(0,100)]).catch(()=>false));
      await shot('failure').catch(()=>{});
    }
    throw e;
  }
},{width:390,height:844},null,{mobileTouch:true});
