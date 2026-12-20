// Only the disposable loopback database is touched. The optional GGUF
// path uses the application's own model client and no outside providers.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {withAngel} from './angel-fixture.mjs';
import {withInference} from '../knowledge-test/inference.mjs';

const run=lab=>withAngel(async page=>{
  const rpc=(path,body)=>page.evaluate(([path,body])=>api(path,body),[path,body]);
  const create=req=>rpc('core/groups/create',req);
  const put=(id,body)=>page.evaluate(([id,body])=>api('conversations/'+id,body,'PUT'),[id,body]);
  async function idle(id){
    // Poll resolved JSON. A Promise from an async browser predicate can be
    // truthy before the first generation completes.
    const deadline=Date.now()+90000;
    while((await rpc('generation?conversationId='+id)).active){
      assert(Date.now()<deadline,'Model timeout');
      await page.waitForTimeout(90);
    }
  }
  const group=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    angelAdd('first',{age:25,persona:'PRIVATE_OTHER_PERSONA 是修鐘錶的技師。'});
    angelAdd('guide',{age:26,persona:'星圖社的嚮導，搭末班電車去海邊觀星。語氣平實，句子短。',
      relation:'同社的夥伴',speech:{callUser:'學姐',catchphrases:['星圖帶了嗎？']}});
    angelAdd('third',{age:23,persona:'PRIVATE_HIDDEN'});
    angelAdd('blocked',{age:20,rel:{restrict:{group:false}}});
    db.run("UPDATE characters SET name='阿澄' WHERE id IN ('first','guide')");
    db.run("UPDATE characters SET name='雨' WHERE id='third'");
    return {owner:JSON.parse(localStorage.yowen_session).id,members:['first','guide'],title:'看星計畫',
      operationId:crypto.randomUUID(),setup:{speakMode:'mention',rules:'不劇透',sharedMemory:false}};
  });
  const roster=await rpc('characters?view=group');
  assert.equal(roster.find(c=>c.id==='blocked').available,false);
  assert(roster.find(c=>c.id==='first').available);
  assert.doesNotMatch(JSON.stringify(roster),/PRIVATE_|星圖社|callUser|speech|memoryPrefs/);
  const expected=group.members.map(id=>roster.find(c=>c.id===id)).map(c=>[c.name,c.createdAt]);
  await assert.rejects(create({...group,expected:[expected[0],['changed',expected[1][1]]]}),/409/);
  const first=await Promise.all([create(group),create(group)]);
  assert.equal(first[0].id,first[1].id);
  assert.equal(first.filter(x=>x.duplicate).length,1);
  assert.equal(first[0].settings.groupMemory.length,0);
  const details=async id=>{
    const messages=await rpc('conversations/'+id+'/messages');
    return messages.map(m=>[m.sender,m.content]);
  };
  const intro=await details(first[0].id);
  assert.equal(intro.length,1);assert.equal(intro[0][0],'system');
  await assert.rejects(create({...group,title:'改了'}),/409/);
  await assert.rejects(create({...group,owner:'not_this_user'}),/409/);
  await assert.rejects(create({...group,members:['guide','guide']}),/400/);
  await assert.rejects(create({...group,members:['guide','blocked'],operationId:crypto.randomUUID()}),/409/);
  await assert.rejects(create({...group,opening:'first'}),/400/);
  const noIntro=await rpc('conversations',{members:group.members,title:'不自動打招呼'});
  assert.deepEqual((await details(noIntro.id)).map(row=>row[0]),['system']);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  const seeded={...group,operationId:crypto.randomUUID(),relations:[{a:'guide',b:'first',text:'從前的社長'}]};
  const count=()=>page.evaluate(()=>YWVecMemApp.db.get("SELECT count(*) n FROM conversations WHERE type='group'").n);
  const before=await count();
  // Fail a real SQLite insert at the end of a group start, after both
  // directions of the relationship and the receipt have been written.
  await page.evaluate(()=>YWVecMemApp.db.run("CREATE TRIGGER fail_intro BEFORE INSERT ON messages WHEN NEW.kind='system' BEGIN SELECT RAISE(ABORT,'group_test_rollback'); END"));
  try{await assert.rejects(create(seeded));}
  finally{await page.evaluate(()=>YWVecMemApp.db.run("DROP TRIGGER fail_intro"));}
  assert.equal(await count(),before);
  const graph=()=>page.evaluate(()=>YWVecMemApp.db.all("SELECT description FROM relations WHERE a IN ('guide','first','third') ORDER BY a").map(r=>r.description));
  assert.deepEqual(await graph(),[]);
  assert(!(await create(seeded)).duplicate);
  assert.deepEqual(await graph(),['從前的社長','從前的社長']);
  await assert.rejects(create({...seeded,members:['guide','third','first'],operationId:crypto.randomUUID(),
    relations:[{a:'guide',b:'third',text:'同學'},{a:'first',b:'guide',text:'錯誤資料'}]}),/409/);
  assert.deepEqual(await graph(),['從前的社長','從前的社長']);
  assert.equal(await count(),before+1);
  console.log('Concurrent starts, no implied AI call, account, membership, conflict and SQLite rollback passed.');

  if(lab)await lab.connect(page);
  await page.evaluate(()=>WarmthOS.nav('Group.html'));
  const f=page.frameLocator('.wos-win.top.ready iframe[src*="Group.html"]');
  const q=s=>f.locator(s);
  const b=(act,id)=>q('[data-g="'+act+'"]'+(id?('[data-id="'+id+'"]'):'')).first();
  const act=async(name,id)=>b(name,id).tap();
  const mode=async type=>q('[data-g=c-mode][data-v="'+type+'"]').tap();
  const input=name=>q('[data-in="c-'+name+'"]');
  await q('.g-hero').waitFor();
  async function select(){
    await act('new');
    assert.equal(await b('c-pick','blocked').count(),0);
    await act('c-pick','first');await act('c-pick','guide');
    await act('c-next');await q('[data-g=c-type][data-v=story]').tap();await act('c-next');
    await input('title').fill('末班車');
    await input('intro').fill('出發去海邊');
    if(lab){
      async function tie(from,to,relation,address){
        await act('c-ties');
        await q('#gsheet.in [data-sx=tie-new]').tap();
        const field=k=>q('#gsheet.in [data-in=tie-'+k+']');
        await field('person').selectOption(from);
        await field('who').selectOption(to);
        await field('about').fill(relation);
        await field('nickname').fill(address);
        if(process.env.GROUP_SHOTS&&to==='user'){
          await page.screenshot({path:join(process.env.GROUP_SHOTS,'relations.png'),scale:'css'});
        }
        await q('#gsheet.in [data-sx=tie-save]').tap();
        await q('#gsheet.in').waitFor({state:'hidden',timeout:2500});
      }
      await tie('guide','user','這趟觀星的領隊','隊長');
      await tie('guide','first','這次的領航員','小北');
      await tie('first','guide','PRIVATE_REVERSE','PRIVATE_BACK');
    }
    await act('c-next');
    await input('world').fill('海風列車即將抵達燈塔站');
    await input('rules').fill('只談今晚的星空');
    await mode('mention');
    assert.equal(await b('c-greet').count(),0);
    await mode('story');await act('c-shared');
    await act('c-act');await input('acttime').fill('00:00');
    if(lab){
      assert.equal(await b('c-greet').getAttribute('aria-checked'),'false');
      await act('c-greet');
      assert.deepEqual(await input('first').locator('option').allTextContents(),['1 · 阿澄','2 · 阿澄']);
      await mode('turns');assert(await input('first').isDisabled());assert.equal(await input('first').inputValue(),'first');
      await mode('story');await input('first').selectOption('guide');
    }
    await b('c-create').scrollIntoViewIfNeeded();
    assert.deepEqual(await q('#groot').evaluate(el=>Array.from(el.querySelectorAll('.g-form,.g-sw,.g-first,select,.g-view'))
      .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.clientWidth,n.scrollWidth])),[]);
    assert.equal(await page.locator('.ywt-hint.on').count(),0);
    if(process.env.GROUP_SHOTS)await page.screenshot({path:join(process.env.GROUP_SHOTS,'settings.png'),scale:'css'});
  }
  await select();
  const oldCount=await count();
  await q('#groot').evaluate(el=>{
    const w=el.ownerDocument.defaultView,raw=w.WOS.api;
    w.receipts=[];
    w.WOS.api=async(path,opts)=>{
      const result=await raw(path,opts);
      if(path==='/api/core/groups/create'){
        w.receipts.push([opts.body,result]);
        if(w.receipts.length===1)throw new Error('Lost after commit');
      }
      return result;
    };
  });
  await act('c-create');await q('#gtoast.on').waitFor();
  await act('c-create');await q('.g-roombar').waitFor();
  const receipt=await q('#groot').evaluate(el=>el.ownerDocument.defaultView.receipts);
  assert.equal(receipt.length,2);
  assert.deepEqual(receipt[0][0],receipt[1][0]);
  assert.equal(receipt[0][1].id,receipt[1][1].id);
  assert(receipt[1][1].duplicate);
  assert.equal(await count(),oldCount+1);
  const {id,settings}=receipt[0][1];
  assert.equal(settings.rules,'只談今晚的星空');
  assert.equal(settings.world,'海風列車即將抵達燈塔站');
  assert.equal(settings.sharedMemory,false);
  assert.equal(settings.speakMode,'story');
  assert.equal(settings.activity.lastDay,await page.evaluate(()=>new Date().toDateString()));
  assert.equal(receipt[0][0].opening,lab?'guide':'');
  if(!lab){
    assert.deepEqual((await details(id)).map(r=>r[0]),['system']);
    assert.equal(await page.evaluate(()=>sim.calls),0);
  }else{
    await idle(id);
    assert.equal(lab.answers.length,1);
    if(process.env.GROUP_SHOTS)console.log('Fictional fixture',lab.answers[0]);
    assert.equal(lab.requests.length,1);
    const prompt=JSON.stringify(lab.requests[0].messages);
    for(const key of ['只談今晚的星空','海風列車','這趟觀星的領隊','隊長','這次的領航員','小北','阿澄·2','星圖社'])assert(prompt.includes(key),key);
    assert.doesNotMatch(prompt,/PRIVATE_|群組建立（|心情平平|星圖帶了嗎|從前的社長|學姐|同社的夥伴/);
    assert.deepEqual(await graph(),['從前的社長','從前的社長']);
    const rows=await details(id);
    console.log('Local model',lab.answers.length,'response, speaker ids',rows.map(r=>r[0]),'characters',lab.answers[0]?.length);
    assert.deepEqual(rows.map(r=>r[0]),['system','guide']);
    assert.ok(rows[1][1].trim().length);
    assert.ok(lab.answers[0].includes(rows[1][1]));
  }
  await page.evaluate(()=>__yuwenLocal.flush());
  const saved=await rpc('conversations/'+id);
  assert.equal(saved.settings.rules,settings.rules);
  await act('list');await q('.g-hero').waitFor();
  await act('new');await act('c-pick','first');await act('c-pick','third');
  await act('c-quick');await q('.g-roombar').waitFor();
  const quick=await q('#groot').evaluate(el=>el.ownerDocument.defaultView.GR.S.conv);
  assert.notEqual(quick.id,id);
  assert.equal(quick.settings.speakMode,'natural');
  assert.deepEqual((await details(quick.id)).map(r=>r[0]),['system']);
  assert.equal(lab?.requests.length??0,lab?1:0);
  console.log('Group app, first speaker, activity boundary, missed acknowledgement and quick-start passed.');
  const previous=quick.members;
  const joining=[...previous,'guide'];
  const cast={members:joining,ifMembers:previous,ifJoinedAt:{},owner:group.owner};
  const hidden='PRIVATE_BEFORE_ENTERING';
  await page.evaluate(([id,hidden])=>{
    const db=YWVecMemApp.db;
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('m_secret',?,'user','text',?,'{}',?)",
      id,hidden,sim.now+50);
  },[quick.id,hidden]);
  await put(quick.id,{settings:{speakMode:'mention',groupMemory:[
    {src:'user',text:'PRIVATE_NOTE',at:Date.now()-48000},
    {src:'message',text:'PRIVATE_PIN',mid:'m_secret',at:Date.now()-48000}
  ]}});
  await assert.rejects(put(quick.id,{...cast,members:[...previous,'blocked']}),/409/);
  await assert.rejects(put(quick.id,{...cast,owner:'switched'}),/409/);
  await assert.rejects(put(quick.id,{...cast,members:[...previous,'guide','guide']}),/400/);
  await page.evaluate(()=>YWVecMemApp.db.run("CREATE TRIGGER fail_cast BEFORE INSERT ON messages WHEN NEW.kind='system' BEGIN SELECT RAISE(ABORT,'group_test_rollback'); END"));
  try{await assert.rejects(put(quick.id,cast));}
  finally{await page.evaluate(()=>YWVecMemApp.db.run("DROP TRIGGER fail_cast"));}
  assert.deepEqual((await rpc('conversations/'+quick.id)).members,previous);
  await act('info');await act('i-add');
  const sheet=q('#gsheet.in');
  assert.equal(await sheet.locator('[data-id=blocked]').count(),0);
  await sheet.locator('[data-sx=p][data-id=guide]').tap();
  await sheet.locator('[data-sx=ok]').tap();
  await q('[data-g="who"][data-id="guide"]').first().waitFor({timeout:4500});
  const added=await rpc('conversations/'+quick.id);
  assert.deepEqual(added.members,joining);
  assert(added.settings.joinedAt.guide.after>await page.evaluate(()=>sim.now+50));
  assert.deepEqual(await put(quick.id,cast),added);
  await assert.rejects(put(quick.id,{...cast,members:['first','guide']}),/409/);
  await assert.rejects(put(quick.id,{ifMembers:previous,settings:{groupMemory:[]}}),/409/);
  assert.deepEqual((await put(quick.id,{settings:{joinedAt:{}}})).settings.joinedAt,added.settings.joinedAt);
  assert.equal((await details(quick.id)).length,3);
  assert.equal(lab?.requests.length??0,lab?1:0);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  const leave={members:previous,ifMembers:joining,ifJoinedAt:added.settings.joinedAt};
  const removed=await put(quick.id,leave);
  assert.deepEqual(removed.settings.joinedAt,{});
  const readded=await put(quick.id,cast);
  assert(readded.settings.joinedAt.guide.after>added.settings.joinedAt.guide.after);
  await assert.rejects(put(quick.id,leave),/409/);
  console.log('Invites, revocation, membership rollback, rejoining and stale writes passed.');
  if(lab){
    let revoked=false;
    lab.hold(async()=>{
      await page.evaluate(()=>YWVecMemApp.db.run("UPDATE characters SET data=json_set(data,'$.rel.restrict.group',json('false')) WHERE id='guide'"));
      revoked=true;
    });
    const msg=await rpc('conversations/'+quick.id+'/messages',{text:'@阿澄·2 星圖放在哪裡？',quoteId:'m_secret',operationId:'g_'+crypto.randomUUID()});
    assert.equal(msg.meta?.quote?.id,'m_secret');
    await idle(quick.id);
    assert(revoked);
    assert.equal(lab.requests.length,2);
    const content=JSON.stringify(lab.requests[1].messages);
    assert.match(content,/星圖放在哪裡/);
    assert.match(content,/從前的社長/);assert.match(content,/學姐/);
    assert.doesNotMatch(content,/小北|隊長|這次的領航員/);
    assert.doesNotMatch(content,/PRIVATE_BEFORE_ENTERING|PRIVATE_NOTE|PRIVATE_PIN|PRIVATE_OTHER_PERSONA|PRIVATE_HIDDEN/);
    assert.equal((await details(quick.id)).filter(r=>r[0]==='guide').length,0);
    assert((await details(quick.id)).some(r=>r[1]===hidden));
    console.log('Joined-after boundary excludes old chat, quotes, pins and notes. Revoked in-flight answer discarded.');
  }
},{width:390,height:844},lab?.intercept,{mobileTouch:true});
if(process.env.KNOWLEDGE_MODEL_FILE)await withInference(run);
else await run();
