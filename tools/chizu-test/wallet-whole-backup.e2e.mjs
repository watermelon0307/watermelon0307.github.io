// 一般備份還原時不刪現有帳目，選擇包含錢包時則需要解鎖。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/sync'});
  p.setDefaultTimeout(30000);
  await p.waitForSelector('.sy');
  const generic=await p.evaluate(async()=>{
    const [B,L,K,{store},{blobs},{settings},{db}]=await Promise.all(['modules/sync/backup','modules/ledger/data',
      'modules/ledger/lock','core/store','core/blobs','core/settings','core/db'].map(m=>import('/chizu/'+m+'.mjs')));
    await K.ready;
    L.changeBase('CNY');
    const photo=await blobs.put(new Blob(['only finance'],{type:'image/jpeg'}),{private:true});
    const acct=L.saveAcc(null,{type:'bank',title:'日常存款',now:4000});
    const tx=L.save({title:'家庭電費',category:'home',account:acct.id,type:'out',amount:400,receipt:photo});
    const note=store.create('note',{title:'日常筆記'});
    await db.addVersion({obj:tx.id,at:tx.updatedAt,version:1,data:tx,label:'收據舊版'});
    settings.set('ledger.aiBooks',{personal:true});
    settings.set('ai.read',{money:'ask',health:'ask'});
    settings.set('ai.kinds',{expense:false,task:false});
    settings.set('ledger.veil',true);
    settings.set('cap.draft','尚未核對的午餐 321');
    const pkg=await B.makeBackup();
    const r=await B.readBackup(pkg.blob);
    window.w={B,L,K,store,settings,acct,tx,note,photo,r};
    return {draft:JSON.stringify(r).includes('尚未核對的午餐')||Object.hasOwn(r.settings,'cap.draft'),
      count:pkg.count,flag:r.about.wallet,files:r.files.length,note:r.objects.some(o=>o.id===note.id),
      money:JSON.stringify(r).includes('家庭電費')||JSON.stringify(r).includes(photo),
      prefs:Object.keys(r.settings).some(k=>k.startsWith('ledger.'))};
  });
  assert.deepEqual(generic,{draft:false,count:1,flag:false,files:0,note:true,money:false,prefs:false});
  const ui=n=>p.getByRole('button',{name:n,exact:true}).last();
  await ui('備份成檔案').click();
  const toggle=p.getByRole('switch',{name:'包含起司錢包'});
  await toggle.waitFor();assert.equal(await toggle.getAttribute('aria-checked'),'false');
  await toggle.click();await ui('存成檔案').click();
  const warning=p.getByRole('dialog').filter({hasText:'儲存未加密的錢包資料？'}).last();
  await warning.waitFor();await warning.getByRole('button',{name:'取消'}).click();
  await warning.waitFor({state:'detached'});
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  assert.deepEqual(await overflow(p),[]);
  await p.keyboard.press('Escape');await toggle.waitFor({state:'detached'});

  const result=await p.evaluate(async()=>{
    const {B,K,store,L,settings,tx,acct,note,photo,r}=w;
    const pass='only temporary backup';
    const full=await B.makeBackup({pass,wallet:true});
    const locked=await B.readBackup(full.blob);
    const j=await B.readBackup(full.blob,pass);
    const exported=JSON.stringify(j).includes('尚未核對的午餐')||Object.hasOwn(j.settings,'cap.draft');
    // 模擬舊版捎帶未送出的快速輸入。兩種備份都不應在還原時寫入。
    r.settings['cap.draft']='來自一般備份的草稿';
    j.settings['cap.draft']='來自完整備份的草稿';
    const budget=L.setBudget('all',2300);
    store.update(note.id,{title:'第二版'});
    await B.restoreBackup(r,'swap');
    const kept=settings.peek('cap.draft');
    const restored=[store.peek(note.id).title,L.budgetOf('all').amount,L.balance(store.peek(acct.id))];
    await K.setPin('1834');K.close();
    const refused=async fn=>{try{await fn();return false;}catch(e){return /解鎖/.test(e.message);}};
    const blocked=await refused(()=>B.makeBackup({wallet:true}));
    const noRestore=await refused(()=>B.restoreBackup(j,'swap'));
    const ordinary=await B.makeBackup();
    await K.tryPin('1834');
    settings.set('ledger.veil',false);
    settings.set('ledger.aiBooks',{personal:false});
    settings.set('ai.read',{money:'off'});settings.set('ai.kinds',{fund:false});
    await B.restoreBackup(j,'swap');
    return [exported,kept,settings.peek('cap.draft'),locked.locked,j.about.wallet,j.files[0].id===photo,j.objects.some(o=>o.id===tx.id),j.settings['ledger.currency'],
      !!j.settings['ledger.veil'],!!j.settings['ledger.aiBooks'],j.settings['ai.read'],j.settings['ai.kinds'],settings.get('ai.read'),settings.get('ai.kinds'),restored,blocked,noRestore,ordinary.count,
      L.veiled(),settings.get('ledger.aiBooks').personal,!!store.peek(budget.id).deletedAt,L.balance(store.peek(acct.id))];
  });
  assert.deepEqual(result,[false,'尚未核對的午餐 321','尚未核對的午餐 321',true,true,true,true,'CNY',false,false,{health:'ask'},{task:false},{health:'ask',money:'off'},{task:false,fund:false},['日常筆記',2300,3600],true,true,1,false,false,true,3600]);
  // 舊版資料沒記幣別時沿用來源主幣。在新裝置加進來會帶入計價方式，但現有帳目不會被轉換。
  const other=await open({size:'small',path:'/chizu/#/sync'});
  await other.waitForSelector('.sy');
  const units=await other.evaluate(async()=>{
    const [B,L,K,{store},{settings}]=await Promise.all(['modules/sync/backup','modules/ledger/data',
      'modules/ledger/lock','core/store','core/settings'].map(n=>import('/chizu/'+n+'.mjs')));
    await K.ready;
    const receipt={about:{app:'chizu',wallet:true},settings:{'ledger.currency':'CNY'},versions:[],files:[],objects:[
      {id:'account_legacy',kind:'account',start:30150,type:'cash',title:'舊錢包'},
      {id:'expense_legacy',kind:'expense',title:'生活費',type:'out',amount:5260,date:'2026-12-27',account:'account_legacy'},
      {id:'budget_legacy',kind:'budget',amount:7000,cat:'all'}
    ]};
    const get=()=>[L.base(),...receipt.objects.map(o=>store.peek(o.id)?.currency),L.balance(store.peek('account_legacy')),
      L.budgetOf('all','2026-12')?.left,L.rateFor('TWD')];
    await B.restoreBackup(receipt,'add');
    const start=get();
    L.changeBase('TWD',.25);
    await B.restoreBackup(receipt,'add');
    const added=get();
    await B.restoreBackup({...receipt,settings:{}},'swap');
    const swapped=[...get(),L.rateFor('CNY'),settings.peek('ledger.planFX')||null];
    return {start,added,swapped};
  });
  assert.deepEqual(units.start,['CNY','CNY','CNY','CNY',24890,1740,null]);
  assert.deepEqual(units.added,['TWD','CNY','CNY','CNY',24890,6960,1]);
  assert.deepEqual(units.swapped,['TWD','TWD','TWD','TWD',24890,1740,1,null,null]);
  assert.deepEqual(other.errors,[]);
  assert.deepEqual(p.errors,[]);
  console.log('一般備份排除帳目、照片、版本和錢包設定，整份還原保留未選取的帳本，鎖定與手動授權通過');
});
