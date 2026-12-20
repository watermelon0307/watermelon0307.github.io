// Two real renders and album commits. Delay only a real image-encoding
// callback at the end to check that an owner transition aborts that write.
import {withCoast} from './fixture.mjs';
import assert from 'node:assert/strict';
await withCoast(async({page,q,use,shot,panel,read,wait})=>{
  const app=q('#coast');
  const preview=async()=>{
    await use('photo');
    const img=q('dialog .ct-souvenir');
    await img.evaluate(e=>e.decode());
    const info=await img.evaluate(e=>{
      const canvas=document.createElement('canvas');canvas.width=120;canvas.height=150;
      const ctx=canvas.getContext('2d');ctx.drawImage(e,0,0,120,150);
      const tiles=new Set(new Uint32Array(ctx.getImageData(15,15,90,90).data.buffer));
      return [e.naturalWidth,e.naturalHeight,tiles.size];
    });
    assert.deepEqual(info.slice(0,2),[960,1200]);assert.ok(info[2]>50);
  };
  const before=await app.getAttribute('data-mode');
  await preview();await shot('preview');
  const keep=q('dialog [data-city="keep"]');
  await keep.evaluate(el=>el.click());
  assert(!await app.evaluate(()=>!!window.WarmthAlbum));
  const prior=await q('.ct-souvenir').getAttribute('src');
  await panel('close');
  assert(await app.evaluate((_,url)=>fetch(url).then(()=>false,()=>true),prior));
  await preview();
  await keep.dblclick({delay:10});
  await q('#city-sheet[open]').waitFor({state:'hidden'});
  const all=()=>app.evaluate(async()=>{
    const rows=(await window.WarmthAlbum.all()).filter(p=>p.src==='coast');
    const out=[];
    for(const row of rows){
      const b=await window.WarmthAlbum.fullBlob(row.id);
      out.push([row.priv,row.w,row.h,b.type,b.size,JSON.stringify(row)]);
    }
    return out;
  });
  const photos=await all();
  assert.equal(photos.length,1);
  assert.deepEqual(photos[0].slice(0,4),[false,960,1200,'image/png']);
  assert.ok(photos[0][4]>10000);
  assert(!/海岸之行|coast-a|PRIVATE_SCOPE/.test(photos[0][5]));
  if(before==='3d')await use('mode');
  await q('#coast[data-mode=flat]').waitFor();
  await preview();await shot('flatPreview');await panel('keep');
  await wait();assert.equal((await all()).length,2);
  assert.equal((await read()).revision,0);
  await preview();
  await app.evaluate(()=>{
    const proto=HTMLCanvasElement.prototype,submit=proto.toBlob;
    proto.toBlob=function(cb,type,...rest){
      return submit.call(this,blob=>{
        if(type==='image/jpeg'&&!window.releaseThumb)window.releaseThumb=()=>cb(blob);
        else cb(blob);
      },type,...rest);
    };
    const add=window.WarmthAlbum.add;
    window.WarmthAlbum.add=(...args)=>window.photoCommit=add(...args).then(p=>!!p,e=>{throw e});
  });
  await keep.click();
  await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>f.src.includes('Voyage.html')&&f.contentWindow.releaseThumb));
  const aborted=await app.evaluate(async()=>{
    document.dispatchEvent(new CustomEvent('yw:owner-leaving'));
    window.releaseThumb();return window.photoCommit.then(()=>false,()=>true);
  });
  assert(aborted);assert.equal((await all()).length,2);
  await q('main[data-view=error]').waitFor();
  assert.equal(await q('#coast *').count(),0);
  console.log('PASS saved pixels',before,'and flat, trusted confirmation, no duplicates, abort on owner leaving during encoding.');
});
