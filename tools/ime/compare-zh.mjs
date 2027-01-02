// Compare a trusted local checkout against the current engine, with the
// same dictionaries. Neither path reads profiles or sends keystrokes.
// node tools/ime/compare-zh.mjs ../warmth-before
// node --expose-gc tools/ime/compare-zh.mjs ../warmth-before 6
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import L from '../device-test/ime-lib.js';
import cases from '../device-test/ime-zh-cases.js';
import current from '../../os/ime/zh.js';

assert.ok(process.argv[2], 'Pass a trusted baseline checkout');
const before=createRequire(import.meta.url)(resolve(process.argv[2],'os/ime/zh.js'));
const rounds=Number(process.argv[3] || 0);
assert.ok(Number.isSafeInteger(rounds) && rounds>=0 && rounds<=100);
const data=L.data('zh'), context=L.data('zh-bi');
const corpus=[[cases,'hant'],[cases,'hans'],[cases.holdout,'hant'],
  [cases.fresh,'hant'],[cases.fresh,'hans'],[cases.ctx,'hant'],[cases.ctx,'hans']];

function open(Z,bi){
  const lex=Z.open(data);
  if (bi) assert.equal(lex.setBigram(context),true);
  return lex;
}
function measure(Z,bi,version,round){
  const lex=open(Z,bi), times=[];
  global.gc?.();
  const start=process.memoryUsage().heapUsed, cpu=process.cpuUsage();
  let matched=0;
  for (const [rows,script] of corpus) for (const row of rows) {
    const en=Z.pinyin(lex,{script,learn:false});
    for (const ch of row.py) {
      const t=performance.now();
      en.feed(ch);
      times.push(Math.round((performance.now()-t)*1000));
    }
    if (row[script].includes(en.cands[0]?.t)) matched++;
  }
  const cost=process.cpuUsage(cpu);
  global.gc?.();
  const heapKiB=global.gc ? Math.round((process.memoryUsage().heapUsed-start)/1024) : null;
  const initial=times[0];
  times.sort((a,b)=>a-b);
  const at=p=>times[Math.ceil(times.length*p)-1];
  console.log(JSON.stringify({version,round,bi,matched,keys:times.length,groups:lex.G,heapKiB,
    cpuMs:Math.round((cost.user+cost.system)/1000),firstUs:initial,
    p50Us:at(.5),p95Us:at(.95),p99Us:at(.99),maxUs:at(1)}));
}
if (rounds) {
  for(let i=0;i<rounds;i++) for (const bi of [false,true]) {
    const pair=[[before,'before'],[current,'current']];
    if(i%2) pair.reverse();
    for (const [Z,name] of pair) measure(Z,bi,name,i+1);
  }
} else {
  const variants=[before,current];
  let keys=0, candidates=0, actions=0;
  for (const bi of [false,true]) {
    const dict=variants.map(Z=>open(Z,bi));
    if (!bi) {
      const seen=new Set();
      let groups=0;
      for (const raw of dict[0].keys) {
        const letters=Array.from(raw,s=>dict[0].syl[s.charCodeAt(0)][0]).join('');
        if (seen.has(letters)) continue;
        seen.add(letters);
        const [a,b]=dict.map(d=>d.ini(letters));
        assert.deepEqual(a,b,letters);
        groups+=a.length;
      }
      assert.equal(groups,dict[0].G);
      console.log({initials:seen.size,groups});
    }
    for (const [rows,script] of corpus) for (const row of rows) {
      const pair=variants.map((Z,i)=>Z.pinyin(dict[i],{script,learn:false}));
      for (const c of row.py) {
        const [a,b]=pair.map(en=>en.feed(c));
        keys++;
        candidates+=a.candidates.length;
        if(JSON.stringify(a)!==JSON.stringify(b))assert.deepEqual(a,b,row.py+' '+script);
      }
    }
    for (const script of ['hant','hans']) {
      const user=variants.map(Z=>new Z.MemUser());
      const scripts={
        pinyin:["xi'an","zh","xianglve","zaodianxiuxi","nzdk","woxiangni","xi'anmen","zhongwenpinyin","xq","nzh","nuer","nve","bjdx","nue","lve","lue","zryx","zha","zheshiyige","an'an","xx","zhongguorenmin"],
        zhuyin:["ㄉㄧˋㄧ","ㄐㄧㄣㄊㄧㄢ","ㄓㄨㄥㄍㄨㄛˊ","ㄨㄛˇㄒㄧㄤˋㄋㄧˇ","ㄓㄨˋㄧㄣ","ㄊㄚ","ㄓㄨㄥ","ㄓㄨˊ","ㄇㄚ˙","ㄒㄧㄝˋㄒㄧㄝˋ"]
      };
      for (const [kind,words] of Object.entries(scripts)) {
        const pair=variants.map((Z,i)=>Z[kind](dict[i],{script,user:user[i],learn:true}));
        for (let j=0;j<2;j++) for (const word of words) {
          pair.forEach(en=>{ en.reset(); en.setContext('這是'); });
          for (const k of [...word,'BS',word.at(-1),'pick','SPACE']) {
            const [a,b]=pair.map(en=>k==='pick' && en.cands.length>1 ? en.pick(1) : en.feed(k==='pick'?'SPACE':k));
            actions++;
            if (JSON.stringify(a)!==JSON.stringify(b)) assert.deepEqual(a,b,word+' '+k);
          }
        }
      }
      assert.deepEqual(user[0].m,user[1].m);
    }
  }
  console.log({keys,candidates,actions});
}
