// Verify that delayed local image decoding cannot attach an image to another
// note, a removed block, a newly locked note or a superseded selection.
import assert from 'node:assert/strict';
import {withNotes} from './notes-fixture.mjs';

async function beforeLaunch(page){
  await page.evaluate(()=>{
    const db=JSON.parse(localStorage.getItem('warmth.notes'));
    const sample=color=>{
      const tile=document.createElement('canvas');
      tile.width=30;tile.height=20;
      const g=tile.getContext('2d');
      g.fillStyle=color;g.fillRect(0,0,30,20);
      return tile.toDataURL('image/jpeg',.75);
    };
    // Repeated block IDs across different notes can arise from a duplicated note.
    for(const [index,n] of db.notes.entries()){
      if(index>3)continue;
      const id='fixture_'+index;
      n.blocks.push({id:'shared',t:'img',src:'img:'+id,ar:1.5,cap:''});
      localStorage.setItem('warmth.notes.img.'+id,sample(['#b23a42','#23885b','#839ea9','#f7771a'][index]));
    }
    localStorage.setItem('warmth.notes',JSON.stringify(db));
    window.photoFixture=[sample('#d5a136'),sample('#5947a3')];
  });
  await page.addInitScript(()=>{
    // WebKit may invoke an init script twice in the same frame world.
    // Install exactly one wrapper so two real getItem calls still count twice.
    if(window===top || Array.isArray(window.readKeys))return;
    window.readKeys=[];
    const get=Storage.prototype.getItem;
    Storage.prototype.getItem=function(k){
      if(String(k).includes('warmth.notes.img.'))window.readKeys.push(String(k).split('warmth.notes.img.').at(-1));
      return get.call(this,k);
    };
  });
}
const width=Number(process.env.NOTE_WIDTH||390);
const probe=process.env.NOTE_PHOTO_PROBE==='1';
await withNotes({count:6,privacy:true,beforeLaunch,width},async({page,frame,home,launch})=>{
  const reads=()=>frame.evaluate(()=>window.readKeys);
  const initialReads=await reads();
  const photos=await page.evaluate(()=>window.photoFixture);
  const src=idx=>frame.evaluate(i=>WOS.instance().note('probe_'+i).blocks.find(b=>b.id==='shared')?.src,idx);
  const open=async idx=>{
    await frame.evaluate(i=>WOS.instance().openNote('probe_'+i),idx);
    await frame.waitForFunction(i=>WOS.instance().state.nid==='probe_'+i && !!document.getElementById('nimg-shared'),idx);
  };
  const image=frame.locator('button[aria-label="更換圖片"]');
  const input=frame.locator('#nimg-shared');
  const choose=async idx=>{
    const file={name:'tile-'+idx+'.jpg',mimeType:'image/jpeg',buffer:Buffer.from(photos[idx].split(',')[1],'base64')};
    await input.setInputFiles(file);
  };
  const show=()=>image.evaluate(e=>e.style.backgroundImage);
  const keys=()=>frame.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('warmth.notes.img.')).sort());
  const originalKeys=await keys();
  const finish=async index=>{
    await frame.evaluate(([index,u])=>window.delayed[index](u,1.5),[index,photos[index%2]]);
    await frame.evaluate(()=>WOS.instance().flushNotes());
  };
  await open(0);
  assert.match(await show(),/^url\("data:image\/jpeg;base64,/);
  const firstReads=await reads();
  await frame.evaluate(()=>{
    const editor=WOS.instance();
    window.delayed=[];
    window.originalReader=editor.readImg;
    editor.readImg=(_input,_max,cb)=>window.delayed.push(cb);
  });
  await choose(0);
  await open(3);
  await finish(0);
  const moved=await src(3);
  console.log(JSON.stringify({initialReads,firstReads,changedOtherNote:moved!=='img:fixture_3',
    addedStorageKey:(await keys()).length>originalKeys.length}));
  if(probe)return;
  assert.deepEqual(initialReads,[],'opening the library must not fetch any attachment, including locked or deleted ones');
  assert.deepEqual(firstReads,['fixture_0']);
  assert.equal(moved,'img:fixture_3');
  assert.equal(await src(0),'img:fixture_0');
  assert.deepEqual(await keys(),originalKeys);
  assert.deepEqual(await reads(),['fixture_0','fixture_3']);
  await frame.locator('[aria-label="圖說"]').fill('改圖說不需重讀圖片');
  assert.deepEqual(await reads(),['fixture_0','fixture_3']);

  // The older of two simultaneous choices for one block must never overwrite the last.
  await choose(1);await choose(0);
  await finish(2);
  const updated=await src(3);
  assert.notEqual(updated,'img:fixture_3');
  await finish(1);
  assert.equal(await src(3),updated);
  const updatedURI=await frame.evaluate(k=>localStorage.getItem('warmth.notes.img.'+k.slice(4)),updated);
  assert.equal(updatedURI,photos[0]);
  assert.ok((await show()).includes(photos[0]));
  const kept=await keys();
  assert.equal(kept.length,originalKeys.length+1);

  // An edit route can be hidden and reused by the OS before an earlier read resolves.
  await choose(1);
  await home();
  await finish(3);
  const resumed=await launch();
  assert.equal(resumed.frame,frame);
  assert.equal(await src(3),updated);
  assert.deepEqual(await keys(),kept);
  await choose(0);
  await frame.evaluate(()=>{
    const ed=WOS.instance();
    ed.updNote(ed.state.nid,n=>n.blocks=n.blocks.filter(b=>b.id!=='shared'));
    ed.flushNotes();
  });
  await finish(4);
  assert.deepEqual(await keys(),kept);
  assert.equal(await src(3),undefined);

  // A locked note stays unread until explicit local PIN confirmation.
  await frame.evaluate(()=>WOS.instance().openNote('probe_1'));
  const modal=frame.locator('[role="dialog"][aria-label="私密筆記"]');
  const prompt=async ph=>frame.waitForFunction(ph=>WOS.instance().state.lock?.ph===ph,ph);
  await prompt('set');
  assert.ok(!(await reads()).includes('fixture_1'));
  for(const ph of ['set','confirm']){
    await prompt(ph);
    for(const d of '5876')await modal.getByRole('button',{name:d,exact:true}).click();
  }
  await frame.waitForFunction(()=>WOS.instance().state.nid==='probe_1');
  assert.match(await show(),/^url\("data:image\/jpeg;base64,/);
  assert.equal((await reads()).filter(k=>k==='fixture_1').length,1);
  assert.ok(!(await reads()).includes('fixture_2'));
  await choose(1);
  await home();
  await finish(5);
  assert.equal((await launch()).frame,frame);
  assert.equal(await src(1),'img:fixture_1');
  assert.deepEqual(await keys(),kept);
  assert.ok(await frame.evaluate(()=>!WOS.instance().state.unlocked && !document.getElementById('nimg-shared')));

  // A real JPEG still decodes, resizes and persists to the intended public note.
  await open(0);
  await frame.evaluate(()=>WOS.instance().readImg=window.originalReader);
  await choose(1);
  await frame.waitForFunction(()=>WOS.instance().note('probe_0').blocks.some(b=>b.t==='img'&&b.src!=='img:fixture_0'));
  const last=await src(0);
  await frame.evaluate(()=>WOS.instance().flushNotes());
  await frame.goto(frame.url(),{waitUntil:'domcontentloaded'});
  await frame.waitForFunction(()=>!!window.WOS?.instance()?.state?.db);
  assert.deepEqual(await reads(),[]);
  await open(0);
  assert.equal(await src(0),last);
  assert.match(await show(),/^url\("data:image\/jpeg;base64,/);
  assert.ok(!(await reads()).includes('fixture_1'));
  console.log('Notes attachment reads, stale selection, removal, lock, real image decode and reload passed at',width);
});
