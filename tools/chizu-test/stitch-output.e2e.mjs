import assert from 'node:assert/strict';
import {withBrowser} from './browser.mjs';
import {makeScenes} from './stitch-scenes.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/scan',reduced:true});
  const traffic=[];
  p.on('request',r=>{if(r.method()==='POST')traffic.push(r.url());});
  await p.evaluate(makeScenes);
  const metrics=await p.evaluate(async()=>{
    const {intake}=await import('/chizu/modules/scan/stitch/input.mjs');
    const {decode}=await import('/chizu/modules/scan/image.mjs');
    const {blank,dimensions,replace,changeJoin}=await import('/chizu/modules/scan/stitch/layout.mjs');
    const {render,plan,defaults}=await import('/chizu/modules/scan/stitch/output.mjs');
    const {unzip}=await import('/chizu/fmt/zip.mjs');
    const {expected,W,H,canvas,files,transpose}=stitchScene;
    const read=(f,target=blank())=>intake(target,f,()=>true,new AbortController().signal,()=>{});
    const doc=await read([files[2],files[0],files[1]],{...blank(),chat:true});
    const art=dimensions(doc),want=expected.getContext('2d').getImageData(0,0,W,expected.height).data;
    const stats={size:[art.width,art.height],joins:Object.values(doc.guesses).filter(r=>r.matched).map(r=>r.offset)};
    const draw=async(a,config={})=>{
      const out=plan(a,{...defaults(),...config});
      return render(a,out);
    };
    const pixels=async blob=>decode(blob,(pic,w,h)=>{
      const g=canvas(w,h).getContext('2d');g.drawImage(pic,0,0);
      return g.getImageData(0,0,w,h).data;
    });
    const mismatch=a=>a.length!==want.length?-1:a.reduce((n,v,i)=>n+(v===want[i]?0:1),0);
    const result=await draw(art);
    stats.name=result.name;
    stats.mismatch=mismatch(await pixels(result));
    const separate=await draw(art,{split:'219'});
    const zip=unzip(new Uint8Array(await separate.arrayBuffer()));
    const whole=new Uint8Array(want.length);
    let off=0;
    for(const name of Object.keys(zip).sort()){
      const pix=await pixels(new Blob([zip[name]],{type:'image/png'}));
      if(off+pix.length<=whole.length)whole.set(pix,off);
      off+=pix.length;
    }
    stats.segments=[off===whole.length,Object.keys(zip).length,mismatch(whole)];
    // 非整數比例的拼接線不可留下白邊。分段銳化應與一次輸出相同。
    const flat=canvas(351,513),brush=flat.getContext('2d');
    brush.fillStyle='#535353';brush.fillRect(0,0,351,513);
    const tile=await stitchScene.png(flat);
    const solid=dimensions({...blank(),mode:'vertical',items:doc.items.map(f=>({...f,width:351,height:513,blob:tile}))});
    const fraction=await pixels(await draw(solid,{width:199}));
    // 同一引擎縮小單張時就可能產生色階捨入，拼接必須與三次單張逐像素相同。
    const single=await pixels(await draw(dimensions({...blank(),items:solid.items.slice(0,1)}),{width:199}));
    stats.seam=fraction.length===single.length*3&&fraction.every((v,i)=>v===single[i%single.length]);
    const enhanced={...art,style:{...art.style,sharp:true}};
    const sharp=await pixels(await draw(enhanced));
    const sections=unzip(new Uint8Array(await (await draw(enhanced,{split:'147'})).arrayBuffer()));
    let row=0;
    stats.sharp=true;
    for(const k of Object.keys(sections).sort()){
      const piece=await pixels(new Blob([sections[k]],{type:'image/png'}));
      if(piece.some((v,i)=>v!==sharp[i+row]))stats.sharp=false;
      row+=piece.length;
    }
    // 非整數比例下的分欄、分列、銳化及遮罩須同時成立，不只核對輸出檔的尺寸。
    const obscured=replace(doc,doc.items[0].id,f=>({...f,masks:[{x:55,y:254,w:205,h:70,type:'solid'}]}));
    const sample=dimensions(obscured);
    sample.style={...sample.style,sharp:true};
    const grid={x:[0,140,366],y:[0,288,480,867,1294]},width=249;
    const saved=await pixels(await draw(sample,{width}));
    const segmented=await draw(sample,{width,grid});
    const entries=unzip(new Uint8Array(await segmented.arrayBuffer()));
    const spec=plan(sample,{...defaults(),width,grid});
    const combined=canvas(width,spec.height).getContext('2d');
    let index=0;
    for(const name of Object.keys(entries).sort()){
      const part=spec.parts[index++];
      await decode(new Blob([entries[name]],{type:'image/png'}),im=>combined.drawImage(im,part.left,part.top));
    }
    const merged=combined.getImageData(0,0,width,spec.height).data;
    const joint=combined.getImageData(spec.parts[1].left-1,spec.parts[2].top-1,2,2).data;
    stats.scaled=[index,merged.every((v,i)=>v===saved[i]),joint.every((v,i)=>v===[27,30,35,255][i%4])];
    const rotated=await Promise.all(files.map(transpose));
    const horizontal=await read(rotated);
    const wide=dimensions(horizontal);
    stats.wide=[horizontal.axis,wide.width,wide.height];
    const widePixels=await pixels(await draw(wide));
    let errors=0;
    for(let y=0;y<expected.height;y++)for(let x=0;x<W;x++)for(let k=0;k<4;k++)
      errors+=+(want[4*(y*W+x)+k]!==widePixels[4*(x*expected.height+y)+k]);
    stats.transpose=errors;
    const exact=await read([tile,tile.slice(0,tile.size,tile.type)]);
    stats.blankCopies=dimensions(exact).skipped.length;
    // 取樣未必看得見左上角這顆小點，整張略過前仍須核對原始資料。
    const twin=await decode(files[0],(pic,w,h)=>{
      const page=canvas(w,h),ink=page.getContext('2d');
      ink.drawImage(pic,0,0);
      ink.fillStyle='#ff0000';ink.fillRect(0,0,2,2);
      return stitchScene.png(page);
    });
    stats.cornerChange=dimensions(await read([files[0],twin])).height;
    const withDuplicate=await read([files[0],files[0],files[1],files[2]]);
    const hide=replace(withDuplicate,withDuplicate.items[1].id,f=>({...f,masks:[{x:55,y:484,w:205,h:53,type:'solid'}]}));
    const masked=await draw(dimensions(hide));
    const redacted=await pixels(masked);
    let opaque=0;
    for(let x=55;x<260;x++)for(let y=484;y<537;y++){
      const i=4*(y*W+x);
      if(redacted[i]===27&&redacted[i+1]===30&&redacted[i+2]===35&&redacted[i+3]===255)opaque++;
    }
    stats.redacted=[dimensions(hide).skipped.length,opaque];
    const {addMasks}=await import('/chizu/modules/scan/stitch/masks.mjs');
    const linked=addMasks(withDuplicate,[{index:1,x:55,y:484,w:205,h:53}],'solid');
    const unrolled=await pixels(await draw(dimensions({...linked,mode:'vertical'})));
    // 保留整張、重複原件及跨接縫的三份內容都要被遮蔽。
    let safe=0;
    for(const start of [484,H+484,H*2+484-343]){
      for(let x=55;x<260;x++)for(let y=start;y<start+53;y++){
        const i=4*(y*W+x);
        if(unrolled[i]===27&&unrolled[i+1]===30&&unrolled[i+2]===35&&unrolled[i+3]===255)safe++;
      }
    }
    stats.linked=safe;
    stats.restored=dimensions(changeJoin(withDuplicate,0,{tail:0,head:0})).height;
    const {slices}=await import('/chizu/modules/scan/stitch/breaks.mjs');
    const {readerPlan}=await import('/chizu/modules/scan/stitch/output.mjs');
    const {pagesFor}=await import('/chizu/modules/scan/stitch/reader.mjs');
    // 故意讓置中分頁點穿過一段密集的黑色直畫。分頁後，每一列都要能拼回原圖。
    const page=canvas(240,3000),pg=page.getContext('2d');
    pg.fillStyle='#fff';pg.fillRect(0,0,240,3000);
    pg.fillStyle='#202020';
    for(let i=10;i<=222;i+=6)pg.fillRect(i,1420,2,106);
    pg.fillStyle='#3c768a';pg.fillRect(4,1650,211,56);
    const src=dimensions(await read([new File([await stitchScene.png(page)],'test.png',{type:'image/png'})]));
    const auto=readerPlan(src,defaults()),fixed=readerPlan(src,{...defaults(),split:'1500'});
    const autoParts=[],fixedParts=[];
    for await(const part of slices(src,auto,()=>true))autoParts.push(part);
    for await(const part of slices(src,fixed,()=>true))fixedParts.push(part);
    const pieces=await pagesFor(src,auto,()=>true,()=>{});
    const target=canvas(240,3000).getContext('2d');
    let y=0;
    for(const piece of pieces){
      await decode(piece.blob,image=>target.drawImage(image,0,y));
      y+=piece.height;
    }
    const all=pg.getImageData(0,0,240,3000).data,after=target.getImageData(0,0,240,3000).data;
    stats.pages=[fixedParts[0].h,autoParts[0].h,autoParts[1].top,y,all.every((v,i)=>v===after[i])];
    stats.formats=[];
    for(const format of ['jpg','webp','pdf']){
      if(format==='webp'&&!canvas(1,1).toDataURL('image/webp').startsWith('data:image/webp'))continue;
      const file=await draw(art,{format,width:'183',quality:'hd'});
      stats.formats.push(file.type);
      if(format==='pdf'){
        const text=new TextDecoder('latin1').decode(await file.arrayBuffer());
        stats.pdf=[text.startsWith('%PDF-1.4'),(text.match(/\/Subtype \/Image/g)||[]).length,!text.includes('private-')];
      }
    }
    let calls=0;
    try{await render(art,plan(art,{...defaults(),split:80}),()=>++calls<5);}
    catch(e){stats.cancel=e.name;}
    return stats;
  });
  console.log(JSON.stringify(metrics));
  assert.deepEqual(metrics.size,[366,1294]);
  assert.deepEqual(metrics.joins.sort((a,b)=>a-b),[331,343]);
  assert.equal(metrics.name,'long-stitch.png');
  const [manual,first,next,total,accurate]=metrics.pages;
  assert.equal(manual,1500);
  assert.ok(first>1526&&first<1540);
  assert.deepEqual([next,total,accurate],[first,3000,true]);
  assert.equal(metrics.mismatch,0);
  assert.deepEqual(metrics.segments,[true,6,0]);
  assert.deepEqual(metrics.scaled,[8,true,true]);
  assert.deepEqual(metrics.wide,['x',1294,366]);
  assert.equal(metrics.transpose,0);
  assert.equal(metrics.seam,true);assert.equal(metrics.sharp,true);
  assert.deepEqual(metrics.redacted,[1,205*53]);
  assert.equal(metrics.restored,1914);
  assert.equal(metrics.linked,205*53*3);
  assert.equal(metrics.blankCopies,1);
  assert.equal(metrics.cornerChange,1240);
  assert.ok(metrics.formats.includes('image/jpeg')&&metrics.formats.includes('application/pdf'));
  assert.deepEqual(metrics.pdf,[true,3,true]);
  assert.equal(metrics.cancel,'AbortError');
  assert.deepEqual(traffic,[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 截圖自動排序、縱橫接縫、連拍遮罩、PNG 像素、ZIP 重組、其他格式與停止');
});
