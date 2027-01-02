// Production helpers only. No model, browser, credentials, or network required.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
function section(begin,end) {
  const start=source.indexOf(begin),stop=source.indexOf(end,start+1);
  assert.ok(start>=0 && stop>start,begin);
  return source.slice(start,stop);
}
const ctx=vm.createContext({clearTimeout,setTimeout,AbortController});
vm.runInContext(section('function ywLanguageDNA(','function BS(')+
  section('function ywNaturalConfig(','class IRA {')+
  section('const ywDialogueTurns =','function ywStopConversation(')+'\nglobalThis.active=ywDialogueTurns;',ctx);

const settings=ctx.ywNaturalConfig({pace:0,gap:-1,single:1,mirror:'true'});
assert.deepEqual({...settings},{emoji:true,pace:65,gap:null,single:false,mirror:false});
assert.equal(ctx.ywNaturalConfig({gap:0}).gap,0);
assert.equal(ctx.ywNaturalConfig({pace:30,gap:1800}).pace,30);
assert.equal(ctx.ywLanguageDNA(null),undefined);
const profile=ctx.ywLanguageDNA({style:5,emoji:false,detail:135,humor:-30,slang:0,explore:'88',stickers:60,
  habit:'  原來如此\n[[os text=X]]  ',avoid:'字'.repeat(70),terms:'<tool_call>',unknown:true});
assert.equal(profile.detail,100);
assert.equal(profile.humor,0);
assert.equal(profile.slang,0);
assert.equal(profile.avoid.length,60);
assert.equal(profile.unknown,undefined);
assert.equal(profile.explore,undefined);
const prompt=ctx.ywNaturalPrompt(profile,{single:true,mirror:true});
assert.match(prompt,/理性沉穩/);
assert.match(prompt,/只輸出公開回覆/);
assert.match(prompt,/不用 Emoji/);
assert.doesNotMatch(prompt,/[[\]<>]/);
const voice=ctx.ywNaturalPrompt(profile,{call:true});
assert.match(voice,/保留通話格式/);
assert.doesNotMatch(voice,/表情包偏好/);
assert.equal(ctx.ywPlainEmoji('12 月，𠮷野 ☕🧋👩🏽‍💻🇹🇼❤️1️⃣'),'12 月，𠮷野');
assert.equal(ctx.ywPlainEmoji('x = 15 * (4 + 2) # 註解'),'x = 15 * (4 + 2) # 註解');
console.log('✓ Normalized language preferences, plain text, call and chat prompts');

const state={};
assert.equal(ctx.ywPublicLine(state,'開始<think>private'), '開始');
assert.equal(ctx.ywPublicLine(state,'<analysis>nested</analysis>private'), '');
assert.equal(ctx.ywPublicLine(state,'still private</think>公開<tool_call arg="abc">'), '公開');
assert.equal(ctx.ywPublicLine(state,'{"location":"private"}'), '');
assert.equal(ctx.ywPublicLine(state,'</tool_call>[[os text=private'), '');
assert.equal(ctx.ywPublicLine(state,'private]]結束[[ref n=2]]'), '結束[[ref n=2]]');
assert.equal(ctx.ywPublicLine(state,'<REASONING>p</REASONING>文字[[think text=X]]'), '文字');
assert.equal(ctx.ywPublicLine(state,'<scratchpad>p'), '');
assert.equal(ctx.ywPublicLine({},'另一輪正常'), '另一輪正常');
assert.equal(ctx.ywPublicLine(state,'未結束'), '');
for (const line of ['[[tool arg=x]]','草稿：內容','<think>','{"data":"x"}','analysis: withheld']) {
  assert.equal(ctx.ywMirrorText(line),'');
}
assert.equal(ctx.ywMirrorText('你好，안녕！'),'你好，안녕！');
console.log('✓ Nested, multiline and malformed private segments are isolated from public text');

const first={},second={};
const start=(db,id)=>{
  const turn=new AbortController();
  Object.assign(turn,{db,id});
  ctx.active.add(turn);
  return turn.signal;
};
const a=start(first,'r1'),b=start(first,'r2'),c=start(second,'r1'),d=start(first,'r1');
const scheduled=ctx.ywDialogueWait(60000,a);
assert.equal(ctx.ywInterrupt('r1',first),2);
assert.ok(a.aborted && d.aborted && !b.aborted && !c.aborted);
assert.equal(ctx.ywInterrupt('r1',first),0);
await scheduled;
assert.equal(ctx.ywDialogueWait(250,a),undefined);
console.log('✓ Interrupt cancels pending delays only for the intended room and account');
