// Shared fixture for local app and fault-injection tests. Only loopback files
// are served. Each run gets a clean context. Service workers are opt-in.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium,webkit}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
// Select only the fixed Capacitor output, never an arbitrary directory.
// A missing or side-loaded bundle must not count as a store test.
const packaged=process.env.CHECK_PACKAGED_IOS==='1';
const root=fileURLToPath(new URL(packaged?'../../native/ios/App/App/public/':'../../',import.meta.url));
if(packaged) {
  const runtime=await readFile(resolve(root,'yw-native-runtime.js'),'utf8');
  if(!runtime.startsWith('window.__YW_STORE_BUILD__ = true;\n'))
    throw Error('請先在 native 執行 WARMTH_STORE_BUILD=1 npm run sync:ios');
}
const types={
  '.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html',
  '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg',
  '.json':'application/json','.wasm':'application/wasm','.woff2':'font/woff2','.mp3':'audio/mpeg'
};
export async function localBrowser(viewport={width:390,height:844},args=[],{serve,serviceWorkers='block',mobileTouch=false,timezoneId,persistentWebKit=false}={}) {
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
      ...(mobileTouch||touchKit?{hasTouch:true,isMobile:true,deviceScaleFactor:2}:{})};
    if(touchKit&&persistentWebKit){
      // Empty userDataDir creates a fresh temporary profile. Ephemeral
      // WebKit can discard a failed worker's unreferenced CacheStorage.
      context=await webkit.launchPersistentContext('',options);
      browser=context.browser();
    }else{
      browser=touchKit?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args});
      context=await browser.newContext(options);
    }
    await context.route('**/*',route=>new URL(route.request().url()).origin===base ? route.continue() : route.abort());
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    return {browser,context,page,base,srv};
  } catch (e) { await (browser||context)?.close();srv.close();throw e; }
}
