// Throwaway browser accounts and a real local shared city. Only the second
// participant chooses a district card and a private world for it.
import assert from 'node:assert/strict';
import {tour} from './company-fixture.mjs';
const watch=async u=>{
  await u.dock('crew');
  await u.panel('stations');
  await u.get('[data-stamp="5"]').waitFor();
};
const local=u=>u.p.evaluate(()=>YWVoyage.offer());
const open=(u,line)=>u.get('[data-act="open"][data-id="'+line+'"]').tap();
const journey=(u,body)=>u.root.evaluate((_,body)=>WOS.api('/api/core/voyage/read',{body}),body);
await tour(async(a,b)=>{
  const who='journal_test';
  await b.p.evaluate(id=>{
    const now=Date.now()-60000;
    const data={persona:'PRIVATE_STORY',growth:{enabled:false},proactiveOff:true};
    YWVecMemApp.db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
      id,'晴',JSON.stringify(data),now,now);
  },who);
  const [one,two]=await b.root.evaluate(async(_,id)=>{
    const {cid,born}=(await WOS.api('/api/core/voyage')).actors.find(x=>x.cid===id);
    const lines=[];
    for(const title of ['春天的信','冬日列車']){
      const {line,created}=await WOS.api('/api/core/voyage/create',{body:{cid,born,title,confirm:true,key:crypto.randomUUID()}});
      lines.push({line,created,cid,born});
    }
    return lines;
  },who);
  assert(one.line&&two.line&&one.line!==two.line);
  await watch(b);
  assert.equal(await b.cmd('district-preview').count(),0);
  await watch(a);
  await a.panel('offer',0);
  await b.cmd('check-sign').waitFor();
  await b.panel('check-sign');
  await b.shot('invite');
  await b.panel('meet');
  await b.cmd('district-preview',0).waitFor();
  assert.equal((await b.state()).meet.stamps,1);
  assert.equal(await b.cmd('district-preview').count(),1);
  await b.cmd('district-preview').scrollIntoViewIfNeeded();
  await b.shot('stamp');
  await b.panel('district-preview',0);
  await b.cmd('district-leave').waitFor();
  assert.doesNotMatch(await b.get('#city-sheet').innerText(),/PRIVATE|輕舟|岸邊|黃昏小隊|春天的信|冬日列車/);
  assert.equal(await local(b),null);
  await b.panel('back');
  assert.equal(await local(b),null);
  assert.equal((await b.state()).meet.stamps,1);
  await b.panel('district-preview',0);
  await b.shot('review');
  if(process.argv.includes('--closed')){
    const id=a.logs.find(x=>x.op==='enter').args.p_id;
    let closed=false;
    await b.ctx.route(/\/rpc\/warmth_link_coast_(renew|state)$/,async route=>{
      if(!closed&&route.request().method()==='POST'){
        const r=await a.rpc('coast_close',{p_actor:a.me.id,p_id:id,p_confirm:true});
        closed=r.closed;
      }
      await route.continue();
    });
    await b.panel('district-leave',0);
    await b.get('#coast[data-shared="lobby"]').waitFor({timeout:14000});
    assert(closed);
    assert.equal(await local(b),null);
    assert.equal(await b.cmd('district-leave').count(),0);
    assert.deepEqual((await journey(b,one)).state.album,[]);
    assert.deepEqual((await journey(b,two)).state.album,[]);
    console.log('✓ Session closed on the server during the authorization read. No district was offered or saved.');
    return;
  }
  const calls=b.logs.length;
  await b.panel('district-leave',0);
  await b.get('.arrival').waitFor({timeout:9500});
  await a.count(1);
  const posted=b.logs.slice(calls).map(r=>r.op);
  assert(posted.includes('state')||posted.includes('renew'));
  assert.equal(posted.filter(x=>x==='leave').length,1);
  assert.equal(await local(a),null);
  const offer=await local(b);
  assert.deepEqual(Object.keys(offer).sort(),['code','token']);
  assert.equal(offer.code,'city-center');
  const first=await journey(b,one),second=await journey(b,two);
  assert.deepEqual(first.state.album,[]);
  assert.deepEqual(second.state.album,[]);
  assert.equal(await b.get('[data-act="take"]').count(),0);
  await b.shot('choose-line');
  if(process.argv.includes('--discard')){
    await b.get('.arrival [data-act="discard"]').tap();
    await b.get('.arrival').waitFor({state:'hidden'});
    assert.equal(await local(b),null);
    assert.deepEqual((await journey(b,one)).state,first.state);
    assert.deepEqual((await journey(b,two)).state,second.state);
    assert.equal((await a.state()).meet.stamps,1);
    console.log('✓ Discarded before selecting a timeline. The original station progress is undisturbed.');
    return;
  }
  await open(b,one.line);
  await b.get('.arrival [data-act="switch"]').tap();
  assert.deepEqual((await journey(b,one)).state.album,[]);
  assert.deepEqual(await local(b),offer);
  await open(b,two.line);
  const take=b.get('.arrival [data-act="take"]');
  await take.waitFor();
  assert.match(await b.get('.arrival').innerText(),/霓虹中心區/);
  await b.shot('take');
  await take.tap();
  await b.get('#dialog[open] [data-act="next-stop"]').waitFor();
  await b.shot('saved');
  assert.equal(await local(b),null);
  const kept=await journey(b,two);
  assert.equal(kept.revision,second.revision+1);
  assert.equal(kept.state.album.length,1);
  assert.equal(kept.state.album[0].code,offer.code);
  assert.equal(kept.state.album[0].note,'');
  assert.doesNotMatch(JSON.stringify(kept.state),/PRIVATE|黃昏小隊|輕舟|岸邊/);
  assert.deepEqual((await journey(b,one)).state,first.state);
  assert.doesNotMatch(JSON.stringify(b.logs),/journal_test|PRIVATE|春天的信|冬日列車|city-center/);
  assert.equal((await a.state()).meet.stamps,1);
  assert.equal(await a.input.inputValue(),'DO_NOT_SEND_MY_DRAFT');
  await b.p.reload();
  await b.p.waitForFunction(()=>window.WarmthOS&&window.__yuwenLocal&&window.YowenID?.session()?.id,null,{timeout:45000});
  await b.p.evaluate(()=>WarmthOS.nav('Voyage.html',{}));
  await b.get('[data-act="open"][data-id="'+two.line+'"]').waitFor();
  assert.deepEqual((await journey(b,two)).state.album,kept.state.album);
  assert.equal(await local(b),null);
  console.log('✓ Confirmed exit, switch, save and reopen one district. No other profile, message or attendee copied.');
});
