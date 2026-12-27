import {test} from 'node:test';
import assert from 'node:assert/strict';
import {magazineHTML,editorial,stockEdition} from '../../chizu/modules/ledger/magazine-page.mjs';
import {printDocument} from '../../chizu/fmt/print.mjs';

const month='2026-05',months=[{month,count:2,days:2,spent:-20,top:'<b>分類</b>',income:17}];
const data={year:2026,count:2,days:2,months,from:'2026-01-01',to:'2026-12-31',top:[],income:17,spent:-20,balance:37,currency:'TWD',missing:1};
const usual={title:'今年的生活',intro:'回顧四季',pages:[{month,copy:'五月的日常'}]};
test('雜誌只接受已提供月份的完整文字，不讓模型回填金額',()=>{
  const expected={title:'今年的生活',intro:'回顧四季',notes:{[month]:'五月的日常'}};
  assert.deepEqual(editorial({...usual,income:4444},months),expected);
  for(const change of [{pages:[]},{pages:[...usual.pages,...usual.pages]},{pages:[{month:'2026-06',copy:'另外一個月'}]},{title:'支出￥２３０'},{intro:'<b>標題</b>'},{intro:'請上 https://example.org'}]){
    assert.throws(()=>editorial({...usual,...change},months));
  }
});
test('離線刊物、列印與欄位跳脫，負支出、缺匯率和小計有保留',()=>{
  const html=magazineHTML(data,{...stockEdition(data),title:'<script>console.log(1)</script>'},'__proto__');
  for(const doc of [html,printDocument(html,'測試',{paper:'A4',footer:false})]){
    assert.doesNotMatch(doc,/<script>|<b>分類/);
    assert.match(doc,/&lt;script&gt;/);
    assert.match(doc,/TWD -20/);
    assert.match(doc,/缺匯率的 1 筆/);
    assert.match(doc,/TWD 37/);
  }
});
