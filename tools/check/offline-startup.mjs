// The server in offline-upgrade.e2e.mjs only serves loopback files. Exercise
// two real releases and the application's own loader, never populate caches
// from the harness. "stale" mixes outdated bytes with a failed optional GET.
import assert from 'node:assert/strict';
const mode=process.env.OFFLINE_STARTUP;
assert.ok(['1','visited','stale'].includes(mode));
const panel=['os/mcp-chat.js','os/shop-chat.js','os/snoop-chat.js'];
const outdated='os/fx.css';
const stale=mode==='stale';
const changed=stale?[outdated,panel[0]]:[];
export const unavailable=stale?panel[0]:null;
export function oldVersion(path,bytes){
  return changed.includes(path)?Buffer.concat([bytes,Buffer.from('\n/* previous release */\n')]):bytes;
}
export function setup(source){
  const raw=source.split('const STARTUP_COPIES = ')[1].split('; // startup copies')[0];
  const rows=JSON.parse(raw);
  const paths=rows.map(([name])=>name);
  const regular=paths.filter(path=>!panel.includes(path));
  assert.ok(paths.length>=100 && paths.length===new Set(paths).size);
  assert.ok([...panel,outdated].every(path=>paths.includes(path)));
  return {paths,regular};
}

async function inspect(chat,missing){
  await chat.waitForFunction(missing=>window.__charPlus && window.__shopChat && window.__snoopChat &&
    (missing || window.__mcpChat),missing,{timeout:12000});
  const flags=await chat.evaluate(()=>({character:!!window.__charPlus,mcp:!!window.__mcpChat,
    shop:!!window.__shopChat,phone:!!window.__snoopChat,online:navigator.onLine}));
  assert.equal(flags.mcp,!missing);
  return flags;
}
export async function prepare(page,open,old,files){
  if(mode==='visited'){
    assert.equal((await inspect(await open(),false)).online,true);
    await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving,.wos-slash'));
  }
  const known=await page.evaluate(async({old,paths})=>{
    const seen=new Set();
    for(const key of ['yw-shell-'+old,'yw-pages-'+old]){
      if(!await caches.has(key))continue;
      const cache=await caches.open(key);
      for(const path of paths)if((await cache.match('/'+path))?.ok)seen.add(path);
    }
    return paths.filter(path=>seen.has(path));
  },{old,paths:files.paths});
  assert.ok(files.regular.every(path=>known.includes(path)));
  const cached=panel.filter(path=>known.includes(path));
  if(mode==='visited')assert.equal(cached.length,3);
  return {mode,cached,files:known.length};
}
export function requests(log,files,before){
  // If the full topic library was used, yw-hans.js is a required request
  // and the optional warm-up pass must not overwrite its validated response.
  const topics=log.some(r=>r.name==='os/topics-data.js');
  const hits=log.filter(r=>files.paths.includes(r.name));
  const wanted=panel.filter(path=>!before.cached.includes(path)||path===unavailable);
  if(topics)wanted.push('yw-hans.js');
  assert.deepEqual(hits.map(r=>r.name).sort(),wanted.sort());
  for(const hit of hits){
    if(hit.name===unavailable)assert.equal(hit.status,503);
    else if(panel.includes(hit.name))assert.equal(hit.status,200);
    else assert.ok([200,304].includes(hit.status));
  }
  return hits;
}
export async function verify(chat,files,audit){
  const card=await inspect(chat,stale);
  assert.equal(card.online,false);
  const report=await audit(files.paths.map(path=>'/'+path));
  assert.deepEqual(report.skipped,[]);
  assert.deepEqual(report.absent.slice().sort(),changed.map(path=>'/'+path).sort());
  assert.equal(Object.keys(report.hashes).length,files.paths.length-changed.length);
  return {...report,card};
}
export async function reconnected(files,audit){
  const report=await audit(files.paths.map(path=>'/'+path));
  assert.deepEqual(report.absent,[]);
  assert.equal(Object.keys(report.hashes).length,files.paths.length);
  return report;
}
