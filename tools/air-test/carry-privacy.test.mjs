import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const code=await readFile(new URL('../../yw-listen-log.js',import.meta.url),'utf8');
function log(){
  const data=new Map(),requests=[],music={};
  let tick;
  const window={
    WarmthOS:{music},addEventListener(){},
    fetch:async(path,{body})=>{requests.push({path,body:JSON.parse(body)});return {ok:true};}
  };
  runInNewContext(code,{
    window,localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},
    setInterval(fn){tick=fn;},setTimeout(){}
  });
  const play=(name,radio)=>{
    music.state={radio,playing:true,song:{name,artist:'Artist'}};
    tick();tick();tick();
  };
  return {data,requests,play};
}

test('changing chapters does not tell a conversation about a private listening session',()=>{
  const {requests,play}=log();
  play('A');
  play('潮池倒影','tide1');
  play('第三章','tide1');
  play('多寫一行','tide2');
  play('書籤就是車票','tide3');
  play('B');
  assert.deepEqual(requests,[]);
  play('C');
  assert.deepEqual(requests,[{path:'/api/listen/swap',body:{song:{title:'C',artist:'Artist'},from:'B'}}]);
});

test('FM does not enter a previous shared music log, other songs still do',()=>{
  const {requests,play,data}=log();
  data.set('warmth.listen',JSON.stringify({who:'p',at:Date.now()}));
  data.set('warmth.listen.cids',JSON.stringify({p:'q'}));
  play('風箏越過山','fair');
  assert.equal(data.has('warmth.listen.sess'),false);
  play('A');
  play('B','fair');
  play('遲到的風','tide2');
  const shared=JSON.parse(data.get('warmth.listen.sess'));
  assert.deepEqual(shared.songs,['A']);
  assert.equal(requests.length,1);
  assert.equal(requests[0].body.song.title,'A');
});
