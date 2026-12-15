// Exercise the browser's parser and the actual DC renderer, with no account
// or external network. Only record attribute counts and aggregate geometry.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from './browser-fixture.mjs';

// Wallet.dc.html redirects immediately and is outside this template set.
const pages='Arrival Clock Closet Components Diary Forum Home Keyboard Letters Main Messages Moments Mood Music Notes Photos Settings Studio StudioPro'.split(' ');
const baseline=process.env.SVG_BASELINE==='1';
const svgError=/<(?:path|line|g|circle|polyline|svg|feImage|feDisplacementMap)> attribute /i;
const {page,base,browser,context,srv}=await localBrowser();
const report=[];

async function verifyDynamicGeometry(page,base){
  const path=base+'/os/__svg_bindings.html';
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error' && svgError.test(m.text())) errors.push(m.text());});
  await page.route(path,route=>route.fulfill({contentType:'text/html;charset=UTF-8',body:`<!doctype html>
    <meta charset="utf-8">
    <script src="lib/react.production.min.js"></script>
    <script src="lib/react-dom.production.min.js"></script>
    <script src="bridge.js" data-page="Geometry"></script>
    <script src="lib/dc-runtime.js"></script>
    <body><x-dc>
    <div>
      <svg sc-camel-width="{{n}}" sc-camel-height="{{n}}" sc-camel-view-box="0 0 64 64">
        <path sc-camel-d="{{path}}" sc-camel-transform="rotate({{angle}} 16 16)"/>
        <polyline sc-camel-points="{{line}}"/>
        <defs><filter id="lens"><feDisplacementMap sc-camel-scale="{{n}}"/></filter></defs>
      </svg>
      <button sc-camel-on-click="{{toggle}}">改變圖形</button>
    </div>
    </x-dc><script type="text/x-dc" data-dc-script="" data-props="{}">
      class Component extends DCLogic {
        state={on:false};
        renderVals(){
          const n=this.state.on?32:16;
          return {n,path:'M0 0L'+n+' 0',line:'0,0 0,'+n,angle:this.state.on?90:0,
            toggle:()=>this.setState({on:!this.state.on})};
        }
      }
    </script>`}));
  await page.goto(path);
  const btn=page.getByRole('button',{name:'改變圖形'});
  await btn.waitFor();
  for(const [index,n] of [16,32,16].entries()){
    await page.waitForFunction(n=>{
      const svg=[...document.querySelectorAll('svg')].find(el=>!el.closest('x-dc') && el.querySelector('feDisplacementMap'));
      return svg && svg.width.baseVal.value===n && svg.height.baseVal.value===n &&
        svg.querySelector('path').getTotalLength()===n && svg.querySelector('polyline').points[1]?.y===n &&
        svg.querySelector('path').transform.baseVal[0]?.angle===(n===16?0:90) &&
        svg.querySelector('feDisplacementMap').scale.baseVal===n;
    },n);
    if(index<2) await btn.click();
  }
  assert.deepEqual(errors,[]);
  console.log('SVG size, path, rotation, polyline and filter update in both directions');
}

try {
  await verifyDynamicGeometry(page,base);
  for (const name of pages) {
    assert.ok(pages.includes(name));
    const tab=await context.newPage(),consoleErrors=[],pageErrors=[];
    tab.on('console',msg=>{
      if (msg.type()==='error') consoleErrors.push(msg.text());
    });
    tab.on('pageerror',err=>pageErrors.push(err.message));
    const t=performance.now();
    await tab.goto(base+'/os/'+name+'.dc.html',{waitUntil:'domcontentloaded',timeout:30000});
    const mounted=await tab.waitForFunction(()=>!!window.WOS?.instance?.(),null,{timeout:12000}).then(()=>true,()=>false);
    const data=await tab.evaluate(async()=>{
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
      const paths=[...document.querySelectorAll('svg path[d]')].filter(el=>!el.closest('x-dc'));
      const nodes=[...document.querySelectorAll('svg,svg *')].filter(n=>!n.closest('x-dc'));
      const unresolved=nodes.filter(el=>[...el.attributes].some(a=>a.value.includes('{{'))).length;
      const drawn=paths.filter(el=>{try{return el.getTotalLength()>0;}catch{return false;}}).length;
      return {paths:paths.length,drawn,unresolved,parseMs:+performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd.toFixed(1)};
    });
    const warnings=consoleErrors.filter(m=>svgError.test(m));
    const hits=Object.create(null);
    for(const line of warnings){
      const key=line.match(/attribute ([a-zA-Z-]+)/)?.[1]||'other';
      hits[key]=(hits[key]||0)+1;
    }
    console.log(name, data.drawn, 'paths with length,', warnings.length, 'SVG errors,', pageErrors.length, 'script errors');
    if(pageErrors.length) console.log(pageErrors.slice(0,2));
    if (warnings.length && !baseline) console.log(warnings.slice(0,2));
    report.push({name,mounted,...data,hits,warnings:warnings.length,errors:pageErrors.length,elapsedMs:+(performance.now()-t).toFixed(1)});
    await tab.close();
  }
  if(process.env.SVG_OUT) writeFileSync(process.env.SVG_OUT,JSON.stringify(report,null,2)+'\n');
  if(!baseline){
    assert.ok(report.find(r=>r.name==='Main')?.drawn>0,'chat icons must still render');
    assert.ok(report.find(r=>r.name==='Closet')?.drawn>0,'layered previews must still render');
    assert.deepEqual(report.filter(r=>!r.mounted||r.warnings||r.errors||r.unresolved),[]);
  }
} finally {await context.close();await browser.close();srv.close();}
