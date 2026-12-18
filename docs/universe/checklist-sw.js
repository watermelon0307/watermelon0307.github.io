// One read-only, public document. Never cache a login page, query or local progress.
const page=new URL('checklist.html',self.location.href);
const name='warmth-universe-plan:'+page.pathname;
async function save(response) {
  if(response.status!==200 || response.type!=='basic' || response.redirected || response.url!==page.href ||
      !/^text\/html\b/i.test(response.headers.get('content-type')||''))return false;
  const text=await response.clone().text();
  if(!text.startsWith('<!doctype html>')||!text.trimEnd().endsWith('</html>')||
     !text.includes('<meta name="warmth-universe" content="1">')||
     !text.includes('<script id="snapshot" type="application/json">{"checked":[]}</script>')||
     (text.match(/data-id="U\d\d"/g)||[]).length!==41||
     (text.match(/data-id="L\d\d"/g)||[]).length!==23)return false;
  await (await caches.open(name)).put(page.href,response);
  return true;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  if(!await save(await fetch(page.href,{credentials:'omit',cache:'no-store'})))throw Error('Incomplete checklist');
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  const u=new URL(req.url);
  if(req.method!=='GET'||req.mode!=='navigate'||u.origin!==page.origin||u.pathname!==page.pathname)return;
  event.respondWith((async()=>{
    const stored=async()=> (await caches.open(name)).match(page.href);
    try{
      const fresh=await fetch(req);
      if(u.search)return fresh;
      if(fresh.ok){
        const usable=await save(fresh.clone()).catch(()=>true);
        if(usable)return fresh;
      } else if(fresh.status<500)return fresh;
      return (await stored().catch(()=>null))||fresh;
    }catch{
      return (await stored().catch(()=>null))||new Response('請先連網開啟餘溫驗收簿。',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
    }
  })());
});
