// Built-in directions in the local file must survive a real worker
// update. No remote show, login, upload or permission is needed.
import assert from 'node:assert/strict';
export const visuals=()=>[{
  id:'s1',frame:'right',light:'dusk',tone:'paper',air:'snow',sound:'surf',
  figures:[{role:'r1',figure:'post'}],art:{id:'PRIVATE_PHOTO',hash:'e'.repeat(64),mt:14}
}];
export async function rehearse(f){
  const sheet=f.locator('dialog[open]');
  assert.equal(await sheet.locator('[data-act=proof]').count(),0);
  await sheet.locator('[data-act=directions]').click();
  const proof=sheet.locator('[data-act=proof][data-id="0"]');
  await proof.evaluate(el=>{const d=el.closest('details');if(d)d.open=true;});
  await proof.click();
  await sheet.locator('[data-act=proofLine][data-id="1"]').click();
  await sheet.locator('.skin-paper .shot-right.light-dusk.air-snow .actor-art').waitFor();
  assert.doesNotMatch(await sheet.textContent(),/PRIVATE_/);
  await sheet.locator('[data-act=ambience][aria-pressed=false]').click();
  await sheet.locator('[data-act=ambience][aria-pressed=true]').waitFor();
  await sheet.locator('[data-act=directions]').click();
  await sheet.locator('[data-act=directions][aria-pressed=false]').waitFor();
  assert.equal(await sheet.locator('.cue-sample').count(),0);
}
