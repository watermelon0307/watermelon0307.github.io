import {withAngel} from '../check/angel-fixture.mjs';
import {screen} from './screen.mjs';
import {withInference} from './inference.mjs';
import assert from 'node:assert/strict';

await withInference(({requests,answers,intercept,connect,block})=>withAngel(async page=>{
  const {q,tap,btn,act,idle,shot,nav,create,write,search,cancel,call,report}=screen(page);
  try{
    await connect(page);await nav();
    const id=await create('PRIVATE 冬日營隊');
    await write('BLUE_TITLE','我們週五在湖邊的木屋開會，集合時間是 10:15。');
    await write('RED_TITLE','KEEP_PRIVATE 週五開會不要公開這行。');
    const book=await call({op:'view',id}),selected=book.doc.cards[0].id;
    await search('週五開會，集合時間是幾點？');
    assert.equal(await q('.hit').count(),2);
    assert.equal(await btn('review').isDisabled(),true);
    await tap(q('[name=select][data-id="'+selected+'"]'));
    await act('review');
    const info=await q('#sheet').innerText();
    assert.match(info,/10:15/);
    assert.match(info,/Local Lab/);
    assert.doesNotMatch(info,/RED_TITLE|KEEP_PRIVATE/);
    await shot('review');await cancel();
    await act('review');
    assert.equal(requests.length,0);
    await tap(btn('ask'));
    await q('#sheet .preview pre').waitFor({timeout:50000});
    await idle();
    assert.equal(requests.length,1);assert.equal(answers.length,1);
    assert.doesNotMatch(JSON.stringify(requests),/PRIVATE|BLUE_TITLE|RED_TITLE|u_angel|local-only/);
    assert.equal(await q('#sheet .preview pre').innerText(),answers[0].trim());
    assert.match(answers[0],/10[:：]15|十[點点]十五/);
    await shot('answer');await cancel();
    await act('review');
    let release,start;
    const ready=new Promise(r=>{start=r;});
    const slow=new Promise(r=>{release=r;});
    block(()=>{start();return slow;});
    try{
      await tap(btn('ask'));
      await ready;
      await tap(btn('stop',null,'#pending'));
      await idle();
    }finally{release();}
    assert.equal(await q('#sheet').isVisible(),false);
    assert.equal(await q('#message.error').isVisible(),true);
    assert.equal(requests.length,2);
    assert.equal(answers.length,1);
    assert.deepEqual((await call({op:'view',id})).doc,book.doc);
    await page.waitForTimeout(320);
    assert.equal(requests.length,2);
    console.log('Reviewed and cancelled without sending, generated an answer from a local model, cancelled a separate pending request. Source document unchanged.');
  }catch(e){await report(e);}
},{width:390,height:844},intercept));
