import {test} from 'node:test';
import assert from 'node:assert/strict';
import {splitSource,assemble,glossary,exactTerms,readTranslations,groupForAI,languages,languageTag,latinOrCjk} from '../../chizu/modules/translate/text.mjs';
import {asCSV,readPairs,asTMX} from '../../chizu/modules/translate/pairs.mjs';

test('保留時間、頁碼、程式碼與段落前後的空白',()=>{
  const src='WEBVTT\n\nNOTE\nspeaker metadata\n\nspeaker-1\n00:00.000 --> 00:03.000\nGood evening!\n\n2\n00:04.000 --> 00:07.000\nThank you.\n\n[p.3]\n```js\nconst name = "xyz";\n```\n  - OK   \nhttps://example.org\n';
  const doc=splitSource(src);
  assert.deepEqual(doc.blocks.map(x=>x.source),['Good evening!','Thank you.','OK']);
  assert.equal(assemble(doc),src);
  const out=assemble(doc,['晚上好！','謝謝。','好']);
  assert.equal(out,src.replace('Good evening!','晚上好！').replace('Thank you.','謝謝。').replace('OK','好'));
  assert.match(assemble(doc,['a','b','c'],true),/Good evening!\na\n\n2\n00/);
  for(const s of ['','```\nhello','a'.repeat(100001)])assert.throws(()=>splitSource(s));
});
test('長行不拆開表情字元、不丟失空白，各批限制段數',()=>{
  const src=['a'.repeat(630)+'🌲'.repeat(525)+' '.repeat(980)+'B','x '.repeat(1600),'a\n'.repeat(90)].join('\n');
  const doc=splitSource(src);
  assert.equal(assemble(doc),src);
  assert(doc.blocks.every(x=>x.source&&[...x.source].length<=640&&!/\ufffd/.test(x.source)));
  const batches=groupForAI(doc.blocks);
  assert(batches.every(x=>x.length<=20));assert.deepEqual(batches.flat(),doc.blocks);
  assert.equal(languageTag('zh-Hant'),'zh-TW');assert.equal(latinOrCjk('お早う'),'ja');
  assert.equal(languages.length,24);
});
test('術語表精確對照，匯出試算表保護公式，TMX 轉義',()=>{
  const book=asCSV([['x=y','等號'],['Hello','你好'],['=sum(1)','測試']]);
  assert.match(book,/'=sum/);
  const str=readPairs(book,'en','zh-Hant'),terms=glossary(str);
  assert.deepEqual(exactTerms(splitSource('Hello\nHello world\nx=y').blocks,terms),{0:'你好',2:'等號'});
  assert.throws(()=>glossary('a=x\na=y'),/兩種/);
  assert.throws(()=>readPairs('a,"b','ja','zh-Hant'),/引號/);
  assert.throws(()=>readPairs('foo','ja','en'));
  assert.throws(()=>asTMX([],'auto','en'),/語言/);
  assert.match(asTMX([['<g> &','標籤']],'en','zh-Hant'),/&lt;g&gt; &amp;/);
});
test('模型不得漏段、重複編號或將未知的文字塞進譯文',()=>{
  const doc=splitSource('Yes\nNo').blocks;
  const row={id:1,text:'不'},a={id:0,text:'是\n對'};
  assert.deepEqual(readTranslations(doc,{translations:[row,a]}),{0:'是 對',1:'不'});
  for(const x of [[],[row],[row,row],[a,{id:'1',text:'不'}],[row,{id:7,text:'錯了'}],[row,{id:0,text:'  '}]])
    assert.throws(()=>readTranslations(doc,{translations:x}));
});
