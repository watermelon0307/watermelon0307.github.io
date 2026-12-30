import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

// 識別內容使用測試頁內的純色與字串。只記錄模擬模型收到的張數和取樣像素，不連線外部模型。
await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/scan',reduced:true,init:()=>{
    const network=window.fetch;
    window.checks={calls:[],local:0};
    window.fetch=async(input,init)=>{
      if(String(input).startsWith('https://vision.example.invalid/')){
        if(checks.pending){
          checks.started=true;
          return new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>{
            checks.cancelled=true;reject(new DOMException('stop','AbortError'));
          },{once:true}));
        }
        const data=JSON.parse(init.body);
        const blocks=data.messages.find(x=>x.role==='user').content;
        const images=blocks.filter(x=>x.type==='image_url');
        const picture=new Image();
        picture.src=images[0].image_url.url;await picture.decode();
        const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(picture,0,0,1,1);
        ctx.drawImage(picture,Math.floor(picture.width/2),Math.floor(picture.height/2),1,1,0,0,1,1);
        checks.calls.push({n:images.length,center:[...ctx.getImageData(0,0,1,1).data],
          text:blocks[0].text,leak:/private-image|PRIVATE_TEXT|PRIVATE_FILE/.test(init.body)});
        return new Response(JSON.stringify({choices:[{message:{content:'測試圖中的白紙'},finish_reason:'stop'}]}),
          {headers:{'Content-Type':'application/json'}});
      }
      return network(input,init);
    };
    window.TextDetector=class{
      async detect(image){
        checks.local++;
        return [{rawValue:'文件 '+image.width,boundingBox:{x:10,y:20,height:12}}];
      }
    };
  }});
  p.setDefaultTimeout(32000);
  const app=p.locator('.im-wrap'),btn=(n,root=app)=>root.getByRole('button',{name:n,exact:true});
  const box=n=>app.getByRole('textbox',{name:n,exact:true});
  const yes=btn('確認送出',p);
  await app.waitFor();
  await p.evaluate(async()=>{
    const {settings}=await import('/chizu/core/settings.mjs');
    settings.set('ai.providers',[{id:'sample',type:'openai',base:'https://vision.example.invalid/v1',
      model:'mock-vision',name:'視覺測試',vision:true}]);
    settings.set('ai.route',{vision:'sample'});
    settings.set('ai.read',{know:'ask'});
  });
  const png=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=600;c.height=400;
    const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,600,400);
    return c.toDataURL().split(',')[1];
  });
  const picker=p.waitForEvent('filechooser');
  await app.locator('.im-choices button').first().click();
  await (await picker).setFiles([1,2].map(i=>({
    name:'private-image-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')
  })));
  await btn('裝置讀字 · 2 張').click();
  await app.getByText(/已在裝置上讀取/).waitFor();
  assert.equal(await box('逐頁文字').inputValue(),'文件 600');
  assert.deepEqual(await p.evaluate(()=>window.checks),{calls:[],local:2});
  await btn('遮蔽').click();
  await btn('套用遮蔽',p).click();
  await app.getByText(/已遮蔽/).waitFor();
  assert.equal(await box('逐頁文字').inputValue(),'');
  await box('逐頁文字').fill('PRIVATE_TEXT');
  await box('影像筆記標題').fill('PRIVATE_FILE');
  await app.getByRole('checkbox',{name:'勾選第 2 張',exact:true}).click();
  await box('看圖提問').fill('這張圖是白紙嗎？');
  const preview=btn('預覽辨識內容');
  await preview.click();
  await yes.waitFor();
  assert.equal(await p.locator('.im-consent img').count(),1);
  assert.equal((await p.evaluate(()=>window.checks.calls)).length,0);
  await btn('先不要',p).click();
  await preview.click();
  await yes.waitFor();
  await p.evaluate(async()=>(await import('/chizu/core/settings.mjs')).settings.set('ai.read',{know:'off'}));
  await yes.waitFor({state:'detached'});
  await app.getByText(/畫面、模型或權限已變更/).waitFor();
  assert.equal((await p.evaluate(()=>window.checks.calls)).length,0);
  await p.evaluate(async()=>(await import('/chizu/core/settings.mjs')).settings.set('ai.read',{know:'ask'}));
  await preview.click();
  await yes.waitFor();
  // 權限相同但模型已換，不能沿用舊確認。
  await p.evaluate(async()=>{
    const {settings}=await import('/chizu/core/settings.mjs');
    settings.set('ai.providers',items=>items.map(item=>({...item,model:'new-vision'})));
  });
  await yes.waitFor({state:'detached'});
  await app.getByText(/畫面、模型或權限已變更/).waitFor();
  assert.equal((await p.evaluate(()=>window.checks.calls)).length,0);
  await preview.click();
  await yes.click();
  await box('辨識結果').waitFor();
  assert.equal(await box('辨識結果').inputValue(),'測試圖中的白紙');
  const calls=await p.evaluate(()=>window.checks.calls);
  assert.equal(calls.length,1);
  assert.equal(calls[0].n,1);
  assert.ok(calls[0].center.slice(0,3).every(n=>n<33));
  assert.equal(calls[0].leak,false);
  assert.match(calls[0].text,/白紙嗎/);
  await btn('全選').click();
  await btn('返回',p.locator('.cz-ask')).click();
  assert.equal(await box('辨識結果').inputValue(),'測試圖中的白紙');
  await btn('全選').click();
  await btn('繼續',p.locator('.cz-ask')).click();
  await box('辨識結果').waitFor({state:'detached'});
  assert.equal((await p.evaluate(()=>window.checks.calls)).length,1);
  // 改掉又改回相同設定，上一輪授權仍然失效。正在接收的請求也一起停止。
  await preview.click();
  await yes.waitFor();
  await p.evaluate(async()=>{
    const {settings}=await import('/chizu/core/settings.mjs');
    const old=settings.peek('ai.providers');
    settings.set('ai.providers',old.map(x=>({...x,base:'https://changed.example.invalid'})));
    settings.set('ai.providers',old);
  });
  await yes.waitFor({state:'detached'});
  await app.getByText(/畫面、模型或權限已變更/).waitFor();
  await p.evaluate(()=>{window.checks.pending=true;});
  await preview.click();
  await yes.click();
  await p.waitForFunction(()=>window.checks.started);
  await p.evaluate(async()=>(await import('/chizu/core/settings.mjs')).settings.set('ai.read',{know:'off'}));
  await p.waitForFunction(()=>window.checks.cancelled);
  await app.getByText(/畫面、模型或權限已變更/).waitFor();
  assert.equal(await box('辨識結果').count(),0);
  assert.equal((await p.evaluate(()=>window.checks.calls)).length,1);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  await p.context().close();
  console.log('✓ 裝置讀字、取消、收回權限與切換模型不傳圖，確認後只送勾選的遮蔽畫面');
});
