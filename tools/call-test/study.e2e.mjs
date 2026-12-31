// Same-origin course lookup and isolated read/write tests with two
// synthetic local users. Never contact an identity or model service.
import assert from "node:assert/strict";
import {localBrowser} from "../check/browser-fixture.mjs";
const {context,browser,page,base,srv}=await localBrowser();
const errors=[],outgoing=[];
page.on("pageerror",e=>errors.push(e.message));
page.on("request",r=>{
  if(!r.url().startsWith(base+"/")||r.method()!=="GET"||r.postData()) outgoing.push(r.resourceType());
});
async function session(id) {
  await page.goto(base+"/practice?new="+id);
  await page.evaluate(id=>{localStorage.setItem("yowen_session",JSON.stringify({id}));},id);
  await page.goto(base+"/practice?active="+id);
  await page.evaluate(async()=>{window.study=await import("/os/call-study.mjs");});
  assert.equal(await page.evaluate(()=>YWIdn.account),id);
}
try {
  await context.route(base+"/practice*",r=>r.fulfill({contentType:"text/html",body:r.request().url().includes("active")?
    '<!doctype html><html><head><script src="/yw-idn.js" data-account-root></script></head><body></body></html>':'<!doctype html><body></body>'}));
  await session("studentA");
  const info=await page.evaluate(async()=>{
    const ctl=new AbortController();
    const ja=await study.lookup("私は学生です。","ja-JP",ctl.signal);
    const ko=await study.lookup("나는 친구와 있어요","ko-KR",ctl.signal);
    const mixed=await study.lookup("学生입니다 친구 hello","ja-JP",ctl.signal);
    const english=await study.lookup("hello there","en-US",ctl.signal);
    return [ja.words.map(w=>w.level),ko.words.map(w=>w.level),
      Array.from(new Set(mixed.words.map(w=>w.locale))).sort(),english.words.map(w=>w.level)];
  });
  assert.ok(info[0].includes("JLPT N5")&&info[0].every(l=>l==="JLPT N5"));
  assert.ok(info[1].includes("TOPIK 1 級")&&info[1].every(l=>l==="TOPIK 1 級"));
  assert.deepEqual(info[2],["en","ja","ko"]);assert.ok(info[3].includes("A1"));
  const checks=await page.evaluate(()=>{
    const options={locale:"ja-JP",text:"学生",sub:"學生"};
    const first=study.keep(options);
    const throws=f=>{try{f();return false;}catch{return true;}};
    const invalid=throws(()=>study.keep({...options,text:" 学生 "}));
    const rev=study.grade(first,true,first.at+50);
    const stale=throws(()=>study.forget(first));
    const set=study.cards();
    const bank=[{free:true,words:[{w:"can",m:"能",lv:"A1"}],grammar:[]},
      {free:false,words:[{w:"planet",m:"星球",lv:"B1"}],grammar:[]}];
    return [invalid,stale,set.length,rev.due-rev.at,
      study.matches("candy planet","en",bank).words.length,
      study.matches("can planet","en",bank,true).words.length];
  });
  assert.deepEqual(checks,[true,true,1,86400000,0,2]);
  await session("studentB");
  assert.equal(await page.evaluate(()=>study.cards().length),0);
  await page.evaluate(()=>{study.keep({text:"こんにちは",sub:"你好",locale:"ja-JP"});});
  await session("studentA");
  assert.deepEqual(await page.evaluate(()=>study.cards().map(e=>e.text)),["学生"]);
  const stale=await page.evaluate(()=>{
    localStorage.setItem("yowen_session",JSON.stringify({id:"studentB"}));
    try{study.keep({locale:"en",text:"stale"});return false;}catch{return true;}
  });
  assert.equal(stale,true);
  assert.deepEqual(errors,[]);assert.deepEqual(outgoing,[]);
  console.log("✓ Private cards, concurrent edits, accounts, local JA/KO/EN + mixed lookup, chapter access and on-device scheduling.");
} finally {await context.close();await browser.close();srv.close();}
