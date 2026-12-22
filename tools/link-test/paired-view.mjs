// The rendered question must link to its own *message*, even when an
// identical character answered first and an earlier button uses the same id.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

export async function verifyPair(frame, question, answer, method='tap') {
  const message=id=>frame.locator('.lk-msg[data-id="'+id+'"]');
  const jump=async(from,to,selector,label)=>{
    const link=message(from).locator('button'+selector+'[data-id="'+to+'"]');
    await link.waitFor({timeout:11000});
    assert((await link.innerText()).includes(label));
    if(method==='key')await link.press('Enter');
    else await link.tap();
    await frame.locator('.lk-msg.hi[data-id="'+to+'"]:focus').waitFor({timeout:7500});
  };
  await jump(question.id,answer.id,'.lk-directed','看回覆');
  await jump(answer.id,question.id,'.lk-quote','回覆這次點名');
  console.log('✓',method,'question → exact reply → question');
}

export async function pairPhoto(page,frame,label) {
  const dir=process.env.PRACTICE_SHOTS;
  const root=frame.locator('#lkroot');
  await root.evaluate(async el=>{
    if(el.ownerDocument.fonts)await el.ownerDocument.fonts.ready;
  });
  const box=await root.boundingBox();
  assert(box&&box.x>=-1&&box.x+box.width<=page.viewportSize().width+1);
  assert.equal(await root.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
  if(!dir)return;
  await mkdir(dir,{recursive:true});
  const file='pair-'+label+'-'+(process.env.TABLE_WEBKIT?'w':'c')+page.viewportSize().width+'.png';
  await page.screenshot({animations:'disabled',scale:'css',path:join(dir,file)});
}
