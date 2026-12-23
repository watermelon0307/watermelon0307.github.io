// Two local colour swatches, persisted in the real album. No fixtures in the live app.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

export const files=['os/travel/from-wander.mjs','os/album-store.js'];
async function open(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.nav('Travel.html'));
  const owner=await page.locator('.wos-win.top.ready[data-page="Travel"] iframe').elementHandle({timeout:30000});
  const frame=await owner.contentFrame();
  await frame.waitForSelector('#tv-stage.on',{timeout:30000});
  await frame.evaluate(async()=>{
    const {keep}=await import('./travel/from-wander.mjs');
    await import('./album-store.js');
    await WarmthAlbum.all();
    window.recordPage=day=>{
      const canvas=document.createElement('canvas'),g=canvas.getContext('2d');
      canvas.width=canvas.height=18;
      g.fillStyle=day?'#d93':'#359';g.fillRect(0,0,18,18);
      return keep({id:'port',name:'海灣',country:'日本',lat:33,lng:132},new Date(2028,4,2+day,11).getTime(),[
        {who:{id:'offline_walker',name:'澈'},diary:'河岸日記',events:[{h:12,place:'岸邊',text:'雲影'+day,photo:canvas.toDataURL('image/jpeg')}]}
      ]);
    };
  });
  return frame;
}
async function read(frame){
  return frame.evaluate(async()=>{
    const s=JSON.parse(localStorage.getItem('warmth.travel.v1'));
    const out=[];
    for(const t of s.trips.filter(t=>t.cid==='offline_walker')){
      const {photo,text}=t.stops[0],id=photo?.id;
      const blob=id&&await WarmthAlbum.fullBlob(id);
      if(!blob?.size)throw Error('Missing original photo');
      out.push({id,text,digest:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())))});
    }
    return out;
  });
}
let first;
export async function prepare(page){
  const frame=await open(page);
  assert.deepEqual(await frame.evaluate(()=>recordPage(0)),{added:1,missed:0});
  first=await read(frame);
  assert.equal(first.length,1);
  assert.equal(first[0].text,'雲影0');
}
export async function rollback(page){
  const frame=await open(page);
  assert.deepEqual(await read(frame),first);
  assert.deepEqual(await frame.evaluate(()=>recordPage(0)),{added:0,missed:0});
}
export async function verify(page,reopen){
  const frame=await open(page);
  assert.equal(await frame.evaluate(()=>navigator.onLine),false);
  for(const file of files){
    const local=await readFile(new URL('../../'+file,import.meta.url));
    const cached=await page.evaluate(async name=>{
      const r=await fetch('/'+name);
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())));
    },file);
    assert.deepEqual(cached,[...createHash('sha256').update(local).digest()],file);
  }
  assert.deepEqual(await read(frame),first);
  assert.deepEqual(await frame.evaluate(()=>recordPage(1)),{added:1,missed:0});
  const rows=await read(frame);
  assert.equal(rows.length,2);
  assert.equal(rows[1].text,'雲影1');
  assert.notDeepEqual(rows[0].digest,rows[1].digest);
  await reopen();
  const fresh=await open(page);
  assert.deepEqual(await read(fresh),rows);
  assert.deepEqual(await fresh.evaluate(()=>recordPage(1)),{added:0,missed:0});
  assert.deepEqual(await read(fresh),rows);
  return {checked:rows.length};
}
