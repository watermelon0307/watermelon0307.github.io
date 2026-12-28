// Byte-for-byte matches from the original application table. Confirm
// the real SQLite picker keeps the original URLs across an app restart.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {localBrowser} from '../check/browser-fixture.mjs';
const manifest={
  "avatars/angel-a01.webp": "a1717cce624c34e8856136ddb60559d00efe35346ab8a0b4149249a0d0ecd928",
  "avatars/angel-a02.webp": "86c120924da334d0ab29eae09ec3fc2ff2e4671cbb8dc41190704548491a7654",
  "avatars/angel-a03.webp": "fec5be674b19c9f1bdc9de1ace9a10191d11e3d6c1432c1171a861e1c19c6b6b",
  "avatars/angel-a04.webp": "e236c158a50a5ad548c3c26b26abc70265d5d086455da98ae76f6046c6edd9c0",
  "avatars/angel-a05.webp": "4862035afd0266d1a35f330b83c2be1dffdf2fa6b9f11f20ec8cee34fb2057fa",
  "avatars/angel-a06.webp": "b8e7604002a49058fc7d33803d70ea26a3811bd5017f2c38e90b536783ce358c",
  "avatars/angel-a07.webp": "c53ce35e23b32560d21de32674fb497256eea9cc2543d9193d10fbcfe10535fc",
  "avatars/angel-a08.webp": "d4c628c64436ff33061f7d1cdc69e56636adc2dd5713426190472ef0fea1ad08",
  "avatars/angel-a09.webp": "82d870a677129011f5e2c5e72c97e66d4b934acfd15b11d658116dd9e62f1806",
  "avatars/angel-a10.webp": "a1244e4f323276747d0c52d94a43e8e16f70aaabd96b215b7d97d1acc243a810",
  "avatars/angel-a11.webp": "9fabb1b5e5fa4df5a9cd4f8901f966dcc4862945bd6dc7a96b698a9873c187a3",
  "avatars/angel-a12.webp": "a99d27c40d18762ba4fea4c86bd15ece0016b573328da6c6378ef2e6c88db9b7",
  "avatars/angel-a13.webp": "4fcb556c69bfa5d43fa325991a1780fc1d1642758c38fe4da86dff10da00279c",
  "avatars/angel-a14.webp": "19a18560011a2fb41a45741ef43fcce2d488e32cedca63a674ff07908c0d547b",
  "avatars/angel-a15.webp": "c13505fcdd4f415f6554dfdac92a1e5ad2b34ca7ec2f6396f1aedda08fd3da77",
  "avatars/angel-a16.webp": "942c4dd5efa04e0275dec63e592a1036a1967aadd13e42fc273f4b5d9fce3067"
};
const paths=Object.keys(manifest);
const root=new URL('../../',import.meta.url);
assert.equal(paths.length,16);
let size=0;
for(const path of paths){
  const image=await readFile(new URL(path,root));
  assert.equal(createHash('sha256').update(image).digest('hex'),manifest[path],path);
  assert.ok(image.length<20*1024,path);
  size+=image.length;
}
assert.ok(!(await readFile(new URL('index.app.js',root),'utf8')).includes('data:image/webp;base64,'));
const seen=[], errors=[];
const {srv,browser,page,base}=await localBrowser(undefined,[],{
  async serve(req,res,path,type){
    if (!(path in manifest)) return;
    seen.push(path);
    const bytes=await readFile(new URL(path,root));
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'public, max-age=3600'}).end(bytes);
    return true;
  }
});
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'profile_local',login:'demo',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  const launch=async()=>{
    await page.goto(base+'/index.html?from=intro');
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
    return page.evaluate(async()=>{
      const r=await fetch('/api/angel/avatars');
      if(!r.ok) throw Error('Cannot read profile picker');
      return (await r.json()).filter(x=>/^av_b\d+$/.test(x.id));
    });
  };
  const list=await launch();
  assert.deepEqual(list.map(x=>x.url).sort(),paths.map(p=>'/'+p));
  assert.deepEqual(seen,[],'do not fetch images for unmounted profiles');
  const decode=items=>page.evaluate(async items=>Promise.all(items.map(async({url})=>{
    const img=new Image();
    img.decoding='async';
    img.src=url;
    document.body.appendChild(img);
    try{
      await img.decode();
      return [new URL(img.currentSrc).pathname,img.naturalWidth,img.naturalHeight];
    }finally{img.remove()}
  })),items);
  const [first,...others]=list;
  const frames=await decode([first]);
  assert.deepEqual(seen,[first.url.slice(1)],'only the requested profile should load');
  frames.push(...await decode(others));
  assert.ok(frames.every(([url,w,h])=>url.startsWith('/avatars/')&&w>0&&h>0));
  assert.deepEqual([...seen].sort(),paths);
  await page.evaluate(()=>__yuwenLocal.flush());
  assert.deepEqual(await launch(),list,'owner mappings stable');
  assert.deepEqual(errors,[]);
  console.log('PASS', browser.version(),'16 original, decodable portraits',size,'bytes, none at Home');
} finally {await browser.close();srv.close();}
