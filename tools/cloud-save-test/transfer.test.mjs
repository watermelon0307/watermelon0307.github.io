import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getEventListeners} from 'node:events';
import vm from 'node:vm';

const source = readFileSync(new URL('../../yw-cloud-save.js',import.meta.url),'utf8');
const part = source.slice(source.indexOf('  async function http('), source.indexOf('  async function stDel('));
const timers = new Set();
const ctx = {
  W:{}, SB:'https://test.invalid', APIKEY:'', BUCKET:'test', token:async ()=>'test',
  pullCtl:new AbortController(), AbortController, Uint8Array,
  setTimeout(fn){ timers.add(fn); return fn; }, clearTimeout(fn){ timers.delete(fn); }
};
vm.runInNewContext(source.match(/^  function mkErr.*$/m)[0] + '\n' + part,ctx);
function clean(){
  assert.equal(timers.size,0);
  assert.equal(getEventListeners(ctx.pullCtl.signal,'abort').length,0);
}
ctx.W.fetch = async () => new Response('{"ok":true}');
assert.equal((await ctx.rpc('test')).ok,true);
clean();
ctx.W.fetch = async () => new Response(new Uint8Array([1,2]));
assert.deepEqual(await ctx.stGet('file'),new Uint8Array([1,2]));
clean();
for(const [body,status,code] of [['oops',200,'SAVE_HTTP'],['{}',401,'SAVE_AUTH'],['{}',503,'SAVE_HTTP']]){
  ctx.W.fetch = async () => new Response(body,{status});
  await assert.rejects(ctx.rpc('test'),{code}); clean();
}
ctx.W.fetch = async () => new Response('{}');
await assert.rejects(ctx.stList('a'),{code:'SAVE_HTTP'});
clean();
for (const cancel of [false,true]){
  ctx.W.fetch = async (_, {signal}) => ({ok:true,arrayBuffer: async () => {
    assert.equal(timers.size,1);
    if(cancel) ctx.pullCtl.abort(); else [...timers][0]();
    signal.throwIfAborted();
  }});
  await assert.rejects(ctx.stGet('file'),{code:cancel?'SAVE_SKIP':'SAVE_NET'});
  clean();
}
console.log('cloud transfer ok');
