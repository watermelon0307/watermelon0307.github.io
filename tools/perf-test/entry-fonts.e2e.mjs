// Validate real browser font matching without signing in or starting playback.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {localBrowser} from '../check/browser-fixture.mjs';

const root=new URL('../../',import.meta.url);
const fonts={
  "warmth-gate-300.woff2":["WarmthSerif","normal","300",29724,"566616d83b59ecbb0eb946f350b685ef78f8f68af2d6692e042ca39820566ba6"],
  "warmth-gate-400.woff2":["WarmthSerif","normal","400",22400,"df7a15d1e26a4e837eb2c23b77f9bc0d0d20b8ef12ea6e5d7d8b30cd84bbc3e6"],
  "warmth-serif-300.woff2":["WarmthSerifFull","normal","300",131820,"83c78dcc021bc192bbb33c0ff00c47af8c072a65e4348885932a8a75cb151804"],
  "warmth-serif-400.woff2":["WarmthSerifFull","normal","400",133112,"5a76572381a2e8285c7e239a39caf670983c96337bb6b356c89556dcc16287c5"],
  "cormorant-garamond-300.woff2":["WarmthLatin","normal","300",21908,"8973d65ce70fb03cee5788acbcc36bc9e74bda2227bbef99f26c826514cc79f7"],
  "cormorant-garamond-400.woff2":["WarmthLatin","normal","400",22876,"8048ac209bec741e1c29cd0cfac5aac1c0c2ba8c3ddbd4a58fa9bd92ef5c63c2"],
  "cormorant-garamond-500.woff2":["WarmthLatin","normal","500",23312,"8197bf53615ddc8c423f444c7f0eec63b7fa0ba093fcfbec60dfdd28429b0fc8"],
  "cormorant-garamond-400-italic.woff2":["WarmthLatin","italic","400",23660,"e48e58027030df56869b795ca6f19b7012158275f7ad7cde1900b4a0b68d02e2"],
  "cormorant-garamond-500-italic.woff2":["WarmthLatin","italic","500",23924,"4fb55a7a6d564d428061fe12c82c896264bcc8b7f0b52840bf88e0db5b91256f"],
  "jost-300.woff2":["WarmthSans","normal","300",9876,"4755701d1a52180592b7619acd5f7f7852beb54adb7ee282ea8ad1d1bcfb2ae6"],
  "jost-400.woff2":["WarmthSans","normal","400",9404,"f94cffda16515fbb1667a2662d6b46f5610a942fd02fe88d67ff98f776288962"],
  "jost-500.woff2":["WarmthSans","normal","500",10476,"98dce4f076fe71a123a7cd44470e6f05e969cb6d7c9b2717766ad103e3597297"],
  "playfair-display-400.woff2":["WarmthDidone","normal","400",21856,"1fe9ad5d8b2ebd8ecb8fbd05bed1e3fdfa52dae3f1a04e1c219918442fe9394d"],
  "playfair-display-600.woff2":["WarmthDidone","normal","600",23228,"5d2286941a6b02a29387efa94809a064f8917598eafa67b938261cf13bb887cd"],
  "playfair-display-400-italic.woff2":["WarmthDidone","italic","400",21884,"eabce94d4a69e439cd050755c31f9894ac8a78f93e58b063c6c01f370474e1de"],
  "pinyon-script-400.woff2":["WarmthScript","normal","400",39044,"3e1f69a201572cad4aabea7ccf720f093a7dbc005380b2a1b89e0b94476d3e42"]
};
const files=Object.keys(fonts);
assert.equal(files.length,16);
for(const [file,[,,,bytes,digest]] of Object.entries(fonts)){
  const data=await readFile(new URL('os/fonts/'+file,root));
  assert.equal(data.length,bytes,file);
  assert.equal(createHash('sha256').update(data).digest('hex'),digest,file);
}
const {browser,context,page,base,srv}=await localBrowser(undefined,['--use-gl=swiftshader','--enable-unsafe-swiftshader']);
try{
  await context.addInitScript(()=>{
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,intro:'full',theme:'abyss',sound:false,quality:'auto'}));
  });
  if(process.env.FONT_LEGACY==='1')await context.addInitScript(()=>{
    Object.defineProperty(HTMLCanvasElement.prototype,'transferControlToOffscreen',{value:undefined});
  });
  const pathOf=req=>new URL(req.url()).pathname;
  const isFont=req=>pathOf(req).endsWith('.woff2');
  await context.route('**/*',route=>{
    const req=route.request();
    if(req.resourceType()==='media' || req.method()!=='GET' || /\.(?:mp3|m4a|wav|ogg|aac)$/i.test(pathOf(req)))return route.abort();
    return route.fallback();
  });
  const failed=[],errors=[],requests=[];
  page.on('request',req=>{if(isFont(req))requests.push(pathOf(req));});
  page.on('response',res=>{if(isFont(res.request())&&!res.ok())failed.push([res.status(),pathOf(res)]);});
  page.on('pageerror',err=>errors.push(err.message));
  const paths=['intro/index.html','os/Abyss.html'];
  for(const path of paths){
    const text=await readFile(new URL(path,root),'utf8');
    assert.ok(!text.includes('data:font/woff2'),path);
    const faces=Array.from(text.matchAll(/@font-face\{font-family:'([^']+)';font-style:(normal|italic);font-weight:(\d+);font-display:swap;src:url\(([^)]+)\) format\('woff2'\);(?:unicode-range:[A-F0-9U+,-]+;)?\}/g));
    const names=faces.map(m=>{
      const file=m[4].split('/').pop();
      assert.equal(new URL(m[4],base+'/'+path).href,base+'/os/fonts/'+file);
      assert.deepEqual(m.slice(1,4),fonts[file].slice(0,3));
      return file;
    });
    assert.deepEqual(names,files);
    const bytes=gzipSync(text,{level:6}).length;
    assert.ok(bytes<530000,path+' should not contain its own font library');
    requests.length=0;
    await page.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
    const entry=page.locator('#gateSound');
    await entry.waitFor({state:'visible'});
    await page.evaluate(async()=>{await window.WarmthSceneFonts.ready; await document.fonts.ready;});
    const visible=await page.evaluate(()=>Array.from(document.fonts).filter(face=>face.status==='loaded').length);
    const initial=[...new Set(requests)];
    assert.ok(visible>0 && initial.length<files.length,JSON.stringify({path,visible,initial}));
    const serifPath=file=>file.split('/').pop().startsWith('warmth-serif-');
    assert.ok(!initial.some(serifPath),JSON.stringify({path,initial}));
    assert.equal(await page.evaluate(()=>Array.from(document.fonts)
      .filter(face=>face.family.includes('WarmthSerifFull')&&face.status==='loaded').length),0,path);
    assert.ok(fonts['warmth-gate-300.woff2'][3]+fonts['warmth-gate-400.woff2'][3]<60000);
    const glyphs=await page.evaluate(async()=>{
      const loaded=[];
      for(const w of [300,400]){
        const regular=await document.fonts.load(w+' 24px WarmthSerif','餘溫');
        const more=await document.fonts.load(w+' 24px WarmthSerifFull','海');
        loaded.push([regular.length,more.length,more[0]?.status]);
      }
      return loaded;
    });
    assert.deepEqual(glyphs,[[1,1,'loaded'],[1,1,'loaded']]);
    const workers=await page.evaluate(()=>{
      const read=all=>WarmthSceneFonts(all).filter(([,data])=>data instanceof ArrayBuffer).length;
      return {shared:!!WarmthSceneFonts.ready,lake:read(false),crystal:read(true)};
    });
    if(process.env.FONT_LEGACY==='1')assert.equal(workers.shared,false);
    if(workers.shared)assert.deepEqual(workers,{shared:true,lake:3,crystal:5});
    const decoded=await page.evaluate(async()=>{
      const faces=Array.from(document.fonts).filter(font=>font.family.includes('Warmth'));
      await Promise.all(faces.map(face=>face.load()));
      return faces.filter(face=>face.status==='loaded')
        .map(face=>[face.family,face.style,face.weight,face.unicodeRange.slice(0,12)]);
    });
    assert.equal(decoded.length,16,path+' '+JSON.stringify(decoded));
    assert.deepEqual(failed,[]);
    assert.deepEqual(errors,[]);
    assert.ok(requests.every(p=>p.startsWith('/os/fonts/') && files.includes(p.slice(10))));
    assert.equal(requests.length,new Set(requests).size,'duplicate font request');
    console.log(path,JSON.stringify({bytes,initial,workers,decoded:decoded.length}));
  }
}finally{await browser.close();srv.close();}

