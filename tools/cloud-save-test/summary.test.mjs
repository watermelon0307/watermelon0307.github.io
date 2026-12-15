import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const source=readFileSync(new URL('../../yw-cloud-save.js',import.meta.url),'utf8');
const valid={chars:1,convs:2,last:57,fresh:false};
const path='/api/home/summary?view=cloud';
function store(routes,afterRead=()=>{}){
  const called=[];
  const S={uid:'A'}, W={
    YWIdn:{scope:'origin',isCurrent:()=>true},
    async fetch(url,opts) {
      called.push(url);
      assert.equal(opts.cache,'no-store');
      afterRead(W,S);
      const reply=routes[url];
      return typeof reply==='number' ? new Response(null,{status:reply}) : Response.json(reply);
    }
  };
  const ctx=vm.createContext({W,S});
  for(const name of ['mkErr','scope'])
    vm.runInContext(source.match(new RegExp('^  function '+name+'\\(.*$','m'))[0],ctx);
  vm.runInContext(source.slice(source.indexOf('  async function summary()'),source.indexOf('  // 空白保護：一邊')),ctx);
  return {called,summary:ctx.summary};
}

test('新版只需一個請求且摘要不帶額外資料',async()=>{
  const f=store({[path]:{...valid,privateNote:'本機資料'}});
  assert.deepEqual({...await f.summary()},valid);
  assert.deepEqual(f.called,[path]);
});

test('舊殼層只有明確 404 才回讀，三份資料必須齊備',async()=>{
  const legacy={[path]:404,'/api/characters':[{kind:'npc'},{kind:'custom'}],
    '/api/conversations':[{lastMessageAt:57},{lastMessageAt:4}],
    '/api/bootstrap':{user:{},providersConfigured:false}};
  const f=store(legacy);
  assert.deepEqual({...await f.summary()},valid);
  assert.deepEqual(f.called,Object.keys(legacy));
  for(const key of Object.keys(legacy).slice(1))
    await assert.rejects(store({...legacy,[key]:500}).summary(),{code:'SAVE_LOCAL'});
});

test('未授權、伺服器故障、格式不完整不得視為本機空白',async()=>{
  for(const result of [401,403,409,500,{},null,{...valid,chars:-1},{...valid,convs:'0'},{...valid,last:null},{...valid,fresh:0}]){
    const f=store({[path]:result});
    await assert.rejects(f.summary(),{code:'SAVE_LOCAL'});
    assert.deepEqual(f.called,[path]);
  }
});

test('核對期間變更帳號或身分，不採用舊資料',async()=>{
  for(const change of [(_,s)=>{s.uid='B';},w=>{w.YWIdn.scope='side';},w=>{w.YWIdn.isCurrent=()=>false;}])
    await assert.rejects(store({[path]:valid},change).summary(),{code:'SAVE_AUTH'});
});
