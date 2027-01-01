import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

let saved = { user: { id: 'a', email: 'a@example.test' }, refresh_token: 'fixture' };
const window = { location: { href: 'https://warmth.test/' }, localStorage: { getItem: () => JSON.stringify(saved) } };
runInNewContext(await readFile(new URL('../../yowen-supabase.js', import.meta.url), 'utf8'),
  { window, document: {}, URL, setTimeout, clearTimeout });
let error, thrown;
const auth = { async getSession() {
  if (thrown) throw error;
  return error ? { error } : { data: { session: saved } };
} };
const provider = window.YowenSupabaseAuth.create({
  supabaseUrl: window.location.href, supabasePublishableKey: 'test', redirectTo: window.location.href,
  createClient: () => ({ auth })
});
for (thrown of [true, false]) {
  for (const status of [503, 408, 429]) {
    error = { status, message: 'refresh token service unavailable' };
    const local = await provider.restore();
    assert.equal(local.id, 'a');
    assert.equal(local.offline, true);
    assert.equal(local.reason, status === 429 ? 'rate' : 'server');
  }
  error = { status: 400, code: 'refresh_token_not_found' };
  await assert.rejects(provider.restore(), { kind: 'session' });
}
error = null;
assert.equal((await provider.restore()).offline, undefined);
saved = null;
error = { status: 503 };
await assert.rejects(provider.restore(), { kind: 'server' });
console.log('登入恢復通過 10 組測試，涵蓋限流、逾時、故障、撤銷、恢復及無本機帳號');

// The script loader is shared by every login entry. Control its deadline
// without initiating a real account request or advancing a wall clock.
{
  const scripts=[],timers=new Map();
  const location={href:'https://warmth.test/intro/'};
  const tab={location};
  const document={
    createElement:()=>({dataset:{},remove(){this.removed=true;}}),
    head:{appendChild:script=>scripts.push(script)}
  };
  runInNewContext(await readFile(new URL('../../yowen-supabase.js', import.meta.url),'utf8'),{
    window:tab,document,URL,
    setTimeout(callback,ms){timers.set(callback,ms);return callback;},
    clearTimeout(callback){timers.delete(callback);}
  });
  const local=tab.YowenSupabaseAuth.create({
    supabaseUrl:location.href,supabasePublishableKey:'test',redirectTo:location.href,
    requestTimeoutMs:3900,supabaseJsUrl:'../vendor/sdk.js',libraryIntegrity:'test-pin'
  });
  const first=Promise.allSettled([local.accessToken(),local.accessToken()]);
  assert.equal(scripts.length,1);
  assert.equal(scripts[0].src,'../vendor/sdk.js');
  assert.equal(scripts[0].integrity,'test-pin');
  assert.deepEqual([...timers.values()],[3900]);
  const [deadline]=timers.keys();
  deadline();
  for(const result of await first)assert.equal(result.reason.kind,'library');
  assert.equal(timers.size,0);
  assert.equal(scripts[0].removed,true);
  assert.equal(scripts[0].onload,null);
  const empty=local.accessToken();
  scripts[1].onload();
  await assert.rejects(empty,{kind:'library'});
  assert.equal(timers.size,0);
  const retry=Promise.all([local.accessToken(),local.accessToken()]);
  assert.equal(scripts.length,3);
  tab.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}})}})};
  scripts[2].onload();
  assert.deepEqual(await retry,['','']);
  assert.equal(timers.size,0);
  console.log('SDK deadline, empty script, single-flight retry and timer cleanup passed.');
}
