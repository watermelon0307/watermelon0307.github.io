import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getEventListeners} from 'node:events';
import vm from 'node:vm';

const source = readFileSync(new URL('../../yw-cloud-save.js',import.meta.url),'utf8');
const session=source.slice(source.indexOf('  let sessionEpoch ='),source.indexOf('  async function http('));
const part = session + source.slice(source.indexOf('  async function http('), source.indexOf('  async function stDel('));
const timers = new Set();
const ctx = {
  W:{}, S:{uid:'test'}, uidOf:t=>t, SB:'https://test.invalid', APIKEY:'', BUCKET:'test', token:async ()=>'test',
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
for (const [status,value,expected] of [[429,'7',7000],[503,'invalid',0],[503,'99999999',86400000]]) {
  ctx.W.fetch=async()=>new Response('{}',{status,headers:{'Retry-After':value}});
  await assert.rejects(ctx.rpc('test'),{code:'SAVE_HTTP',retryAfter:expected}); clean();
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

// 下載、驗證、留存還原點、套用資料的順序。失敗時不可執行最後一步。
const transferSource = source.slice(source.indexOf('  async function inspectManifest('), source.indexOf('  async function undoRestore('));
const dbFile = Uint8Array.of(17);
const settings = new TextEncoder().encode('{"theme":"sky"}');
const digest = async bytes => Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('hex');
const file = {p:'sqlite:main',h:await digest(dbFile),n:1};
const ls = {h:await digest(settings),n:settings.length};
for (const issue of ['hash','duplicate','settings','signature','stale','noClock','undo','identity','valid']) {
  const manifest = {files:[file],ls};
  const data = new Map([[file.h,dbFile],[ls.h,settings]]);
  if (issue==='hash') data.set(file.h,Uint8Array.of(23));
  if (issue==='duplicate') manifest.files.push(file);
  if (issue==='signature') manifest.sig='wrong';
  if (issue==='settings') {
    const bytes = new TextEncoder().encode('[]');
    manifest.ls={h:await digest(bytes),n:bytes.length};
    data.set(manifest.ls.h,bytes);
  }
  const calls=[];
  const localStore={restoreFiles(){}};
  const target=vm.createContext({
    set(){},overlay(){},endPull(){},clearTimeout(){},setTimeout(){},slowT:0,pullCtl:null,AbortController,
    W:{},S:{uid:'account'},scope:()=>'origin',
    rec:()=>({rev:2,updated:'2026-12-01T00:00:00Z'}),
    rpc:async()=>({manifest,scope:'origin',rev:issue==='noClock'?1:3,
      updated_at:issue==='noClock'?undefined:issue==='stale'?'2026-11-30T00:00:00Z':'2026-12-02T00:00:00Z'}),
    stGet:async path=>data.get(path.split('/').pop()),
    sha:digest,enc:s=>new TextEncoder().encode(s),dec:b=>new TextDecoder().decode(b),
    local:()=>localStore,snapshot:async()=>({files:[]}),token:async()=>issue==='identity'?'other':'account',uidOf:x=>x,
    undoOp:async()=>{calls.push('backup');if(issue==='undo')throw Error('quota')},
    restoreLocal:async(store,files,settings)=>{
      assert.equal(store,localStore);assert.deepEqual([...files.keys()],['sqlite:main']);assert.equal(settings.theme,'sky');
      calls.push('apply');throw Error('verified');
    }
  });
  const snippet=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end));
  vm.runInContext(source.match(/^  function mkErr.*$/m)[0]+snippet('  async function pool(', '  // ---------------------------------------------------------------- 雲端（')+
      snippet('  function manifestSignature(', '  async function snapshot(')+
      snippet('  function checkVersion(', '  async function latest(')+session+transferSource,target);
  const error={undo:'SAVE_UNDO',identity:'SAVE_AUTH',stale:'SAVE_STALE',noClock:'SAVE_STALE'};
  const expected=issue==='valid'?{message:'verified'}:{code:error[issue]||'SAVE_CORRUPT'};
  await assert.rejects(target.pull('auto'),expected);
  assert.deepEqual(calls,issue==='valid'?['backup','apply']:issue==='undo'?['backup']:[]);
}
