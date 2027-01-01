// The same in-call and settings sheet. No server credentials or microphone.
import assert from "node:assert/strict";
import {localBrowser} from "../check/browser-fixture.mjs";
const {page,browser,srv,base}=await localBrowser(undefined,[],{
  firefoxLoopback:process.env.RTC_FIREFOX==="1",
  serve(_,res,path){
    if(path!=="language")return;
    res.writeHead(200,{"content-type":"text/html;charset=utf-8"}).end(
      '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>語言設定</title>');
    return true;
  }
});
const errors=[];
try{
  page.setDefaultTimeout(10000);
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/language");
  await page.addStyleTag({url:base+"/os/call-panel.css"});
  for(const key of ["language","rhythm","sense","panel"])await page.addScriptTag({url:base+"/os/call-"+key+".js"});
  const read=()=>page.evaluate(()=>WarmthVoiceSense.settings());
  const l=sel=>page.locator("dialog.wcp "+sel);
  const open=()=>page.evaluate(()=>WarmthCallPanel.open("language"));
  const pick=k=>l("[data-locale="+k+"]").click();
  const options=l(".wcp-languages");
  const search=options.locator("input");
  const choose=id=>l('[data-language="'+id+'"]').click();
  const before=await read();
  await open();
  await l("[data-pref=mode]").selectOption("tri");
  await l("[data-value=both]").click();
  assert.equal(await l("[data-locale]").count(),5);
  // Keep all 155 x 5 language rows out of the dialog until requested.
  assert.ok(await l("option").count()<80);
  const num=await page.evaluate(()=>Object.keys(WarmthPolyglot.catalogue).length);
  for(const [key,text,value] of [
    ["listen","廣東話","yue-HK"],["target","francais","fr-FR"],["second","日本語","ja-JP"],
    ["third","english","en-GB"],["subtitle","한국어","ko-KR"]
  ]){
    await pick(key);
    assert.equal(await l("[data-language]").count(),num+Number(key==="listen"));
    await search.fill(text);
    assert.ok(await l("[data-language]").count()<16,text);
    await choose(value);
    assert.equal(await options.count(),0);
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.locale),key);
  }
  await pick("listen");await choose("");
  await pick("target");
  // The intrinsic height applies to the content box. The row's padding
  // and divider must not be added to its minimum height a second time.
  const heights=await l('[data-language="hak-TW"]').evaluate(button=>{
    const row=button.cloneNode(true);
    row.style.contentVisibility="hidden";
    button.parentElement.append(row);
    const reserved=row.offsetHeight;
    row.style.contentVisibility="visible";
    const rendered=row.offsetHeight;
    row.remove();
    return {reserved,rendered};
  });
  assert.equal(heights.reserved,heights.rendered,"A language row shifted on first render");
  for(const [width,height] of [[320,568],[390,844],[844,390],[568,320],[1240,850]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(80);
    const result=await options.evaluate(el=>{
      const b=el.querySelector(".wcp-body"),r=b.getBoundingClientRect();
      return [Math.round(r.height),b.scrollWidth-b.clientWidth,Math.ceil(r.bottom-innerHeight)];
    });
    assert.ok(result[0]>=90&&result[1]<=1&&result[2]<=1,JSON.stringify({width,height,result}));
  }
  await search.fill("<svg onload=fail()>");
  assert.equal(await l("[data-language]").count(),0);
  assert.equal(await l("svg[onload]").count(),0);
  await search.fill("JA_jp");await search.press("Enter");
  await pick("third");
  await search.fill("不存在的語言");
  await search.fill("ja-x-kansai");
  await search.press("ArrowDown");
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.language),"ja-x-kansai");
  await page.keyboard.press("Escape");
  await options.waitFor({state:"detached"});
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.locale),"third");
  assert.deepEqual(await read(),before);
  await l("[data-action=apply]").click();
  const prefs=await read();
  assert.equal(prefs.listen,"");assert.equal(prefs.target,"ja-JP");assert.equal(prefs.second,"ja-JP");
  assert.equal(prefs.third,"en-GB");assert.equal(prefs.subtitle,"ko-KR");
  await open();
  await pick("listen");await choose("hak-TW");
  await pick("target");
  await page.evaluate(()=>document.dispatchEvent(new Event("yw:owner-leaving")));
  assert.equal(await l(".wcp-body").count(),0);
  assert.deepEqual(await read(),prefs);
  assert.deepEqual(errors,[]);
  console.log("PASS one on-demand language list, five targets, narrow/landscape, keyboard, cancel and account transition.");
}finally{await browser.close();srv.close();}
