// Optional GGUF execution still travels through the app's real model router.
// All fixtures are fictional and network traffic stays on the test machine.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {withMeetings} from './angel-dialogue-fixture.mjs';
import {withInference} from '../knowledge-test/inference.mjs';
const dir=process.env.OUTING_SHOTS;
const width=Number(process.env.OUTING_WIDTH)||390;
const height=Number(process.env.OUTING_HEIGHT)||844;
const run=lab=>withMeetings(async page=>{
  const steps=await page.evaluate(async()=>{
    const {preview,enabled,allow,use,count,calls,list}=meet;
    const off=await preview();
    await enabled(true);
    const pending=await preview();
    await allow();
    const unavailable=await preview(), previous=await preview('reader',1);
    await allow(false);
    use();
    return {off,pending,unavailable,previous,list:await list(),n:calls.length,db:count()};
  });
  for(const [key,why] of Object.entries({off:'off',pending:'allow',unavailable:'model',previous:'latest'}))
    assert.equal(steps[key].reason,why,key);
  assert.equal(steps.n+steps.db,0);
  assert.doesNotMatch(JSON.stringify(steps.list),/PRIVATE_|reader|artist|ov_|pl_|conversation|chat_/);
  if(lab){await lab.intercept(page);await lab.connect(page);}
  if(dir)await mkdir(dir,{recursive:true});
  await page.evaluate(()=>{sessionStorage.setItem('warmth.life.char','reader');WarmthOS.nav('LifeFile.html');});
  const frame=page.frameLocator('iframe[src*="LifeFile.html"]').last();
  const out=name=>frame.locator('[data-a="out-'+name+'"]');
  const pane=frame.locator('.lf-out');
  const shot=async name=>{
    await frame.locator('#lf-sheet.on').waitFor();
    const dims=await frame.locator('#lf-sheet-b').evaluate(async el=>{
      await Promise.all(el.parentElement.getAnimations().map(a=>a.finished.catch(()=>{})));
      await document.fonts.ready;
      return {width:el.scrollWidth-el.clientWidth,small:[...el.querySelectorAll('button,summary')].filter(b=>b.offsetHeight && (b.offsetWidth<44||b.offsetHeight<44)).map(b=>b.textContent)};
    });
    assert(dims.width<=1,JSON.stringify(dims));assert.deepEqual(dims.small,[]);
    if(dir)await page.screenshot({path:join(dir,name+'.png'),animations:'disabled',scale:'css'});
  };
  const click=async (name,i=0)=>out(name).nth(i).click();
  const noModel=async()=>assert.equal(lab?lab.requests.length:await page.evaluate(()=>meet.calls.length),0);
  await click('open');
  await out('topic').nth(1).waitFor();
  await shot('choose');
  await click('topic',1);
  await pane.getByText(/最近一次相遇/).waitFor();
  assert.equal(await out('generate').count(),0);
  await shot('older');
  await click('back');
  await click('topic');
  await click('permission');
  await out('toggle').waitFor();
  assert.match(await pane.innerText(),/確認允許來往/);
  await shot('allow');
  await click('back');
  assert.equal(await page.evaluate(async()=> (await meet.phone('links')).links[0].enabled),false);
  await click('topic');
  await click('permission');
  await click('toggle');
  await out('topic').first().waitFor();
  assert.equal(await page.evaluate(async()=> (await meet.phone('links','artist')).links[0].enabled),true);
  await noModel();
  await click('topic');
  await out('generate').waitFor();
  const note=await pane.innerText();
  for(const value of ['晴子','小禾','湖邊的散文課','期間第 2 次','閱讀與寫作','AI 額度','人設'])assert(note.includes(value),note);
  await shot('preview');
  await click('back');
  await click('topic');
  await out('generate').waitFor();
  await noModel();
  await click('generate');
  await out('read').or(out('retry')).waitFor({timeout:lab?180000:18000});
  if(lab)console.log('Local inference, fictional profiles',lab.answers[0]);
  assert.equal(await out('read').count(),1,await pane.innerText());
  await shot('saved');
  await click('read');
  await pane.locator('li.lf-out-self').first().waitFor();
  const texts=await pane.locator('ol li p').allTextContents();
  assert(texts.length>=4);
  assert.equal(await pane.locator('li.lf-out-self').count(),texts.length/2);
  assert.equal(await pane.locator('li.lf-out-other').count(),texts.length/2);
  await shot('read');
  await click('back');
  await click('topic');
  await out('read').waitFor();
  assert.equal(await out('generate').count(),0);
  await click('permission');
  await out('toggle').waitFor();
  assert.match(await pane.innerText(),/確認停止來往/);
  await shot('stop');
  await click('back');
  await click('topic');
  await out('read').waitFor();
  const result=await page.evaluate(async()=>{
    const {list,send,preview,count,phone,calls}=meet;
    return {viewer:await list('artist'),old:await preview('artist'),
      other:await send('transcript',(await list('artist')).token,0,'artist'),db:count(),
      both:await Promise.all(['reader','artist'].map(async id=>(await phone('chatlog',id)).chats)),calls:calls.map(q=>q.messages)};
  });
  const prompts=lab?lab.requests.map(q=>q.messages):result.calls;
  assert.equal(prompts.length,1);
  for(const s of ['閱讀與寫作','期間第幾次','修復書籍','插畫家','相遇'])assert(JSON.stringify(prompts).includes(s),s);
  assert.doesNotMatch(JSON.stringify(prompts),/PRIVATE_|湖邊的散文課|交換一本詩集|湖畔讀書會|reader|artist|ov_|pl_|out_|chat_/);
  assert.equal(result.db,1);
  assert.equal(result.old.state,'saved');
  assert.equal(result.other.state,'read');
  assert.deepEqual(result.other.lines,texts.map((text,i)=>({self:i%2===1,text})));
  const [[a],[b]]=result.both;
  assert(a?.id && a.id===b?.id);
  assert.deepEqual(a.lines.map(x=>x.text),texts);
  assert.deepEqual(b.lines.map(x=>x.self),texts.map((_,i)=>i%2===1));
  assert.doesNotMatch(JSON.stringify([result.viewer,result.both,result.other]),/PRIVATE_|reader|artist|ov_|pl_|chat_|scene|共同相遇/);
  if(lab)for(const t of texts)assert(lab.answers[0].includes(t));
  await click('read');
  await frame.locator('li.lf-out-self').first().waitFor();
  const hidden=await page.evaluate(async()=>{
    const {set,phone,count,preview}=meet;
    await set('artist',false);
    return {n:count(),left:(await phone('chatlog')).chats.length,right:(await phone('chatlog','artist')).chats.length,
      expired:(await preview()).status};
  });
  assert.deepEqual(hidden,{n:1,left:0,right:0,expired:409});
  await frame.locator('.lf-out-lines').waitFor({state:'detached'});
  await out('source').first().waitFor();
  assert.equal(await out('topic').count(),0);
  assert(!(await pane.innerText()).includes(texts[0]));
  await shot('withdraw');
  console.log('PASS',width,'one explicit model request, mirrored lines, no duplicate, withdrawal clears both phones and the live drawer.');
},{width,height},{mobileTouch:width<=430,timezoneId:process.env.OUTING_ZONE});
if(process.env.KNOWLEDGE_MODEL_FILE)await withInference(run,{maxTokens:700});
else await run();
