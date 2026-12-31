// Shared fixture for local app and fault-injection tests. Only loopback files
// are served. Each run gets a clean context. Service workers are opt-in.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium,webkit,firefox}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root=fileURLToPath(new URL('../../',import.meta.url));
const types={
  '.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html',
  '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg',
  '.json':'application/json','.wasm':'application/wasm','.woff2':'font/woff2','.mp3':'audio/mpeg'
};
export async function localBrowser(viewport={width:390,height:844},args=[],{serve,serviceWorkers='block',mobileTouch=false,timezoneId,persistentWebKit=false,desktopWebKit=false,firefoxLoopback=false,firefoxImpair=false}={}) {
  const srv=createServer(async(req,res)=>{
    try {
      const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
      if (!path.startsWith(root)) return res.writeHead(403).end();
      const type=types[extname(path)]||'application/octet-stream';
      if (serve && await serve(req,res,path.slice(root.length),type)) return;
      const bytes=await readFile(path);
      res.writeHead(200,{'content-type':type}).end(bytes);
    } catch {res.writeHead(404).end();}
  });
  let browser,context;
  try {
    await new Promise((ok,reject)=>srv.once('error',reject).listen(0,'127.0.0.1',ok));
    const base='http://127.0.0.1:'+srv.address().port;
    const touchKit=process.env.CHECK_WEBKIT==='1';
    const options={viewport,locale:'zh-TW',serviceWorkers,timezoneId,
      ...(mobileTouch||touchKit&&!desktopWebKit?{hasTouch:true,isMobile:true,deviceScaleFactor:2}:{})};
    async function launch() {
      if(touchKit&&persistentWebKit){
        // Empty userDataDir creates a fresh temporary profile. Ephemeral
        // WebKit can discard a failed worker's unreferenced CacheStorage.
        context=await webkit.launchPersistentContext(typeof persistentWebKit==='string' ? persistentWebKit : '',options);
        browser=context.browser();
      }else{
        browser=firefoxLoopback?await firefox.launch({firefoxUserPrefs:{
          'media.peerconnection.ice.loopback':true,'media.peerconnection.ice.loopback-only':true,
          // Only in the isolated, same-host impairment fixture. Its
          // test page loads the repo and two fake peers exclusively.
          ...(firefoxImpair?{'media.peerconnection.ice.obfuscate_host_addresses':false}:{}),
          'media.autoplay.default':0,'media.autoplay.blocking_policy':0
        }}):touchKit?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args});
        context=await browser.newContext(options);
      }
      // Keep the fixture isolated. Leave ordinary loopback requests to the
      // browser's default handler, including abandoned iframe navigations.
      await context.route(url=>url.origin!==base,route=>route.abort());
      const page=await context.newPage();
      page.setDefaultTimeout(12000);
      return {browser,context,page};
    }
    async function restart() {
      await (touchKit && persistentWebKit ? context : browser).close();
      try { return await launch(); }
      catch(error){ await (browser||context)?.close().catch(()=>{}); throw error; }
    }
    return {...await launch(),base,srv,restart};
  } catch (e) { await (browser||context)?.close();srv.close();throw e; }
}

// Playwright observes a returned Promise as truthy before it settles.
// Poll the resolved value so an unfinished CacheStorage write cannot pass.
export async function waitForPageState(page,check,arg,{timeout=30000,polling=40}={}){
  const until=performance.now()+timeout;
  do {
    if(await page.evaluate(check,arg))return;
    await new Promise(resolve=>setTimeout(resolve,polling));
  } while(performance.now()<until);
  throw new Error('Timed out waiting for local browser state');
}

// WebKit 26.5 short-circuits even a controlling worker's local response
// under setOffline(true). Stop the origin in that engine. Chromium still
// runs native offline emulation and also tests the disconnected server.
export const disconnectOrigin=process.env.OFFLINE_DROP_TEST==='1'||
  (process.env.CHECK_WEBKIT==='1'&&process.env.OFFLINE_DROP_TEST!=='0');
export async function goOffline({page,context,srv}){
  if(disconnectOrigin){
    srv.close();
    srv.closeAllConnections();
  }else await context.setOffline(true);
  const stopped=await page.evaluate(async()=>{
    try{await fetch('/api/unavailable',{cache:'no-store'});return false;}
    catch{return !!navigator.serviceWorker.controller;}
  });
  if(!stopped)throw new Error('Network must be unavailable with an active worker');
}
