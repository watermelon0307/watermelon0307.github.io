import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {makeScenes} from './stitch-scenes.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/scan?tool=stitch',size:'phone',reduced:true});
  const desk=p.locator('.ls-page'),size=desk.locator('.ls-size small');
  const tap=name=>desk.getByRole('button',{name,exact:true}).last().click();
  p.setDefaultTimeout(30000);
  const ready=async()=>{
    await desk.locator('.ls-art canvas:not([hidden])').first().waitFor();
    await desk.locator('[role=status]').waitFor({state:'detached'});
    assert.deepEqual(await overflow(p),[]);
  };
  await desk.locator('.ls-start').waitFor();
  await p.evaluate(makeScenes);
  await p.evaluate(()=>{
    const event=new Event('drop',{bubbles:true,cancelable:true});
    const files=[2,0,1].map((n,i)=>new File([stitchScene.files[n]],'file-'+i+'.png',{type:'image/png'}));
    Object.defineProperty(event,'dataTransfer',{value:{files}});
    document.querySelector('.ls-desk').dispatchEvent(event);
  });
  await ready();
  assert.equal(await size.innerText(),'366 × 1294');
  await tap('復原');await ready();
  assert.notEqual(await size.innerText(),'366 × 1294');
  await tap('排序');await tap('智能排序');await ready();
  assert.equal(await size.innerText(),'366 × 1294');
  await tap('反轉順序');await ready();
  await tap('智能排序');await ready();
  assert.equal(await size.innerText(),'366 × 1294');
  const info=await p.evaluate(async()=>{
    const {byContent}=await import('/chizu/modules/scan/stitch/sort.mjs');
    const {blank,dimensions}=await import('/chizu/modules/scan/stitch/layout.mjs');
    const {intake}=await import('/chizu/modules/scan/stitch/input.mjs');
    const {addMasks}=await import('/chizu/modules/scan/stitch/masks.mjs');
    const {files,transpose,canvas,png}=stitchScene;
    const ctl=new AbortController(),live=()=>!ctl.signal.aborted;
    const mixed=[files[2],files[0],files[1],files[0]];
    const read=async list=>intake(blank(),list,live,ctl.signal,()=>{},false);
    const raw=await read(mixed),target=addMasks(raw,[{index:1,x:20,y:449,w:45,h:22}],'solid');
    const next=await byContent(target,live,ctl.signal);
    const result=dimensions(next);
    const rotated=await byContent(await read(await Promise.all(mixed.slice(0,3).map(transpose))),live,ctl.signal);
    const wide=dimensions(rotated);
    const incompatible=await read([files[1],new File([await png(canvas(240,340))],'other.png',{type:'image/png'}),files[0]]);
    const unknown=await byContent(incompatible,live,ctl.signal);
    let stopped;ctl.abort();
    try{await byContent(raw,live,ctl.signal);}catch(e){stopped=e.name;}
    return {order:next.items.map(f=>raw.items.indexOf(raw.items.find(g=>g.id===f.id))),counts:next.items.map(f=>f.masks.length),
      height:result.height,skipped:result.skipped.length,wide:[wide.width,wide.height],unknown,stopped};
  });
  assert.deepEqual(info,{order:[1,3,2,0],counts:[1,1,1,0],height:1294,skipped:1,wide:[1294,366],unknown:null,stopped:'AbortError'});
  assert.deepEqual(p.errors,[]);
  console.log('✓ 內容排序、撤銷回到檔名順序、手動重排、橫向、去重和遮罩連動');
});
