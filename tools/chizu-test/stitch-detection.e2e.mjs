import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {withBrowser} from './browser.mjs';

const root=process.env.CHIZU_TESS_FILES;
const got=[];
function respond(path,req,res){
  if(!path.startsWith('/chizu/vendor/tesseract/'))return false;
  const key=path.slice('/chizu/vendor/tesseract/'.length);
  if(!root||req.method!=='GET'||!/^(?:tesseract\.min\.js|worker\.min\.js|core\/tesseract-core(?:-simd)?-lstm\.wasm\.js|lang\/(?:eng|chi_tra)\.traineddata\.gz)$/.test(key)){
    res.writeHead(404);res.end();return true;
  }
  got.push(key);
  const data=readFileSync(join(root,key));
  res.writeHead(200,{'content-length':data.length,'content-type':key.endsWith('.js')?'application/javascript':'application/octet-stream'});
  res.end(data);return true;
}

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/scan?tool=stitch',reduced:true});
  await p.locator('.ls-start').waitFor();
  const traffic=[];
  p.on('request',r=>{if(r.method()!=='GET')traffic.push(r.url());});
  const stats=await p.evaluate(async packed=>{
    const {detect}=await import('/chizu/modules/scan/stitch/private.mjs');
    const pic=document.createElement('canvas');pic.width=1150;pic.height=350;
    const c=pic.getContext('2d');
    c.fillStyle='white';c.fillRect(0,0,pic.width,pic.height);
    c.fillStyle='black';c.font='bold 54px sans-serif';
    c.fillText('FLORAL CLUB',70,90);
    c.fillText('Phone: 0912 345 678',70,185);
    c.fillText('Garden Club',70,278);
    const blob=await new Promise(ok=>pic.toBlob(ok,'image/png'));
    const item={id:'p1',width:pic.width,height:pic.height,blob,masks:[],crop:null};
    if(packed)document.documentElement.setAttribute('data-bundled-text','');
    Object.defineProperty(globalThis,'TextDetector',{configurable:true,value:undefined});
    Object.defineProperty(globalThis,'FaceDetector',{configurable:true,value:class {
      detect(){return [{boundingBox:{x:990,y:10,width:75,height:70}}];}
    }});
    const result=await detect([item,{...item,id:'p2'}],()=>true,()=>{});
    let aborted='';
    try{await detect([item],()=>false,()=>{});}catch(e){aborted=e.name;}
    return {...result,aborted};
  },!!root);
  console.log(JSON.stringify(stats));
  assert.equal(stats.aborted,'AbortError');
  assert.equal(stats.missed,0);
  for(let i=0;i<2;i++){
    const group=stats.candidates.filter(f=>f.index===i);
    assert.ok(group.some(r=>r.kind==='人像'&&r.x<=990&&r.x+r.w>=1065));
    if(root)assert.ok(group.some(r=>r.kind==='電話或號碼'&&r.y<150&&r.y+r.h>=185&&r.w>350));
  }
  if(root)assert.ok(got.includes('lang/eng.traineddata.gz')&&got.includes('lang/chi_tra.traineddata.gz'));
  else assert.deepEqual(got,[]);
  assert.equal(JSON.stringify(stats).includes('0912'),false);
  assert.deepEqual(traffic,[]);assert.deepEqual(p.errors,[]);
  console.log('✓ '+(root?'本機 WASM 批次讀字':'無讀字套件的相容路徑')+'、原生人像介面、停止與最少化資料');
},{respond});
