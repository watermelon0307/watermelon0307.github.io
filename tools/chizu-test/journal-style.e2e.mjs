import assert from 'node:assert/strict';
import { withBrowser,overflow } from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/ledger/journal',size:'phone',dark:true});
  p.setDefaultTimeout(90000);
  await p.waitForSelector('.le-jday');
  const b=(name,r=p)=>r.getByRole('button',{name,exact:true});
  const geometry=await p.evaluate(async()=>{
    const [{layouts,papers,walletShapes,galleryFor},{journalPNG},{blobs},L,{today}]=await Promise.all(
      ['modules/ledger/papers','modules/ledger/journal-png','core/blobs','modules/ledger/data','core/time'].map(k=>import('/chizu/'+k+'.mjs')));
    L.save({amount:300,type:'out',title:'畫冊',category:'study'});
    const tmp=document.createElement('canvas');tmp.width=120;tmp.height=100;
    const context=tmp.getContext('2d');context.fillStyle='#147780';context.fillRect(20,20,62,50);
    const id=await blobs.put(await new Promise(ok=>tmp.toBlob(ok)));
    const missing=[];
    for(const [i,t] of layouts.entries()){
      for(let n=0;n<9;n++){
        const g=galleryFor(t.id,n);
        if(g.cells.length!==n||g.cells.some(c=>c.x<0||c.x+c.w>820.01||c.y+c.h>g.height))missing.push(t.id+n);
      }
      const data={style:t.id,paper:papers[i%papers.length].id,caption:'12 月 26 日的回憶',rows:[['畫冊','−$300','作品很精緻',[id]]],
        photos:[id,id,id],summary:'我的支出  $300',date:today()};
      const image=await journalPNG(data), img=await createImageBitmap(image);
      if(img.width!==960||img.height<800)missing.push(t.id);
      img.close();
      let fail=false;
      try{await journalPNG({...data,available:()=>false});}catch{fail=true;}
      if(!fail)missing.push('失效時仍能繼續');
    }
    return {missing,looks:papers.length*layouts.length,themes:papers.length*walletShapes.length};
  });
  assert.deepEqual(geometry.missing,[]);assert.equal(geometry.looks,120);assert.equal(geometry.themes,108);
  await b('寫手帳').click();
  await p.getByRole('textbox',{name:'今天的故事'}).fill('今天在書店買了一本畫冊。');
  await p.getByText('手帳版面與紙色',{exact:true}).click();
  await b('手帳版面').click();
  await p.getByText('旅行明信片',{exact:true}).last().click();
  await b('湖水藍').click();
  await p.waitForSelector('.le-design .le-paper.is-postcard');
  await b('儲存手帳').click();
  await p.waitForSelector('.le-jday article.is-postcard');
  const download=p.waitForEvent('download');
  await b('匯出手帳長圖').click();
  assert.match((await download).suggestedFilename(),/png$/);
  await b('我的',p.locator('.le-bottom')).click();
  await p.getByText('自訂配色與卡片',{exact:true}).click();
  await b('丁香紫').click();
  await b('卡片樣式').click();
  await p.getByText('頁籤',{exact:true}).last().click();
  await p.waitForSelector('.le-swatch.le-shape-folder');
  await p.reload();
  await p.waitForSelector('.le-swatch.le-shape-folder');
  assert.equal(await b('丁香紫').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await overflow(p),[]);
  await b('薄荷').click();
  await p.waitForSelector('.le-mint');
  assert.deepEqual(p.errors,[]);
  console.log('✓ 10 種長圖、12 款紙色、版面預覽、匯出、解鎖狀態及自訂卡片還原');
});
