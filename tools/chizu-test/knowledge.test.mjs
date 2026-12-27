import assert from 'node:assert/strict';
import test from 'node:test';
import {intent,inspect,choose,grounded,excerpt,passages} from '../../chizu/modules/brain/evidence.mjs';

const search=(texts,q,limit=8)=>choose(texts.flatMap((text,id)=>{
  const iter=inspect({id,text,title:''},intent(q));
  for(;;){
    const row=iter.next();
    if(row.done)return row.value;
  }
}),limit);
test('原文不改字，繁簡和全形可以交叉找。問到日期優先列有日期的句子',()=>{
  const texts=['期末成果需含草圖','報告\n  期末成果的截止日期是 12 月 29 日下午 5 點。 \n向老師繳交','設計學'],
    rows=search(texts,'我的期末成果什麼時候交？');
  assert.deepEqual(rows.map(x=>x.id),[1,0]);
  const [first]=rows;
  assert.equal(first.paragraph,2);
  assert.equal(first.quote,'期末成果的截止日期是 12 月 29 日下午 5 點。');
  const {before,after}=excerpt({text:texts[1],id:1},first);
  assert.equal(before+first.quote+after,texts[1]);
  assert.throws(()=>excerpt({text:'重新整理',id:1},first),/來源已變更/);
  const example=search(['講義使用 ＳＶＧ 格式。'],'讲义 SVG')[0];
  assert.deepEqual(example.marks.map(([a,b])=>example.quote.slice(a,b)),['講義','ＳＶＧ']);
});
test('支援多個逐字引號、英文邊界和詞形，結果不夠不補入無關的段落',()=>{
  const texts=['期末的義賣活動','期末報告是義賣活動','期末報告不再補交','HTML 稿紙','Art is for everyone','Artful','Article'];
  assert.deepEqual(search(texts,'請找「期末報告」和"義賣"').map(r=>r.id),[1]);
  assert.deepEqual(search(texts,'What is art?').map(r=>r.id),[4]);
  assert.deepEqual(search(texts,'計畫何時完成？'),[]);
  assert.throws(()=>intent('    '));
  assert.throws(()=>intent('問題'.repeat(200)));
});
test('同一處不重複，優先呈現不同來源，限制結果數',()=>{
  const texts=['甲班的報到地點\n甲班的報到地點\n甲班的報到時間是早上九點\n甲班的報到須知','報到時間','報到實習'];
  const rows=search(texts,'報到');
  assert.equal(new Set(rows.slice(0,3).map(x=>x.id)).size,3);
  assert.equal(rows.length,5);
  assert.equal(search(texts,'報到',2).length,2);
});
test('長段重疊處能命中完整引文、文字位置不切斷增補平面字元',()=>{
  const text='𠮷'.repeat(149)+'城市自然觀察'+'𠮷'.repeat(480)+'\n\n   觀察心得';
  for(const row of passages(text)){
    assert(!/^[\udc00-\udfff]|[\ud800-\udbff]$/.test(row.quote));
    assert.equal(text.slice(row.at,row.at+row.quote.length),row.quote);
    assert(row.quote.length<=300);
  }
  const list=search([text],'「城市自然觀察」');
  assert.equal(list.length,1);
  const [a,b]=list[0].marks[0];
  assert.equal(list[0].quote.slice(a,b),'城市自然觀察');
  assert.equal(search([text],'「觀察心得」')[0].paragraph,2);
});
test('模型須附可定位的逐字引文，來源錯置或改動的數字不通過檢查',()=>{
  const rows=[{quote:'海報在週三前送印。'},{quote:'請在三樓集合。'}];
  const lines=[{source:1,answer:'週三前送印',quote:'週三前送印'},
    {source:2,answer:'第三天送印',quote:'週三前送印'},{source:2,answer:'在五樓',quote:'五樓集合'},
    {source:'1',answer:'應該帶海報',quote:'週三前送印'},{source:1,answer:'無',quote:''}];
  assert.deepEqual(grounded(JSON.stringify(lines),rows),[lines[0]]);
  assert.deepEqual(grounded('純文字',rows),[]);
  assert.deepEqual(grounded('``'+'`json\n'+JSON.stringify(lines)+'\n```',rows),[lines[0]]);
});
