// 關閉網路，只給一份 HTML 回應，不啟動任何素材伺服器。
import {withBrowser} from './browser.mjs';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const root=mkdtempSync(join(tmpdir(),'cheese-card-')),file=join(root,'card.html');
const build=fileURLToPath(new URL('../chizu-build/studio.mjs',import.meta.url));

const shots=process.env.CHIZU_STUDIO_SHOTS;
try{
  execFileSync(process.execPath,[build,file]);
  assert.throws(()=>execFileSync(process.execPath,[build,file],{stdio:'pipe'}));
  await withBrowser(async({browser})=>{
    const ctx=await browser.newContext({locale:'zh-TW',viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
    // WebKit 的離線開關連 file: 導覽都會阻擋，改為攔下所有 HTTP 請求，仍核對網路紀錄為空。
    const local=browser.browserType().name()!=='chromium';
    if(local)await ctx.route(/^https?:/,r=>r.abort());
    else await ctx.setOffline(true);
    const p=await ctx.newPage(),errors=[],network=[];
    p.setDefaultTimeout(75000);
    const url=local?pathToFileURL(file).href:'http://127.0.0.1/cheese-card.html';
    if(!local)await p.route(url,r=>r.fulfill({contentType:'text/html; charset=utf-8',body:readFileSync(file)}));
    p.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
    p.on('console',m=>{if(m.type()==='error'&&/content security policy|blocked by/i.test(m.text()))console.error(m.text().slice(0,180));});
    ctx.on('request',r=>{if(/^https?:/.test(r.url())&&r.url()!==url)network.push(r.url());});
    const ready=()=>p.waitForSelector('.le-proof-stage[data-engine][aria-busy=false]');
    const label=s=>p.locator(s).innerText();
    const shot=async name=>{
      if(shots)await p.screenshot({path:join(shots,'studio-'+name+'.png'),animations:'disabled'});
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
    };
    const activate=async s=>{
      await p.click(s);
      await ready();
    };
    await p.goto(url);
    await ready();
    assert.equal(await label('#card-name'),'零錢包');
    assert.ok(await p.evaluate(async()=>{
      const faces=await document.fonts.load('600 16px "Noto Sans TC"','起司卡片工坊');
      return faces.length>0&&faces.every(face=>face.status==='loaded');
    }),'無需連外也能顯示繁中標籤');
    assert.equal(await p.locator('#gallery button').count(),8);
    assert.equal(await p.locator('#colors button').count(),8);
    await shot('phone');
    const stage=p.locator('.le-proof-stage');
    await stage.press('End');
    assert.equal(await p.locator('#angles [aria-pressed=true]').innerText(),'背面');
    await stage.press('ArrowUp');
    assert.equal(await p.locator('#angles [aria-pressed=true]').count(),0);
    await activate('#gallery [aria-label=夜梟]');
    await activate('#finishes [data-key=foil]');
    assert.equal(await label('#card-name'),'夜梟');
    assert.equal(await label('#finishes [aria-pressed=true]'),'珠光');
    await activate('#colors [aria-label=薄荷綠]');
    assert.equal(await p.locator('#angles [aria-pressed=true]').innerText(),'背面');
    await p.emulateMedia({colorScheme:'dark'});
    await p.setViewportSize({width:820,height:1180});
    await shot('tablet');
    await p.click('#angles [data-key=front]');
    await shot('foil');
    await p.setViewportSize({width:320,height:650});
    await shot('small');
    const art=await p.evaluate(()=>{
      const c=document.createElement('canvas');
      c.width=620;c.height=600;
      const g=c.getContext('2d');
      g.fillStyle='#144cff';g.fillRect(0,0,620,600);
      g.fillStyle='#ffac41';g.fillRect(0,0,310,600);
      g.fillStyle='#fff9dd';g.beginPath();g.arc(310,300,160,0,Math.PI*2);g.fill();
      return c.toDataURL().split(',')[1];
    });
    const photo={name:'secret-path-name.png',mimeType:'image/png',buffer:Buffer.from(art,'base64')};
    await p.setInputFiles('#photo',photo);
    await p.waitForSelector('#crop[open]');
    await p.click('#cancel');
    assert.equal(await label('#card-name'),'夜梟');
    assert.equal(await p.locator('#personal').isVisible(),false);
    await p.setInputFiles('#photo',photo);
    await p.waitForSelector('#crop[open]');
    await p.click('#rotate');await p.click('#flip');
    await p.fill('#zoom','2');
    await p.locator('#frame').press('ArrowLeft');
    assert.ok(+await p.locator('#x').inputValue()>50);
    const moved=await p.locator('#x').inputValue();
    await p.click('#center');
    assert.equal(+await p.locator('#x').inputValue(),50);
    await p.click('#undo');
    assert.equal(await p.locator('#x').inputValue(),moved);
    await p.click('#redo');
    assert.equal(+await p.locator('#x').inputValue(),50);
    await p.locator('#frame').press('Control+z');
    assert.equal(await p.locator('#x').inputValue(),moved);
    await shot('crop');
    await activate('#apply');
    assert.equal(await label('#card-name'),'我的照片');
    await p.click('#adjust');await p.waitForSelector('#crop[open]');
    assert.equal(+await p.locator('#zoom').inputValue(),2);
    assert.ok(await p.locator('#undo').isDisabled());
    assert.ok(await p.locator('#redo').isDisabled());
    await p.keyboard.press('Escape');
    await p.waitForSelector('#crop',{state:'hidden'});
    await p.setViewportSize({width:390,height:844});
    const downloads=[];
    p.on('download',d=>downloads.push(d));
    await p.click('#glb');
    assert.equal(await p.locator('#sensitive').isVisible(),true);
    await p.click('#back');
    assert.equal(downloads.length,0);
    for(const ext of ['png','glb']){
      await p.click('#'+ext);
      await p.waitForSelector('#confirm[open]');
      const event=p.waitForEvent('download');
      await p.click('#download');
      const dl=await event;
      assert.equal(dl.suggestedFilename(),'cheese-card.'+ext);
      const path=join(root,dl.suggestedFilename());
      await dl.saveAs(path);
      const bytes=readFileSync(path);
      assert.equal(bytes.includes('secret-path-name'),false);
      if(ext==='glb'){
        assert.equal(bytes.readUInt32LE(8),bytes.length);
        const model=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
        assert.equal(model.meshes.length,1);
        assert.equal(model.meshes[0].primitives.length,4);
        assert.equal(model.images.length,2);
        assert.ok(model.images.every(e=>e.uri==null));
        const face=model.bufferViews[model.images[0].bufferView];
        const start=28+bytes.readUInt32LE(12)+(face.byteOffset||0);
        assert.deepEqual(bytes.subarray(start,start+face.byteLength),readFileSync(join(root,'cheese-card.png')));
      }else{
        assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1264,800]);
      }
    }
    await p.click('#forget');await ready();
    assert.equal(await p.locator('#personal').isVisible(),false);
    await p.emulateMedia({colorScheme:'light'});
    await p.setViewportSize({width:1440,height:900});
    await activate('#reset');
    await shot('desktop');
    await p.setInputFiles('#photo',{...photo,name:'unsafe.svg',mimeType:'image/svg+xml'});
    await p.waitForFunction(()=>document.querySelector('#status').textContent.includes('JPG'));
    assert.equal(await p.locator('#crop').isVisible(),false);
    await ctx.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(...args){return args[0]==='webgl2'?null:get.apply(this,args);};
    });
    await p.reload();await ready();
    assert.equal(await stage.getAttribute('data-engine'),'layers');
    await activate('#gallery [aria-label=花瓣夢]');
    await activate('#finishes [data-key=matte]');
    assert.equal(await stage.getAttribute('data-engine'),'layers');
    assert.equal(await label('#card-name'),'花瓣夢');
    assert.equal(await p.locator('#personal').isVisible(),false);
    // 無網站來源時也只需這份 HTML。另用空白分頁核對，不依賴第一頁留在快取裡的模組。
    await p.close();
    const standalone=await ctx.newPage();
    standalone.on('pageerror',e=>errors.push(e.message));
    standalone.setDefaultTimeout(75000);
    await standalone.setContent(readFileSync(file,'utf8'));
    await standalone.waitForSelector('.le-proof-stage[data-engine][aria-busy=false]');
    assert.equal(await standalone.evaluate(()=>location.origin),'null');
    assert.equal(await standalone.locator('#card-name').innerText(),'零錢包');
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    await ctx.close();
    console.log('✓ 離線單檔工坊 · 取景、取消、卡背、三種材質、雙格式下載與分層預覽');
  },{args:!process.env.CHIZU_BROWSER||process.env.CHIZU_BROWSER==='chromium'?['--enable-unsafe-swiftshader']:[]});
}finally{rmSync(root,{recursive:true,force:true});}
