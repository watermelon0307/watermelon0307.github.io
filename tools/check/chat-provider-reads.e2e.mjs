// Real inbox and loopback SQLite. No remote service or live credentials.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page => {
  const checks = await page.evaluate(async () => {
    const {db,llm}=YWVecMemApp;
    const profile=llm.configs, list=llm.views, demo=llm.forceMock;
    let lists=0;
    const flags=[];
    try {
      llm.configs=()=>[{id:'test-route',kind:'openai',model:'qa',name:'test',
        apiKey:'local-fixture',baseUrl:'https://fixture.invalid'}];
      llm.views=(...a)=>{ lists++; return list.apply(llm,a); };
      for (const off of [true,false]) {
        llm.forceMock=off;
        flags.push(await api('providers?view=availability'));
      }
    } finally {
      llm.configs=profile; llm.views=list; llm.forceMock=demo;
    }
    angelAdd('willow',{proactiveOff:true});
    db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,pinned,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
      'quiet_room','direct','willow',JSON.stringify(['willow']),'{}',sim.now,sim.now,0,sim.now);
    const original=window.fetch;
    window.providerReads=[];
    window.fetch=function(url,options){
      if (typeof url==='string' && url.startsWith('/api/providers')) providerReads.push(url);
      return original.call(this,url,options);
    };
    WarmthOS.nav('Main.dc.html',{});
    return {flags,lists};
  });
  assert.deepEqual(checks,{flags:[{configured:false},{configured:true}],lists:0});
  const host=page.locator('.wos-win.top.ready[data-page="Main"] iframe');
  const f=await (await host.elementHandle({timeout:30000})).contentFrame();
  await f.waitForFunction(()=>{
    const i=window.WOS?.instance?.();
    return i?.__xmApi && i.__live?.keyOfConv?.quiet_room && i.state.view!=='chat';
  });
  const read=()=>page.evaluate(()=>providerReads.splice(0));
  assert.deepEqual(await read(),[]);
  const probe='/api/providers?view=availability';
  const fanout=await f.evaluate(()=>Promise.all(Array.from({length:32},()=>WOS.instance().__aiConfigured())));
  assert.ok(fanout.every(b=>b===false));
  assert.deepEqual(await read(),[probe]);
  console.log('✓ Inbox opens without the provider list. 32 parallel checks share one boolean response.');
  const result=await f.evaluate(async()=>{
    const refresh=()=>dispatchEvent(new StorageEvent('storage',{key:'warmth.ai.rev'}));
    const i=WOS.instance(), api=WOS.api;
    let fail=true, parked, signal;
    try {
      WOS.api=async(path,opt)=>{
        if (path!=='/api/providers?view=availability') return api(path,opt);
        if(fail){ fail=false; throw Error('first read failed'); }
        if(!parked) {
          signal=opt.signal;
          return new Promise(resolve=>{parked=()=>resolve({configured:true});});
        }
        return api(path,opt);
      };
      refresh();
      const error=await i.__aiConfigured();
      const stale=i.__aiConfigured();
      await Promise.resolve();
      refresh();
      const next=await i.__aiConfigured();
      parked();
      return {error,aborted:signal.aborted,stale:await stale,next,repeat:await i.__aiConfigured()};
    } finally { WOS.api=api; }
  });
  assert.deepEqual(result,{error:null,aborted:true,stale:null,next:false,repeat:false});
  assert.deepEqual(await read(),[probe]);
  console.log('✓ A failed check can retry. Changing service invalidates cached, pending and late results.');
  await f.evaluate(()=>WOS.instance().__openConv('quiet_room'));
  await f.waitForFunction(()=>WOS.instance().__viewingConv()==='quiet_room');
  await f.evaluate(()=>{const i=WOS.instance();i.__chatSettings(i.state.who);});
  await f.locator('[data-xm="set"]').first().waitFor({state:'visible'});
  assert.deepEqual(await read(),['/api/providers']);
  await f.evaluate(()=>WOS.instance().__xmApi.closeSheet());
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('✓ Only opening chat settings reads the list. No model request.');
});
