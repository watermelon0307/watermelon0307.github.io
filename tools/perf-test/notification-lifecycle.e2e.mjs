// The real local pause API with only the delivery of one read delayed.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async page=>{
  const tile=page.locator('#wos-nc [data-a="pause"]');
  const state=()=>tile.getAttribute('aria-checked');
  const check=async on=>{
    await page.waitForFunction(on=>{
      const b=document.querySelector('#wos-nc [data-a="pause"]');
      return b&&!b.disabled&&b.getAttribute('aria-checked')===String(on);
    },on);
    assert.equal(await page.evaluate(()=>fetch('/api/autonomy/pause').then(r=>r.json()).then(d=>d.paused)),on);
  };
  const held=async()=>{
    await page.evaluate(()=>{
      const real=window.fetch;
      window.heldPause=null;
      window.fetch=async function(path,options){
        if(path!=='/api/autonomy/pause'||options?.method==='PUT'||options?.cache!=='no-store')
          return real.apply(this,arguments);
        window.fetch=real;
        const response=await real.apply(this,arguments);
        if(!response.ok)throw Error('local request failed');
        const body=await response.json();
        return new Promise(resolve=>{
          window.heldPause={signal:options.signal,value:body.paused,release:()=>resolve(Response.json(body))};
        });
      };
      WarmthNotify.open('c');
    });
    await page.waitForFunction(()=>!!window.heldPause);
  };
  const release=()=>page.evaluate(async()=>{
    const {signal,value,release}=heldPause;
    release();
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
    return {aborted:!!signal?.aborted,value};
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  await page.evaluate(()=>WarmthNotify.open('c'));
  await check(false);
  await page.evaluate(()=>WarmthNotify.close(true));
  await held();
  await tile.click();
  await check(true);
  const stale=await release();
  assert.equal(await state(),'true','a late GET must not undo a committed pause');
  assert.deepEqual(stale,{aborted:true,value:false});
  await tile.click();
  await check(false);
  assert.equal(await page.evaluate(()=>{
    WarmthNotify.close();
    return document.getElementById('wos-nc').hidden;
  }),true,'reduced motion closes synchronously');
  console.log('PASS late pause status, cancel and restore, synchronous close');

  await page.evaluate(async()=>{
    const {character,conversationId}=await api('characters',{name:'早夏',data:{age:25,persona:'插畫家'}});
    YWPreferences.save({preview:'full',notify:true});
    YWVecMemApp.bus.publish({type:'message',message:{id:'nc-probe',sender:character.id,conversationId,
      kind:'text',content:'原稿在書架上',meta:{},createdAt:Date.now()}});
  });
  await page.waitForFunction(()=>WarmthNotify.total()>=1);
  await page.evaluate(()=>WarmthNotify.open('n'));
  const sheet=page.locator('#wos-nc');
  await sheet.getByText('原稿在書架上',{exact:false}).first().waitFor();
  await held();
  assert.doesNotMatch(await sheet.textContent(),/原稿在書架上/);
  await page.evaluate(()=>WarmthNotify.open('n'));
  assert.deepEqual(await release(),{aborted:true,value:false});
  assert.match(await sheet.textContent(),/原稿在書架上/);
  const before=await page.evaluate(()=>WarmthNotify.total());
  const privacy=await page.evaluate(()=>{
    WarmthNotify.close();
    const root=document.getElementById('wos-nc');
    const count=root.querySelectorAll('.wos-nc-pane *').length;
    YWPreferences.save({preview:'name'});
    WarmthNotify.open('n');
    return {count,total:WarmthNotify.total(),preview:root.textContent.includes('原稿在書架上')};
  });
  assert.deepEqual(privacy,{count:0,total:before,preview:false});
  await page.evaluate(()=>WarmthNotify.close());
  await page.emulateMedia({reducedMotion:'no-preference'});
  await held();
  await page.evaluate(()=>{
    WarmthNotify.close();
    document.dispatchEvent(new Event('yw:owner-leaving'));
  });
  assert.equal(await sheet.evaluate(r=>r.hidden&&!r.querySelector('.wos-nc-pane *')),true);
  assert.deepEqual(await release(),{aborted:true,value:false});
  assert.equal(await page.evaluate(()=>WarmthNotify.open('c')),false);
  console.log('PASS hidden panes released, preview revoked, owner exit during close');
},{width:390,height:844});
