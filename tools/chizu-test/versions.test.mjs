import test from 'node:test';
import assert from 'node:assert/strict';
import {extractTasks} from '../../chizu/text/tasks.mjs';
import {compareVersions,passages,versionText,excerpt} from '../../chizu/text/versions.mjs';

const compare=(a,b,opts)=>{
  const d=compareVersions(a,b,opts);
  const seenA=new Uint8Array(d.left.lines.length),seenB=new Uint8Array(d.right.lines.length);
  for(const item of d.items){
    assert.ok(item.n||item.m);
    const [old,next]=passages(d,item);
    for(const [p,doc,seen,n] of [[old,d.left,seenA,item.n],[next,d.right,seenB,item.m]]){
      if(!n){assert.equal(p,null);continue;}
      assert.equal(p.last-p.line+1,n);
      assert.equal(p.text,doc.lines.slice(p.line-1,p.last).join('\n'));
      for(let i=p.line-1;i<p.last;i++)assert.equal(seen[i]++,0);
    }
    if(item.kind==='move')assert.equal(old.text,next.text);
  }
  const same=(side,seen)=>side.keys.filter((_,i)=>!seen[i]);
  assert.deepEqual(same(d.left,seenA),same(d.right,seenB));
  assert.equal(d.same,same(d.left,seenA).length);
  assert.equal(d.items.length,Object.values(d.counts).reduce((x,y)=>x+y,0));
  return d;
};
test('逐行比對保留重複段與移動，來源行號可選中原句',()=>{
  const repeated=compare('提案\n閱讀\n閱讀\n放學','提案\n閱讀\n放學');
  assert.equal(repeated.counts.del,1);
  assert.equal(passages(repeated,repeated.items[0])[0].text,'閱讀');
  const swap=compare('開場\n閱讀\n問題\n討論\n結束','開場\n問題\n討論\n閱讀\n結束');
  assert.deepEqual(swap.items,[{kind:'move',i:1,n:1,j:3,m:1}]);
  const draft=compare('原本\r\n📚 5 本\r\n\r\n稿末','原本\n📚 12 本\n\n稿末\n');
  assert.deepEqual(draft.items,[{kind:'edit',i:1,n:1,j:1,m:1}]);
  assert.equal(passages(draft,draft.items[0])[0].from,3);
  const report=versionText(draft,['A','B']);
  for(const word of ['原稿第 2 行','新稿第 2 行','📚 5 本','📚 12 本'])assert.ok(report.includes(word));
});
test('段首縮排及空白行保留，可選擇略過行首尾空白',()=>{
  assert.equal(compare('   \n原文','\n原文').counts.edit,1);
  assert.equal(compare('   \n原文','\n原文',{trim:true}).items.length,0);
  assert.equal(compare('第一稿\n\n第二稿','第一稿\n第二稿',{trim:true}).counts.del,1);
  assert.equal(compare('a\nb\n','a\r\nb').items.length,0);
  for(const s of ['','\n','\n\n','文字','中文\r兩行','A\nA\n','\n\u200d'])for(const t of ['','A','A\nA','A\nA\nA','A\n\nA'])compare(s,t);
});
test('超過預覽上限的差異可完整匯出，長行的節錄不切斷代理對',()=>{
  const text=n=>Array.from({length:42},(_,i)=>'共同段落 '+i+'\n備註 '+i+' '+n).join('\n');
  const d=compare(text('修前'),text('修後'));
  assert.equal(d.counts.edit,42);
  const first=versionText(d,['a','b']);
  assert.match(first,/共 42 處，列出前 24 處/);assert.doesNotMatch(first,/備註 41 修後/);
  assert.match(versionText(d,['a','b'],{limit:Infinity,width:Infinity}),/備註 41 修後/);
  const a='📚'.repeat(3000),b='🧀'.repeat(300);
  const line=versionText(compare(a+'14:30'+b,a+'16:30'+b),['a','b']);
  assert.match(line,/14:30/);assert.match(line,/16:30/);assert.ok(line.length<960);
  for(const s of [line,excerpt(b,371,51),excerpt(a,0,31)])assert.equal(decodeURIComponent(encodeURIComponent(s)),s);
});
test('不同排列與空白資料中，每束差異只出現一次，兩邊相同的部分逐行吻合',()=>{
  let seed=14;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const lines=n=>Array.from({length:n},()=>['','甲','乙','丙','第 '+Math.floor(random()*80)+' 行',' 代號','開場','收尾'][Math.floor(random()*8)]).join('\n');
  for(let i=0;i<200;i++)compare(lines(1+Math.floor(random()*74)),lines(Math.floor(random()*83)));
  compare(lines(360),lines(584));
  compare(lines(12000),lines(14800));
});
test('超長逐字稿不會漏掉最後幾行的更正',()=>{
  const rows=Array(45000).fill('下一頁');
  rows[33865]='學習';
  const before=rows.join('\n');
  rows[33865]='學習筆記';
  const d=compare(before,rows.join('\n'));
  assert.equal(d.items.length,1);
  assert.equal(passages(d,d.items[0])[0].line,33866);
});

test('省略冒號的待辦口述也能定位，略過說明、詢問、取消和已完成項目',()=>{
  const body='社團會議\n待辦 整理讀書會的筆記。\n待办 明天交报告\nTODO Send notes';
  const rows=extractTasks(body,{now:'2026-12-28T09:00:00+08:00'});
  assert.deepEqual(rows.map(r=>r.title),['整理讀書會的筆記','交报告','Send notes']);
  assert.equal(rows[1].due,'2026-12-29');
  for(const row of rows)assert.ok(body.slice(...row.span).includes(row.title));
  for(const line of ['待辦 清單','待辦 設定教學','待辦 開會取消','待辦 記得買筆嗎？','待辦 繳電費已完成','待辦 昨天寄了信','待办 不必去图书馆'])
    assert.deepEqual(extractTasks(line),[],line);
});

test('口述標題保留清單，同名同時只留一次，分開指定的兩個期限都保留',()=>{
  const now='2026-12-30T08:00:00+08:00';
  const tasks=s=>extractTasks(s,{now});
  assert.deepEqual(tasks('待辦 清單\n- 整理讀書會的筆記\n- 申請會議室').map(t=>t.title),['整理讀書會的筆記','申請會議室']);
  assert.deepEqual(tasks('待辦清單\n- 整理會議紀錄\n- 送交圖稿').map(t=>t.title),['整理會議紀錄','送交圖稿']);
  assert.deepEqual(tasks('TODO Export images').map(t=>t.title),['Export images']);
  const list=tasks('待辦 明天 13:00 買牛奶\n待辦 明天 13:00 買牛奶\n待辦 明天 18:00 買牛奶\n待辦 後天 13:00 買牛奶\n記得買牛奶。');
  assert.deepEqual(list.map(t=>[t.title,t.due,t.dueTime]),[
    ['買牛奶','2026-12-31','13:00'],['買牛奶','2026-12-31','18:00'],['買牛奶','2027-01-01','13:00']]);
});