// Exercise the first visit in a fresh process. WebKit may keep decoded
// fonts in memory even when the normal HTTP cache has been disabled.
async function blocked(){
  const {browser,page,base,srv}=await localBrowser();
  let resume,signal;
  const hold=new Promise(done=>{resume=done;});
  const requested=new Promise(done=>{signal=done;});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  try{
    await page.addInitScript(()=>{
      localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,intro:'full',theme:'abyss',sound:false,quality:'auto'}));
    });
    await page.route('**/*',async route=>{
      const req=route.request();
      if(new URL(req.url()).pathname.endsWith('.woff2')){
        signal();
        await hold;
        return route.abort().catch(()=>{});
      }
      if(req.resourceType()==='media' || req.method()!=='GET')return route.abort();
      return route.fallback();
    });
    await page.goto(base+'/intro/index.html',{waitUntil:'domcontentloaded'});
    const button=page.locator('#gateSound');
    await button.waitFor({state:'visible'});
    assert.ok(await Promise.race([requested.then(()=>true),page.waitForTimeout(2000).then(()=>false)]));
    await page.locator('#gateQuiet').click({trial:true,timeout:6000});
    const size=await button.boundingBox();
    assert.ok(size.width>0 && size.height>0);
    resume();
    await page.evaluate(async()=>{await window.WarmthSceneFonts.ready;await document.fonts.ready;});
    assert.ok((await button.innerText()).trim());
    assert.deepEqual(errors,[]);
    console.log('✓ local typefaces match both originals, no duplicate downloads, readable gate with stalled and unavailable fonts');
  }finally{resume();await browser.close();srv.close();}
}
await blocked();
