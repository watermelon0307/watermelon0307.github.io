// Local-only strict recall. No calls to an embedding service.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const V=createRequire(import.meta.url)('../../os/vecmem.js');

// Direct concepts vs parent concepts, whole tokens, long-term weighting,
// full-width text, hidden markup and overlapping/negated phrases.
for(const [a,b,match] of [
  ['貓咪','隔壁的喵星人',true],['貓咪','寵物',false],
  ['高興','不開心',false],['今天傷心','不開心',true],
  ['今天','今天',false],['今天今天今天','今天',false],
  ['今天今天今天今天','今天',true],['是我','是我',false],
  ['花園','動物園與花園',true],['森林','森 林',false],
  ['ＬＩＢＲＡＲＹ','the library 123',true],['library','librariesx library4',false],
  ['abcde','bcdef',false],['A','a',false],['33','３３',true],
  ['紙船','紙[[船]]',false],['taiwan','[[TAIWAN]]',false],
  ['⛱️','⛱️',false],['','',false]
]) assert.equal(V.shares(a,b),match,JSON.stringify([a,b]));

const basis=index=>Float32Array.from({length:V.D},(_,i)=>i===index?1:0);
function row(id,text,value,index=1,extra={}) {
  const lv=basis(index);
  lv[0]=value;
  lv[index]=Math.sqrt(1-lv[0]**2);
  return {id,text,type:'msg',conv:'a',at:11,lv,...extra};
}
const opt={qtext:'黃花樹下的貓咪和 Hello',lq:basis(0),strict:true,limit:4};
const bad=row('bad','造紙方法',.23,2,{type:'mem',imp:100});
const good=row('good','寫給喵星人的信',.22,3);
const tied=row('tie','HELLO',.22,4);
const strong=row('strong','小書桌',.26,5);
const duplicate=row('dup','小書桌。',.25,2);
const hidden=row('hidden','黃花',.27,2,{conv:'elsewhere'});
// A high boosted score does not determine the cutoff until the record
// qualifies. Filtering still precedes duplicate suppression.
let result=V.rankRecs([bad,good,tied,strong,duplicate,hidden],{...opt,conversation:'a'});
assert.deepEqual(result.map(x=>x.r.id),['strong','good','tie']);
assert.deepEqual(Object.keys(result[0]),['r','score','rel','via']);
assert.equal(V.rankRecs([bad],opt).length,0);
assert.equal(V.rankRecs([bad],{...opt,strict:false}).length,1);
assert.equal(V.rankRecs([row('a','中文筆記',.23999)],opt).length,0);
assert.equal(V.rankRecs([row('a','中文筆記',.24001)],opt).length,1);
assert.equal(V.rankRecs([row('a','黃花',.16001)],opt).length,1);
assert.equal(V.rankRecs([row('a','黃花',.15999)],opt).length,0);
assert.deepEqual(V.rankRecs([row('api','雲端筆記',0,6,{av:[.81],as:'test'})],
  {...opt,aq:[1],sig:'test'}).map(x=>x.via),['api']);
let inspected=0;
const long=[strong,...Array.from({length:4000},(_,i)=>{
  const record=row('noise'+i,'',.21);
  Object.defineProperty(record,'text',{get(){inspected++;return '無關內容';}});
  return record;
})];
assert.equal(V.rankRecs(long,{...opt,limit:1})[0].r.id,'strong');
assert.equal(inspected,0);
console.log('✓ Strict overlap, negation, exact thresholds, ranking, privacy filters and bounded candidate inspection');
