// Run with a stock local profile. Real WARMTH local API, no billable model.
import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';
const wk=process.env.CHECK_WEBKIT==='1',dir=process.env.VOYAGE_SHOTS;
await withAngel(async page=>{
  page.setDefaultTimeout(11500);
  page.on('dialog',d=>d.accept());
  page.on('pageerror',e=>console.log('frame error',e.stack?.slice(0,280)));
  const cel=page.frameLocator('iframe[src*="Voyage.html"]').last();
  const q=sel=>cel.locator(sel);
  const find=(act,id)=>q('[data-act="'+act+'"]'+(id==null?'':'[data-id="'+id+'"]')).first();
  const ready=async()=>await q('#voyage:not([hidden])[aria-busy=false]').waitFor();
  const tap=async el=>wk?el.tap():el.click();
  const go=async(act,id)=>{
    await ready();
    await tap(find(act,id));
    if(!['dream','remember','app'].includes(act))await ready();
  };
  const capture=async name=>{
    const bad=await q('#voyage').evaluate(el=>[el,...el.querySelectorAll('main,dialog[open],.actions,.paper,.hd,.choice,.stack,.pieces,.tiles,.garden,.row,#paper')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.id||n.className,n.clientWidth,n.scrollWidth]));
    assert.deepEqual(bad,[],name);
    if(dir)await page.screenshot({path:dir+'/'+(wk?'w-':'c-')+name+'.png',scale:'css'});
  };
  const read=() =>page.evaluate(()=>api('core/voyage'));
  const line=async(line=first)=>page.evaluate(v=>api('core/voyage/read',v),line);
  const init=async()=>{
    await go('new');
    await q('#companion').selectOption('travel-a');
    await q('#title').fill('白日旅行 <b>一</b>');await go('begin');
    await q('main[data-view=map]').waitFor();
  };
  let first;
  try{
    await page.evaluate(async()=>{
      angelAdd('travel-a',{persona:'PRIVATE_PERSONA'});angelAdd('travel-b');
      angelAdd('travel-x',{blocked:{at:1}});
      await api('core/permissions',{source:'journey',on:true,revision:0},'PUT');
      WarmthOS.nav('Voyage.html',{});
    });
    await ready();
    await capture('home');
    assert.deepEqual((await read()).actors.filter(a=>a.cid.startsWith('travel-')).map(a=>a.cid).sort(),['travel-a','travel-b']);
    await init();
    first=(await read()).lines[0];
    assert.equal(first.title,'白日旅行 <b>一</b>');
    assert.equal(await q('#sky b b').count(),0);
    await capture('map');
    assert(await find('path','lights').isDisabled());
    await go('path','tide');
    await capture('path');
    await go('choose','0');
    await capture('stamp');
    await go('card','tide00');await go('edit','tide00');
    const txt='紙船 <img src=x onerror="throw 42"> & 橘色的燈';
    await q('#note').fill(txt);await go('note','tide00');
    assert.equal(await q('dialog blockquote').textContent(),txt);
    assert.equal(await q('dialog img').count(),0);
    assert.equal((await line()).state.album[0].note,txt);
    await go('file','tide00');
    const text=await q('dialog pre').textContent();
    assert(text.includes(txt)&&!text.includes('travel-a')&&!text.includes(first.line)&&!text.includes('PRIVATE'));
    await go('save-file');
    await find('app','Files').waitFor();
    const saved=await page.evaluate(async()=>{const rows=await api('core/files');return api('core/files/'+rows.items[0].id)});
    assert.equal(saved.body,text);
    await go('cancel');await go('back');
    await go('switch');
    await init();
    const second=(await read()).lines.find(o=>o.line!==first.line);
    assert.notEqual(first.line,second.line);
    await go('path','peak');await go('choose','1');await go('next-stop','next');await go('back');
    assert.equal((await line(second)).state.album[0].code,'peak01');
    assert.equal((await line()).state.album[0].note,txt);
    await go('switch');await capture('lines');
    await go('open',first.line);await go('tab','album');await capture('album');
    assert.equal(await find('card','peak01').count(),0);
    await go('card','tide00');
    await go('remember','tide00');
    const d=page.frameLocator('iframe[src*="Dream.html"]').last();
    const append=d.locator('[data-s=append-trip]');
    await append.waitFor();
    const memory=()=>page.evaluate(id=>JSON.parse(YWVecMemApp.db.get('SELECT data FROM dl_lines WHERE id=?',id).data).saga?.text,first.line);
    assert.equal(await memory(),undefined);
    await page.evaluate(async l=>{
      const d=await api('core/voyage/read',l);
      const {line,cid,born,created,revision}=d;
      await api('core/voyage/change',{line,cid,born,created,revision,op:'write',key:crypto.randomUUID(),payload:{code:'tide00',note:'月台的鈴聲'}});
    },first);
    await tap(append);
    await append.waitFor({state:'hidden'});
    assert.equal(await memory(),undefined);
    const toVoyage=async()=>{
      await tap(d.locator('[data-t=menu]').first());
      await tap(d.locator('[data-s=voyage]'));
      await q('main[data-view=map]').waitFor();
      await ready();
    };
    await toVoyage();
    await go('tab','album');await go('card','tide00');await go('remember','tide00');
    await append.waitFor();
    await tap(append);await append.waitFor({state:'hidden'});
    assert.match(await memory(),/月台的鈴聲/);
    assert.doesNotMatch(await memory(),/紙船/);
    assert.equal(await page.evaluate(id=>JSON.parse(YWVecMemApp.db.get('SELECT data FROM dl_lines WHERE id=?',id).data).saga,second.line),undefined);
    assert.equal((await page.evaluate(id=>api('core/files/'+id),saved.id)).body,text);
    await toVoyage();
    console.log('Role namespace, two same-name timelines, reviewed file and revalidated dream memory.');
    for(const path of ['tide','peak','grove','lights']){
      await go('path',path);
      for(let i=path==='tide'?1:0;i<4;i++){
        await go('choose',String(i%2));
        await go('next-stop',i===3?'end':'next');
      }
    }
    assert.equal((await line()).state.album.length,16);
    await go('tab','house');
    await capture('house');
    assert(await find('piece','tower').isDisabled());
    await go('piece','buoy');await go('cell',0);assert(await q('#toast.bad').isVisible());
    await go('cell',10);
    await q('#sky-choice').selectOption('sunset');
    await q('#pet').selectOption('fox');
    await go('save-home');
    const home=(await line()).state.home;
    assert.equal(home.pet,'fox');
    assert.equal(home.weather,'sunset');
    assert.deepEqual(home.layout.at(-1),['buoy',4,1,0]);
    await go('water');
    assert.equal((await line()).state.home.water,1);assert.equal(await find('water').count(),0);
    assert.equal((await line(second)).state.home.water,0);
    await go('render');
    if(await q('#canvas canvas').count()){
      await page.waitForFunction(()=>[...document.querySelectorAll('.wos-win iframe')].some(f=>{
        const doc=f.contentDocument;
        const stage=doc?.getElementById('canvas')?.__w3dStage;
        return !!(stage&&stage.canvas.style.visibility!=='hidden'&&stage.renderer.info.render.calls>0);
      }),null,{timeout:24000});
      await capture('3d');
      const x=await q('#canvas').evaluate(n=>n.__w3dStage.camera.position.x);
      await go('turn3d','left');
      assert.notEqual(await q('#canvas').evaluate(n=>n.__w3dStage.camera.position.x),x);
      await go('flat');assert.equal(await q('#canvas canvas').count(),0);
      console.log('W3D camera and renderer disposal verified.');
    }else{
      assert(!process.env.REQUIRE_3D);
      assert(await q('#toast.bad').isVisible());assert(await find('cell',1).isVisible());
      console.log('Grid fallback active.');
    }
    await go('tab','map');
    await go('tab','album');await capture('collection');
    await go('switch');await go('open',first.line);
    assert.equal((await line()).state.home.water,1);
    const stats=await page.evaluate(()=>({calls:sim.calls,events:YWVecMemApp.db.all("SELECT * FROM core_events WHERE topic='journey.stamp'")}));
    assert.equal(stats.calls,0);
    assert.equal(stats.events.length,17);
    assert(!JSON.stringify(stats.events).includes('月台的鈴聲'));
    // Delay only the return path from a real read. Blocking while the inbox
    // is waiting must invalidate that response before it can show the note.
    await go('tab','album');await go('card','tide00');
    await q('main').evaluate(el=>{
      const w=el.ownerDocument.defaultView,old=w.WOS.api;
      w.WOS.api=async function(...args){
        const data=await old(...args);
        if(args[0]==='/api/core/voyage/read'&&!w.releaseOnce)await new Promise(done=>{w.releaseOnce=done});
        return data;
      };
    });
    await tap(find('file','tide00'));
    await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.src.includes('Voyage.html')&&f.contentWindow.releaseOnce));
    await page.evaluate(()=>api('characters/travel-a/block',{on:true}));
    await assert.rejects(()=>line(first),/line_unavailable/);
    await q('main[data-view=error]').waitFor();
    await q('main').evaluate(el=>el.ownerDocument.defaultView.releaseOnce());
    assert.equal((await read()).lines.length,0);
    assert.equal(await q('dialog[open]').count(),0);
    assert(!await q('main').evaluate(n=>n.textContent.includes('白日旅行')));
    console.log('Four paths, cottage, album, no model or cross-line exposure. Blocking hides the journey.');
  }catch(e){
    const msg=await q('#voyage').evaluate(n=>({view:n.querySelector('main')?.dataset.view,body:n.innerText.slice(0,440)})).catch(()=>null);
    console.error('Voyage',msg);
    if(dir)await page.screenshot({path:dir+'/'+(wk?'w-':'c-')+'error.png',scale:'css'}).catch(()=>{});
    throw e;
  }
},{width:390,height:844});
