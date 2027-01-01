// Only isolated loopback profiles. A shared module request must not merge
// operations, run cancelled writes, or carry data into a different save.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

async function run(leave){
  let entered,release,timer,downloads=0;
  const started=new Promise(ok=>{entered=ok});
  const held=new Promise(ok=>{release=ok});
  try{
    await withAngel(async page=>{
      assert.equal(downloads,0,'Home should not download editor services');
      const view='characters/reader?view=persona-editor';
      const initial=await page.evaluate(async path=>{
        angelAdd('reader',{distilled:'靜靜觀察',secrets:[{text:'尚未揭露',revealed:false}]});
        window.read=async(path,body,signal,method=body?'PUT':'GET')=>{
          try{
            const r=await fetch('/api/'+path,{signal,method,...body&&{
              headers:{'content-type':'application/json'},body:JSON.stringify(body)
            }});
            return [r.status,await r.json()];
          }catch(e){return [e.name]}
        };
        const role=await api(path);
        window.patch={scope:role.scope,createdAt:role.createdAt,previous:role.text,text:'說話前先聽對方的想法'};
        window.book={revision:0,budget:2048,books:[{id:'sky',entries:[{text:'第一章'}]}]};
        window.snapshot=()=>{
          const db=YWVecMemApp.db;
          const role=JSON.parse(db.get("SELECT data FROM characters WHERE id='reader'").data);
          return {text:role.distilled,revision:db.getSetting('world.studio',{revision:0}).revision};
        };
        return snapshot();
      },view);
      assert.deepEqual(initial,{text:'靜靜觀察',revision:0});
      assert.equal(downloads,0,'Reading a character should not download the editor');
      if(!leave){
        const failure=await page.evaluate(path=>read(path,patch),view);
        assert.equal(failure[0],503);
        assert.match(failure[1].error,/再試/);
        assert.deepEqual(await page.evaluate(()=>snapshot()),initial);
      }
      await page.evaluate(path=>{
        window.stopEdit=new AbortController();
        window.pending=Promise.all([
          read('ai/design?characterId=reader'),
          read('world-studio'),
          read(path,patch)
        ]);
        window.cancelled=read('world-studio',book,stopEdit.signal);
      },view);
      await Promise.race([started,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('no module request')),15000);
      })]);
      clearTimeout(timer);
      const stopped=await page.evaluate(async()=>{
        stopEdit.abort();
        let timer;
        try{return await Promise.race([cancelled,new Promise(ok=>{timer=setTimeout(()=>ok(['pending']),2800)})])}
        finally{clearTimeout(timer)}
      });
      assert.ok([499,'AbortError'].includes(stopped[0]),JSON.stringify(stopped));
      assert.deepEqual(await page.evaluate(()=>snapshot()),initial);
      if(leave)await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_switched'})));
      release();
      const rows=await page.evaluate(()=>pending);
      const statuses=rows.map(r=>r[0]);
      if(leave){
        assert.deepEqual(statuses,[409,409,409]);
        for(const [,result] of rows)assert.ok(Object.keys(result).every(k=>k==='error'||k==='code'));
        assert.deepEqual(await page.evaluate(()=>snapshot()),initial);
      }else{
        assert.deepEqual(statuses,[200,200,200]);
        assert.ok(rows[0][1].route);
        assert.equal(rows[1][1].revision,0);
        assert.equal(rows[2][1].text,'說話前先聽對方的想法');
        assert.ok(!JSON.stringify(rows).includes('尚未揭露'));
        assert.deepEqual(await page.evaluate(()=>snapshot()),{text:rows[2][1].text,revision:0});
        const results=await page.evaluate(async path=>{
          const edit=await read(path,patch);
          const stale=await read(path,{...patch,text:'舊分頁'});
          const save=await read('world-studio',book);
          const old=await read('world-studio',book);
          const world=await api('world-studio');
          const preview=await api('flow/quote',{preview:true,character:'reader'});
          const {character}=await api('characters',{name:'晨光',data:{persona:'攝影愛好者'}});
          const charPath='characters/'+character.id;
          const version=await api(charPath+'/versions',{op:'create',name:'晴天'});
          const named=(await api(charPath+'?view=editor')).character.name;
          const removed=await read(charPath,null,null,'DELETE');
          const missing=await read(charPath+'?view=editor');
          return {edit,stale,save,old,world,preview,version:version.id===character.id,named,removed,missing};
        },view);
        assert.deepEqual(results.edit,rows[2]);
        assert.equal(results.stale[0],409);
        assert.equal(results.stale[1].conflict,true);
        assert.deepEqual(results.save,[200,{revision:1}]);
        assert.equal(results.old[0],409);
        assert.equal(results.world.books[0].entries[0].text,'第一章');
        assert.ok(results.preview.reason,'the test profile has no paid model');
        assert.equal(results.version,true);
        assert.equal(results.named,'晨光');
        assert.deepEqual(results.removed,[200,{ok:true}]);
        assert.equal(results.missing[0],404);
        assert.deepEqual(await page.evaluate(()=>snapshot()),{text:rows[2][1].text,revision:1});
      }
      assert.equal(await page.evaluate(()=>sim.calls),0);
      assert.equal(downloads,leave?1:2);
    },undefined,async page=>{
      await page.route('**/yw-editor-routes.mjs*',async route=>{
        downloads++;
        if(!leave&&downloads===1)return route.fulfill({status:503,body:'unavailable'});
        entered();
        await held;
        return route.continue();
      });
    });
  }finally{clearTimeout(timer);release()}
}
await run(false);
await run(true);
console.log('✓ Desktop stays light. Retry, concurrent reads, cancelled write, saved persona, world revision, versions, no cross-account write or model call.');
