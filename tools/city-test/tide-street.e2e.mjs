// Real renderers. Require a changed picture on every restored site in
// both modes, and verify picking by projecting back onto the street.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const dir=process.env.CITY_SHOTS;
const {page,browser,srv,base}=await localBrowser({width:512,height:552},['--enable-unsafe-swiftshader']);
try{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/Shader Error|WebGL: INVALID|VALIDATE_STATUS/.test(m.text()))errors.push(m.text().slice(0,360));});
  await page.goto(base+'/os/city/grid.mjs');
  await page.setContent('<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0"><canvas></canvas></body></html>');
  const ids=await page.evaluate(async()=>{
    const {street}=await import('/os/city/street.mjs');
    const {chart}=await import('/os/city/paper.mjs');
    const {initial}=await import('/os/city/engine.mjs');
    const {initial:trip}=await import('/os/city/tide-engine.mjs');
    const islands=await import('/os/city/tide-street.mjs');
    const {draw,revision,ferry}=await import('/os/city/tide-art.mjs');
    const map=await import('/os/city/tide-grid.mjs');
    const {jobs,installed}=await import('/os/city/tide-work.mjs');
    const canvas=document.querySelector('canvas');
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
    if(!gl)throw Error('geometry tests require WebGL2');
    let batches=0,instances=0;
    for(const name of ['drawArraysInstanced','drawElementsInstanced']){
      const fn=gl[name].bind(gl);
      gl[name]=(...args)=>{batches++;instances+=args.at(-1);return fn(...args);};
    }
    const camera=street(canvas,gl,()=>{throw Error('context lost');},islands);
    const paper=document.createElement('canvas');
    const flat=chart(paper,{...map,draw,keyForDrawing:revision,installed,ferry});
    for(const r of [camera,flat])r.resize(512,552,1);
    const city={...trip(),face:initial().face};
    const scratch=document.createElement('canvas');
    scratch.width=192;scratch.height=192;
    const ctx=scratch.getContext('2d',{willReadFrequently:true});
    const sample=(r,canvas,pose)=>{
      const {x,z}=pose;
      r.paint(pose);
      const pt=r.project(x+2,z-1,0),tap=r.tap(pt.x,pt.y);
      if(tap.x!==x+2||tap.z!==z-1)throw Error('mismatched tap at '+x+','+z);
      ctx.drawImage(canvas,0,0,192,192);
      const pixels=new Uint32Array(ctx.getImageData(0,0,192,192).data.buffer);
      if(new Set(pixels).size<24)throw Error('blank output');
      return pixels;
    };
    const render=(id,clock,done,ride,angle=-.6)=>{
      city.at=map.pins[id].at;city.clock=clock;
      city.done=done?jobs.map(j=>({id:j.id,at:0})):[];
      const {x,z}=ride||map.pins[id];
      const pose={x,z,city,angle,zoom:.78,heading:-.38,stride:0,trail:[],ride,elapsed:0,mode:'street'};
      batches=instances=0;
      return [sample(camera,canvas,pose),sample(flat,paper,pose)];
    };
    window.capture=(id,clock,ride)=>{
      const before=render(id,clock,false,ride),after=render(id,clock,true,ride);
      const changes=before.map((pixels,k)=>pixels.reduce((n,p,i)=>n+(p!==after[k][i]),0));
      return {batches,instances,changes};
    };
    window.islandGroup=()=>{
      const {x,z}=map.pins[0],solo=render(0,240,false);
      city.peers=Array.from({length:15},(_,i)=>({
        ...initial(),x:x-3+i%5*1.4,z:z-2+Math.floor(i/5)*1.6,gesture:i%2?1:undefined
      }));
      const team=render(0,240,false);
      render(0,240,false,null,1.23);
      const back=render(0,240,false);
      city.peers=[];
      const clear=render(0,240,false);
      return solo.map((pixels,k)=>{
        const changed=(a,b)=>a.reduce((n,p,i)=>n+(p!==b[i]),0);
        return [changed(pixels,team[k]),changed(team[k],back[k]),changed(pixels,clear[k])];
      });
    };
    window.cleanup=()=>{camera.dispose();flat.dispose();};
    return jobs.map(j=>j.target.id);
  });
  for(const id of [0,...ids,23,'sail']){
    const r=await page.evaluate(id=>id==='sail'?capture(0,1460,{angle:0,x:67,z:72}):capture(id,id%4===0&&id!==0?4680:240,null),id);
    if(dir)await page.screenshot({path:dir+'/'+(process.env.CHECK_WEBKIT?'wk':'ch')+'-isle-'+id+'.png',scale:'css'});
    console.log(id,JSON.stringify(r));
    assert(r.batches>0&&r.batches<80&&r.instances>0&&r.instances<9000);
    if(ids.includes(id))assert(r.changes.every(n=>n>40),'site '+id+' should visibly change in both modes');
  }
  const changes=await page.evaluate(()=>islandGroup());
  console.log('visitors, return to heading, leave',JSON.stringify(changes));
  for(const [seen,drift,left] of changes){
    assert(seen>40,'the visitors are visible at the harbour');
    assert.equal(drift,0,'returning to the same angle must restore the group');
    assert.equal(left,0,'no guest pixels after everyone leaves');
  }
  await page.evaluate(()=>cleanup());
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
