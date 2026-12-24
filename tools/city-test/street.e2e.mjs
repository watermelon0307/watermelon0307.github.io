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
    let batches=0,instances=0,colours=0;
    const {InstancedMesh}=await import('/vendor/three/three.min.js');
    const paint=InstancedMesh.prototype.setColorAt;
    InstancedMesh.prototype.setColorAt=function(...args){
      colours++;
      return paint.apply(this,args);
    };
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
      batches=instances=colours=0;
      camera.paint({city,x,z,angle,zoom,heading:angle,stride:0,trail:[],ride:null});
      const p=camera.project(x+3,z+2,0),to=camera.tap(p.x,p.y);
      return {batches,instances,colours,match:to?.x===x+3&&to?.z===z+2};
    };
    window.crowd=(size,angle,change='')=>{
      city.peers=Array.from({length:size},(_,i)=>{
        const face=initial().face;face[0]=i%6;face[2]=i%8;face[8]=i%4;face[9]=i%8;face[10]=i%4;
        return {face,x:99+(i%4-1.5)*1.86,z:33+(Math.floor(i/4)-1.5)*1.86,gesture:i%2?2:undefined};
      });
      if(change==='move')city.peers.at(-1).x+=1;
      if(change==='look')city.peers[0].face[10]=3;
      if(change==='hello')city.peers[0].gesture=1;
      return window.renderDistrict(0,400,angle,1.5,2);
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
  const count=async(size,angle=-.47,change)=>page.evaluate(args=>crowd(...args),[size,angle,change]);
  const solo=await count(0),group=await count(7),spin=await count(7,-.81);
  console.log('solo, eight, orbit',JSON.stringify([solo,group,spin]));
  if(dir)await page.screenshot({path:dir+'/team.png'});
  assert(group.instances>solo.instances+280&&group.match&&spin.match);
  assert.ok(group.batches<=solo.batches+6&&spin.batches<=solo.batches+6,'peer silhouettes must share draw calls');
  assert.equal(group.instances,spin.instances);
  const full=await count(15),orbit=await count(15,-.81),move=await count(15,-.81,'move');
  const look=await count(15,-.81,'look'),wave=await count(15,-.81,'hello'),rest=await count(15,-.81);
  console.log('sixteen, orbit, walking, hat, wave, rest',JSON.stringify([full,orbit,move,look,wave,rest]));
  assert(full.instances>group.instances+320&&full.batches<=solo.batches+6);
  for(const step of [orbit,move,rest]){
    assert.equal(step.instances,full.instances);
    assert.equal(step.batches,full.batches);
    assert(step.match);
  }
  assert.equal(full.colours,full.instances-solo.instances);
  assert(look.instances>full.instances&&look.colours>0);
  assert(wave.colours>0&&rest.colours>0);
  const empty=await count(0);
  assert.equal(empty.instances,solo.instances,'all peer instances disappear on revocation');
  assert.equal(empty.batches,solo.batches);
  assert(empty.match);
  assert.equal(spin.colours,0,'rotating around seven visitors reuses their outfits');
  assert.equal(orbit.colours,0,'rotating around fifteen visitors reuses their outfits');
  assert.equal(move.colours,0,'walking requires no colour writes');
  assert.deepEqual(await page.evaluate(()=>window.flat()),{x:103,z:28});
  if(dir)await page.screenshot({path:dir+'/chart.png'});
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
