// Browser regression test. Local fixtures only, including all accounts and upstream responses.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mobileBrowser, mobileOptions } from './fixtures/mobile-browser.mjs';
import { fileURLToPath } from 'node:url';
const browser = await mobileBrowser();
const origin = 'https://warmth.test', sb = 'https://project.test';
const page = await browser.newPage({ ...mobileOptions(390), locale: 'zh-TW', reducedMotion: 'reduce', serviceWorkers:'block' });
page.setDefaultTimeout(5000);
const $ = selector => page.locator(selector);
const open = id => $('[data-a=reader][data-id="'+id+'"]').tap();
const close = async () => {
  await $('.cn-shx').click();
  await $('#cnsheet').waitFor({state:'hidden'});
};
const catalog = {
  mcd: ['mcd_news','mcd_menu','mcd_product'],
  bili: ['search_video','get_video_info','get_comments','get_video_subtitle'],
  fetcher: ['fetch_url','fetch_urls']
};
const calls = [], errors = [], leaks = [];
let offline = false;
page.on('pageerror', e => errors.push(e.message));
try {
  await page.addInitScript(sb => {
    window.YOWEN_AUTH_CONFIG = {supabaseUrl:sb,supabasePublishableKey:'public-key'};
    window.YowenID = {accessToken: async () => 'refreshed.access.token'};
  }, sb);
  await page.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url());
    const headers = {'Access-Control-Allow-Methods':'POST, OPTIONS, GET','Access-Control-Allow-Origin':origin,
      'Access-Control-Allow-Headers':'authorization, apikey, content-type, mcp-protocol-version'};
    const path = /^\/functions\/v1\/readers\/(mcd|bili|fetcher)$/.exec(u.pathname);
    if (req.headers().authorization?.includes('refreshed') && (u.origin !== sb || !path || u.search)) leaks.push(u.origin);
    if (u.origin === sb) {
      if (req.method() !== 'POST') return route.fulfill({headers,json:{ok:true}});
      if (!path || u.search) return route.abort();
      if (offline) return route.fulfill({headers,status:503,json:{error:'offline'}});
      const rpc = req.postDataJSON(), id = path[1];
      calls.push({id, rpc, auth:req.headers().authorization});
      if (!rpc.id) return route.fulfill({status:202,headers});
      const tools = catalog[id].map(name => ({
        name, annotations:{readOnlyHint:true,destructiveHint:false},
        inputSchema:{type:'object',properties:name==='mcd_product'?{product:{type:'string'}}:
          name==='fetch_url'?{url:{type:'string'}}:name==='fetch_urls'?{urls:{type:'array',items:{type:'string'},maxItems:3}}:{},required:name==='mcd_product'?['product']:[]}
      }));
      const data = rpc.params.name === 'mcd_menu'
        ? {category:'漢堡',items:[{title:'巨無霸',product:'Big-Mac',url:'https://www.mcdonalds.com.cn/product/Big-Mac'},
            {title:'<img src=x onerror=alert()>',product:'test',url:'javascript:alert()'}]}
        : {product:'巨無霸',servings:[{serving:'1個',nutrition:['餐點資料']}],source:'https://www.mcdonalds.com.cn/product/Big-Mac'};
      const result = rpc.method === 'initialize'
        ? {protocolVersion:'2025-06-18',capabilities:{tools:{}},serverInfo:{name:'warmth-'+id,version:'1'}}
        : rpc.method === 'tools/list' ? {tools} : {content:[{type:'text',text:'ok'}],structuredContent:data};
      return route.fulfill({headers,json:{jsonrpc:'2.0',id:rpc.id,result}});
    }
    if (u.origin !== origin || u.pathname.startsWith('/api/')) return route.abort();
    const local = fileURLToPath(new URL('../..'+u.pathname,import.meta.url));
    return existsSync(local) ? route.fulfill({path:local,...(local.endsWith('.mjs')?{contentType:'text/javascript'}:{})}) : route.fulfill({status:404});
  });
  await page.goto(origin+'/os/Connect.html');
  assert.equal(await $('.cn-readers [data-a=reader]').count(),3);
  assert.equal(await $('.cn-readers [data-a=didi]').count(),1);
  await open('mcd-mcp');
  await page.waitForFunction(()=>document.querySelector('#cntoast').textContent.includes('登入'));
  assert.equal(calls.length,0);
  async function login(id) {
    await page.evaluate(id => localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({access_token:'initial.access.token',user:{id}})),id);
    await page.reload();
  }
  await login('A');
  await page.evaluate(()=>WarmthConnect.go('mcp'));
  await $('#cnview [data-p=mobile]').tap();
  await $('.cn-p-mobile').waitFor();
  await open('mcd-mcp');
  await $('[data-tool=mcd_menu]').click();
  await $('#cn-tool-form [type=submit]').click();
  await $('[data-code="Big-Mac"]').waitFor();
  assert.equal(await $('.cn-reading img, .cn-reading a[href^="javascript:"]').count(),0);
  await $('[data-code="Big-Mac"]').click();
  await page.getByText('餐點資料').waitFor();
  const used = calls.filter(c=>c.rpc.method==='tools/call');
  assert.deepEqual(used.map(c=>c.rpc.params.name),['mcd_menu','mcd_product']);
  assert.equal(used[1].rpc.params.arguments.product,'Big-Mac');
  assert(used.every(c=>c.auth==='Bearer refreshed.access.token'));
  assert(calls.filter(c=>c.rpc.method!=='tools/call').every(c=>!c.auth));
  await close();
  await open('mcd-mcp');
  await close();
  assert.equal(calls.filter(c=>c.rpc.method==='initialize').length,1);
  await page.evaluate(()=>WarmthConnect.go('market'));
  offline = true;
  await open('fetcher');
  await page.waitForFunction(()=>document.querySelector('#cntoast').textContent.includes('503'));
  assert.equal(await page.evaluate(()=>WMCP.servers().length),1);
  offline = false;
  for (const id of ['bili','fetcher']) {
    await open(id);
    await $('[data-tool="'+catalog[id][0]+'"]').waitFor();
    await close();
  }
  assert.equal(await page.evaluate(()=>WMCP.tools().length),9);
  await open('fetcher');
  await $('[data-tool=fetch_url]').tap();
  await $('#cn-tool-form input[type=url]').fill('https://example.com/one');
  await $('#cn-tool-form [type=submit]').tap();
  await $('.cn-reading').waitFor();
  assert.equal(calls.at(-1).rpc.params.arguments.url,'https://example.com/one');
  await close();
  await open('fetcher');
  await $('[data-tool=fetch_urls]').tap();
  await $('#cn-tool-form textarea').fill('https://example.com/\nhttps://example.org/');
  await $('#cn-tool-form [type=submit]').click();
  await $('.cn-reading').waitFor();
  assert.deepEqual(calls.at(-1).rpc.params.arguments.urls,['https://example.com/','https://example.org/']);
  await close();
  await page.addScriptTag({url:origin+'/os/mcp-agent.js'});
  assert.deepEqual(await page.evaluate(()=>['麥當勞有什麼菜單','B站的影片資訊','讀這個網頁'].map((q,i)=>
    YWMcpAgent.route('reader',q).some(x=>x.t.name===['mcd_menu','get_video_info','fetch_url'][i])
  )),[true,true,true]);
  assert.equal(await page.evaluate(()=>YWMcpAgent.route('reader','晚安').length),0);
  assert.equal(await page.evaluate(async()=>(await import('./flow/registry.mjs')).tools(WMCP).length),9);
  assert(await page.evaluate(()=>WMCP.servers().every(s=>!s.auth && !s.session && s.tools.every(t=>t.need==='search'))));
  assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('refreshed.access.token')),false);
  assert.equal(await page.evaluate(async()=>{
    const s=WMCP.servers()[0];
    try {await WMCP.rpc({...s,url:s.url+'?next=external'},'tools/call',{});}
    catch(e){return e.message.includes('網址不符');}
    return false;
  }),true);
  await page.evaluate(()=>WMCP.setPerm('search',false));
  assert.equal(await page.evaluate(()=>WMCP.tools().length),0);
  assert.equal(await page.evaluate(()=>YWMcpAgent.route('reader','麥當勞的菜單').length),0);
  await login('B');
  assert.equal(await page.evaluate(()=>WMCP.servers().length),0);
  assert.deepEqual(leaks,[]);
  assert.deepEqual(errors,[]);
  console.log('OK: login, MCP discovery, menu → product, escaping, offline, refresh, isolation, revoke');
} catch (err) {
  console.error(await $('#cntoast').textContent(), (await $('#cnsheet').textContent()).slice(0,150), errors);
  throw err;
} finally {
  await browser.close();
}
