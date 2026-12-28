// 同名的交易可以在不同帳本有不同分類。測試只在隔離的本機帳本裡產生虛構資料。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',fixedTime:'2026-12-27T10:00:00+08:00'});
  p.setDefaultTimeout(60000);
  const b=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  await p.locator('.le-wallet').waitFor();
  const result=await p.evaluate(async()=>{
    const [{store},{settings},L,{often},{readMany},{optionsFor},{toEntries},{mapFields},{candidate}]=
      await Promise.all(['core/store','core/settings','modules/ledger/data','modules/ledger/capture',
        'modules/ledger/read','modules/ledger/receipt-paste','modules/ledger/import-model','modules/ledger/columns',
        'modules/ledger/presets'].map(k=>import('/chizu/'+k+'.mjs')));
    const book=store.create('lbook',{title:'插畫採買',solo:true,currency:'TWD',count:false,me:'a',members:[{id:'a',name:'我'}]});
    const title='方格星雨', hidden='海邊雲朵', tmp='星河漫步';
    const create=props=>store.create('expense',{title,amount:120,currency:'TWD',type:'out',category:'move',date:'2026-12-20',...props});
    create({});
    create({category:'shop',bookId:book.id,date:'2026-12-23'});
    create({category:'food',date:'2026-11-11'});
    create({title:tmp,category:'study',bookId:book.id});
    const guesses=id=>[
      L.guessCat(title,'out',id),
      readMany(title+' 120 元、早餐 45 元','TWD',null,id)[0]?.category,
      optionsFor({bookId:id}).guess(title,'out'),
      toEntries([['2026-12-24',title,'91']],mapFields(['日期','名稱','金額']),{bookId:id}).out[0].category
    ];
    const personal=guesses(''),project=guesses(book.id);
    const other=L.guessCat(tmp), remembered=L.classifier(book.id);
    const locked=create({title:hidden,locked:true});
    create({title:hidden,secret:true});
    create({title:hidden,secret:true});
    create({title:hidden,archived:true});
    const concealed=[L.guessCat(hidden),often().some(e=>e.title===hidden),candidate(locked)];
    store.update(book.id,{secret:true});
    const secret=[remembered(title),L.guessCat(title,'out',book.id)];
    store.update(book.id,{secret:false});
    settings.set('ledger.veil',true);
    const masked=[remembered(title),L.guessCat(title),L.guessCat('早餐')];
    settings.set('ledger.veil',false);
    return {personal,project,concealed,other,secret,masked,count:store.all('expense').length};
  });
  assert.deepEqual(result.personal,Array(4).fill('move'));
  assert.deepEqual(result.project,Array(4).fill('shop'));
  assert.deepEqual(result.concealed,[null,false,false]);
  assert.deepEqual(result.secret,[null,null]);
  assert.deepEqual(result.masked,[null,null,'food']);
  assert.equal(result.other,null);
  console.log('✓ 批量文字、收據、帳單與表單各用所選帳本，封存、私密與已隱藏的交易不提供建議');

  const original=await p.evaluate(async()=>{
    const {toEntries}=await import('/chizu/modules/ledger/import-model.mjs');
    const {mapFields}=await import('/chizu/modules/ledger/columns.mjs');
    const {separate}=await import('/chizu/modules/ledger/statements.mjs');
    const {out:[item],categoryTitles}=toEntries([['2026-12-04','零用錢','零用錢','收入','800']],
      mapFields(['日期','名稱','分類','收支','金額']),{},{});
    const old={...item,title:'',batchId:'old'};
    const check=separate([item],[old],categoryTitles);
    return [item.title,item.type,check.repeats.length,categoryTitles?.size,'categoryTitles' in item];
  });
  assert.deepEqual(original,['零用錢','in',1,1,false]);
  console.log('✓ 名稱與分類同名時保留名稱，仍可辨識舊的無名稱批次');
  await b('記一筆').click();
  const entry=p.locator('.le-add');
  await entry.getByRole('textbox',{name:'名稱',exact:true}).fill('方格星雨');
  const selected=()=>entry.locator('.le-cats [aria-checked=true]').innerText();
  assert.equal(await selected(),'交通');
  await b('店家、標籤、分帳、收據',entry).click();
  const switchTo=async name=>{
    const chooser=b('記在哪本',entry);
    await chooser.click();
    await p.locator('.cz-sheet-w:not(.is-out) .cz-menu,.cz-pop:not(.is-out) .cz-menu').getByText(name,{exact:true}).click();
    // 選單關閉後才會執行改選帳本，等表單顯示目標名稱再核對分類。
    await chooser.getByText(name,{exact:true}).waitFor();
  };
  await switchTo('插畫採買');
  assert.equal(await selected(),'購物');
  await entry.getByRole('radio',{name:'餐飲',exact:true}).click();
  await switchTo('我的收支');
  assert.equal(await selected(),'餐飲');
  assert.deepEqual(await overflow(p),[]);
  assert.equal(await p.evaluate(async()=>(await import('/chizu/core/store.mjs')).store.all('expense').length),result.count);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 切換帳本會更新自動分類，保留手動選擇，不會新增交易');
});
