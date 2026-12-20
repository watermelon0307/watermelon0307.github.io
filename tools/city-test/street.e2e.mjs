// Test the real three-dimensional and fallback renderers on loopback.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const dir=process.env.CITY_SHOTS;
const {browser,page,srv,base}=await localBrowser({width:640,height:660},['--enable-unsafe-swiftshader']);
try{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/Shader Error|WebGL: INVALID|VALIDATE_STATUS/.test(m.text()))errors.push(m.text().slice(0,360));});
  await page.goto(base+'/os/city/grid.mjs');
  await page.setContent('<html><body style="margin:0"><canvas></canvas></body></html>');
  await page.evaluate(async()=>{
    const {street}=await import('/os/city/street.mjs');
    const {chart}=await import('/os/city/paper.mjs');
    const {initial}=await import('/os/city/engine.mjs');
    const {pins}=await import('/os/city/grid.mjs');
    const canvas=document.querySelector('canvas');
    const context=canvas.getContext('webgl2',{antialias:true,alpha:false});
    if(!context)throw Error('geometry tests require WebGL2');
    let batches=0,instances=0;
    for(const name of ['drawArraysInstanced','drawElementsInstanced']){
      const original=context[name].bind(context);
      context[name]=(...args)=>{batches++;instances+=args.at(-1);return original(...args);};
    }
    const camera=street(canvas,context,()=>{window.lost=true;});
    camera.resize(640,660,1);
    const city=initial();
    window.renderDistrict=(id,time,angle,zoom,faced)=>{
      city.at=pins[id].at;city.clock=time;
      const {x,z}=pins[id];
      city.face[10]=faced;
      batches=instances=0;
      camera.paint({city,x,z,angle,zoom,heading:angle,stride:0,trail:[],ride:null});
      const p=camera.project(x+3,z+2,0),to=camera.tap(p.x,p.y);
      return {batches,instances,match:to?.x===x+3&&to?.z===z+2};
    };
    window.flat=()=>{
      camera.dispose();
      const map=document.createElement('canvas');
      document.body.replaceChildren(map);
      const c=chart(map);
      c.resize(640,660,1);
      c.paint({x:99,z:33,city:initial(),elapsed:0,zoom:.75,mode:'street'});
      const p=c.project(103,28);
      return c.tap(p.x,p.y);
    };
  });
  for(const [name,...row] of [['station',0,0,-.65,.82,1],['wheel',31,3600,-.41,.62,0],
    ['tower',46,4850,-.72,.62,3],['garden',36,670,-.49,.84,2]]){
    const r=await page.evaluate(row=>renderDistrict(...row),row);
    console.log(name,JSON.stringify(r));
    assert.equal(r.match,true);assert.ok(r.batches>0&&r.batches<80);assert.ok(r.instances<9000);
    if(dir)await page.screenshot({path:dir+'/'+name+'.png'});
  }
  assert.deepEqual(await page.evaluate(()=>window.flat()),{x:103,z:28});
  if(dir)await page.screenshot({path:dir+'/chart.png'});
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
