import {album,createAccount,withDevices,rejects} from './album-devices.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

await withDevices(async open=>{
  const user=await createAccount(),a=await album(await open(user.first,{width:865}));
  const base=process.env.LOCAL_SUPABASE_URL,anon=process.env.LOCAL_ANON_KEY;
  assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
  const put=async(path,body,type='application/json')=>{
    const r=await fetch(base+'/storage/v1/object/warmth-saves/'+user.id+'/origin/album/'+path,{
      redirect:'error',method:'POST',headers:{apikey:anon,authorization:'Bearer '+user.first.access_token,
        'content-type':type,'x-upsert':'true'},body
    });
    assert.ok(r.ok,'local legacy upload '+r.status);
  };
  const real=await a.f.evaluate(async()=>{
    const c=document.createElement('canvas');
    c.width=70;c.height=43;
    const g=c.getContext('2d');
    g.fillStyle='teal';g.fillRect(0,0,c.width,c.height);
    return c.toDataURL('image/png').split(',').at(-1);
  });
  const bytes=Buffer.from(real,'base64'),osha=createHash('sha256').update(bytes).digest('hex');
  const at=Date.now()-12000;
  const photo={id:'earlier',name:'港邊.png',priv:false,added:at,at,mt:at,osha,type:'image/png',w:70,h:43,
    tags:['港口'],note:'舊相簿',size:bytes.length,kind:[],chars:[],comments:[],albums:['travel']};
  const legacy=JSON.stringify({v:1,albums:[{id:'travel',n:'沿岸'}],albumsAt:at,photos:[photo],gone:{},goneA:{}});
  await a.add('existing','#789abcdef'.slice(0,7));
  await put('manifest.json','{"photos":');
  await rejects(a.call('enable'),'ALBUM_FORMAT');
  assert.equal((await a.rows()).length,1);
  assert.equal((await a.history()).length,0);
  await put('manifest.json',legacy);
  await put('o/'+osha,Buffer.from('incomplete'),'image/png');
  const review=await rejects(a.call('sync'),'REVIEW');
  await rejects(a.call('sync',{review:review.review}),'CORRUPT');
  assert.equal((await a.rows()).length,1);
  assert.deepEqual(await a.history(),[]);
  await put('o/'+osha,bytes,'image/png');
  const approved=await rejects(a.call('sync'),'REVIEW');
  await a.patch('existing','本機有更新');
  await rejects(a.call('sync',{review:approved.review}),'STALE');
  const yes=await rejects(a.call('sync'),'REVIEW');
  const first=await a.call('sync',{review:yes.review});
  assert.equal(first.rev,1);
  assert.equal((await a.rows()).length,2);
  assert.deepEqual((await a.rows()).map(x=>x[1]),['舊相簿','本機有更新']);
  const versions=await a.history();
  assert.deepEqual(versions.map(x=>x.rev),[1,0]);
  assert.equal((await a.call('listVersion',versions[1].token))[0].name,'港邊.png');
  assert.equal((await a.f.evaluate(()=>WarmthAlbum.albums()))[0].n,'沿岸');
  assert.equal((await a.call('sync')).rev,1);
  console.log('✓ malformed legacy, corrupt image and stale approval retained, exact upgrade preserves catalog, origin backup and new photo');
});
