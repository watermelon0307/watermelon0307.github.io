// Offline turn control and voice profiles. No audio, credentials or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const storage=new Map(), doc=new EventTarget();
const c={
  navigator:{hardwareConcurrency:8},document:doc,localStorage:{
    getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
  }
};
c.window=c;
runInNewContext(readFileSync(new URL('../../os/call-rhythm.js',import.meta.url),'utf8'),c);
const r=c.WarmthRhythm;
for (const [intent,examples] of Object.entries({
  stop:['嗯……我想一下','等一下！','先停一下','等等','我還沒說完','我还没说完','Wait!','let me finish','ちょっと待って'],
  resume:['繼續說','好了，你說','继续说','続けて','go on','continue'],
  thinking:['嗯……','我想想','えっと','let me think'],
  open:['然後呢……','我今天本來想說……','我有一個','それで…','I was going to'],
  question:['你覺得呢？','今天忙嗎','How do you feel?','どう思う？'],
  noise:['咳嗽','[cough]','[noise]','...',''],
  complete:['我明天要去看展覽','等下再一起去。','I never said stop.','I like to wait.','今日もありがとう']
})) for(const text of examples) assert.equal(r.classify(text),intent,text);
assert.equal(r.timing('thinking'),null);
assert.equal(r.timing('question',{quiet:500}),0);
assert.ok(r.timing('question')<r.timing('complete'));
assert.ok(r.timing('complete',{mode:'flash'})<r.timing('complete',{mode:'studio'}));
assert.equal(r.mode(),'natural');
assert.equal(r.setMode('nonsense'),false);
assert.equal(r.setMode('auto'),true);
assert.equal(r.resolve(r.mode(),'講故事'), 'studio');
assert.equal(r.resolve('auto','講故事',{rtt:560}), 'flash');
assert.equal(r.resolve('auto','早安'), 'natural');
assert.equal(r.save('A',{words:'餘溫=魚溫\nOC\nAI=人工智慧\nAI=ai\n[wait]\n<script>',pitch:240,emotion:-9,speed:10}),true);
const p=r.dna('A');
assert.equal(p.speed,1.35);assert.equal(p.pitch,100);assert.equal(p.emotion,0);
assert.equal(r.dictionary(p).length,3);
assert.equal(r.pronounce('餘溫 AI OPENAI [AI] OC',p),'魚溫 人工智慧 OPENAI [AI] OC');
assert.equal(r.dna('B').words,'');
assert.equal(r.dna('B').packTerms,false);
assert.equal(r.validate({packTerms:"true"}).packTerms,false);
assert.ok(r.save("C",{words:"星野",packTerms:true}));
assert.equal(r.profile("C").p.packTerms,true);
assert.equal(r.profile("A").p.packTerms,false);
assert.equal(r.rules(p,'natural').includes('人工智慧'),false);
assert.ok(r.rules(p,'flash').includes('真人'));
assert.equal(r.save('A',null),true);
assert.equal(r.dna('A').speed,1);
c.YWIdn={isCurrent:()=>false};
assert.equal(r.save('A',p),false);
for(let i=1;i<=300;i++)r.note('spoken',i);
r.note('spoken',-1);r.note('caption',NaN);r.note('real words',1);
assert.deepEqual(JSON.parse(JSON.stringify(r.stats())),{spoken:{n:256,p50:172,p95:288}});
{
  const t={speechEnd:100000,sttBack:100221,sent:100226,first:100422,seg1:100616,tts1Req:100619,tts1Back:100883,audio1:100909};
  const result=r.latency(t);
  assert.equal(result.total,909);
  assert.deepEqual(Array.from(result.parts,o=>o.ms),[221,5,196,194,3,264,26]);
  assert.equal(JSON.stringify(result).includes("100000"),false);
  for(const missing of [{tts1Back:undefined},{tts1Req:undefined,seg1:null},{first:NaN},{seg1:120000},{tts1Req:100111},{tts1Back:100900.9999}]){
    const {total,parts}=r.latency({...t,...missing});
    assert.ok(parts.every(o=>o.ms>=0));
    assert.equal(parts.reduce((n,p)=>n+p.ms,0),total);
  }
  assert.equal(r.latency({...t,speechEnd:undefined}),null);
  assert.equal(r.latency({...t,sttBack:100997}),null);
  assert.equal(r.latency({...t,audio1:Infinity}),null);
}
doc.dispatchEvent(new Event('yw:owner-leaving'));
assert.equal(Object.keys(r.stats()).length,0);
console.log('✓ 3-language turn control, mode resolution, profile isolation, pronunciation and bounded metrics');
