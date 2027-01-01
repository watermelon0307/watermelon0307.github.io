// Local uploads and the real SQLite routes. Only the remote model is replaced.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
export async function verifyStickerNames(page,chat,baseline){
  if(process.env.STICKER_LARGE)
    return (await import('./sticker-grid.mjs')).verifyStickerGrid(page,chat,Number(process.env.STICKER_LARGE));
  if(process.env.STICKER_CATEGORY==='1')
    return (await import('./sticker-category.mjs')).verifyCategory(page,chat);
  const dir=process.env.STICKER_SHOTS;
  const screenshot=async name=>{
    if(!dir)return;
    await chat.waitForFunction(()=>[...document.querySelectorAll('.sp-grid [data-id] i')].some(img=>getComputedStyle(img).backgroundImage.includes('blob:')));
    await page.screenshot({path:dir+'/'+name+'.png'});
  };
  const data=await page.evaluate(async()=>{
    const api=async(path,body)=>{
      const r=await fetch('/api/'+path,{method:'POST',headers:body instanceof FormData?{}:{'Content-Type':'application/json'},body:body instanceof FormData?body:JSON.stringify(body)});
      if(!r.ok)throw Error(await r.text());
      return r.json();
    };
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=96;
    const ctx=canvas.getContext('2d');
    const items=[];
    for(let i=0;i<92;i++){
      ctx.fillStyle='rgb('+(i+60)+',40,200)';
      ctx.fillRect(0,0,96,96);
      const file=new FormData();
      file.append('file',await new Promise(resolve=>canvas.toBlob(resolve,'image/png')),'img'+i+'.png');
      const {url}=await api('upload',file);
      const st=await api('characters/reader_1/stickers',{name:'表情'+(i+1),meaning:'',url,shared:true});
      items.push(st);
    }
    await api('providers',{name:'Test vision',kind:'openai',model:'warmth-basic',baseUrl:'https://sticker.test/v1',apiKey:'test-only',vision:true,makeDefault:true});
    return items;
  });
  const rows=()=>page.evaluate(()=>YWVecMemApp.db.all("SELECT id,name,meaning,url FROM stickers_ai WHERE url LIKE '/uploads/%'"));
  const named=async()=> (await rows()).filter(x=>x.meaning && !/^表情\d+$/.test(x.name));
  assert.equal((await rows()).length,92);
  const editCheck=process.env.STICKER_EDIT==='1' && await import('./sticker-edit.mjs');
  const cat=editCheck && await editCheck.createCategory(page);
  await chat.locator('.stkbtn[aria-label*="表情包"]').click();
  await chat.locator('.stkt [aria-label^="我的表情包"]').click();
  await chat.locator('.stkc[aria-label^="整理我的"]').click();
  const mgr=chat.locator('.sp-mgr'),result=chat.locator('.sp-prog .sp-more [data-b]').last();
  await chat.waitForFunction(()=>document.querySelectorAll('.sp-mgr [data-grid] [data-id]').length===92);
  if(editCheck)return editCheck.checkEdit(page,chat,data[0],cat);
  let calls=0;
  const answer=(route,text)=>route.fulfill({contentType:'text/event-stream',body:'data: '+JSON.stringify({choices:[{delta:{content:text},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n'});
  const quota=route=>route.fulfill({status:402,json:{error:{message:'今天的「AI 社交生成」額度用完了',code:'quota'}}});
  if(baseline){
    await page.route('https://sticker.test/**',route=>++calls===1?answer(route,'打招呼｜見面時問好'):quota(route));
    await mgr.locator('[data-x=ai]').click();
    await result.waitFor({timeout:90000});
    console.log('Before',JSON.stringify({total:data.length,calls,saved:(await named()).length,notice:await chat.locator('.sp-prog .xp-panel').innerText()}));
    await screenshot('before');
    return;
  }
  // Read each fixture's source colour at draw time. Check the outbound JPEG
  // carries the same pixels. Return lines in reverse order, independent of DB sort.
  await page.evaluate(()=>{
    window.labels=[];
    const proto=CanvasRenderingContext2D.prototype,draw=proto.fillText;
    proto.fillText=function(text,x,y,...args){
      if(/^\d{4}$/.test(text) && this.font.includes('42px')){
        const id=this.getImageData(x,y+150,1,1).data[0]-60;
        window.labels.push({code:text,x,y,id});
      }
      return draw.call(this,text,x,y,...args);
    };
    const original=YWOfficial.is;
    YWOfficial.is=url=>String(url).startsWith('https://sticker.test/') || original(url);
  });
  let mode='partial',wireError;
  const batches=[];
  await page.route('https://sticker.test/**',async route=>{
    try{
      calls++;
      const body=route.request().postDataJSON();
      assert.equal(body.warmth?.k,'sticker-name');
      assert.equal(body.warmth?.p,'task');
      assert.equal(body.model,'warmth-binary');
      const parts=body.messages.at(-1).content;
      assert.ok(Array.isArray(parts),'silently downgraded to text');
      const url=parts.find(x=>x.type==='image_url')?.image_url?.url;
      assert.ok(url && url.startsWith('data:image/jpeg;base64,'));
      const labels=await page.evaluate(async ({url,mixed})=>{
        const image=new Image();
        image.src=url;
        await image.decode();
        const canvas=document.createElement('canvas');
        canvas.width=image.width;canvas.height=image.height;
        const g=canvas.getContext('2d');
        g.drawImage(image,0,0);
        return window.labels.splice(0).map(l=>{
          const [red,,blue]=g.getImageData(l.x,l.y+150,1,1).data;
          const band=g.getImageData(l.x-64,l.y-40,128,40).data;
          const ink=band.filter((v,i)=>i%4===0 && v>205).length;
          if(ink<250 || (!mixed && (Math.abs(red-l.id-60)>3 || blue<190)))throw Error('Image or label missing');
          return l;
        });
      },{url,mixed:mode.startsWith('mixed')});
      assert.ok(labels.length>0 && labels.length<=6);
      batches.push(labels.map(l=>l.id));
      if(mode.startsWith('mixed')){
        if(mode==='mixedStop'){
          if(dir){
            writeFileSync(dir+'/outbound.jpg',Buffer.from(url.split(',')[1],'base64'));
            writeFileSync(dir+'/codes.txt',labels.map(x=>x.code).join('\n')+'\n');
          }
          await chat.locator('.sp-prog [data-stop]').click();
        }
        return answer(route,labels.map(l=>l.code+'｜小問號｜疑惑地向對方提問').join('\n'));
      }
      if(mode==='quota')return quota(route);
      if(mode==='blind')return answer(route,'很開心｜開心大笑的時候');
      if(mode==='rejected')return route.fulfill({status:400,headers:{'x-should-retry':'false'},json:{error:{message:'does not support image'}}});
      if(mode==='edit')await page.evaluate(async id=>{
        const r=await fetch('/api/stickers/'+id+'/edit',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({name:'手動保留',meaning:'已寫好的用途'})});
        if(!r.ok)throw Error('Could not edit');
      },data[labels[0].id].id);
      if(mode==='partial'){
        labels.pop();
        mode='quota';
      }
      return answer(route,labels.reverse().map(l=>l.code+'｜色塊'+l.id+'｜展示第'+l.id+'種顏色').join('\n'));
    }catch(e){wireError=e;return route.fulfill({status:400,headers:{'x-should-retry':'false'},json:{error:{message:'Wire validation failed'}}});}
  });
  const notice=async()=>{
    await result.waitFor({timeout:60000});
    if(wireError) throw wireError;
    const text=await chat.locator('.sp-prog .xp-panel').innerText();
    console.log('Naming',JSON.stringify({calls,notice:text}));
    return text;
  };
  // A sheet can be attached while the old one is sliding away. Wait for
  // the real panel and its original node's removal, not for the absence
  // of a transient animation class (which also matches before dismissal).
  const nextSheet=async button=>{
    await chat.waitForFunction(()=>{
      const panel=document.querySelector('.sp-prog.xp-in .xp-panel');
      return panel && getComputedStyle(panel).transform==='none';
    });
    const old=await chat.locator('.sp-prog.xp-in').elementHandle();
    try {
      await button.click();
      await chat.waitForFunction(el=>!el.isConnected,old);
    } finally { await old.dispose(); }
  };
  const close=async()=>{
    await result.click();
    await chat.locator('.sp-prog').waitFor({state:'detached'});
  };
  const start=mgr.locator('[data-x="ai"]');
  await start.click();
  assert.match(await notice(),/5 \/ 92/);
  assert.equal(calls,2);
  assert.equal((await named()).length,5);
  await screenshot('partial');
  mode='ok';
  await nextSheet(chat.locator('.sp-prog [data-b="0"]'));
  assert.match(await notice(),/87 \/ 87/);
  const saved=await named();
  assert.equal(saved.length,92);
  assert.equal(calls,17);
  const retries=batches.slice(2).flat();
  assert.equal(new Set(retries).size,87);
  assert.ok(batches[0].slice(0,5).every(n=>!retries.includes(n)));
  const byId=new Map(saved.map(s=>[s.id,s]));
  data.forEach((st,id)=>{
    assert.equal(byId.get(st.id).name,'色塊'+id);
    assert.equal(byId.get(st.id).meaning,'展示第'+id+'種顏色');
    assert.equal(byId.get(st.id).url,st.url);
  });
  await close();
  await chat.waitForFunction(()=>document.querySelector('.sp-grid')?.textContent.includes('91'));
  await screenshot('named');
  const describe=id=>chat.evaluate(async id=>{
    try{return await WOS.api('/api/stickers/'+id+'/describe',{body:{}});}
    catch(e){return {status:e.status,code:e.data?.code};}
  },id);
  mode='blind';
  assert.equal((await describe(data[0].id)).code,'unverified');
  mode='rejected';
  assert.equal((await describe(data[0].id)).code,'vision');
  if(wireError)throw wireError;
  assert.equal(calls,19);
  assert.deepEqual(await named(),saved);
  mode='edit';
  assert.equal((await describe(data[0].id)).status,400);
  assert.equal((await rows()).find(s=>s.id===data[0].id).name,'手動保留');
  mode='ok';
  assert.equal((await describe(data[0].id)).name,'色塊0');
  assert.equal((await describe('missing')).status,404);
  console.log('Refused text-only output, unsupported vision, preserved manual edit, single naming and missing upload passed.');
  // Exercise the manager's actual file picker and upload result sheet as well.
  const encoded=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=128;
    const g=canvas.getContext('2d');
    g.fillStyle='#ef8468';g.beginPath();g.arc(64,64,48,0,2*Math.PI);g.fill();
    return ['png','jpeg'].map(type=>canvas.toDataURL('image/'+type).split(',')[1]);
  });
  const files=[
    ...[1,2,3,4].map(n=>({name:'img'+n+'.webp',mimeType:'image/webp',buffer:readFileSync(new URL('../../os/assets/stk/s00'+n+'.webp',import.meta.url))})),
    {name:'img5.png',mimeType:'image/png',buffer:Buffer.from(encoded[0],'base64')},
    {name:'img6.jpg',mimeType:'image/jpeg',buffer:Buffer.from(encoded[1],'base64')},
    {name:'img7.gif',mimeType:'image/gif',buffer:Buffer.from('R0lGODlhAQABAIAAAP8AAAAAACH5BAAKAAAALAAAAAABAAEAAAICRAEAIfkEAAoAAAAsAAAAAAEAAQAAAgJMAQA7','base64')}
  ];
  const pick=page.waitForEvent('filechooser');
  await mgr.locator('[data-up]').click();
  await (await pick).setFiles(files);
  await result.waitFor();
  assert.equal((await rows()).length,99);
  mode='mixedStop';
  // 按名字找：上傳結果頁的按鈕數量會變，用順序會按到「好」
  await nextSheet(chat.locator('.sp-prog [data-b]',{hasText:'命名'}));
  assert.match(await notice(),/6 \/ 7/);
  assert.equal((await named()).length,98);
  mode='mixedContinue';
  await nextSheet(chat.locator('.sp-prog [data-b="0"]'));
  assert.match(await notice(),/1 \/ 1/);
  await close();
  const uploaded=await named();
  assert.equal(new Set(uploaded.map(x=>x.name)).size,99);
  assert.equal(uploaded.filter(x=>x.name.startsWith('小問號')).length,7);
  console.log('Real upload picker, WebP, PNG, JPEG, animated GIF, duplicate names, stop after six and resume one passed.');
  // Clear just the usage fields in two stickers. A selection must not send the other.
  const custom=uploaded.filter(st=>st.name.startsWith('小問號')).slice(0,2);
  const cell=st=>mgr.locator('[data-grid] [data-id="'+st.id+'"]');
  // Focus the second field synchronously as keyboard navigation can do.
  // A delayed autofocus of the name field must not undo that choice.
  const stayed=await cell(custom[0]).evaluate(async button=>{
    button.click();
    const sheet=document.querySelector('.sp-ed');
    const meaning=sheet.querySelector('[data-m]');
    meaning.focus({preventScroll:true});
    const active=document.activeElement===meaning;
    await new Promise(resolve=>setTimeout(resolve,140));
    const result=[active,document.activeElement===meaning];
    sheet.querySelector('[data-x=close]').click();
    return result;
  });
  assert.deepEqual(stayed,[true,true]);
  await chat.locator('.sp-ed').waitFor({state:'detached'});
  console.log('PASS rapid field change keeps focus in sticker usage');
  for(const [i,st] of custom.entries()){
    await cell(st).click();
    const edit=chat.locator('.sp-ed');
    await edit.locator('[data-n]').fill('保留'+i);
    await edit.locator('[data-m]').fill('');
    await edit.locator('[data-x=save]').click();
    await edit.waitFor({state:'detached'});
    await chat.waitForFunction(id=>document.querySelector('[data-grid] [data-id="'+id+'"] b')?.textContent.startsWith('保留'),st.id);
  }
  const selectedIds=custom.map(s=>s.id);
  assert.equal((await rows()).filter(s=>selectedIds.includes(s.id) && !s.meaning).length,2);
  await mgr.locator('[data-x=pick]').click();
  const target=await cell(custom[0]).elementHandle();
  await cell(custom[0]).click();
  assert.equal(await target.evaluate(el=>el.isConnected),true);
  assert.equal(await cell(custom[0]).getAttribute('aria-pressed'),'true');
  await start.click();
  await chat.locator('.sp-prog').waitFor({timeout:4000});
  assert.match(await notice(),/1 \/ 1/);
  await close();
  assert.equal(batches.at(-1).length,1);
  const all=await rows();
  for(const [i,st] of custom.entries()){
    const current=all.find(s=>s.id===st.id);
    assert.equal(current.name,'保留'+i);
    assert.equal(!!current.meaning,i===0);
  }
  console.log('Selection scope and manual names preserved. Only one missing field filled.');
  await page.evaluate(()=>__yuwenLocal.flush());
  await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp && window.WarmthOS?.nav,null,{timeout:45000});
  const stored=await page.evaluate(async()=>(await (await fetch('/api/sticker-lib')).json()).stickers);
  assert.equal(stored.filter(x=>x.name.startsWith('色塊')).length,92);
  assert.deepEqual((await rows()).sort((a,b)=>a.id.localeCompare(b.id)),all.sort((a,b)=>a.id.localeCompare(b.id)));
  console.log('92 uploads, actual image pixels and shuffled labels, partial response, quota, retry, unsupported model, concurrent edit, single sticker and reload passed.');
}
