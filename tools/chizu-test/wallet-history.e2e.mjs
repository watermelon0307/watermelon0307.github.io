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

  // 用整份預設清單查品名。刷、花、付、圓等字可能屬於品項，3D 和數量也不能當成價格。
  const issues=await p.evaluate(async()=>{
    const {paths}=await import('/chizu/modules/ledger/catalog.mjs');
    const {cats}=await import('/chizu/modules/ledger/data.mjs');
    const {readMany}=await import('/chizu/modules/ledger/read.mjs');
    const spending=new Set(cats('out').map(c=>c.id)),bad=[];
    const check=(label,expected)=>{
      const rows=readMany(label,'TWD');
      if(rows.length!==1||rows[0].title!==expected||rows[0].amount!==120)
        bad.push([label,rows.map(row=>[row.title,row.amount])]);
    };
    for(const {id,item} of paths)check((spending.has(id)?'':'收到')+item+' 120 元',item);
    for(const item of ['牙刷','花盆','肉圓','印刷 ①','豆花','預付卡','3D生成','棉花棒','支付寶','微信支付','巧克力方塊']){
      check('昨天買了'+item+' 120 元',item);
      check(item+'花了120元',item);
    }
    // 下一個品名可能以「月、筆、罐」開頭。已說出的上一個價格仍須保留。
    for(const {id,item} of paths.filter(r=>spending.has(r.id))){
      check('我剛買了'+item+'，花了120元',item);
      const label='午餐120元'+item+'75元，共195元';
      const pair=readMany(label,'TWD');
      if(pair.length!==2||pair[0].amount!==120||pair[1].amount!==75||pair[1].title!==item)
        bad.push([label,pair.map(r=>[r.title,r.amount])]);
    }
    return bad;
  });
  assert.deepEqual(issues,[]);
  console.log('✓ 預設品項、口頭支付用語與商品型號保留完整名稱和金額');

  const examples=await p.evaluate(async()=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    const {readMany}=await import('/chizu/modules/ledger/read.mjs');
    const {optionsFor}=await import('/chizu/modules/ledger/receipt-paste.mjs');
    const {toEntries}=await import('/chizu/modules/ledger/import-model.mjs');
    const {mapFields}=await import('/chizu/modules/ledger/columns.mjs');
    const entries=s=>readMany(s,'TWD').map(x=>[x.amount,x.category]);
    const guess=L.classifier();
    const quick=['茶','車費','生活用品','train','AI','API'];
    const imported=toEntries(quick.map(t=>['2026-12-24',t,'65']),mapFields(['日期','名稱','金額']),{}).out;
    const receipts=quick.map(t=>optionsFor({}).guess(t,'out'));
    const current=L.cats();
    const hidden=current.filter(c=>c.id!=='drink');
    const decisions=[guess('茶')];
    try {
      L.setCats('out',hidden);
      decisions.push(guess('茶'));
      L.setCats('out',[...hidden,{id:'custom',name:'茶',icon:'cup-soda',tint:'sea'}]);
      decisions.push(guess('茶'));
    } finally { L.setCats('out',null); }
    decisions.push(guess('茶'));
    return {
      ignored:['茶3包','車費 08：30','車費 08: 30','茶 2 袋','茶 3 杯','車費 08:30','茶 3 小時','茶 3小时','買茶會花 23 嗎','明天車費 45 元',
        'Tea 3 bags','Tea 2 bottles'].flatMap(entries),
      priced:['茶 3 包 180 元','三包茶180元','買3包茶花了180元','茶 2 杯共 100 元',
        'Paid $35 for 3 bags of tea','I paid 120 for 2 boxes of tea'].flatMap(entries),
      spoken:entries('午餐一百二十 車費四十五 茶六十五'),
      english:entries('Lunch $20, train $15, tea $8'),
      travel:readMany('的士 55元、交通費 45元').map(x=>[x.title,x.category]),
      distinguish:entries('茶 65 包子 20'),colon:entries('茶：65、車費：45'),receipts, imported:imported.map(x=>x.category),decisions
    };
  });
  const classes=['drink','move','daily','move','digital','dev'];
  assert.deepEqual(examples,{
    ignored:[],priced:[180,180,180,100,35,120].map(x=>[x,'drink']),
    spoken:[[120,'food'],[45,'move'],[65,'drink']],english:[[20,'food'],[15,'move'],[8,'drink']],
    travel:[['的士','move'],['交通費','move']],distinguish:[[65,'drink'],[20,'food']],
    colon:[[65,'drink'],[45,'move']],receipts:classes, imported:classes,decisions:['drink',null,'custom','drink']
  });
  console.log('✓ 文字、收據與匯入使用相同分類。數量、時間、問題與計畫不當成價格');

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
