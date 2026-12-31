import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {englishIndex,parsePhrase} from "../../os/call-diction.mjs";

const data=readFileSync(new URL("../../os/finder/cmu-en.bin",import.meta.url));
const word=await englishIndex(data);
const broken=Buffer.from(data);
broken[11]^=4;
await assert.rejects(englishIndex(broken),/cmu/);
await assert.rejects(englishIndex(data.subarray(1)),/cmu/);
const reg=/^[bcdfghjklmnprstvwyz]{0,3}(?:A[AEHOWY]|E[HRY]|I[HY]|O[WY]|U[HW])[012][bcdfghjklmnprstvwyz]{0,7}$/;
let words=0,variants=0,syllables=0;
for(const line of gunzipSync(data).toString().split('@WARMTH-CMU-1\n')[1].trimEnd().split('\n').slice(1)){
  const [key,values]=line.split(' ');
  const result=word(key);
  assert.equal(result.length,values.split('|').length,key);
  for(const parts of result){
    for(const s of parts){
      assert.match(s,reg);
      assert.ok(s.length<=13);
      syllables++;
    }
    variants++;
  }
  words++;
}
assert.deepEqual({words,variants,syllables},{words:124919,variants:133963,syllables:330676});
for(const missing of ["","\uffff","a123","test\n","zzzzzzzz","_____"])assert.deepEqual(word(missing),[]);
assert.deepEqual(word("don’t"),word("DON'T"));
assert.deepEqual(word("singing"),[["sIH1ng","IH0ng"]]);
assert.deepEqual(word("every"),[["EH1","vER0","IY0"],["EH1v","rIY0"]]);
assert.equal(word("record").length,3);
assert.deepEqual(word("automatic")[0],["AO2","tAH0","mAE1","tIH0k"]);
const seen=[];
const load=mode=>{
  seen.push(mode);
  return mode==="en"?word:new Map([["星",{sounds:["xing"]}]]);
};
const parse=(value,select)=>parsePhrase(value,load,"en",select);
const sounds=x=>x.parts.map(s=>s.choices[0]);
assert.deepEqual(sounds(await parse("そら 밤")),["so","ra","bam"]);
assert.deepEqual(seen,[]);
assert.deepEqual(sounds(await parse("星 ＢＲＥＥＺＥ せ")),["xing","brIY1z","se"]);
assert.deepEqual(seen,["en","zh"]);
assert.equal((await parse("every every")).variants.length,2);
const reading=await parse("every every",{4:1,10:42});
assert.deepEqual(sounds(reading),["EH1v","rIY0","EH1","vER0","IY0"]);
const tooMany=await parse("every ".repeat(11));
assert.match(tooMany.error,/32/);
assert.equal(tooMany.variants.length,11);
assert.equal(sounds(await parse("every ".repeat(11),{4:1})).length,32);
assert.match((await parse("zzzzzzzzz")).error,/找不到/);
assert.match((await parsePhrase("record",()=>{throw Error();},"en")).error,/讀音表/);
console.log("✓ English dictionary, integrity, alternative pronunciations, stress, mixed scripts, lengths and retries.",{words,variants,syllables});
