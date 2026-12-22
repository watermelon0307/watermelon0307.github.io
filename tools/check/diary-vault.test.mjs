/* 密碼日記本的加密（os/diary-vault.js）：node tools/check/diary-vault.test.mjs */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
const ROOT=fileURLToPath(new URL('../../',import.meta.url));
const ctx={crypto,TextEncoder,TextDecoder,btoa,atob,Uint8Array};ctx.globalThis=ctx;
vm.runInNewContext(readFileSync(ROOT+'os/diary-vault.js','utf8'),ctx);
const V=ctx.WarmthDiaryVault,secret='今天的祕密：海邊的鑰匙';
const data={pages:[{id:'p1',items:[{id:'t1',k:'text',t:secret}]}],versions:[]};
assert.equal(V.ready,true);
await assert.rejects(()=>V.derive('1234'),e=>e.code==='format');
const k=await V.derive('483920'),a=await V.seal(k,data),b=await V.seal(k,data);
assert.equal(k.iter,600000);assert.ok(V.valid(a));
await assert.rejects(()=>crypto.subtle.exportKey('raw',k.key));
assert.notEqual(a.iv,b.iv,'每次儲存換 iv');assert.notEqual(a.ct,b.ct);
const raw=JSON.stringify(a);
assert.ok(!raw.includes('祕密')&&!raw.includes('483920'));
assert.ok(!Buffer.from(a.ct,'base64').toString('utf8').includes('鑰匙'));
assert.equal((await V.open('483920',a)).data.pages[0].items[0].t,secret);
await assert.rejects(()=>V.open('483921',a),e=>e.code==='wrong');
const bent={...a,ct:(a.ct[0]==='A'?'B':'A')+a.ct.slice(1)};
await assert.rejects(()=>V.open('483920',bent),e=>e.code==='wrong','被改過的密文不會解出東西');
await assert.rejects(()=>V.open('483920',{v:1}),e=>e.code==='damaged');
for(const p of ['000000','123456','987654'])assert.ok(V.weak(p),p);
assert.ok(!V.weak('483920'));
const h=await V.pinHash('0427');
assert.ok(!JSON.stringify(h).includes('0427'));
assert.equal(await V.pinOk('0427',h),true);assert.equal(await V.pinOk('0428',h),false);assert.equal(await V.pinOk('0427',null),false);
// 任何組提示詞、記憶、搜尋的地方都不讀手帳
for(const f of ['index.app.js','os/finder.js','warmth-os.js','os/phone-agent.js']){let s='';try{s=readFileSync(ROOT+f,'utf8');}catch{continue;}assert.ok(!s.includes('warmth.diary'),f+' 不該讀手帳');}
console.log('diary-vault: OK');
