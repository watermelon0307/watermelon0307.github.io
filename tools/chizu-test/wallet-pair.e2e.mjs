import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/review',size:'small'});
  p.setDefaultTimeout(36000);
  await p.waitForSelector('.le-review');
  await p.evaluate(async()=>{
    const [L,R,{settings},{store}]=await Promise.all(['modules/ledger/data','modules/ledger/review-data','core/settings','core/store']
      .map(n=>import('/chizu/'+n+'.mjs')));
    settings.set('ledger.currency','CNY');
    L.setRate('USD',7);
    const a=L.saveAcc(null,{title:'日常帳戶',type:'bank',currency:'CNY',now:1800});
    const b=L.saveAcc(null,{title:'外幣帳戶',type:'bank',currency:'USD',now:200});
    const legs=[
      {type:'out',title:'銀行轉出',currency:'CNY',account:a.id,date:'2025-10-12',amount:716,transferHint:true,reference:'BANK-A1'},
      {type:'in',title:'換匯轉入',currency:'USD',account:b.id,date:'2025-10-15',amount:100,transferHint:true,reference:'BANK-B1',invoice:'AB-123'}
    ];
    R.enqueue(legs,'bank');
    window.pair={L,R,store,a,b,legs};
  });
  const button=name=>p.getByRole('button',{name,exact:true}).first();
  const stage=p.locator('.le-pair-transfer');
  await button('配對轉帳').click();
  await stage.getByText('日常帳戶',{exact:true}).click();
  await stage.getByText('外幣帳戶',{exact:true}).click();
  const charge=stage.getByRole('textbox',{name:'已含手續費'});
  await charge.fill('716');
  assert.equal(await button('確認合併').isDisabled(),true);
  await charge.fill('6.009');
  assert.equal(await button('確認合併').isDisabled(),true);
  await charge.fill('6');
  assert.match(await stage.innerText(),/0\.14084507/);
  assert.deepEqual(await overflow(p),[]);
  await button('確認合併').click();
  await stage.waitFor({state:'detached'});
  const data=await p.evaluate(()=>{
    const {a,b,L,R,store,legs}=window.pair;
    const m=store.where('expense',r=>r.type==='move')[0];
    const t=L.total(L.pick({}));
    const before=[L.balance(a),L.balance(b),t.in,t.out,m.targetDate,m.targetCur,m.targetAmount,m.amount,m.targetReference];
    const rows=R.enqueue(legs,'bank');
    const checks=R.review(R.pending());
    const states=rows.map(d=>checks.get(d.id).state);
    const matched=rows.map(d=>R.reconcilable(d,checks.get(d.id)));
    const n=R.reconcile(matched);
    const after=[L.balance(a),L.balance(b),R.pending().length,n,Object.keys(store.peek(m.id).checked).length];
    return {before,states,after};
  });
  assert.deepEqual(data.before,[1084,300,0,6,'2025-10-15','USD',100,710,'BANK-B1']);
  assert.deepEqual(data.states,['repeat','matched']);
  assert.deepEqual(data.after,[1084,300,0,2,2]);
  const files=await p.evaluate(async()=>{
    const {L,R,store,a,b}=window.pair;
    const [I,E,C,S,X,CSV]=await Promise.all(['modules/ledger/io','modules/ledger/export','modules/ledger/columns',
      'modules/ledger/statements','calc/xlsx','calc/csv'].map(n=>import('/chizu/'+n+'.mjs')));
    const move=store.where('expense',r=>r.type==='move')[0];
    const source=[move];
    const data={csv:CSV.toDelimited(I.csvRows(source),',',{guard:true}),json:E.ledgerJSON(source),xlsx:X.toXLSX(await E.toBook(source))};
    const all=[];
    for(const [ext,f] of Object.entries(data)){
      const [head,...rows]=await S.statement(new File([f],'transfer.'+ext));
      const map=C.mapFields(head);
      const {out,problems}=I.toEntries(rows,map,{reconcile:true});
      if(problems.length)throw Error(ext+' '+JSON.stringify(problems));
      const d=out[0];
      all.push([d.type,d.amount,d.currency,d.targetAmount,d.targetCur,d.account===a.id,d.to===b.id,
        d.targetDate,d.reference,d.targetReference,S.separate(out,[move]).repeats.length]);
    }
    const [head,...rows]=I.csvRows(source);
    const map=C.mapFields(head),[line]=rows;
    const malformed=line.slice();
    malformed[map.targetAmount]='100.001';
    const bad=I.toEntries([malformed],map,{reconcile:true}).bad;
    const skipped=I.toEntries(rows,map,{}).bad;
    const wrong=I.toEntries(rows,map,{account:b.id,reconcile:true}).bad;
    const clone=line.slice();
    clone[map.targetAmount]='99';clone[map.amount]='699';clone[map.date]='2025-11-01';
    clone[map.targetDate]='2025-11-02';clone[map.reference]='NEW-A';clone[map.targetReference]='NEW-B';clone[map.targetInvoice]='AB-124';
    const [d]=R.enqueue(I.toEntries([clone],map,{reconcile:true}).out,'file');
    const [saved]=R.post([d.id]);
    return {all,bad,skipped,wrong,after:[saved.targetAmount,L.balance(a),L.balance(b),L.total(L.pick({})).out]};
  });
  assert.deepEqual(files,{all:Array(3).fill(['move',710,'CNY',100,'USD',true,true,'2025-10-15','BANK-A1','BANK-B1',1]),
    bad:1,skipped:1,wrong:1,after:[99,385,399,6]});
  const rejected=await p.evaluate(()=>{
    const {a,b,L,R,store,legs}=window.pair;
    const c=L.saveAcc(null,{title:'現金',type:'cash',currency:'CNY',now:0});
    const [out,into]=R.enqueue([{...legs[0],reference:'OTHER',amount:202},
      {...legs[1],reference:'OTHER2',invoice:null,currency:'CNY',account:c.id,amount:200}],'file');
    const expected=new Set([out,into,store.peek(a.id),store.peek(c.id)]);
    const check=fn=>{try{fn();return false;}catch{return true;}};
    const wrong=check(()=>R.combinePair(out.id,into.id,{expected,manual:true,fee:1}));
    const same=R.transferPreview(out,into,2).principal;
    R.saveDraft(into.id,{amount:195});
    const changed=check(()=>R.combinePair(out.id,into.id,{expected,manual:true,fee:2}));
    const cross=R.legsAgree(out,{...into,bookId:'lbook_different'});
    const late=R.legsAgree(out,{...into,date:'2025-10-16'});
    return [same,wrong,changed,cross,late,R.pending().length,L.balance(a),L.balance(b)];
  });
  assert.deepEqual(rejected,[200,true,true,false,false,2,385,399]);
  assert.deepEqual(p.errors,[]);
});
