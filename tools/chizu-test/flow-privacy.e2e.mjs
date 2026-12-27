// 只在臨時資料庫檢查讀取節點與權限，不啟用、不執行任何排程。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/flow/market',size:'small'});
  p.setDefaultTimeout(75000);
  await p.waitForSelector('.mk-find');
  await p.waitForFunction(async()=>!(await import('/chizu/shell/state.mjs')).booting.value);
  const result=await p.evaluate(async()=>{
    const [F,{reviews},{permInfo},{store:S},{blobs:B},{fileOf},{fileIn},{settings:G},{today},A,D]=await Promise.all(
      ['flow/index','flow/reviews','flow/nodes/perms','core/store','core/blobs','flow/nodes/world','connect/filein','core/settings','core/time','modules/genesis/plan','modules/database/data']
        .map(k=>import('/chizu/'+k+'.mjs')));
    const run=(type,params={})=>F.nodeType(type).run({params,scope:{}});
    const query=rule=>run('review.count',{rule});
    const deny=fn=>Promise.resolve().then(fn).then(()=>false,()=>true);
    const put=(name,flag=false)=>B.put(new Blob(['test'],{type:'text/plain'}),{name,private:flag});
    const [normal,orphan,linked,locked,deleted]=await Promise.all([put('一般'),put('私密',true),put('舊收據'),put('帳本'),put('已刪除')]);
    const t=today(),exp={title:'書',date:t,amount:80,type:'out',currency:'TWD',cat:'x'};
    S.create('expense',{...exp,receipt:linked});
    S.create('note',{title:'鎖定',locked:true,cover:locked});
    S.remove(S.create('note',{title:'舊資料',cover:deleted}).id);
    S.create('task',{title:'工作',due:t,priority:'high'});
    S.create('task',{title:'隱私',due:t,priority:'high',secret:true});
    const ids=[orphan,linked,locked,deleted];
    const missing=await Promise.all(ids.flatMap(id=>[deny(()=>fileOf(id)),deny(()=>fileIn(id))]));
    const plain=(await fileOf(normal)).name;
    const found=(await run('file.list')).files.map(x=>x.name);
    const bad=[];
    for(const r of reviews){
      const f=F.templateOf(r.id).make();
      const expected='review.count:'+r.id;
      if(!F.neededPermissions(f).includes(expected)||permInfo(expected).name!==r.title)bad.push(r.id+'權限');
      try{
        const v=await query(r.id);
        if(Object.keys(v).length!==1||!Number.isInteger(v.count))bad.push(r.id+'回傳欄位');
      }catch(e){bad.push(r.id+e.message);}
    }
    S.create('expense',{...exp,title:'保密',amount:720,secret:true});
    const restricted=await Promise.all(['risk','envelopes','reserve','forecast'].map(id=>deny(()=>query('money-'+id))));
    const tasks=await query('tasks-first');
    const spending=await run('ledger.summary',{range:'today'});
    const c=A.build(A.clean(A.IDEAS.find(i=>i.id==='plants'))),[tables,care]=A.tablesOf(S.peek(c));
    const [o]=D.addMany(tables.id,[{title:'窗邊'}]).ids;
    const read=()=>run('data.query',{collectionId:tables.id});
    const write=()=>run('record.save',{collectionId:tables.id,recordId:o,values:{title:'更改'}});
    const manual=[await deny(read),await deny(write)];
    S.update(c,{toolMode:'read'});
    const readOnly=[(await read()).count,await deny(write)];
    S.update(c,{toolMode:'write'});
    const row=await deny(()=>run('record.save',{collectionId:care.id,recordId:o,values:{title:'其他表格'}}));
    G.set('ledger.veil',true);
    const hidden=await Promise.all([deny(()=>query('money-risk')),deny(()=>run('ledger.summary')),deny(()=>run('subs.renewals')),deny(()=>query('things-stock'))]);
    return {bad,restricted,found,plain,missing,tasks,total:spending.total,manual,readOnly,row,hidden,n:S.all('flow').length};
  });
  assert.deepEqual(result,{bad:[],restricted:[true,true,true,true],found:['一般'],plain:'一般',missing:Array(8).fill(true),tasks:{count:1},total:80,
    manual:[true,true],readOnly:[1,true],row:true,hidden:[true,true,true,true],n:0});
  await p.getByPlaceholder('搜尋模板').fill('免費試用到期');
  await p.locator('.mk-card').filter({hasText:'免費試用到期'}).click();
  await p.waitForSelector('.mk-one');assert.deepEqual(await overflow(p),[]);assert.deepEqual(p.errors,[]);
  console.log('✓ 逐項核對範本讀取條件、未啟用、拒絕隱藏金額、封鎖私密附件及未授權表格');
});
