// Disposable GoTrue, Storage and PostgreSQL only. No browser-injected
// responses or fabricated identity tokens. Media is generated locally.
import assert from 'node:assert/strict';
export {createAccount,withDevices} from './live-devices.mjs';
export async function album(d){
  const page=d.page;
  await page.evaluate(()=>WarmthOS.nav('Album.html'));
  const f=await (await page.locator('.wos-win.top.ready[data-page=Album] iframe').elementHandle()).contentFrame();
  await f.waitForFunction(()=>window.AL?.S.ready);
  assert.ok(await f.evaluate(()=>WarmthAlbumCloud.signedIn()));
  return Object.assign(d,{f,
    async add(id,color,priv=false){
      await f.evaluate(async({id,color,priv})=>{
        const c=document.createElement('canvas');c.width=115;c.height=73;
        const g=c.getContext('2d');g.fillStyle=color;g.fillRect(0,0,115,73);
        await WarmthAlbum.add(await new Promise(r=>c.toBlob(r)),{id,priv,name:id+'.png',note:priv?'LOCAL_ONLY':'風景'});
      },{id,color,priv});
    },
    patch:(id,note)=>f.evaluate(([id,note])=>WarmthAlbum.patch(id,p=>{p.note=note;}),[id,note]),
    rows:()=>f.evaluate(async()=>(await WarmthAlbum.all()).map(x=>[x.id,x.note,x.priv,!!x.del]).sort()),
    history:()=>f.evaluate(()=>WarmthAlbumCloud.history()),
    async call(op,...args){
      const result=await f.evaluate(async({op,args})=>{
        try{return {data:await WarmthAlbumCloud[op](...args)};}
        catch(e){return {error:e.code||e.name,review:e.review,why:e.message,stack:String(e.stack||'').match(/album[^/ ]*\.m?js:\d+:\d+/g)};}
      },{op,args});
      if(result.error)throw Object.assign(Error(result.why+' '+(result.stack||[]).join(' ')),{code:result.error,review:result.review});
      return result.data;
    },
    digest:id=>f.evaluate(async id=>{
      const b=await WarmthAlbum.fullBlob(id);
      if(!b)return null;
      const hash=await crypto.subtle.digest('SHA-256',await b.arrayBuffer());
      return Array.from(new Uint8Array(hash)).join('-');
    },id)
  });
}
export async function rejects(p,code){
  let e;try{await p;}catch(err){e=err;}
  assert.ok(e,'expected refusal '+code);
  if(code)assert.equal(e.code,code,e.message);
  return e;
}
