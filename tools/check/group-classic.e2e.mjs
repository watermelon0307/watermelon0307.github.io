import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

// Open the old route through the supported shell. Keep the same pair in
// two groups and prove that editing one does not alter the social graph.
await withAngel(async page=>{
  assert(await page.evaluate(()=>{
    angelAdd('comet',{age:25});
    angelAdd('orbit',{age:28});
    angelAdd('sleeping',{age:32,rel:{pause:{at:sim.now,autoResume:false}}});
    return WarmthOS.openApp('#/group/new');
  }));
  const f=page.frameLocator('.wos-win.top.ready[data-page=Group] iframe');
  const q=s=>f.locator(s);
  const pick=name=>q('[data-g=c-pick][data-id='+name+']').first();
  await pick('orbit').waitFor({timeout:12000});
  assert.equal(await pick('sleeping').count(),0);
  const go=key=>q('[data-g='+key+']').first().tap();
  const click=key=>q('#gsheet.in [data-sx='+key+']').first().tap();
  const input=name=>q('#gsheet.in [data-in=tie-'+name+']');
  const text=()=>q('#gsheet.in [role=status]').textContent();
  const resting=()=>q('#gsheet.in').waitFor({state:'hidden',timeout:4200});
  await pick('comet').tap();await pick('orbit').tap();
  await go('c-next');await go('c-next');
  await q('[data-in=c-title]').fill('星空讀書會');
  await go('c-ties');await click('tie-new');
  await input('person').selectOption('comet');
  await input('who').selectOption('comet');await click('tie-save');
  assert.match(await text(),/不同/);
  await input('who').selectOption('orbit');await click('tie-save');
  assert.match(await text(),/填寫/);
  await input('about').fill('社團夥伴');await input('nickname').fill('阿星');
  await click('tie-save');await resting();
  await go('c-next');await go('c-create');
  await q('.g-roombar').waitFor();
  const group=await q('#groot').evaluate(el=>el.ownerDocument.defaultView.GR.S.conv);
  const put=body=>page.evaluate(([id,d])=>api('conversations/'+id,d,'PUT'),[group.id,body]);
  const get=()=>page.evaluate(id=>api('conversations/'+id),group.id);
  const settings=group.settings;
  assert.deepEqual(settings.roomTies,[{from:'comet',to:'orbit',relation:'社團夥伴',address:'阿星'}]);
  const ticket={owner:'u_angel',ifJoinedAt:{},ifMembers:group.members,ifTies:settings.roomTies};
  await assert.rejects(put({settings:{roomTies:[]}}),/409/);
  await assert.rejects(put({...ticket,settings:{roomTies:[{from:'sleeping',to:'user',relation:'禁止'}]}}),/400/);
  await go('info');await go('i-ties');await click('tie');
  assert(await input('who').isDisabled());
  await input('about').fill('同校學姐');await click('tie-save');await resting();
  assert.equal((await get()).settings.roomTies[0].relation,'同校學姐');
  await assert.rejects(put({...ticket,settings:{roomTies:[]}}),/409/);
  await go('i-ties');await click('tie-new');
  await input('person').selectOption('orbit');
  await input('who').selectOption('user');
  await input('nickname').fill('班長');await click('tie-save');await resting();
  assert.equal((await get()).settings.roomTies[1].address,'班長');
  await go('i-ties');await click('tie');await click('tie-remove');await resting();
  assert.deepEqual((await get()).settings.roomTies,[{from:'orbit',to:'user',relation:'',address:'班長'}]);
  const other=await page.evaluate(()=>api('conversations',{members:['comet','orbit'],title:'另一個故事'}));
  assert.deepEqual(other.settings.roomTies,[]);
  const data=await page.evaluate(()=>({
    rows:YWVecMemApp.db.all("SELECT a,b FROM relations WHERE a IN ('comet','orbit')"),calls:sim.calls
  }));
  assert.deepEqual(data,{rows:[],calls:0});
  console.log('Classic route opens the OS composer. Directional ties, editor, removal and two-room isolation passed.');
},{width:390,height:844},null,{mobileTouch:true});
