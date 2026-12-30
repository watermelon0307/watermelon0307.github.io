import {localBrowser} from './browser-fixture.mjs';
import assert from 'node:assert/strict';
const failedAsset = process.env.CITY_STYLE === '1' ? 'yw-closet.css' : 'neon-iso25d.js';
let standalone = false, fail = failedAsset, interrupted = false;
let release;
const resume = new Promise(r => { release = r; });
const seen = [];
async function serve(req, res, path) {
  if (interrupted && path === 'neon-upgrade.js') await resume;
  if (standalone && path === 'warmth-os.js') {
    res.writeHead(200, {'Content-Type':'text/javascript'}).end(
      'document.documentElement.classList.add("wos-legacy");document.documentElement.classList.remove("wos-boot")');
    return true;
  }
  if (/^(?:os\/classic\/city\.mjs|(?:yw-closet|neon-(?:rpg|iso25d|galgame))\.(?:js|css)|yw-city3d-guard\.js|neon-upgrade\.js)$/.test(path)) {
    seen.push(path);
    if (fail === path) {
      fail = null;
      res.writeHead(503, {'Content-Type':'text/plain', 'Cache-Control':'no-store'}).end('interrupted');
      return true;
    }
  }
  return false;
}
const {page, browser, srv, base} = await localBrowser(undefined, [], {serve});
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(()=>{
  if(window!==top)return
  window.cityScans = 0;
  const queryAll = document.querySelectorAll;
  document.querySelectorAll = function (selector) {
    if (selector === '.city3d') ++window.cityScans;
    return queryAll.apply(this, arguments);
  };
  Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
  sessionStorage.setItem('warmth.intro.session','1')
  const data={'warmth.beta.welcome.v1':1,'warmth.intro.v2':1,'warmth.intro.seen':1,
    'warmth.guide.offer.v1':1,'warmth.create.auto':'off','warmth.lang':'zh-Hant',
    yowen_supabase_auth_v1:JSON.stringify({refresh_token:'fixture',user:{id:'classic_fixture'}}),
    yowen_session:JSON.stringify({id:'classic_fixture',login:'fixture',nick:'測試'})}
  for(const [k,v] of Object.entries(data))localStorage.setItem(k,v)
})
try {
  const url=base+'/index.html?from=intro&skipOnboarding'
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok,null,{timeout:30000})

  assert.deepEqual(seen, []);
  assert.equal(await page.evaluate(() => window.cityScans), 0);
  standalone = true;
  await page.goto(url + '#/me', {waitUntil:'domcontentloaded'});
  await page.locator('#root [data-ywd="closet"]').click();
  const alert = page.locator('#root .yw-view-state[role="alert"]');
  await alert.waitFor();
  await page.evaluate(() => {
    window.marker = performance.timeOrigin;
    window.draws = 0;
    addEventListener('warmth:city-draw', () => window.draws++);
  });
  await alert.getByRole('button',{name:'重試'}).click();
  await page.waitForSelector('#root .city-page');
  await page.waitForFunction(() => window.draws > 0 && window.__warmthCloset && window.__neonIso && window.__neonGalgame);
  assert.equal(seen.filter(s => s === failedAsset).length, 2);
  // No tabs on the welcome screen. A page mount alone must not open
  // a hidden panel or make a second set of data requests.
  assert.equal(await page.locator('#root .ywc-tabbtn').count(),0);
  assert.equal(await page.evaluate(() => window.__warmthCloset.open),false);
  assert.equal(new Set(seen).size,11);
  assert.equal(seen.length,12);
  // A late import must not add a second watchdog. Exercise both paths
  // used by the WebGL renderer without requiring a GPU on the test host.
  await page.evaluate(async () => {
    await import('/yw-city3d-guard.js#retry-2');
    const host = document.createElement('div');
    host.id = 'watch-test';
    host.className = 'city3d';
    document.querySelector('#root .city-page').append(host);
    host.dataset.city3dError = 'lost';
    host.dispatchEvent(new CustomEvent('city3derror',{bubbles:true,detail:{stage:'lost'}}));
  });
  assert.ok(seen.slice(12).every(path => path === 'yw-city3d-guard.js'));
  const afterImport = seen.length;
  const fallback = page.locator('#watch-test > .yw-city-fallback');
  await fallback.waitFor({state:'attached'});
  assert.equal(await fallback.count(), 1);
  await page.evaluate(() => {
    const host = document.querySelector('#watch-test');
    delete host.dataset.city3dError;
    host.dispatchEvent(new CustomEvent('city3drestored',{bubbles:true}));
  });
  assert.equal(await fallback.count(), 0);
  await page.waitForFunction(() => document.querySelector('#watch-test')?.dataset.ywFallback === 'timeout');
  assert.equal(await fallback.count(), 1);
  assert.ok(await page.evaluate(() => window.cityScans > 0));
  await page.locator('#watch-test').evaluate(host => host.remove());
  await page.evaluate(() => {location.hash = '#/me/about';});
  await page.waitForFunction(() => !document.querySelector('#root .city-page,.yw-view-state') && location.hash === '#/me/about');
  await page.waitForTimeout(300);
  const [count, scans] = await page.evaluate(() => {
    const n = window.draws;
    document.querySelector('#root').append(document.createElement('span'));
    return [n, window.cityScans];
  });
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.draws), count);
  assert.equal(await page.evaluate(() => window.cityScans), scans);
  await page.evaluate(() => { location.hash = '#/city'; });
  await page.waitForSelector('#root .city-page');
  await page.waitForFunction(n => window.draws > n, count);
  assert.equal(await page.evaluate(() => performance.timeOrigin === window.marker), true);
  assert.equal(seen.length,afterImport);
  // Leave during a second cold load. Late styles and imports must not
  // restore a route the user has left. Coming back reuses the same files.
  interrupted = true;
  const pending = page.waitForRequest('**/neon-upgrade.js');
  await page.goto(url+'#/me',{waitUntil:'domcontentloaded'});
  await page.locator('#root [data-ywd="iso"]').click();
  await pending;
  await page.waitForSelector('#root .yw-view-state[aria-busy=true]');
  await page.evaluate(() => {location.hash = '#/me/about';});
  await page.waitForFunction(() => location.hash === '#/me/about' && document.querySelector('#root .page'));
  release();
  await page.evaluate(() => {location.hash = '#/city';});
  await page.waitForSelector('#root .city-page');
  assert.equal(await page.locator('#root .yw-view-state').count(), 0);
  const order = await page.evaluate(() =>
    [...document.querySelectorAll('link[href*="neon-"],link[href*="yw-closet"]')].map(l => new URL(l.href).pathname)
  );
  // After leaving via another route, even a late ready signal for the
  // original destination cannot activate it on the next visit.
  await page.evaluate(() => {
    const ready = document.createElement('button');
    ready.className = 'nrpg-iso-toggle';
    document.querySelector('#root .city-page').append(ready);
    window.dispatchEvent(new Event('warmth:city-draw'));
    ready.remove();
  });
  assert.equal(await page.evaluate(() => window.__neonIso.active),false);
  assert.deepEqual(order, ['/neon-upgrade.css','/neon-rpg.css','/neon-iso25d.css','/neon-galgame.css','/yw-closet.css']);
  assert.deepEqual(errors,[]);
  console.log('City modules load on demand, retry only the failed file and release observers.');
} finally { release(); await browser.close(); srv.close(); }
