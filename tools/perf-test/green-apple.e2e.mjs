// Original WebPs from the inline theme. Test the actual root stylesheet in
// both browser engines, including the shared preview/room wall.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {localBrowser} from '../check/browser-fixture.mjs';

const root=new URL('../../',import.meta.url);
const files=[
  {
    "path": "os/skin/green-apple/wall-a64aaa16eb54.webp",
    "len": 21702,
    "digest": "a64aaa16eb543583d4fb54ed1ee5c5628140914b7d5a3afc984dfda8f02a1a77",
    "width": 640,
    "height": 1204
  },
  {
    "path": "os/skin/green-apple/apple-1db719bc80bd.webp",
    "len": 6120,
    "digest": "1db719bc80bd6482412c8e4620092ea76208ac866e6b5f01b5599eafddc34bdd",
    "width": 420,
    "height": 629
  },
  {
    "path": "os/skin/green-apple/header-d2c5fde301a6.webp",
    "len": 41072,
    "digest": "d2c5fde301a64596a058b4bc69e88f34ec1bc17d4672864d2b20f49542751413",
    "width": 640,
    "height": 853
  }
];
const css=await readFile(new URL('index.classic.css',root),'utf8');
assert.ok(!(await readFile(new URL('index.app.css',root),'utf8')).includes('os/skin/green-apple/'));
assert.ok(!css.includes('data:image/webp;base64,'));
const manifest=Object.fromEntries(files.map(row=>[row.path,row]));
for(const {path,len,digest} of files){
  const bytes=await readFile(new URL(path,root));
  assert.equal(bytes.length,len);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);
}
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
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  assert.deepEqual(seen,[],'home must not request hidden chat themes');
  assert.equal(await page.locator('link[href*="index.classic.css"]').count(),0);
  assert.equal(await page.evaluate(()=>WarmthOS.openApp('#/me/diagnostics')),true);
  await page.locator('#root .topbar').filter({hasText:'連線診斷'}).first().waitFor();
  assert.deepEqual(seen,[],'loading the view sheet must not fetch unused images');
  const [wall,apple,header]=files;
  const loaded=Promise.all(files.map(({path})=>page.waitForResponse(r=>r.url()===base+'/'+path&&r.ok())));
  const result=await page.evaluate(()=>{
    const node=document.createElement('div');
    node.setAttribute('aria-hidden','true');
    node.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:9999';
    node.innerHTML='<div class="cs-thumb" data-chatstyle="green-apple"></div>'+
      '<section class="chatroom" data-chatstyle="green-apple"><div class="room-wall is-preset"></div>'+
        '<div class="cs-apple"></div><div class="room-head"></div></section>';
    document.body.append(node);
    return ['.cs-thumb','.room-wall','.cs-apple','.room-head'].map(selector=>
      getComputedStyle(node.querySelector(selector)).backgroundImage);
  });
  for(const [i,row] of [wall,wall,apple,header].entries())
    assert.ok(result[i].includes(base+'/'+row.path),result[i]);
  const responses=await loaded;
  // Decode the exact responses without creating a second network request.
  for(const [i,response] of responses.entries()){
    const data=await response.body();
    const size=await page.evaluate(async bytes=>{
      const img=new Image();
      const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'image/webp'}));
      try{
        img.src=url;
        await img.decode();
        return [img.naturalWidth,img.naturalHeight];
      }finally{URL.revokeObjectURL(url);}
    },Array.from(data));
    assert.deepEqual(size,[files[i].width,files[i].height]);
  }
  assert.deepEqual([...seen].sort(),Object.keys(manifest).sort(),'one request per image');
  assert.deepEqual(errors,[]);
  console.log('No theme images on Home. Three verified WebPs decoded, one shared wall for preview and chat.');
}finally{
  await browser.close();
  srv.close();
}
