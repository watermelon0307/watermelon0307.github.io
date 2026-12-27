import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {IDEAS} from '../../chizu/modules/genesis/ideas.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/genesis',size:'small'});
  p.setDefaultTimeout(45000);
  await p.waitForSelector('.gn-library');
  const cards=p.locator('.gn-ideas>button');
  assert.equal(await cards.count(),12);
  await p.getByPlaceholder('搜尋範本、用途或欄位').fill('快取量 輸出量');
  await p.waitForFunction(()=>document.querySelectorAll('.gn-ideas>button').length===1);
  assert.match(await cards.innerText(),/模型用量簿/);
  await cards.click();
  await p.waitForSelector('.gn-trial[data-tested=yes]');
  await p.getByRole('button',{name:'做出來',exact:true}).click();
  await p.waitForSelector('.gn-app');
  const result=await p.evaluate(async()=>{
    const [G,{preflight},{store}]=await Promise.all(['modules/genesis/plan','modules/genesis/trial','core/store'].map(f=>import('/chizu/'+f+'.mjs')));
    const app=G.apps()[0],tables=G.tablesOf(app);
    const bad=[];
    for(let i=0;i<G.IDEAS.length;i+=2){
      await Promise.all(G.IDEAS.slice(i,i+2).map(async idea=>{
        try{
          const plan=G.clean(idea);
          for(const t of plan.tables){
            const db=G.shape(t);
            if(db.fields.length!==t.fields.length+1||!db.views.length)throw Error('資料表不完整');
          }
          const checked=await preflight(plan);
          if(checked.tables!==idea.tables.length)throw Error('表格數不符');
        }catch(e){bad.push(idea.title+' '+e.message);}
      }));
    }
    return {count:G.IDEAS.length,bad,apps:G.apps().length,rows:store.all('record').length,frames:document.querySelectorAll('iframe[title="測試設計"]').length,
      name:app.title,relation:tables[1]?.fields.some(f=>f.relation?.collectionId===tables[0].id)};
  });
  assert.deepEqual(result,{count:IDEAS.length,bad:[],apps:1,rows:0,frames:0,name:'模型用量簿',relation:true});
  assert.deepEqual(await overflow(p),[]);assert.deepEqual(p.errors,[]);
  console.log('✓ 搜尋快取欄位、試用後啟用一份空白應用、保留資料表關聯，逐份通過隔離檢查',result.count);
});
