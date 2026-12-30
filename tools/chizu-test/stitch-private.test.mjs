import assert from 'node:assert/strict';
import {test} from 'node:test';
import {category,printedLines,regions} from '../../chizu/modules/scan/stitch/private.mjs';

test('偵測候選只保留區域與類型，不複製辨識文字',()=>{
  assert.equal(category('Phone: 0912-345-678'),'電話或號碼');
  assert.equal(category('姓名：小林'),'個人資料');
  assert.equal(category('name+.23@example.org'),'電子郵件');
  assert.equal(category('2026 年的六張圖'),'');
  const text='電話：０９１２３４５６７８';
  const lines=printedLines({blocks:[{paragraphs:[{lines:[
    {text,bbox:{x0:20,y0:30,x1:120,y1:46}},
    {text,bbox:{x0:300,y0:0,x1:450,y1:40}},
    {text,bbox:{x0:NaN,y0:30,x1:0,y1:1}}
  ]}]}]});
  const source={x:10,y:25,w:500,h:350};
  const data=regions(lines,source,.5,4);
  assert.deepEqual(data,[{x:44,y:79,w:212,h:44,index:4,kind:'電話或號碼'}]);
  assert.deepEqual(regions([{boundingBox:{x:491,y:320,width:20,height:25}}],source,1,0,'人像'),
    [{x:497,y:341,w:13,h:33,index:0,kind:'人像'}]);
  assert.equal(JSON.stringify(data).includes(text),false);
});
