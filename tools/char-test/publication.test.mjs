// Local only. Exercise the actual card scrubber, community controller and
// Supabase client with an in-memory transport. Never send a real submission.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {setImmediate as flush} from 'node:timers/promises';

function fixture() {
  const f={account:'profile-1',name:'雲岫',current:true,submitted:[],mine:0,reads:[],notices:[],index:[]};
  const ch={id:'custom-1',kind:'custom',name:'文鳥',data:{age:'26',tagline:'陪雲岫畫花園',persona:'喜歡和雲岫一起畫畫'}};
  const listeners=new EventTarget();
  const doc=new EventTarget(), storage=new Map();
  const env=vm.createContext({
    console,setTimeout,clearTimeout,URL,
    document:doc,
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
    WOS:{live:true,isCurrentProfile:()=>f.current,api:async path=>{
      f.reads.push(path);
      if(path==='/api/characters?view=library')return f.index;
      if(path==='/api/characters')return [ch];
      if(path==='/api/characters/custom-1/relationship')return {enabled:true,track:'bond'};
      if(path==='/api/home/summary?view=names') {
        if(f.noProfile)throw Error('不可用');
        return {user:{name:f.name,nickname:'藍莓'}};
      }
      throw Error(path);
    }},
    addEventListener:listeners.addEventListener.bind(listeners),
    WarmthLibrary:{close(){},toast:m=>f.notices.push(m)},
    YOWEN_AUTH_CONFIG:{supabaseUrl:'https://example.invalid',supabasePublishableKey:'fixture'},
    YowenID:{session:()=>f.account?{id:f.account,nick:'檸檬'}:null,
      accessToken:()=>f.authWait||Promise.resolve('local-token')},
    fetch:async (url,req)=>{
      const path=new URL(url).pathname;
      let body=[];
      if(path.endsWith('/rpc/warmth_lib_mine')) {
        ++f.mine;
        body=f.mineWait?await f.mineWait:[];
      } else if(req.method!=='GET') {
        f.submitted.push({url,method:req.method,row:JSON.parse(req.body)});
        body=[{id:'result',version:1,status:'pending'}];
      }
      return {ok:true,status:200,text:async()=>JSON.stringify(body)};
    }
  });
  env.window=env;
  for(const file of ['rating','char-card','char-lib','library-community']) {
    const path=new URL('../../os/'+file+'.js',import.meta.url);
    vm.runInContext(readFileSync(path,'utf8'),env,{filename:path.pathname});
  }
  const ctl=env.WarmthLibrary.community;
  const click=action=>ctl.click(action,{getAttribute:k=>k==='data-id'?ch.id:''});
  async function pick(){
    ctl.enter(true,'upload');
    await flush();
    assert.equal(ctl.state.up.st,'ready');
    click('lc-pick');
    await flush();
  }
  async function declare(){
    await pick();
    assert.equal(ctl.state.up.step,'preview');
    click('lc-next'); click('lc-next');
    assert.equal(ctl.state.up.step,'declare');
    for(const k of ['own','avatar','real'])ctl.state.up.decl[k]=true;
  }
  return Object.assign(f,{doc,storage,env,ctl,click,pick,declare,unpark:()=>listeners.dispatchEvent(new Event("wos:unpark"))});
}

test('公開預覽移除個人姓名，連按兩次只送一張，讀取我的上傳只需一次',async()=>{
  const f=fixture();
  await f.declare();
  assert.equal(f.mine,1);
  assert.doesNotMatch(JSON.stringify(f.ctl.state.up.pc.card),/雲岫/);
  f.click('lc-submit'); f.click('lc-submit'); await flush();
  assert.equal(f.submitted.length,1);
  assert.equal(f.submitted[0].row.source_id,'custom-1');
  assert.doesNotMatch(JSON.stringify(f.submitted[0].row),/雲岫/);
  assert.equal(f.ctl.state.view,'mine');
  assert.equal(f.mine,2);
  assert.equal(f.reads.filter(x=>x==='/api/home/summary?view=names').length,2);
});

test('角色來源以少量欄位還原，未完整回應不能移除儲存中的來源',async()=>{
  const f=fixture();
  f.index=[{id:'imported',source:'ref',conv:'c1',version:2}];
  f.ctl.enter(true); await flush();
  const key='warmth.library.community.met';
  assert.equal(f.ctl.state.met.ref.conv,'c1');
  assert.equal(f.reads.includes('/api/characters'),false);
  assert.equal(f.reads.includes('/api/conversations'),false);
  const saved=f.storage.get(key);
  assert.equal(JSON.parse(saved).ref.ch,'imported');
  f.index=[{id:'wrong'}];
  // The application can restore the library frame from the background.
  f.unpark();
  await flush();
  assert.equal(f.storage.get(key),saved);
});

for(const scenario of ['更名','同名換帳號','切換小號','資料讀取失敗','撤回聲明','返回編輯']) {
  test('預覽後'+scenario+'不會送出',async()=>{
    const f=fixture();
    await f.declare();
    if(scenario==='更名')f.name='星野';
    if(scenario==='同名換帳號')f.account='profile-2';
    if(scenario==='切換小號')f.current=false;
    if(scenario==='資料讀取失敗')f.noProfile=true;
    f.click('lc-submit');
    if(scenario==='撤回聲明')f.ctl.state.up.decl.real=false;
    if(scenario==='返回編輯')f.ctl.back();
    await flush();
    assert.equal(f.submitted.length,0);
    assert.equal(f.ctl.state.up.sending,false);
    assert.ok(f.ctl.state.up.err);
  });
}

test('無法讀取姓名時不產生可能外洩的預覽',async()=>{
  const f=fixture();
  f.noProfile=true;
  await f.pick();
  assert.equal(f.ctl.state.up.pc,null);
  assert.equal(f.submitted.length,0);
  assert.ok(f.notices.some(msg=>/個人資料/.test(msg)));
});

test('等候認證期間切換帳號，中止新增與更新',async()=>{
  for(const edit of [null,'local-id']){
    const f=fixture();
    const wait=Promise.withResolvers();
    f.authWait=wait.promise;
    const submitted=f.env.WarmthCharLib.submit({decl_own:true,decl_avatar:true,decl_real:true},edit);
    await flush();
    f.account='profile-2';
    wait.resolve('new-token');
    await assert.rejects(submitted,/帳號已切換/);
    assert.equal(f.submitted.length,0);
  }
});

test('離開帳號，遲到的投稿紀錄和上傳清單不會回填',async()=>{
  const f=fixture();
  const wait=Promise.withResolvers();
  f.mineWait=wait.promise;
  f.ctl.enter(true,'upload'); await flush();
  f.doc.dispatchEvent(new Event('yw:owner-leaving'));
  f.account='profile-2';
  wait.resolve([{id:'old'}]); await flush();
  assert.equal(f.ctl.state.up,null);
  assert.equal(f.ctl.state.mine,null);
  assert.equal(f.ctl.state.view,'browse');
});
