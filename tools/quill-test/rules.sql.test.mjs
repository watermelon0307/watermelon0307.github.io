import assert from 'node:assert/strict';
import {desk,note,script} from './db.mjs';
import {offer,move,read} from '../play-test/db.mjs';

let old;
await desk(async ({a,b,c,install,scalar})=>{
  await install();
  const current=await read(a,old.game);
  assert(current.ms>=old.ms);assert.deepEqual(current,{...old,ms:current.ms});
  await move(b,old.game,1,'accept');
  assert.equal((await read(a,old.game)).phase,'active');
  await assert.rejects(read(c,old.game),/LINK_PLAY_ACCESS/);
  const validate=(kind,doc,title='投稿')=>scalar('warmth_studio_private.validate($1,$2,$3)',kind,title,doc);
  await validate('stage',script());await validate('text',note());
  for(const doc of [null,{...note(),secret:1},{...note(),lines:['']},{...note(),lines:['',' ']},
    {...note(),lines:['a'.repeat(801)]},{...note(),lines:['a'.repeat(800),...Array(9).fill('b'.repeat(800))]},
    {...note(),lines:Array(121).fill('字')},{...note(),lines:[true]},{...note(),lines:['https://example.invalid/']},
    {...note(),lines:['999999']},{...note(),lines:['甲\n乙']}]){
    await assert.rejects(validate('text',doc),/LINK_/);
  }
  const hidden=script();hidden.roles[0].part='PRIVATE';
  await assert.rejects(validate('stage',hidden),/LINK_FESTIVAL_SCRIPT/);
  const path=(kind,key)=>scalar('warmth_studio_private.path($1,$2)',kind,key);
  for(const key of ['name.-1','role.1.01','lines','scenes.0.lines.1.text','line.0.0.1','name.1.part','step.0','to.0.100','text.0','title','name.1\n'])
    await assert.rejects(path('stage',key),/LINK_STUDIO_FIELD/,key);
  assert.deepEqual(await path('stage','caption.0.1'),['scenes','0','choices','1','caption']);
  assert.deepEqual(await path('text','text.119'),['lines','119']);
  console.log('PLAY remained accessible after migration. Both document validators and strict typed field paths checked.');
},async({a,b})=>{
  const game=await offer(a,b);
  old=await read(a,game.game);
});
