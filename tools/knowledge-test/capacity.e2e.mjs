import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {screen,wk} from './screen.mjs';

await withAngel(async page=>{
  const {q,btn,tap,call,idle,act,put,send,shot,nav,search,report}=screen(page);
  try{
    const book=await page.evaluate(async()=>{
      const cards=Array.from({length:60},(_,i)=>({
        id:crypto.randomUUID(),slot:19+i,color:i%6,phase:i%3,tags:['同一專案','第'+(i%7+1)+'天'],
        title:'沿著水岸 '+(i+1),text:'On the morning train. '.repeat(72)+'車票 '+i,kind:'card'
      }));
      const links=Array.from({length:120},(_,i)=>({
        from:cards[i%60].id,to:cards[(i+(i<60?1:11))%60].id,label:'場景 '+i
      }));
      return api('core/knowledge',{op:'save',id:crypto.randomUUID(),rev:0,title:'旅行記事',doc:{v:1,cards,links}});
    });
    assert.ok(book.size>100000&&book.size<=131072);
    await nav();await act('open',book.id);
    assert.equal(await q('.node').count(),60);
    assert.equal(await q('.wires .edge').count(),120);
    await shot('full');
    await search('車票');
    const options=q('input[name=select]');
    assert.equal(await options.count(),60);
    for(let i=0;i<4;i++)await tap(options.nth(i));
    assert.equal(await options.nth(4).isDisabled(),true);
    assert.equal(await q('#nselect').innerText(),'4');
    await tap(options.nth(3));
    assert.equal(await options.nth(59).isDisabled(),false);
    await tap(options.nth(59));
    assert.equal(await options.nth(3).isDisabled(),true);
    assert.equal(await page.evaluate(()=>sim.calls),0);
    await act('write');await put('name','第六十一張');await send('card');
    await q('#warning.error:not([hidden])').waitFor();
    const restored=await call({op:'view',id:book.id});
    assert.deepEqual(restored,book);
    page.once('dialog',d=>d.accept());
    await tap(btn('cancel',null,'#sheet'));await idle();
    await act('tab','graph');
    await btn('read',book.doc.cards[0].id).press('Shift+ArrowRight');await idle();
    const moved=await call({op:'view',id:book.id});
    assert.equal(moved.rev,2);
    assert.deepEqual(moved.doc.cards.slice(0,2).map(c=>c.slot),[20,19]);
    assert.deepEqual(moved.doc.links,book.doc.links);
    console.log('At capacity',wk?'WebKit':'Chromium',book.size,'bytes. Bounded selection, rejected overflow and retained all 120 links through a position swap.');
  }catch(e){await report(e);}
},{width:390,height:844});
