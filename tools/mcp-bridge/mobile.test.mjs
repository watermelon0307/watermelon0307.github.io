// Exercise phone UI, API boundaries and vault using only local test data.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mobileBrowser, mobileOptions } from './fixtures/mobile-browser.mjs';

const browser = await mobileBrowser(), options = mobileOptions(390);
const page = await browser.newPage(options);
const origin = 'https://warmth.test', relay = 'https://project.test', bridge = 'https://private.test';
const ak = 'baidu+test&key', bearer = 'private-test-bridge-token';
const errors = [], traffic = [], calls = [];
const qr = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const $ = s => page.locator(s), tap = s => $(s).tap();
const open = id => tap('.cn-readers [data-id="'+id+'"]');
const close = async () => {
  await tap('.cn-shx');
  await $('#cnsheet').waitFor({state:'hidden'});
};
const fits = selector => $(selector).evaluate(el => el.scrollWidth <= el.clientWidth + 1);
let protectedBridge = false, upstream = 'xiaohongshu';
page.setDefaultTimeout(6500);
page.on('pageerror', e => errors.push(e.message));
try {
  await page.addInitScript(sb => {
    window.YOWEN_AUTH_CONFIG = {supabaseUrl:sb, supabasePublishableKey:'public'};
    window.YowenID = {accessToken:async () => 'fresh.user.token'};
    if (!localStorage.yowen_supabase_auth_v1)
      localStorage.yowen_supabase_auth_v1 = JSON.stringify({user:{id:'userA'},access_token:'old.user.token'});
    Object.defineProperty(navigator, 'share', {value:async data => { window.shared = data; }});
    Object.defineProperty(navigator, 'clipboard', {value:{writeText:async value => { window.copied = value; }}});
  }, relay);
  await page.route('**/*', async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.origin === origin && !u.pathname.startsWith('/api/')) {
      const local = fileURLToPath(new URL('../..'+u.pathname,import.meta.url));
      return existsSync(local) ? route.fulfill({path:local,...(local.endsWith('.mjs') ? {contentType:'text/javascript'} : {})})
        : route.fulfill({status:404});
    }
    const headers = {'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers':'content-type, authorization, apikey, mcp-protocol-version, mcp-session-id'};
    const direct = u.origin === bridge;
    if (!direct && u.origin !== relay) return route.abort();
    if (req.method() === 'OPTIONS') return route.fulfill({status:204,headers});
    const auth = req.headers().authorization;
    if (req.method() !== 'POST') {
      if (direct) {
        traffic.push({type:'probe',url:u.href,auth});
        return route.fulfill({headers,status:protectedBridge ? 401 : 200,json:{}});
      }
      return route.fulfill({headers,json:{ok:true}});
    }
    const body = req.postDataJSON(), rpc = direct ? body : body.rpc;
    traffic.push({type:direct?'personal':'relay',url:u.href,auth,body});
    if (!rpc?.id) return route.fulfill({status:202,headers,...(direct ? {} : {json:{ok:true,status:202}})});
    const names = !direct ? ['map_search_places','map_ip_location','map_mark','fake_write','map_directions'] :
      upstream === 'xiaohongshu' ? ['check_login_status','search_feeds','get_login_qrcode'] : ['send_moments'];
    let result = {};
    if (rpc.method === 'initialize') result = {protocolVersion:'2025-11-25',serverInfo:{name:'test'},capabilities:{tools:{}}};
    if (rpc.method === 'tools/list') result = {tools:names.map(name => ({
      name, inputSchema:{type:'object',properties:name==='map_search_places'?{query:{type:'string'}}:{},
        required:name==='map_search_places'?['query']:[]}
    }))};
    if (rpc.method === 'tools/call') {
      calls.push(rpc.params);
      result = {content:[rpc.params.name === 'get_login_qrcode' ?
        {type:'image',mimeType:'image/png',data:qr} : {type:'text',text:'地圖測試結果'}]};
    }
    const reply = {jsonrpc:'2.0',id:rpc.id,result};
    return route.fulfill({headers,json:direct ? reply : {ok:true,status:200,rpc:reply}});
  });
  await page.goto(origin+'/os/Connect.html#mobile');
  await $('.cn-p-mobile').waitFor();
  assert(await fits('#cnview'));
  for (const id of ['phone','mcd-mcp','didi','baidu','wechat-moments','xiaohongshu','fetcher','bili']) {
    const btn = $('.cn-readers [data-id="'+id+'"]');
    const box = await btn.boundingBox();
    assert(box && box.height >= 44 && box.width >= 44 && box.x >= 0 && box.x + box.width <= options.viewport.width + 1, id);
  }
  // A background refresh should fix stale cards without detaching the
  // focused shortcut. Exercise the same refresh during a real touch.
  const kept = await page.evaluate(() => {
    const list=document.querySelector('#cnview');
    const button=id=>list.querySelector('.cn-readers [data-id="'+id+'"]');
    const refresh=()=>window.dispatchEvent(new StorageEvent('storage',{key:WMCPVault.keyFor('warmth.connect.perms')}));
    const phone=button('phone'), title=button('baidu').textContent;
    phone.focus({preventScroll:true});
    list.scrollTop=32;
    const y=list.scrollTop;
    button('baidu').textContent='stale';
    refresh();
    button('wechat-moments').addEventListener('pointerdown',refresh,{once:true});
    const ok=[phone.isConnected,document.activeElement===phone,list.scrollTop===y,button('baidu').textContent===title];
    list.scrollTop=0;
    return ok;
  });
  assert.deepEqual(kept,[true,true,true,true]);
  if (process.env.MOBILE_SCREENSHOT) await page.screenshot({path:process.env.MOBILE_SCREENSHOT});
  await open('wechat-moments');
  assert(await $('#cn-copy').isDisabled());
  await $('#cn-moments textarea').fill('私人草稿');
  await tap('#cn-copy');
  assert.equal(await page.evaluate(()=>window.copied),'私人草稿');
  assert.equal(await page.evaluate(()=>window.shared),undefined);
  await tap('#cn-share');
  assert.deepEqual(await page.evaluate(()=>window.shared),{text:'私人草稿'});
  await close();
  await open('wechat-moments');
  assert.equal(await $('#cn-moments textarea').inputValue(),'');
  await close();
  const key = $('#cn-mobile-bind [name=key]'), url = $('#cn-mobile-bind [name=url]');
  const submit = () => tap('#cn-mobile-bind [type=submit]');
  await open('baidu');
  await key.fill(ak);
  await page.setViewportSize({...options.viewport,height:354});
  assert(await fits('.cn-sheet'));
  await submit();
  await $('[data-tool=map_search_places]').waitFor();
  await page.setViewportSize(options.viewport);
  assert.equal(await $('[data-tool=map_ip_location],[data-tool=map_mark],[data-tool=fake_write]').count(),0);
  assert(await page.evaluate(async () => {
    const s = WMCP.servers()[0];
    const blocked = [
      WMCP.rpc(s,'tools/call',{name:'map_search_places',arguments:{query:'A'}}),
      WMCP.rpc({...s,url:'https://wrong.test/mcp'},'initialize',{}),
      WMCP.rpc(s,'tools/call',{name:'map_ip_location'},{confirmed:true}),
    ];
    return (await Promise.allSettled(blocked)).every(r => r.status === 'rejected');
  }));
  await tap('[data-tool=map_search_places]');
  await $('#cn-tool-form input').fill('測試地點');
  await tap('#cn-tool-form [type=submit]');
  await $('[data-wmc=allow]').waitFor();
  assert.equal(calls.length,0);
  await tap('[data-wmc=allow]');
  await $('.cn-output').filter({hasText:'地圖測試結果'}).waitFor();
  assert.deepEqual(calls[0].arguments,{query:'測試地點'});
  assert(traffic.every(r=>r.type==='relay' && r.auth==='Bearer fresh.user.token' &&
    r.body.url==='https://mcp.map.baidu.com/mcp?ak='+encodeURIComponent(ak)));
  await close();
  await open('xiaohongshu');
  for (const invalid of ['http://localhost:8807/mcp','https://example.com/?token=oops','https://user:pass@example.com/mcp']) {
    await url.fill(invalid); await key.fill(bearer); await submit();
    await $('#cn-mobile-bind [role=status]').filter({hasText:'HTTPS'}).waitFor();
    assert.equal(await key.inputValue(),'');
  }
  await url.fill(bridge); await key.fill(bearer); await submit();
  await $('#cn-mobile-bind [role=status]').filter({hasText:'未要求'}).waitFor();
  assert.deepEqual(traffic.filter(r=>r.type!=='relay'),[{type:'probe',url:bridge+'/mcp',auth:undefined}]);
  protectedBridge = true;
  await key.fill(bearer); await submit();
  await tap('[data-tool=get_login_qrcode]');
  await tap('#cn-tool-form [type=submit]');
  await tap('[data-wmc=allow]');
  await $('.cn-login').waitFor();
  assert.equal(await $('.cn-login').getAttribute('src'),'data:image/png;base64,'+qr);
  assert(await fits('.cn-sheet'));
  await close();
  await open('wechat-moments');
  await tap('[data-a=mobile-bridge]');
  await url.fill(bridge); await key.fill(bearer); await submit();
  await $('#cn-mobile-bind [role=status]').filter({hasText:'不符'}).waitFor();
  upstream = 'moments';
  await key.fill(bearer); await submit();
  await $('.cn-tool').filter({hasText:'send_moments'}).waitFor();
  assert.equal(await $('[data-tool=send_moments]').count(),0); // post is off by default
  assert(traffic.filter(r=>r.type==='personal').every(r=>r.url===bridge+'/mcp' && r.auth==='Bearer '+bearer));
  assert.deepEqual(calls.map(c=>c.name),['map_search_places','get_login_qrcode']);
  await page.addScriptTag({url:origin+'/os/mcp-agent.js'});
  assert.deepEqual(await page.evaluate(()=>['百度地图','小红书','微信朋友圈'].map((q,i) =>
    YWMcpAgent.route('mobile-reader',q).some(x=>x.t.name===['map_search_places','search_feeds','send_moments'][i])
  )),[true,true,false]);
  const storage = await page.evaluate(()=>JSON.stringify(localStorage));
  assert([ak,bearer,qr,'私人草稿','測試地點'].every(s=>!storage.includes(s)));
  await page.reload();
  await page.evaluate(()=>WMCPVault.ready);
  assert.equal(await page.evaluate(()=>WMCP.servers().filter(s=>s.auth).length),3);
  await page.evaluate(()=>localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:'userB'}})));
  await page.reload();
  assert.equal(await page.evaluate(()=>WMCP.servers().length),0);
  // Exercise both the identity partition and the extra account prefix on
  // upgraded devices where the vault already had a different first owner.
  await page.evaluate(()=>localStorage.setItem('warmth.local.mcp-first-owner','userA'));
  await page.reload();
  assert.deepEqual(await page.evaluate(()=>{
    WarmthConnect.go('mobile');
    const key='warmth.connect.perms', own=WMCPVault.keyFor(key);
    // Read the physical key as a second same-origin document would see it.
    // A native storage event includes any account and identity prefixes.
    localStorage.setItem(own,'{}');
    const peer=document.createElement('iframe');
    peer.hidden=true;
    document.body.append(peer);
    const physical=Object.keys(peer.contentWindow.localStorage).find(k=>k.endsWith(own));
    peer.remove();
    const row=()=>document.querySelector('.cn-readers [data-id="baidu"]');
    const update=k=>window.dispatchEvent(new StorageEvent('storage',{key:k}));
    const title=row().textContent;
    row().textContent='stale';
    update(key);
    update(physical.slice(0,-own.length)+key);
    const ignored=row().textContent==='stale';
    update(physical);
    return [own!==key,physical!==own,ignored,row().textContent===title];
  }),[true,true,true,true]);
  assert.deepEqual(errors,[]);
  console.log('OK mobile dashboard, share/copy, Baidu consent, private bridge, XHS QR, vault and isolation');
} catch (e) {
  console.error((await $('#cntoast').textContent()),(await $('#cnsheet').textContent()).slice(0,300),errors);
  throw e;
} finally {
  await browser.close();
}
