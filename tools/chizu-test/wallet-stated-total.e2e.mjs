// 口述、快速建立、聊天和錢包共用同一份核對。任何合計都不能再成為一筆收支。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/today',size:'phone',reduced:true});
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const spoken='今天午餐一百二十元搭車四十五元買了一杯六十五元的奶茶總共兩百三十元';
  const day='午餐120元，搭車45元，奶茶65元，總共230元';
  const input=p.locator('.sh-ask:visible input').first(), batch=p.locator('.le-bat');
  const status=batch.locator('.le-stated [role=status]'),confirm=batch.locator('button[type=submit]');
  const hold=batch.getByRole('button',{name:'存到待確認'});
  const approve=batch.locator('.le-stated input[type=checkbox]');
  const bills=()=>p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    return [store.all('expense').map(e=>e.amount).sort((a,b)=>a-b),...['task','event','inbox'].map(k=>store.count(k))];
  });
  const empty=[[],0,0,0];
  const escape=async node=>{await p.keyboard.press('Escape');await node.waitFor({state:'detached'});};
  const total=async rows=>{
    await batch.waitFor();
    assert.deepEqual(await batch.locator('li input[aria-label$=金額]').evaluateAll(es=>es.map(e=>Number(e.value))),rows);
    assert.deepEqual(await overflow(p),[]);
  };
  const enter=async text=>{
    await input.fill(text);await input.press('Enter');await batch.waitFor();
  };
  const move=async hash=>p.evaluate(t=>{location.hash=t;},hash);
  const named=await p.evaluate(async()=>{
    const {readEntries,shopIn}=await import('/chizu/modules/ledger/read.mjs');
    const {checkTotal}=await import('/chizu/modules/ledger/entry-total.mjs');
    const inspect=text=>{
      const {rows,totals}=readEntries(text,'TWD');
      return [rows.map(r=>[r.title,r.amount,r.category,r.currency||'TWD',r.type]),checkTotal(totals,rows,'TWD')?.match];
    };
    const products=['2支牙刷','A4 紙','3D 列印','CR2032 電池','USB3.0 集線器','iPhone 16 Pro','12cm 花盆','2B 鉛筆'];
    return {
      pauses:inspect('我剛買了兩支牙刷，花了88元，買了棉花棒，12元，總共100元'),
      items:inspect('午餐一百二十元蛋餅七十五元，共一百九十五元'),
      words:inspect('午餐120 API75，便利貼20，共215'),
      ignored:['明天提醒我買牙刷，花了120元','新增筆記本 120 元','便利貼75','打算買花盆 80 元','同學要買 2B 鉛筆 30 元嗎？'].flatMap(t=>readEntries(t,'TWD').rows),
      prices:products.map(label=>readEntries(label+' 45元','TWD').rows.map(r=>[r.title,r.amount])),
      names:products,only:products.flatMap(label=>readEntries(label,'TWD').rows),
      cny:inspect('午餐 CN¥30，交通 CN¥5，合計 CN¥35'),
      jpy:inspect('筆記本 JP￥600，牙刷 JP￥400，共 JP￥1000'),
      gifts:inspect('收到紅包1000元，送出紅包500元，紅包支出200元，紅包300元')[0].map(r=>r.slice(-3)),
      sweets:inspect('2塊蛋糕120元 1杯奶茶60元，總共180元'),
      shops:['internet','Netflix','cabinet','NET 衣服','在NET買外套'].map(shopIn)
    };
  });
  assert.deepEqual(named.prices,named.names.map(x=>[[x,45]]));
  assert.deepEqual(named.only,[]);
  assert.deepEqual(named.ignored,[]);
  assert.deepEqual(named.pauses,[[['兩支牙刷',88,'daily','TWD','out'],['棉花棒',12,'daily','TWD','out']],true]);
  assert.deepEqual(named.items,[[['午餐',120,'food','TWD','out'],['蛋餅',75,'food','TWD','out']],true]);
  assert.deepEqual(named.words,[[['午餐',120,'food','TWD','out'],['API',75,'dev','TWD','out'],['便利貼',20,'study','TWD','out']],true]);
  assert.deepEqual(named.cny,[[['午餐',30,'food','CNY','out'],['交通',5,'move','CNY','out']],true]);
  assert.deepEqual(named.jpy,[[['筆記本',600,'study','JPY','out'],['牙刷',400,'daily','JPY','out']],true]);
  assert.deepEqual(named.gifts,[['pocket','TWD','in'],['gift','TWD','out'],['gift','TWD','out'],['pocket','TWD','in']]);
  assert.deepEqual(named.sweets,[[['2塊蛋糕',120,'drink','TWD','out'],['1杯奶茶',60,'drink','TWD','out']],true]);
  assert.deepEqual(named.shops,['','','','NET','NET']);
  assert.deepEqual(await bills(),empty);

  // 同幣別原句仍能核對。補匯率後才算入主要幣別，兩種合計互不替代。
  await enter('午餐 CN¥30，車費 CN¥5，共 CN¥35');
  await total([30,5]);
  assert.match(await status.innerText(),/CN¥35.*2 筆相符/s);
  assert.match(await batch.innerText(),/2 筆缺少匯率.*暫不計入 TWD 總額/);
  await batch.getByLabel('第 1 筆匯率').fill('4');
  await batch.getByRole('button',{name:'套用到同日另 1 筆'}).click();
  assert.equal(await batch.getByLabel('第 2 筆匯率').inputValue(),'4');
  assert.doesNotMatch(await batch.innerText(),/缺少匯率/);
  assert.match(await batch.locator('footer').innerText(),/支出 \$140/);
  assert.match(await status.innerText(),/CN¥35.*2 筆相符/s);
  await escape(batch);
  assert.deepEqual(await bills(),empty);

  await enter(spoken);
  await total([120,45,65]);
  assert.equal(await batch.getByLabel('第 3 筆名稱').inputValue(),'奶茶');
  assert.match(await status.innerText(),/230.*3 筆相符/s);
  assert.equal(await approve.count(),0);
  assert.equal(await confirm.isEnabled(),true);
  assert.deepEqual(await bills(),empty);
  await escape(batch);
  assert.equal(await input.inputValue(),spoken);

  // 改數字、取消勾選或貼入一組明細後，需要重新確認差額。
  await enter(day.replace('230','240'));
  await total([120,45,65]);
  assert.match(await status.innerText(),/240.*230.*少.*10/s);
  assert.equal(await confirm.isDisabled(),true);
  assert.equal(await hold.isDisabled(),true);
  const link=batch.getByRole('button',{name:'核對差額',exact:true});
  await link.click();
  assert.equal(await batch.locator('.le-stated').evaluate(el=>document.activeElement===el),true);
  await batch.evaluate(e=>e.requestSubmit());
  assert.deepEqual(await bills(),empty);
  await approve.check();assert.equal(await confirm.isEnabled(),true);
  const first=batch.getByLabel('第 1 筆金額');
  await first.fill('125');
  assert.match(await status.innerText(),/少.*5/s);
  assert.equal(await approve.isChecked(),false);
  assert.equal(await confirm.isDisabled(),true);
  await first.fill('130');
  assert.match(await status.innerText(),/240.*3 筆相符/s);
  assert.equal(await approve.count(),0);
  await batch.getByRole('checkbox',{name:'第 2 筆要記'}).click();
  assert.match(await status.innerText(),/少.*45/s);
  assert.equal(await confirm.isDisabled(),true);

  // 精簡版的斷點是 339px 或高度 479px。縮小、轉向和還原後是同一份草稿。
  await link.click();
  const normal=p.viewportSize();
  for(const [width,height,compact] of [[320,680,true],[820,900,false],[844,390,true],[normal.width,normal.height,false]]){
    await p.setViewportSize({width,height});
    await p.locator(compact?'.td-ask-line':'.td-ask').waitFor();
    await total([130,45,65]);
    await link.click();
    await batch.getByRole('checkbox',{name:'第 2 筆不記'}).waitFor();
    assert.match(await status.innerText(),/少.*45/s);
    assert.equal(await confirm.isDisabled(),true);
    assert.equal(await approve.evaluate(e=>{
      const r=e.getBoundingClientRect();
      return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===e;
    }),true);
  }
  await escape(batch);
  assert.equal(await input.inputValue(),day.replace('230','240'));
  assert.deepEqual(await bills(),empty);

  // 明確的筆數不是價格。混合幣別不可直接相加。
  await enter('午餐120元，奶茶65元，總共2筆');
  await total([120,65]);
  assert.match(await status.innerText(),/原句 2 筆.*已選 2 筆/s);
  await escape(batch);
  await enter('午餐120元，茶5美元，合計125元');
  await total([120,5]);
  assert.match(await status.innerText(),/幣別不同/);
  assert.equal(await confirm.isDisabled(),true);
  await escape(batch);

  await p.locator('.sh-plus').first().click();
  const cap=p.locator('.sh-cap'),area=cap.locator('textarea');
  await area.fill('早餐80元\n午餐120元\n以上兩筆共200元');
  await cap.locator('.sh-plan').filter({hasText:'合計只用來核對'}).waitFor();
  assert.match(await cap.locator('.sh-plan').innerText(),/2 筆支出.*200/);
  await cap.getByRole('button',{name:'核對收支',exact:true}).click();
  await total([80,120]);
  await escape(batch);
  assert.match(await area.inputValue(),/以上兩筆共200元/);
  await area.fill('早餐80元\n午餐120元\n總共 2 筆');
  await cap.locator('.sh-plan').filter({hasText:'合計只用來核對'}).waitFor();
  await cap.getByRole('button',{name:'核對收支',exact:true}).click();
  await total([80,120]);
  assert.match(await status.innerText(),/原句 2 筆.*已選 2 筆/s);
  await escape(batch);
  await escape(cap);
  await move('#/chat');
  await p.locator('.ch-in').first().waitFor();
  await p.evaluate(async s=>{await (await import('/chizu/modules/chat/session.mjs')).session().send(s);},spoken);
  await p.getByText(/把合計和明細分開核對/).first().waitFor();
  await p.locator('.ch-u').filter({hasText:spoken}).getByRole('button',{name:'從這則訊息記帳'}).click();
  const dlg=p.locator('.le-incoming');
  await dlg.getByRole('button',{name:'預覽帳單'}).click();
  await total([120,45,65]);
  await escape(batch);await escape(dlg);
  assert.deepEqual(await bills(),empty);

  // 在小金庫只有一筆明細也先核對。有差額時按勾選內容記帳，不寫入合計。
  await move('#/ledger');
  const box=p.getByLabel('記一筆，用一句話').first();
  // 語句中有數量、前置價格或計畫時，不能把名稱截到下一筆，也不能直接入帳。
  const parsed=await p.evaluate(async()=>{
    const {readEntries}=await import('/chizu/modules/ledger/read.mjs');
    const samples=[
      '早餐80＋午餐120＝200','A1 + B2 = 3','我今天買了飯糰 50 元跟豆漿 25 元，合計 75 元',
      '買一杯65元的奶茶和一顆10元的茶葉蛋，共75元',
      '１２０元的飲料 ４５元的飯糰，總共１６５元',
      '公共汽車30元，共享單車20元，合計50元',
      '3 杯咖啡，共120元','早餐，總共80元','早餐80元咖啡35元共一百一十五元',
      '先搭車四十五元又買了一顆十元的茶葉蛋和一杯六十五元的奶茶，合計120元',
    ];
    return samples.map(text=>readEntries(text,'TWD').rows.map(r=>[r.title,r.amount]));
  });
  assert.deepEqual(parsed,[
    [['早餐',80],['午餐',120]],[],[['飯糰',50],['豆漿',25]],
    [['奶茶',65],['茶葉蛋',10]],[['飲料',120],['飯糰',45]],
    [['公共汽車',30],['共享單車',20]],[['3 杯咖啡',120]],[['早餐',80]],
    [['早餐',80],['咖啡',35]],[['搭車',45],['茶葉蛋',10],['奶茶',65]],
  ]);
  await box.fill('午餐120元，明天搭車45元');await box.press('Enter');
  await total([120]);
  assert.match(await batch.innerText(),/略過計畫/);
  await escape(batch);
  assert.deepEqual(await bills(),empty);

  // 在空白批次中貼上多行明細。不把合計列留作第四筆。
  await box.fill('');
  await p.locator('.le-cap').first().getByRole('button',{name:'拍照、截圖、一次好幾筆'}).click();
  await p.getByRole('menuitem',{name:'一次好幾筆'}).click();
  await batch.waitFor();
  const paste=text=>batch.evaluate((f,t)=>{
    const e=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(e,'clipboardData',{value:{getData:()=>t}});
    f.querySelector('input').dispatchEvent(e);
  },text);
  await paste('早餐\t80\n午餐\t120\n合計\t210');
  await total([80,120]);
  assert.match(await status.innerText(),/210.*200.*少.*10/s);
  assert.equal(await confirm.isDisabled(),true);
  await paste('咖啡 25\n合計 25');
  await total([80,120]);
  assert.equal(await confirm.isDisabled(),true);
  await escape(batch);
  assert.deepEqual(await bills(),empty);
  await box.fill('早餐80元，合計100元');await box.press('Enter');
  await total([80]);
  assert.equal(await confirm.isDisabled(),true);
  assert.deepEqual(await bills(),empty);
  await approve.check();await confirm.click();
  await batch.waitFor({state:'detached'});
  assert.deepEqual(await bills(),[[80],0,0,0]);
  await box.fill(day);await box.press('Enter');
  await total([120,45,65]);
  await confirm.click();await batch.waitFor({state:'detached'});
  assert.deepEqual(await bills(),[[45,65,80,120],0,0,0]);
  // 午餐是舊帳，先不勾選。核對時不能沿用原本三筆的合計。
  await box.fill('午餐120元，計程車180元，合計300元');await box.press('Enter');
  await total([120,180]);
  await batch.getByRole('checkbox',{name:'第 1 筆不記'}).waitFor();
  assert.match(await status.innerText(),/300.*180.*少.*120/s);
  assert.equal(await confirm.isDisabled(),true);
  await batch.getByRole('checkbox',{name:'第 1 筆不記'}).click();
  assert.match(await status.innerText(),/300.*2 筆相符/s);
  assert.equal(await confirm.isEnabled(),true);
  await escape(batch);
  assert.deepEqual(await bills(),[[45,65,80,120],0,0,0]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 今天、快速建立、聊天和小金庫核對原句合計，改字取消確認，差額與幣別提示，真實入帳不含合計');
});
