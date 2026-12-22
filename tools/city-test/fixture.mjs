// Actual Voyage frame, bridge and in-page SQLite. Test profiles are local.
import {withAngel} from '../check/angel-fixture.mjs';
import assert from 'node:assert/strict';
const wk=process.env.CHECK_WEBKIT==='1',dir=process.env.CITY_SHOTS;
export const withCoast=(act,{motion=false}={})=>withAngel(async(page,base)=>{
  page.setDefaultTimeout(10500);
  if(!motion)await page.emulateMedia({reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{console.log('error',e.message.slice(0,180));errors.push(e.message);});

  const f=page.frameLocator('iframe[src*="Voyage.html"]').last(),q=s=>f.locator(s);
  const wait=()=>q('#voyage[aria-busy=false]:not([hidden])').waitFor();
  const paint=()=>q('#coast:not([hidden]):is([data-mode="3d"],[data-mode="flat"])').waitFor();
  const hit=el=>wk?el.tap():el.click();
  const shot=async name=>{if(dir)await page.screenshot({path:dir+'/'+(wk?'wk':'ch')+name+'.png',scale:'css'});};
  async function click(s){
    try{await wait();await hit(q(s).first());await wait();}
    catch(e){
      console.log('failed',s,(await q('#voyage').innerText()).slice(0,500));
      await shot('failed');throw e;
    }
  }
  const button=(key,id,where='')=>where+'[data-city="'+key+'"]'+(id!=null?'[data-key="'+id+'"]':'');
  const use=(key,id,where='')=>click(button(key,id,where));
  const panel=(key,id)=>use(key,id,'#city-sheet ');
  const dock=key=>use(key,null,'.ct-dock ');
  const target=await page.evaluate(async()=>{
    angelAdd('coast-a',{persona:'PRIVATE_SCOPE'});
    const {cid,born}=(await api('core/voyage')).actors.find(o=>o.cid==='coast-a');
    const {created,line}=await api('core/voyage/create',{cid,born,title:'海岸之行',confirm:true,key:crypto.randomUUID()});
    WarmthOS.nav('Voyage.html',{});
    return {created,line,cid,born};
  });
  const read=()=>page.evaluate(o=>api('core/voyage/coast',o),target);
  const at=async n=>{await q('#coast[data-revision="'+n+'"]').waitFor();await wait();};
  const skip=async()=>{
    assert(!(await q('#city-motion').isVisible()));
    await q('#city-motion').waitFor({state:'hidden'});
  };
  await click('[data-act="open"][data-id="'+target.line+'"]');await shot('pass');
  const open=async()=>{await click('[data-act="coast"]');await paint();};
  await open();
  await shot('start');
  await at(0);
  console.log('mode',await q('#coast').getAttribute('data-mode'));
  try{
    await act({page,base,wk,errors,f,q,wait,hit,shot,click,button,use,panel,dock,target,read,at,skip,open,paint});
  }catch(e){
    await shot('failed');
    console.log((await q('#voyage').innerText()).slice(0,600));
    throw e;
  }
  assert.equal(await page.evaluate(()=>sim.calls),0);
  assert.deepEqual(errors,[]);
},{width:390,height:844});
