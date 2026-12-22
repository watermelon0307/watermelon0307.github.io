import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createAccount,withDevices} from './live-devices.mjs';
const items=process.argv[2]==='items';
const history=items||process.argv[2]==='history';
const notes=!items&&(history||process.env.MERGE_NOTES_LAYOUT==='1');
const historyButton=items?'hist-items':'hist-notes';
const account=await createAccount();
const name='長い原稿と線条稿'.repeat(10);
const title='光と影の物語'.repeat(14);
const cloud='<script>line</script>\n'+('A'.repeat(127)+'\n').repeat(40);
const id=randomUUID();
const put=(d,text,edit=false)=>notes?d.page.evaluate(({id,title,text})=>{
  const note={id,title,del:0,lock:false,arch:false,blocks:[{id:'from',t:'p',v:text}]};
  localStorage.setItem('warmth.notes',JSON.stringify({v:2,notes:[note],tags:[],tpls:[],folders:[]}));
},{id,title,text}):d.page.evaluate(async data=>{
  const out=await fetch('/api/core/files',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
  if(!out.ok)throw Error('FILE');
},edit?{op:'edit',id,rev:1,text}:{op:'create',kind:'text',id,title,text});
const enable=d=>d.page.evaluate(async()=>{await YWCloud.enable();return YWCloud.status().state;});
const dimensions=[[320,612],[390,844],[740,355],[768,1024],[1240,770]];
const languages=['zh-Hant','zh-Hans','ja','ko','en'];
let checked=0;
async function fits(dialog,context) {
  const report=await dialog.evaluate(d=>{
    const rect=d.getBoundingClientRect();
    const foot=d.querySelector('footer').getBoundingClientRect();
    const problems=[];
    for(const el of d.querySelectorAll('article, .panels,.copy, summary, button, header, footer, .note-query')){
      if(el.scrollWidth>el.clientWidth+1)problems.push(el.tagName+' '+el.className);
    }
    if(rect.left<0||rect.right>innerWidth+1||rect.top<0||rect.bottom>innerHeight+1)problems.push('dialog');
    if(foot.bottom>rect.bottom+1 || foot.top<rect.top-1)problems.push('actions');
    return problems;
  });
  assert.deepEqual(report,[],context);
  checked++;
}
await withDevices(async open=>{
  const source=await open(account.first,{name:'製作室'});
  await put(source,cloud);
  assert.ok(['idle','pending'].includes(await enable(source)));
  await source.page.waitForFunction(()=>YWCloud.status().state==='idle'&&YWCloud.status().cloud?.rev>=1,null,{timeout:36000});
  if(history){
    await put(source,'Newest, for access checks only',true);
    await source.page.evaluate(()=>YWCloud.syncNow());
    await source.page.waitForFunction(()=>YWCloud.status().state==='idle'&&YWCloud.status().cloud?.rev>=2,null,{timeout:36000});
  }
  await source.page.evaluate(()=>YWCloud.disable());
  for(const phone of [true,false]) {
    const d=await open(await account.signIn(),{phone,width:phone?320:1240,name});
    const p=d.page;
    const dialog=p.locator('#ywcm');
    await put(d,'格納庫の鍵 · <img src=no>');
    assert.equal(await enable(d),'wait');
    for(const lang of languages){
      await p.evaluate(v=>localStorage.setItem('warmth.lang',v),lang);
      if(history){
        await d.click('hist');
        const card=p.locator('#ywcl .hv').last();
        await card.locator('[data-a='+historyButton+']').waitFor();
        for(const [width,height] of dimensions){
          await p.setViewportSize({width,height});
          const ok=await card.evaluate(el=>{
            const box=el.getBoundingClientRect();
            return box.left>=0&&box.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1 &&
              [...el.querySelectorAll('button')].every(b=>b.scrollWidth<=b.clientWidth+1&&b.offsetHeight>=44);
          });
          assert.equal(ok,true,[phone,lang,width,'history list'].join(' '));
          checked++;
        }
        await card.locator('[data-a='+historyButton+']').click();
      }else await d.click(notes?'compare-notes':'compare');
      await dialog.locator('article').waitFor();
      assert.equal(await dialog.getAttribute('lang'),lang);
      await dialog.locator('summary').click();
      await dialog.locator('input[type=checkbox]').check();
      await dialog.locator('.copy').first().waitFor();
      assert.equal(await dialog.locator('.copy').first().textContent(),cloud);
      assert.equal(await dialog.locator('script,img').count(),0);
      for(const [width,height] of dimensions){
        await p.setViewportSize({width,height});
        await p.emulateMedia({colorScheme:width===320||width===1240?'light':'dark'});
        await p.evaluate(()=>document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))));
        await fits(dialog,phone+' '+lang+' '+width+' preview');
        if(lang==='ja'&&phone&&[320,768].includes(width))await d.shot('ja'+width);
      }
      await dialog.locator('[data-do=review]').click();
      for(const [width,height] of dimensions.slice().reverse()){
        await p.setViewportSize({width,height});
        await fits(dialog,phone+' '+lang+' '+width+' review');
      }
      if(notes||items){
        await dialog.locator('[data-do=revise]').click();
        const search=dialog.getByRole('searchbox');
        await search.fill('test with no results');
        await search.press('Enter');
        await dialog.locator('[data-do=reset]').waitFor();
        assert.equal(await dialog.locator('article').count(),0);
        await fits(dialog,phone+' '+lang+' no results');
        await dialog.locator('[data-do=reset]').click();
        assert.equal(await dialog.locator('input:checked').count(),1);
      }
      await p.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      if(history){
        await p.locator('#ywcl.in [data-a='+historyButton+']').last().waitFor();
        assert.equal(await p.evaluate(()=>document.activeElement?.dataset.a),historyButton);
        await d.click('back');
      }
    }
    assert.equal(d.requests.filter(r=>r.path.includes('warmth_save_commit')).length,0);
    await d.page.evaluate(()=>YWCloud.disable());
  }
});
console.log(checked,'layouts, two browsers, five languages, light + dark, no upload');
