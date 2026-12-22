import './group-start.test.mjs';
import {groupFacts} from '../../os/group-turns.mjs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {lines,roster,strategy,runSpeakers,repeated} from '../../os/group-turns.mjs';

const cast=roster([
  {id:'first',name:'雪'},{id:'second',name:'雪子'},{id:'third',name:'Mina'},
  {id:'fourth',name:'小青'},{id:'fifth',name:'小青'}
],{first:'阿雪',second:'曉雪'},'晴');
const allowed=new Set(['first','second','third','fourth','fifth']);
assert.deepEqual(cast.mentions('@曉雪 @阿雪 @Mina @曉雪',true),['second','first','third']);
assert.deepEqual(cast.mentions('@雪子',true),['second']);
assert.deepEqual(cast.mentions('＠Ｍｉｎａ 和雪子',false),['third','second']);
assert.equal(cast.label('fourth'),'小青·1');
assert.equal(cast.label('fifth'),'小青·2');
assert.equal(cast.parse('【小青】你好',allowed),null);
assert.deepEqual(cast.parse('【小青·2】你好',allowed),{id:'fifth',text:'你好'});
assert.equal(cast.parse('【雪子】偷跑',new Set(['first'])),null);
assert.equal(cast.parse('【雪】【晴】不可以替人發言',allowed),null);
assert.deepEqual(cast.parse('Mina：晚安  ',allowed),{id:'third',text:'晚安'});
const official={ywSrc:{official:true}},own={ywSrc:{official:false}};
const cfg={speakerOrder:'parallel',parallelism:3};
for(const [settings,provider,directed] of [[cfg,official,false],[cfg,{},false],[{},own,false],[cfg,own,true]])
  assert.deepEqual(strategy(settings,provider,directed),{mode:'shared',limit:1});
assert.deepEqual(strategy(cfg,own,false),{mode:'parallel',limit:3});
assert.deepEqual(strategy({...cfg,parallelism:100},own,false),{mode:'parallel',limit:2});
assert.deepEqual(strategy({...cfg,speakerOrder:'chain'},own,false),{mode:'chain',limit:1});
const chunks=[],stream=lines((...args)=>chunks.push(args));
stream.push('【雪');stream.push('】早安\nMina：午');stream.push('安');
stream.end(true);stream.end();stream.push('不可覆寫');
assert.deepEqual(chunks,[['【雪】早安',false],['Mina：午安',true]]);
const seen=repeated();
assert.ok(!seen('a','早安')&&!seen('b','早安')&&seen('a','早安'));
assert.ok(!seen('a','今天街上又開了一家新的甜品店！')&&seen('b','今天街上又開了一家新的甜品店'));
const signal=new AbortController(),work=[0,1,2,3,4];
let active=0,peak=0;
const errors=await runSpeakers(work,2,signal.signal,async n=>{
  active++;peak=Math.max(peak,active);await Promise.resolve();active--;
  if(n===1)throw new Error('one job failed');
});
assert.equal(peak,2);assert.deepEqual(errors.map(x=>x.index),[1]);
const result=[];
await runSpeakers(work,1,signal.signal,n=>{result.push(n);if(n===1)throw new Error('stop');},true);
assert.deepEqual(result,[0,1]);
result.length=0;
await runSpeakers(work,2,signal.signal,async n=>{result.push(n);await Promise.resolve();signal.abort();});
assert.deepEqual(result,[0,1]);
console.log('✓ 群聊名牌、成員權限、單次計費路由、分片、並行上限、依賴中止與取消');

assert.deepEqual(cast.mentions('@Minato @Mina1 @Mina來',true),['third']);
assert.deepEqual(cast.mentions('@Minato @Mina1',true),[]);
assert.equal(cast.parse('【雪】晴：替你回答',allowed),null);
assert.equal(cast.parse('【雪】Mina:另一個人',allowed),null);
assert.equal(cast.parse('【雪】時間：上午九點',allowed).id,'first');
const {rank}=createRequire(import.meta.url)('../../yw-mind.js');
const old={text:'天文館的藍色書籤',src:'message'};
const rows=[old,...Array.from({length:30},(_,i)=>({text:'值日生第'+i+'號'})),{...old,src:'ai'}];
const relevant=groupFacts(rows,'藍色書籤放哪了',rank);
assert.equal(relevant.length,14);
assert.equal(relevant[0],old);
assert.equal(relevant.at(-1).text,'值日生第29號');
console.log('✓ 群組記憶召回、來源、去重和發言名牌檢查');
