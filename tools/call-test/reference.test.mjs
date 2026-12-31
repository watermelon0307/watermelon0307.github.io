// Same self-contained function that runs after inference on the loopback page.
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {enableScoring} from "../call-vad/dialect/reference.mjs";
const api={};
runInNewContext("("+enableScoring.toString()+")()",{
  window:api,YWSTT:{toTW:t=>t.replaceAll("书","書")}
});
const mixed=(ref,got)=>structuredClone(api.measureMixed(got,{text:ref,mixed:true,zh:true}));
const edit=(ref,got,zh)=>Array.from(api.difference(got,{text:ref,zh}));
assert.equal(api.measureMixed("hello",{text:"hi"}),undefined);
assert.equal(api.difference("hello"),undefined);
assert.deepEqual(edit("書Ａ1！","书a1",true),[0,3]);
assert.deepEqual(edit("書Ａ1！","书a1",false),[1,3]);
assert.deepEqual(edit("abc","",""),[3,3]);
assert.deepEqual(edit("ab","a b ab"),[2,2]);
assert.deepEqual(mixed("想買书。I’m here，２３","想買書 i'm HERE 23"),{
  units:[0,6],han:3,english:2,both:true,latinHit:true
});
assert.deepEqual(mixed("買 THE book","買 BOOK"),{
  units:[1,3],han:1,english:2,both:true,latinHit:true
});
assert.deepEqual(mixed("我今天有個 meeting","我今天有個 meet"),{
  units:[1,6],han:5,english:1,both:true,latinHit:false
});
assert.deepEqual(mixed("我今天有個 meeting",""),{
  units:[6,6],han:5,english:1,both:false,latinHit:false
});
assert.deepEqual(mixed("明天去 café","明天去 cafe").units,[1,4]); // explicitly ASCII for this benchmark
assert.deepEqual(mixed("go now","now go").units,[2,2]);
assert.deepEqual(mixed("see","seeing").latinHit,false);
console.log("✓ Local scoring for mixed scripts, token boundaries, omissions, order, width, numerals and case.");
