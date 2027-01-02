import test from 'node:test';
import assert from 'node:assert/strict';
import '../yw-stage.js';
import {emptyStory,append,path,tips,sentences,fork,loadStory} from '../os/stage/turns.mjs';
const state={set:'library',feeling:'happy',title:'書屋',role:'小滿',time:'傍晚',player:'來客',part:'',notes:''};
const turn={who:'小滿',kind:'actor',state,choices:[],text:'「哪本書？」'};
test('A sentence cut keeps the original, drops the future, restores the pre-turn scene',()=>{
  const log=emptyStory();
  append(log,turn);
  const text='「看看這本。」\n背面寫著海星。';
  append(log,{...turn,before:state,state:{...state,set:'coast',feeling:'sad'},choices:['海星'],text});
  append(log,{...turn,kind:'player',text:'海星？'});
  fork(log,1,sentences(text)[0].length);
  assert.deepEqual(tips(log),[2,3]);
  const snapshot=loadStory(JSON.stringify(log));
  assert.equal(path(snapshot).length,2);
  assert.equal(JSON.stringify(path(snapshot)).includes('海星'),false);
  assert.deepEqual(path(snapshot).at(-1).state,state);
  assert.equal(path(snapshot,2).at(-1).text,'海星？');
});
test('Revisions branch rather than duplicate player turns',()=>{
  const log=emptyStory();
  append(log,{...turn,kind:'player'});append(log,turn);append(log,{...turn,text:'新版'},0);
  assert.deepEqual(path(log).map(n=>n.i),[0,2]);
  assert.deepEqual(tips(log),[1,2]);
  log.nodes[0].parent=0;
  assert.throws(()=>loadStory(JSON.stringify(log)));
});
test('Unicode dialogue retains punctuation and newlines',()=>{
  for(const text of ['他說：「嗯？！」\n\n要來嗎？','🕊️。\n…','Here? Yes!','Hi\nNo'])assert.equal(sentences(text).join(''),text);
});
test('periods, decimals and ellipses keep valid cut offsets',()=>{
  const text='\nWait... 3.14 is correct. 「好。」\n\n收到！';
  const parts=sentences(text);
  assert.deepEqual(parts,['\nWait... ','3.14 is correct. ','「好。」\n\n','收到！']);
  assert.equal(parts.join(''),text);
});
