// Warmth Cut v2. Timed references are not additional picture clips. Check
// the actual decoded audio, not merely labels or metadata in a manifest.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {withAngel} from '../check/angel-fixture.mjs';
import {reel} from './reel-steps.mjs';
import {inputs,measure} from './reel-fixture.mjs';
const wk=process.env.CHECK_WEBKIT==='1';
const tone={name:'PRIVATE_SOURCE.wav',mimeType:'audio/wav',buffer:Buffer.from(inputs().audio,'base64')};
const dir=await mkdtemp(join(tmpdir(),'warmth-layers-'));
function envelopes(label,rms){
  const sample=[0.15,0.52,0.86,1.13,1.78,2.4,2.8].map(t=>rms(t,.06));
  console.log(label,sample.map(value=>value.toFixed(4)).join(' '));
  const [before,attack,one,two,tail,release,after]=sample;
  assert(before<.001&&after<.001);
  assert(one>.03&&one<.05&&Math.abs(one-tail)<.005);
  assert(two/one>1.8&&two/one<2.2);
  assert(attack>.001&&attack<one*.5&&release>.001&&release<tail*.5);
}
try{
  await withAngel(async page=>{
    const {calls,dialogs,q,btn,press,go,form,submit,upload,confirm,output,nav,ready}=reel(page,dir);
    const field=k=>form('layer').locator('[name='+k+']');
    const seek=async t=>q('[data-scrub]').evaluate((x,n)=>{
      x.value=String(n);x.dispatchEvent(new Event('input',{bubbles:true}));
    },t);
    const remove=async()=>{confirm();await go('layer-delete');};
    try{
      await nav();
      await submit('create',{title:'晚班車'});
      await go('tab','layers');
      assert.equal(await btn('pick','layer').count(),0);
      await go('title');await submit('title',{caption:'四軌試音',to:'4'});
      await go('tab','layers');
      confirm(false);await upload(btn('pick','layer'),tone);
      assert.match(dialogs.at(-1),/多軌/);
      assert.equal(await btn('layer-select').count(),0);
      confirm();await upload(btn('pick','layer'),tone);
      assert.equal(await q('[data-overhang]').count(),1);
      await seek(5);
      await go('layer-align');
      assert.equal(await field('start').inputValue(),'0.5');
      await submit('layer',{from:'0.5',to:'2.5',volume:'45',fadeIn:'0.3',fadeOut:'0.3'});
      assert.equal(await q('[data-overhang]').count(),0);
      await press(q('.sound-bank summary'));await go('layer-reuse');
      assert.equal(await field('track').inputValue(),'1');
      await field('track').selectOption('0');
      await field('from').fill('1');await field('to').fill('1.5');
      await press(form('layer').locator('[type=submit]'));await ready();
      assert.match(await q('#reel-error').textContent(),/已有聲音/);
      assert.equal(await field('to').inputValue(),'1.5');
      await submit('layer',{track:'1',start:'1',volume:'45'});
      await go('layer-select','0');
      await seek(15);
      await go('layer-split');
      assert.equal(await form('layer-split').locator('[name=at]').inputValue(),'1');
      await submit('layer-split');
      assert.equal(await btn('layer-select').count(),3);
      assert.equal(await field('from').inputValue(),'1.5');
      assert.equal(await field('fadeIn').inputValue(),'0');
      assert.equal(await field('fadeOut').inputValue(),'0.3');
      await go('layer-copy');
      assert.equal(await btn('layer-select').count(),4);
      await remove();
      await go('back');await go('open');
      await go('tab','layers');
      assert.equal(await btn('layer-select').count(),3);
      assert.equal(await btn('choose').count(),1);
      await go('tab','output');
      const raw=await readFile(await output('list','cut.json'),'utf8');
      assert.doesNotMatch(raw,/PRIVATE|blob:|data:|u_angel/);
      const doc=JSON.parse(raw);
      assert.equal(doc.format,'warmth.cut/2');
      assert.deepEqual(doc.layers.map(a=>[a.track,a.start,a.from,a.to]),[[0,5,5,15],[0,15,15,25],[1,10,10,15]]);
      assert.equal(new Set(doc.layers.map(a=>a.media.hash)).size,1);
      const wav=await readFile(await output('wave','wav'));
      assert.equal(wav.length,44+4*48000);
      envelopes('wav',(at,seconds)=>{
        const n=Math.round(24000*seconds),start=Math.round(24000*at);
        let sum=0;
        for(let i=0;i<n;i++)sum+=(wav.readInt16LE(44+2*(start+i))/32768)**2;
        return Math.sqrt(sum/n);
      });
      const compact=await btn('export','compact').count();
      if(!wk)assert.equal(compact,1);
      const movie=compact?measure(await output('compact','webm')):measure(await output('movie','mov'),[960,540]);
      assert.equal(movie.summary.frames,40);
      assert.equal(movie.summary.audioSeconds,4);
      envelopes(movie.summary.container,movie.loudness);
      await go('back');
      confirm();await upload(btn('load'),{name:'cut.json',mimeType:'application/json',buffer:Buffer.from(raw)});
      assert.equal(await btn('match').count(),1);
      await upload(btn('match'),tone);
      await go('tab','layers');
      await remove();await remove();await remove();
      assert.equal(await btn('layer-select').count(),0);
      await go('tab','output');
      assert.equal(await btn('export','wave').count(),0);
      const plain=JSON.parse(await readFile(await output('list','cut.json'),'utf8'));
      assert.equal(plain.format,'warmth.cut/1');
      assert.equal('layers' in plain,false);
      assert.deepEqual(plain.clips,doc.clips);
      await go('back');
      assert.equal(await btn('open').count(),2);
      assert.equal(await page.evaluate(()=>sim.calls),0);
      assert.deepEqual(calls,[]);
      console.log('Cut/1 and Cut/2 persisted separately. One original relinked. No model or social call.');
    }catch(e){
      console.log((await q('#main').innerText({timeout:1500}).catch(()=>'-')).slice(-630));
      throw e;
    }
  },{width:390,height:844});
}finally{await rm(dir,{force:true,recursive:true});}
