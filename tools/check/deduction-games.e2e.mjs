// Offline only. Use real rule engines to prepare repeatable rounds without waiting for whole games.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
import WW from '../../os/werewolf-engine.js';
import EN from '../../os/eternal-engine.js';
const {browser,page:p,base,srv}=await localBrowser({width:390,height:844},['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']);
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)});
const shot=async name=>{if(process.env.GAME_SHOTS)await p.screenshot({path:process.env.GAME_SHOTS+'/'+name+'.png'})};
const go=name=>p.goto(base+'/os/'+name+'.html');
const click=sel=>p.click(sel);
const wait=sel=>p.waitForSelector(sel);
const wwLive='warmth.werewolf.live', enLive='warmth.eternal.live';
const saved=key=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
const visibility=active=>p.evaluate(on=>window.dispatchEvent(new Event(on?'wos:uncover':'wos:cover')),active);
const openGame=async id=>{
  await go('Play');
  await click('.quick [data-id="'+id+'"]');
  await p.waitForURL(base+'/os/'+id+'.html');
};
const fits=sel=>p.locator(sel).evaluateAll(nodes=>nodes.length>0&&nodes.every(n=>{
  const {left,top,width,height}=n.getBoundingClientRect();
  return width>20&&height>=30&&left>=0&&top>=0&&left+width<=innerWidth+1&&top+height<=innerHeight+1&&n.contains(document.elementFromPoint(left+width/2,top+height/2));
}));
await p.emulateMedia({reducedMotion:'reduce'});
await p.addInitScript(()=>{
  localStorage.setItem('warmth.werewolf.settings',JSON.stringify({sfx:false,d3:false,anim:'skip'}));
  localStorage.setItem('warmth.eternal.settings',JSON.stringify({sfx:false,anim:'off',pace:3,voice:false,amb:false,ai:'quick'}));
});
async function round(phase,human=1,anon=false) {
  const s=EN.create({n:7,mode:'classic',rules:{fast:true,extra:true,anon},seed:499});
  for(let n=0;s.phase!==phase&&n<12;n++){
    const result=s.phase==='pick'?EN.apply(s,s.pick.by,{t:'pick',team:[1,3]}):EN.apply(s,-1,{t:'timeout'});
    assert.ok(result.ok);
  }
  assert.equal(s.phase,phase);
  const seats=['星辰','湖光','銀霜','暮雨','羽夜','微光','寒星'].map((name,i)=>({
    id:i===human?'me':String(i),name:i===human?'你':name,kind:i===human?'me':'guest',lv:3,persona:'steady',avatar:''
  }));
  await go('Play');
  await p.evaluate(([key,live])=>localStorage.setItem(key,JSON.stringify(live)),[enLive,{room:{mode:'classic',n:7,speak:60,extra:true,fast:true,anon},s,seats,human}]);
  await click('.quick [data-id="EternalNight"]');
  await click('[data-a=resume]');
  await wait('.en-act[data-m="'+({speak:'say',free:'talk'}[phase]||phase)+'"]');
}
async function eternal(){
  await round('pick');
  const team=()=>p.evaluate(()=>EternalNight.state().run.sel);
  await click('.en-seat[data-i="1"]');
  await click('.en-seat[data-i="3"]');
  assert.deepEqual(await team(),[1,3]);
  assert.ok(await p.isEnabled('[data-a=pickok]'));
  await shot('en-team');
  await click('[data-a=unpick][data-v="3"]');
  assert.ok(await p.isDisabled('[data-a=pickok]'));
  const deadline=await p.evaluate(()=>EternalNight.state().run.turnEnd);
  await p.evaluate(()=>{const b=document.querySelector('.en-autob');b.click();b.click()});
  await p.waitForTimeout(1100);
  assert.equal(await p.evaluate(()=>EternalNight.state().run.s.phase),'pick');
  assert.deepEqual(await team(),[1]);
  assert.ok(await p.evaluate(()=>EternalNight.state().run.turnEnd)<=deadline+100);
  await visibility(false);
  const held=(await saved(enLive)).turn;
  assert.deepEqual(held.sel,[1]);
  await p.waitForTimeout(450);
  // Compare the actual deadline with the instant of the resume event in
  // the same page. Playwright IPC can itself take longer than the pause.
  const resumed=await p.evaluate(()=>{
    const before=Date.now();
    window.dispatchEvent(new Event('wos:uncover'));
    return {before,after:Date.now(),end:EternalNight.state().run.turnEnd};
  });
  assert.deepEqual(await team(),[1]);
  assert.ok(held.left>0 && resumed.end>=resumed.before+held.left && resumed.end<=resumed.after+held.left,
    JSON.stringify({...resumed,remaining:held.left}));
  await click('[data-a=leave]'); await click('[data-a=keep]');
  await click('[data-a=resume]'); await wait('[data-a=unpick]');
  assert.deepEqual(await team(),[1]);
  await click('[data-a=picklist]');
  await wait('.en-picklist');
  assert.equal(await p.locator('.en-picklist button').count(),7);
  assert.equal(await p.getAttribute('.en-picklist [data-i="1"]','aria-pressed'),'true');
  await click('.en-picklist [data-i="3"]');
  assert.deepEqual(await team(),[1,3]);
  await click('.en-picklist [data-i="1"]');
  assert.equal(await p.getAttribute('.en-picklist [data-i="1"]','aria-pressed'),'false');
  await click('.en-picklist [data-i="1"]');
  await shot('en-picker');
  await click('.en-picker [data-a=__close]');
  assert.deepEqual(await team(),[3,1]);
  assert.equal(await p.evaluate(()=>EternalNight.state().run.s.phase),'pick');
  await click('[data-a=pickok]');
  await wait('.en-act[data-m="say"] .en-in');
  const input=p.locator('.en-act .en-in');
  await input.fill('我選，謝謝');
  await input.evaluate(el=>el.setSelectionRange(2,2));
  await click('.en-seat[data-i="3"]');
  assert.equal(await input.inputValue(),'我選4號，謝謝');
  await input.evaluate(el=>el.setSelectionRange(5,5));
  const phrase=p.locator('[data-a=phrase]').first();
  const spoken='我選4號，'+await phrase.innerText()+'謝謝';
  await phrase.click();
  assert.equal(await input.inputValue(),spoken);
  await input.dispatchEvent('keydown',{key:'Enter',isComposing:true});
  assert.equal(await input.inputValue(),spoken);
  await visibility(false);
  assert.equal((await saved(enLive)).turn.draft,spoken);
  await visibility(true);
  await p.reload(); await click('[data-a=resume]'); await wait('.en-act .en-in');
  assert.equal(await input.inputValue(),spoken);
  await input.press('Enter');
  await p.waitForFunction(text=>EternalNight.state().run.s.speeches.some(e=>e.text===text),spoken);
  console.log('✓ 永夜圓桌組隊、移除、背景暫停、續玩、座號插入、快速發言和中文輸入');
  await round('vote',1,true);
  const voteYes='[data-a=vote][data-v="1"]',voteNo='[data-a=vote][data-v="0"]',confirm='[data-a=ballotok]';
  assert.ok(await p.isDisabled(confirm));
  assert.match(await p.innerText('.en-choose'),/4 票通過/);
  await click(voteYes); await click(voteNo);
  assert.equal(await p.getAttribute(voteNo,'aria-pressed'),'true');
  assert.equal(await p.evaluate(()=>ENEngine.legal(EternalNight.state().run.s,1).includes('vote')),true);
  await visibility(false);
  assert.equal((await saved(enLive)).turn.ballot,false);
  await visibility(true);
  await wait('[data-a=vote][aria-pressed=true]');
  assert.equal(await p.getAttribute(voteNo,'aria-pressed'),'true');
  for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(220);
    await shot('en-vote-'+width);
    assert.ok(await fits('.en-cbtn,[data-a=ballotok]'),'vote controls '+width);
  }
  await click(voteYes); await click(confirm);
  await p.waitForFunction(()=>!ENEngine.legal(EternalNight.state().run.s,1).includes('vote'));
  assert.equal(await p.evaluate(()=>{const s=EternalNight.state().run.s;return s.vote?.ballots[1]??s.history[0].votes[1]}),true);
  await round('quest',3,true);
  assert.ok(await p.isEnabled('[data-a=quest][data-v="0"]'));
  await click('[data-a=quest][data-v="0"]');
  await click('[data-a=tab][data-v=book]');
  assert.equal(await p.locator('.en-mat td.u').count(),7);
  const records=p.locator('.en-player-record'), note=p.locator('textarea[data-note]');
  assert.doesNotMatch((await records.allTextContents()).join(''),/公開票/);
  await note.fill('這輪出隊的是 2、4 號');
  await shot('en-quest');
  await click(confirm);
  assert.equal(await p.evaluate(()=>{const s=EternalNight.state().run.s;return s.play?.cards[3]??s.results[0].plays[3]}),false);
  await wait('.en-records .en-resl');
  assert.match(await p.innerText('.en-player-record[data-i="1"]'),/出隊 1 次/);
  assert.doesNotMatch((await records.allTextContents()).join(''),/公開票/);
  assert.equal(await note.inputValue(),'這輪出隊的是 2、4 號');
  await round('quest',1);
  await click('[data-a=tab][data-v=book]');
  assert.match(await p.innerText('.en-player-record[data-i="3"]'),/公開票/);
  assert.ok(await p.isDisabled('[data-a=quest][data-v="0"]'));
  await click('[data-a=quest][data-v="1"]');
  await click('[data-a=leave]'); await click('[data-a=keep]');
  const before=await saved(enLive);
  assert.equal(before.turn.ballot,true);
  await p.evaluate(()=>EternalNight.watch({n:5,fast:true}));
  await click('[data-a=leave]');
  assert.deepEqual(await saved(enLive),before);
  await p.evaluate(async()=>{await EternalNight.watch({n:5,mode:'classic',fast:true,extra:false});EternalNight.speed(35)});
  await p.waitForFunction(()=>EternalNight.state().screen==='result',undefined,{timeout:45000});
  assert.deepEqual(await saved(enLive),before);
  await p.reload();
  await click('[data-a=resume]'); await wait('.en-act[data-m=quest]');
  assert.equal(await p.getAttribute('[data-a=quest][data-v="1"]','aria-pressed'),'true');
  await click(confirm);
  console.log('✓ 永夜圓桌選牌、改票、確認、匿名表決、陣營限制、觀戰與恢復');
}
async function werewolf(){
  await openGame('Werewolf');
  await p.waitForFunction(()=>window.WWApp);
  await p.evaluate(()=>{
    WWApp.pace(.05); WWApp.testRole('seer'); WWApp.go('create');
    Object.assign(WWApp.state().create,{boardId:'b12',mode:'play',seat:1,anim:'skip',secs:60});
  });
  await click('[data-a=start]');
  await p.waitForFunction(()=>WWApp.state().run?.opGo||WWApp.state().run?.input,undefined,{timeout:20000});
  await p.evaluate(()=>WWApp.state().run?.opGo?.());
  await wait('#wwconfirm');
  assert.ok(await p.isDisabled('#wwconfirm'));
  await click('[data-a=roster]');
  const targets=p.locator('[data-a=pickid]');
  assert.equal(await targets.count(),11);
  assert.doesNotMatch(await p.locator('.ww-roster').innerText(),/狼人|平民|女巫|獵人/);
  const options=await p.evaluate(()=>WWApp.state().run.ui.sel);
  assert.deepEqual(await targets.evaluateAll(els=>els.map(e=>e.dataset.v).sort()),options.sort());
  await shot('wolf-roster');
  await targets.first().click();
  assert.ok(await p.isEnabled('#wwconfirm'));
  await click('[data-a=roster]');
  assert.equal(await targets.first().getAttribute('aria-pressed'),'true');
  const id=await targets.last().getAttribute('data-v');
  await targets.last().click();
  assert.match(await p.innerText('#wwconfirm'),/12 號/);
  await visibility(false);
  assert.ok(await p.evaluate(()=>WWApp.state().run.paused));
  const turn=(await saved(wwLive)).ui.turn;
  assert.equal(turn.picked,id);
  await visibility(true);
  await click('[data-a=leave]');
  const original=await saved(wwLive);
  await p.reload();
  await p.evaluate(()=>{
    WWApp.pace(.05); WWApp.go('create');
    Object.assign(WWApp.state().create,{boardId:'b6',mode:'watch',quick:false,anim:'skip'});
  });
  await click('[data-a=start]');
  await wait('[data-a=leave]');
  await p.evaluate(()=>WWApp.state().run?.opGo?.());
  await click('[data-a=leave]');
  await wait('[data-a=resumeWatch]');
  assert.deepEqual(await saved(wwLive),original);
  await p.reload(); await click('[data-a=resume]');
  await wait('#wwconfirm');
  assert.match(await p.innerText('#wwconfirm'),/12 號/);
  await p.evaluate(()=>WWApp.pace(.05));
  // Include the tablet-to-small-phone transition. A fixed sleep or waiting
  // for a screenshot here can hide an entire frame with unreachable seats.
  for(const [width,height] of [[320,568],[568,320],[844,390],[820,1180],[1180,820],[320,568],[390,844]]) {
    await p.setViewportSize({width,height});
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
    assert.ok(await fits('[data-a=roster],#wwconfirm'),'wolf controls '+width);
    assert.ok(await p.locator('.ww-seat').evaluateAll(seats=>seats.length===12&&seats.every(seat=>{
      const {left,top,width,height}=seat.querySelector('.ring').getBoundingClientRect();
      return seat.contains(document.elementFromPoint(left+width/2,top+height/2));
    })),'all seats reachable '+width);
    await shot('wolf-'+width);
  }
  await click('#wwconfirm');
  await p.waitForFunction(()=>WWApp.state().run.game.state.events.some(e=>e.type==='seer_result'));
  assert.equal(await p.evaluate(()=>WWApp.state().run.game.state.events.find(e=>e.type==='seer_result').target),id);
  console.log('✓ 狼人殺十二人局選人、改選、確認、觀戰與對局分開存檔');
  // Start a contested election so the human always has a speaking turn.
  const live=await saved(wwLive);
  await go('Play');
  const game=WW.restore(live.cfg.engineCfg,live.log);
  const election=game.exportLog();
  assert.equal(game.pending.type,'sheriff_run');
  const human=game.state.players.find(z=>z.human).id;
  game.submit(Object.fromEntries(game.pending.actors.map(a=>[a,true])));
  for(let i=0;i<12&&game.pending.actors[0]!==human;i++){
    const a=game.pending.actors[0];game.submit({[a]:{text:'想聽更多線索。'}});
  }
  assert.equal(game.pending.type,'speech');assert.equal(game.pending.actors[0],human);
  live.log=game.exportLog();live.ui.turn=null;
  await p.evaluate(([key,val])=>localStorage.setItem(key,JSON.stringify(val)),[wwLive,live]);
  await go('Werewolf');await click('[data-a=resume]');await wait('#wwta');
  const text='我是預言家，先聽大家說。';
  await p.fill('#wwta',text);
  await p.waitForFunction(()=>WWApp.state().run.speechLeft<60);
  await visibility(false);
  const left=await p.evaluate(()=>WWApp.state().run.speechLeft);
  await p.waitForTimeout(1250);
  assert.equal(await p.evaluate(()=>WWApp.state().run.speechLeft),left);
  await visibility(true);
  await p.reload();await click('[data-a=resume]');await wait('#wwta');
  assert.equal(await p.inputValue('#wwta'),text);
  assert.ok(await p.evaluate(()=>WWApp.state().run.speechLeft)<=left);
  await p.dispatchEvent('#wwta','keydown',{key:'Enter',ctrlKey:true,isComposing:true});
  assert.equal(await p.inputValue('#wwta'),text);
  await p.press('#wwta','Control+Enter');
  await p.waitForFunction(text=>WWApp.state().run.game.state.events.some(e=>e.type==='speech'&&e.text===text),text);
  await click('[data-a=bench]');await click('[data-a=btab][data-v=tx]');
  await p.fill('#wwq','1 號');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'wwq');
  assert.deepEqual(await p.locator('#wwtranscript .ww-tx p').allTextContents(),[text]);
  await p.fill('#wwq','先聽');
  assert.equal(await p.innerText('#wwtranscript mark'),'先聽');
  console.log('✓ 狼人殺警上發言、草稿與秒數恢復、中文輸入、快速送出與逐字稿搜尋');
  // 2、11 號各拿五票，進入警長 PK，玩家是可投票者。
  const pk=WW.restore(live.cfg.engineCfg,election);
  const two=pk.state.players[1].id,eleven=pk.state.players[10].id;
  const submitAll=fn=>pk.submit(Object.fromEntries(pk.pending.actors.map((a,i)=>[a,fn(a,i)])));
  submitAll(a=>a===two||a===eleven);
  for(let i=0;i<2;i++)submitAll(()=>({text:'請聽我的驗人資訊。'}));
  assert.equal(pk.pending.type,'sheriff_withdraw');
  submitAll(()=>false);
  submitAll((_,i)=>i<5?two:eleven);
  for(let i=0;i<2;i++)submitAll(()=>({text:'請再考慮一下。'}));
  assert.equal(pk.pending.pk,true);
  live.log=pk.exportLog();
  await go('Play');
  await p.evaluate(([key,val])=>localStorage.setItem(key,JSON.stringify(val)),[wwLive,live]);
  await go('Werewolf');await click('[data-a=resume]');await wait('#wwconfirm');
  await click('#seat-'+human);
  assert.match(await p.innerText('.ww-voterow'),/投給 2 號/);
  await p.keyboard.press('Escape');
  await click('[data-a=roster]');
  assert.equal(await targets.count(),2);
  assert.match(await targets.first().innerText(),/沒有投票權/);
  await targets.last().click();
  assert.match(await p.innerText('#wwconfirm'),/11 號/);
  await click('#wwconfirm');
  await p.waitForFunction(()=>WWApp.state().run.game.state.events.some(e=>e.type==='sheriff_vote'&&e.pk));
  assert.equal(await p.evaluate(()=>{const r=WWApp.state().run;return r.game.state.events.find(e=>e.type==='sheriff_vote'&&e.pk).votes[r.humanId]}),eleven);
  console.log('✓ 狼人殺警長平票、公開票型、PK 名單與確認投票');
  await go('Werewolf');
  await p.evaluate(()=>{
    WWApp.pace(.05);WWApp.testRole('wolf');WWApp.go('create');
    Object.assign(WWApp.state().create,{boardId:'b12',mode:'play',seat:1,anim:'skip'});
  });
  await click('[data-a=start]');
  await p.waitForFunction(()=>WWApp.state().run?.opGo||WWApp.state().run?.input);
  await p.evaluate(()=>WWApp.state().run?.opGo?.());
  await wait('#wwwin');
  await p.fill('#wwwin','先等等大家。');
  await p.dispatchEvent('#wwwin','keydown',{key:'Enter',isComposing:true});
  assert.equal(await p.inputValue('#wwwin'),'先等等大家。');
  await p.press('#wwwin','Enter');
  assert.match(await p.innerText('#wwwmsgs'),/先等等大家/);
  await p.fill('#wwwin','私密草稿');
  await click('[data-a=roster]');await targets.first().click();
  const msgs=()=>p.evaluate(()=>WWApp.state().run.game.state.events.filter(e=>e.type==='wolf_chat').map(e=>e.text));
  const privateChat=await msgs();
  await visibility(false);
  await p.reload();await click('[data-a=resume]');await wait('#wwwin');
  assert.equal(await p.inputValue('#wwwin'),'私密草稿');
  assert.deepEqual(await msgs(),privateChat);
  assert.ok(await p.isEnabled('#wwconfirm'));
  await click('[data-a=bench]');await click('[data-a=btab][data-v=tx]');
  assert.doesNotMatch(await p.innerText('#wwtranscript'),/先等等大家|私密草稿/);
  console.log('✓ 狼人頻道續玩保留草稿與選擇，不重複 AI 訊息或混入公開逐字稿');
}
try {
  await werewolf();
  await eternal();
  assert.deepEqual(errors,[]);
} catch (e) {
  console.error((await p.locator('body').innerText()).slice(-280));
  await shot('deduction-failed');throw e;
} finally { await browser.close();srv.close(); }
