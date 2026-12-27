import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/translate',size:'phone'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.tx-page');
  const btn=name=>p.getByRole('button',{name,exact:true});
  const field=name=>p.getByRole('textbox',{name,exact:true});
  async function choose(name,value){
    await btn(name).click();
    await p.getByText(value,{exact:true}).last().click();
    await p.waitForFunction(()=>!document.querySelector('.cz-scrim,.cz-menu'));
  }
  async function file(trigger,name,mimeType,text){
    const event=p.waitForEvent('filechooser');
    await btn(trigger).click();
    await (await event).setFiles({name,mimeType,buffer:Buffer.from(text)});
  }
  async function download(name){
    const event=p.waitForEvent('download');
    await btn(name).click();
    const d=await event;
    return [d.suggestedFilename(),await readFile(await d.path(),'utf8')];
  }
  const s='1\n00:00:04,120 --> 00:00:05,450\nHi\n\n2\n00:00:06,000 --> 00:00:07,650\nSee you';
  await choose('翻譯方式','手動與術語表');
  await choose('原文語言','英文');
  await file('文件與字幕','demo.srt','text/plain',s);
  await p.waitForFunction(()=>document.querySelector('textarea').value.includes('See you'));
  await p.locator('.tx-box summary').click();
  await file('匯入 CSV 或 TMX','terms.csv','text/csv','原文,譯文\nHi,你好\n');
  await p.waitForFunction(()=>document.querySelector('textarea[aria-label=術語表]').value.includes('你好'));
  await btn('建立對照').click();
  await field('譯文 1').waitFor();assert.equal(await field('譯文 1').inputValue(),'你好');
  assert(await btn('下載字幕').isDisabled());
  await field('譯文 2').fill('再見');
  const [name,text]=await download('下載字幕');
  assert.equal(name,'demo-zh-Hant.srt');assert.equal(text,s.replace('Hi','Hi\n你好').replace('See you','See you\n再見'));
  const [,xml]=await download('詞庫 TMX');
  assert.deepEqual(await p.evaluate(async xml=>{
    const {readPairs}=await import('/chizu/modules/translate/pairs.mjs');
    const {glossary}=await import('/chizu/modules/translate/text.mjs');
    return glossary(readPairs(xml,'en','zh-Hant'));
  },xml),[['See you','再見'],['Hi','你好']]);
  await btn('重新編輯原文').click();await btn('取消').last().click();
  assert.equal(await field('譯文 2').inputValue(),'再見');
  await btn('互換語言與內容').click();await btn('互換').last().click();
  await p.waitForFunction(()=>document.querySelector('textarea').value.includes('你好'));
  assert.equal(await field('譯文 2').inputValue(),'See you');
  await btn('存成筆記').click();await p.getByText('已存成筆記',{exact:true}).waitFor();
  const note=await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    const {blocksToText}=await import('/chizu/fmt/blocks.mjs');
    return blocksToText(store.all('note').find(x=>x.title.includes('demo')).blocks);
  });
  assert.match(note,/再見\nSee you/);assert.deepEqual(await overflow(p),[]);
  const result=await p.evaluate(async()=>{
    const {localTranslate}=await import('/chizu/modules/translate/run.mjs');
    const ctr=new AbortController(), rows=[{id:0,source:'one'},{id:1,source:'two'}];
    const result=[];
    const set=(k,v)=>Object.defineProperty(window,k,{configurable:true,value:{availability:async()=>'available',create:async()=>v}});
    set('LanguageDetector',{detect:async()=>[{confidence:.9,detectedLanguage:'en'}],destroy:()=>result.push('detector')});
    set('Translator',{translate:async s=>s+'!',destroy:()=>result.push('done')});
    try{await localTranslate({rows,from:'auto',to:'zh-Hant',signal:ctr.signal,update:x=>{result.push(x);ctr.abort();}});}
    catch(e){result.push(e.name);}
    return result;
  });
  assert.deepEqual(result,['detector',{0:'one!'},'done','AbortError']);
  await p.evaluate(()=>location.hash='#/media');
  await p.waitForSelector('.studio-columns');
  await field('補充文字').fill('Travel diaries');
  await btn('翻譯原文').click();
  await field('翻譯原文').waitFor();assert.equal(await field('翻譯原文').inputValue(),'Travel diaries');
  assert.ok(!p.url().includes('diaries'));
  await p.reload();await field('翻譯原文').waitFor();assert.equal(await field('翻譯原文').inputValue(),'');
  assert.deepEqual(p.errors,[]);
  console.log('✓ 字幕雙語下載、術語匯入匯出、手動校對、反向對照、存筆記、中途取消和單次交接');
});
