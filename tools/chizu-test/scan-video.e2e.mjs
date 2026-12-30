import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withBrowser,overflow} from './browser.mjs';

// 自製 160×96 的無聲測試片，每兩秒換色，依序紅、綠、藍。兩種封裝都不需測試機安裝轉檔工具。
const webm='GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAVPEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHGTbuMU6uEElTDZ1OsggETTbuMU6uEHFO7a1OsggUB7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmoCrXsYMPQkBNgIRMYXZmV0GETGF2ZkSJiEC3cAAAAAAAFlSua8iuAQAAAAAAAD/XgQFzxYgAAAAAAAAAAZyBACK1nIN1bmSIgQCGhVZfVlA4g4EBI+ODhA7msoDgkLCBoLqBYJqBAlWwhFW5gQESVMNn0HNzzWPAi2PFiAAAAAAAAAABZ8iYRaOHRU5DT0RFUkSHi0xhdmMgbGlidnB4Z8ihRaOIRFVSQVRJT05Eh5MwMDowMDowNi4wMDAwMDAwMDAAH0O2dUL954EAo9eBAACAMAYAnQEqoABgAABHCIWFiIWEiAICAnWqA/gD+gIGypPghqqTXcQ6qk13EOqpNdxDqqTXcQ6qk13EGAD+/W7z/+OZNzDE/45t//FhPA4oyP/xUQCjmIEA+gARAgACEFwAGAAYWC/0AAiAgQAAAKOYgQH0ABECAAIQXAAYABhYL/QACICBAAAAo5iBAu4AEQIAAhBcABgAGFgv9AAIgIEAAACjmIED6AARAgACEFwAGAAYWC/0AAiAgQAAAKOYgQTiABECAAIQXAAYABhYL/QACICBAAAAo5iBBdwAEQIAAhBcABgAGFgv9AAIgIEAAACjl4EG1gDxAQACEBAUYABhYL/QACICBAAAo9SBB9CAMAYAnQEqoABgAAIHCIWFiIWEiAuCAnWqA/gD+AIGypPghqqTXcQ6qk13EOqpNdxDqqTXcQ6qk13EGAD+5+S/+3ZpjH7+8T/9/qvF/A/9cACjmIEIygARAgAIEFwAGAAYWC/0AAiAgQAAAKOYgQnEABECAAgQXAAYABhYL/QACICBAAAAo5iBCr4AEQIACBBcABgAGFgv9AAIgIEAAACjmIELuAARAgAIEFwAGAAYWC/0AAiAgQAAAKOYgQyyABECAAgQXAAYABhYL/QACICBAAAAo5iBDawAEQIACBBcABgAGFgv9AAIgIEAAACj14EOpoAwBgCdASqgAGAAAEcIhYWIhYSIAgICdaoD+AP6AgbKk+CGqpNdxDqqTXcQ6qk13EOqpNdxDqqTXcQYAP7xcg//JB68nn5/5IR//Znm3/yZf/ZbAKO3gQ+gAJEDAAIQXAAYABi39AwABgkVgArABWACsAFYAKwAVAD++kXL/5Z+wd7d/y0L5szbMNtwoKOYgRCaABECAAIQXAAYABhYL/QACICBAAAAo5iBEZQAEQIAAhBcABgAGFgv9AAIgIEAAACjmIESjgARAgACEFwAGAAYWC/0AAiAgQAAAKOYgROIABECAAIQXAAYABhYL/QACICBAAAAH0O2dUCQ54IUgqOYgQAAABECAAIQXAAYABhYL/QACICBAAAAo9aBAPqA8AUAnQEqoABgAABHCIWFiIWEiAICAnWqA/gCBpoT4Iaqk13EOqpNdxDqqTXcQ6qk13EOqpNdxBgA/v9NEv/8WFfxYV/FhX/xYV/8/M7txfzmAKOYgQH0ABECAAIQXAAYABhYL/QACICBAAAAHFO7a8m7j7OBALeK94EB8YIBaPCBA7uRs4IH0LeL94EB8YIBaPCCARG7kbOCDqa3i/eBAfGCAWjwggIDu5CzghV8t4r3gQHxggRr8IEe';
const mp4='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';
const script='WEBVTT\n\n00:00.000 --> 00:02.000\n第一段紅色\n\n00:02.000 --> 00:04.000\n第二段綠色\n\n00:04.000 --> 00:06.000\n第三段藍色\n';
await withBrowser(async({open})=>{
  const p=await open({size:'small',path:'/chizu/#/scan',reduced:true});
  p.setDefaultTimeout(30000);
  const app=p.locator('.im-wrap'),film=app.locator('.im-film'),v=film.locator('video');
  const btn=(n,el=app)=>el.getByRole('button',{name:n,exact:true}).last();
  const file=async(b,data)=>{
    const f=p.waitForEvent('filechooser');
    await b.click();
    await (await f).setFiles(data);
  };
  await app.waitFor();
  const type=await p.evaluate(()=>{
    const video=document.createElement('video');
    return video.canPlayType('video/webm; codecs="vp8"')?'webm':video.canPlayType('video/mp4; codecs="avc1.42E01E"')?'mp4':'';
  });
  const tab=app.locator('.im-choices button').nth(2);
  if(!type){
    await file(tab,{name:'test.webm',mimeType:'video/webm',buffer:Buffer.from(webm,'base64')});
    await film.getByRole('alert').waitFor();
    assert.equal(await app.locator('.im-thumb').count(),0);
    await btn('關閉影片',film).click();
    await btn('關閉影片',p.locator('.cz-ask')).click();
    await app.locator('.im-landing').waitFor();
    assert.deepEqual(p.errors,[]);
    await p.context().close();
    console.log('✓ 本機引擎沒有可播放格式，顯示替代方式與關閉影片');
    return;
  }
  await file(tab,{name:'PRIVATE_SOURCE.'+type,mimeType:'video/'+type,buffer:Buffer.from(type==='mp4'?mp4:webm,'base64')});
  await btn('擷取這一格',film).waitFor();
  await p.waitForFunction(()=>document.querySelector('.im-film video')?.readyState>=2);
  assert.ok(await v.evaluate(m=>m.muted&&m.paused&&Math.abs(m.duration-6)<.1));
  const steps=film.locator('.im-stepper');
  const locate=async text=>{
    await steps.getByRole('textbox',{name:'秒數或時間碼'}).fill(text);
    await btn('前往',steps).click();
  };
  const at=t=>p.waitForFunction(t=>{
    const v=document.querySelector('.im-film video');
    return v?.paused&&v.readyState>=2&&!v.seeking&&Math.abs(v.currentTime-t)<.03;
  },t);
  await steps.locator('summary').click();
  await locate('00:07.000');
  await app.getByRole('alert').getByText(/請確認擷取時間在影片內/).waitFor();
  await locate('00:00:02,500');
  await at(2.5);
  await btn('+0.1 s',steps).click();
  await at(2.6);
  await btn('−0.1 s',steps).click();
  await at(2.5);
  await p.evaluate(()=>{location.hash='#/settings';});
  await film.waitFor({state:'detached'});
  await p.evaluate(()=>{location.hash='#/scan';});
  await at(2.5);
  await steps.locator('summary').click();
  await locate('0');
  await at(0);
  await steps.locator('summary').click();
  await file(btn('匯入字幕',film),{name:'private.vtt',mimeType:'text/vtt',buffer:Buffer.from(script)});
  await film.locator('.im-current').getByText('第一段紅色').waitFor();
  await film.locator('.im-cues summary').click();
  const term=film.getByRole('searchbox',{name:'搜尋字幕'});
  await term.fill('綠色');
  await film.locator('.im-cue').click();
  await film.locator('.im-current').getByText('第二段綠色').waitFor();
  assert.equal(await film.locator('.im-cue').count(),1);
  assert.equal(await film.locator('.im-cue').getAttribute('aria-current'),'true');
  await btn('擷取這一格',film).click();
  const box=app.getByRole('textbox',{name:'逐頁文字',exact:true});
  await box.waitFor();
  assert.equal(await box.inputValue(),'');
  await btn('移除目前畫面').click();
  await box.waitFor({state:'hidden'});
  await film.locator('.im-cues summary').click();
  await film.getByRole('checkbox',{name:'擷取時帶入字幕'}).click();
  await film.locator('.im-batch summary').click();
  const spin=n=>film.getByRole('spinbutton',{name:n,exact:true});
  await spin('擷取張數').fill('3');
  await spin('開始秒數').fill('4');
  await spin('結束秒數').fill('3');
  await btn('平均擷取').click();
  await app.getByRole('alert').getByText(/確認起訖/).waitFor();
  assert.equal(await app.locator('.im-thumb').count(),0);
  await spin('開始秒數').fill('0');
  await spin('結束秒數').fill('6');
  // 播放器捲出視窗時也必須取得真正的畫面，不能只拿到一張空白圖。
  await v.evaluate(el=>{el.style.visibility='hidden';});
  await btn('平均擷取').click();
  await app.locator('.im-thumb').nth(2).waitFor();
  await p.waitForFunction(()=>!document.querySelector('.im-view')?.disabled&&document.querySelector('.im-thumb'));
  assert.equal(await app.locator('.im-thumb').count(),3);
  assert.equal(await p.locator('video').count(),1);
  await v.evaluate(el=>{el.style.visibility='';});
  assert.ok(await v.evaluate(m=>m.paused&&Math.abs(m.currentTime-2)<.1));
  for(const [i,word] of ['第一段紅色','第二段綠色','第三段藍色'].entries()){
    await app.locator('.im-thumb button:first-child').nth(i).click();
    await p.waitForFunction(t=>!document.querySelector('.im-view')?.disabled&&Math.abs(document.querySelector('.im-film video').currentTime-t)<.1,2*i+1);
    assert.equal(await box.inputValue(),word);
    const sample=await app.locator('.im-view img').evaluate(async img=>{
      await img.decode();
      const g=document.createElement('canvas').getContext('2d');
      g.drawImage(img,0,0,1,1);
      return [...g.getImageData(0,0,1,1).data].slice(0,3);
    });
    assert.ok(sample[i]>215&&sample.filter((_,j)=>i!==j).every(n=>n<40),JSON.stringify({i,sample}));
  }
  // 字幕可以編輯時間、文字與新增、刪除。已經擷取的三張畫面維持當時的內容。
  await film.locator('.im-cues summary').click();
  await term.fill('第二段綠色');
  const edit=p.locator('.im-caption-edit'),text=edit.getByRole('textbox',{name:'字幕文字'});
  const setTime=(name,n)=>edit.locator('input[aria-label="'+name+'"]').fill(n);
  async function apply(){
    await btn('套用字幕',edit).click();await edit.waitFor({state:'detached'});
  }
  async function exportText(type){
    const pending=p.waitForEvent('download');
    await btn(type,film).click();
    const result=await pending;
    assert.equal(result.suggestedFilename(),'captions.'+type.toLowerCase());
    return readFile(await result.path(),'utf8');
  }
  await btn('編輯字幕',film).click();
  await text.fill('第二段修訂');
  await setTime('結束秒數','99');
  assert.equal(await btn('套用字幕',edit).isDisabled(),true);
  await setTime('結束秒數','1.5');
  assert.equal(await btn('套用字幕',edit).isDisabled(),true);
  await setTime('結束秒數','3.9');await setTime('開始秒數','2.125');await apply();
  const srt=await exportText('SRT');
  assert.match(srt,/00:00:02,125 --> 00:00:03,900\r?\n第二段修訂/);
  assert.ok(!srt.includes('第二段綠色'));
  await btn('新增字幕',film).click();
  await text.fill('補充一句');
  await setTime('開始秒數','01.1');await setTime('結束秒數','1.8');await apply();
  const vtt=await exportText('VTT');
  assert.match(vtt,/^WEBVTT/);
  assert.match(vtt,/00:00:01\.100 --> 00:00:01\.800\r?\n補充一句/);
  assert.ok(vtt.indexOf('補充一句')<vtt.indexOf('第二段修訂'));
  await term.fill('補充一句');
  await btn('編輯字幕',film).click();
  await btn('刪除',edit).click();await btn('刪除',p.locator('.cz-ask')).click();
  await edit.waitFor({state:'detached'});
  assert.equal(await exportText('SRT'),srt);
  await btn('關閉影片',film).click();
  await btn('關閉影片',p.locator('.cz-ask')).click();
  await film.waitFor({state:'hidden'});
  assert.equal(await app.locator('.im-thumb').count(),3);
  assert.equal(await box.inputValue(),'第三段藍色');
  assert.deepEqual(await overflow(p),[]);
  await btn('帶圖去對話').click();
  await btn('加入草稿',p.locator('.cz-ask')).click();
  const remove=p.getByRole('button',{name:'移除圖片',exact:true});
  await remove.nth(2).waitFor();
  const read=()=>p.evaluate(async()=>{
    const {session}=await import('/chizu/modules/chat/session.mjs');
    const {compose}=await import('/chizu/modules/chat/drafts.mjs');
    const {docs}=compose(session()).data.peek();
    return docs.map(d=>d.text);
  });
  assert.deepEqual(await read(),['[1] 00:00:01.000\n[2] 00:00:03.000\n[3] 00:00:05.000']);
  await remove.nth(1).click();
  assert.deepEqual(await read(),['[1] 00:00:01.000\n[2] 00:00:05.000']);
  await remove.first().click();
  await remove.first().click();
  assert.deepEqual(await read(),[]);
  assert.deepEqual(p.errors,[]);
  await p.context().close();
  console.log('✓',type,'字幕查找、選格、批次取樣、實際像素、時間與字幕分離、移除時重新編號');
});
