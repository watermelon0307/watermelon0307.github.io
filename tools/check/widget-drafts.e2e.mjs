// Open the shipped app with real WARMTH Core and SQLite. Another writer
// saves via the same local API while the foreground draft remains open.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { localBrowser } from './browser-fixture.mjs';

const width=Number(process.env.WIDGET_WIDTH||390);
const {browser,page,base,srv}=await localBrowser({width,height:width<=340?640:844});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
let frame;
async function capture(name){
  const dir=process.env.WIDGET_SHOTS;
  if(!dir)return;
  await mkdir(dir,{recursive:true});
  await page.screenshot({path:dir+'/'+name+'-'+width+'-'+(process.env.CHECK_WEBKIT?'wk':'cr')+'.png',scale:'css'});
}
const call=body=>page.evaluate(async body=>{
  const r=await fetch('/api/core/widgets'+(body?'':'?desk=d1'),body?
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  if(!r.ok)throw Error('widget response '+r.status);
  return await r.json();
},body);
const write=async(revision,items)=>(await call({op:'layout',desk:'d1',revision,items})).board;
const q=s=>frame.locator(s);
const click=(cmd,key)=>q('[data-do="'+cmd+'"]'+(key?'[data-kind="'+key+'"]':'')).click();
const ready=()=>q('#panel[aria-busy=false] #grid article').first().waitFor();
const order=()=>q('#grid article').evaluateAll(nodes=>nodes.map(x=>x.dataset.id));
const pick=(kind,side)=>q('input[data-choice="'+kind+'"][value="'+side+'"]').check();
const board=async()=> (await call()).board;
const label='放學前完成讀書筆記';
const verify=async()=>{
  assert.equal(await frame.evaluate(()=>{
    const dialog=document.querySelector('dialog');
    return [dialog,document.querySelector('main'),document.body]
      .some(x=>x.scrollWidth>x.clientWidth+1);
  }),false,'horizontal overflow');
  assert.equal((await q('body').textContent()).includes(label),false);
};
const current=async()=>{
  await click('save');
  await q('aside.error').waitFor();
  await q('[data-do=compare]').scrollIntoViewIfNeeded();
  if((await board()).revision===1)await capture('stale');
  await click('compare');
  await q('dialog[open] #changes').waitFor();
  await ready();
  await verify();
};
async function run(){
  await page.addInitScript(()=>{
    if(top!==self)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.livewall':'off',
      yowen_session:JSON.stringify({id:'widget_test',login:'widgets',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  const open=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible&&window.YWVecMemApp,null,{timeout:45000});
    await page.evaluate(()=>WarmthOS.nav('Widgets.html'));
    const el=await page.locator('.wos-win.top.ready[data-page="Widgets"] iframe').elementHandle({timeout:18000});
    frame=await el.contentFrame();
    await ready();
  };
  await open();
  await page.evaluate(async name=>{
    const t=Date.now();
    YWVecMemApp.db.run('INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES(?,?,?,?,?,?)',
      'favorite',name,'private',t+3600000,'me',t);
    await __yuwenLocal.flush();
  },label);
  await click('allow','tasks');await click('grant','tasks');
  await frame.getByText(label,{exact:true}).waitFor();
  const [clock,month,agenda,tasks]=(await board()).items;
  const files={kind:'files',size:'m'},stage={kind:'stage',size:'m'};
  await capture('start');
  await click('edit');
  await q('[data-size-of=clock]').selectOption('m');
  await click('add','stage');
  const original=await order();
  const v1=await write(0,[{...clock,size:'l'},tasks,agenda,files]);
  await current();
  assert.deepEqual(await order(),original);
  assert.ok(await q('[data-do=use-merge]').isDisabled());
  assert.equal(await q('input:checked').count(),0);
  await capture('choices');
  await pick('clock','draft');
  assert.ok(await q('[data-do=use-merge]').isEnabled());
  await capture('compare');
  await verify();
  await click('close');
  assert.deepEqual(await board(),v1);
  assert.deepEqual(await order(),original);
  await click('compare');
  await pick('clock','saved');
  const v2=await write(1,[{...clock,size:'l'},{...tasks,size:'l'},agenda,files]);
  await click('use-merge');
  await q('dialog[open]').waitFor({state:'detached'});
  await q('aside.error').waitFor();
  assert.deepEqual(await order(),original,'a second change cannot rebase a stale decision');
  assert.deepEqual(await board(),v2);
  await click('compare');await pick('clock','draft');await click('use-merge');
  await q('dialog[open]').waitFor({state:'detached'});await ready();
  const selected=[{...clock,size:'m'},{...tasks,size:'l'},agenda,files,stage];
  assert.deepEqual(await order(),selected.map(x=>x.kind));
  assert.deepEqual(await board(),v2,'use in draft does not write');
  assert.equal(await q('[data-size-of=clock]').inputValue(),'m');
  assert.equal(await q('[data-size-of=tasks]').inputValue(),'l');
  assert.equal(await q('[data-id=month]').count(),0);
  await verify();await capture('draft');
  await click('save');await ready();
  await frame.getByText(label,{exact:true}).waitFor();
  await capture('saved');
  const v3=await board();
  assert.equal(v3.revision,3);
  assert.deepEqual(v3.items,selected);
  assert.equal((await call()).allowed.tasks,true);
  assert.equal((await call()).allowed.files,false);
  console.log('✓ Preserved local ordering, grant isolation, sizes, additions and removals across two intervening writes');

  await click('edit');await click('before','tasks');
  const [a,b,c,d,e]=selected;
  const v4=await write(3,[a,c,b,d,e]);
  for(const lang of ['en','ja','ko','zh-Hans','zh-Hant']){
    await frame.evaluate(lang=>WarmthI18n.setLang(lang),lang);
    await current();
    assert.equal(await q('[data-choice=order]').count(),2);
    await pick('order','saved');await verify();
    await pick('order','draft');await verify();
    if(lang!=='zh-Hant')await click('close');
  }
  await capture('order');
  await click('use-merge');await ready();
  assert.deepEqual(await board(),v4);
  await click('save');await ready();
  await page.evaluate(()=>__yuwenLocal.flush());
  await open();
  const v5=await board();
  assert.equal(v5.revision,5);
  assert.deepEqual(v5.items,[b,a,c,d,e]);
  assert.deepEqual(await order(),v5.items.map(x=>x.kind));
  assert.ok(!JSON.stringify(v5).includes(label));
  // A full restore on another device may bring a different ordering
  // with exactly the same revision number. Use the app's actual SQLite
  // to reproduce that state without an extra revision bump.
  await click('edit');
  await q('[data-size-of=files]').selectOption('l');
  const remote=[b,a,c,{...d,size:'s'},e];
  await page.evaluate(async items=>{
    const db=YWVecMemApp.db,doc=db.getSetting('core.widgets.v1')
    doc.boards.find(row=>row.id==='d1').items=items
    db.setSetting('core.widgets.v1',doc)
    await __yuwenLocal.flush()
  },remote);
  await current();
  assert.deepEqual((await board()).items,remote);
  assert.equal((await board()).revision,v5.revision);
  await pick('files','draft');
  await click('use-merge');
  await ready();
  await click('cancel');
  await click('discard');
  await ready();
  assert.deepEqual((await board()).items,remote);
  await click('edit');
  await click('remove','files');
  const fresh=await write(5,[b,a,{...c,size:'s'},remote[3],e]);
  await current();
  assert.equal(await q('input[data-choice]').count(),0);
  assert.ok(await q('[data-do=use-merge]').isEnabled());
  await click('use-merge');await ready();
  assert.deepEqual(await board(),fresh);
  assert.deepEqual(await order(),[b.kind,a.kind,c.kind,e.kind]);
  assert.equal(await q('[data-size-of=agenda]').inputValue(),'s');
  await click('save');await ready();
  assert.equal((await board()).revision,7);
  assert.deepEqual((await board()).items,[b,a,{...c,size:'s'},e]);
  assert.equal((await call()).allowed.files,false);
  assert.equal((await call()).allowed.tasks,true);
  console.log('✓ Equal counter but different contents rejected, discard leaves the saved board unchanged, compatible changes merge separately');
  assert.deepEqual(errors,[]);
  console.log('✓ Five languages, contradictory order reviewed, final save survived reload',width);
}
try{await run()}catch(e){
  console.error(await frame?.evaluate(()=>document.body.innerText.slice(0,260)).catch(()=>null),errors);
  await capture('failed');throw e;
}finally{await browser.close();srv.close()}
