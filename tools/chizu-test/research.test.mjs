import test from 'node:test';
import assert from 'node:assert/strict';
import {origin,keyOf,include,cite,evidence,excerpts,matrix,packet,checkedReport,review,documentText} from '../../chizu/modules/research/model.mjs';
import {endpoint,parseResults,discover} from '../../chizu/modules/research/catalog.mjs';
import {publicLink,payload,articleAt} from '../../chizu/modules/living/web.mjs';

const d={title:'範例問題',sources:[
  origin({title:'第一本',author:'作者甲',published:'2019',url:'https://example.org/a',text:'一月有雪。私人的備註。'},'s1','2026-12-01'),
  origin({title:'第二本',author:'作者乙',text:'未觀察到降雪。'},'s2','2026-12-01')
]};
d.evidence=d.sources.map((s,i)=>evidence(s,{topic:'冬季',quote:s.text.split('。')[0],note:'我的解讀',stance:i?'不同觀點':'支持'},'q'+i));
test('同一來源網址去重，純書目沒有內文就不能摘錄',()=>{
  const also=origin({title:'一樣',url:'https://example.org/a#other'},'s3','2026-12-02');
  assert.equal(keyOf(also),keyOf(d.sources[0]));
  assert.equal(include(d.sources,[also]).length,2);
  assert.throws(()=>evidence(also,{topic:'例',quote:'看過了'}));
  assert.throws(()=>evidence(d.sources[0],{topic:'例',quote:'三月降雪'}));
  assert.deepEqual(excerpts(d.sources[0].text,'雪'),['一月有雪']);
  assert.match(cite(d.sources[0],'apa'),/作者甲.*2019.*第一本/);
  assert.match(cite(d.sources[0],'mla'),/查閱日期 2026/);
});
test('只提供題目、標題和使用者選的引文，必須用至少兩份來源，引用在保存後仍可查',()=>{
  const entries=matrix(d);
  assert.equal(entries[0].count,2);assert.equal(entries[0].rows[1].index,2);
  assert.doesNotMatch(JSON.stringify(packet(d).data),/我的解讀|私人的備註|example/);
  const s={heading:'討論',text:'兩次觀察結果不同。',refs:[1,2]};
  for(const refs of [[0],[1],[1,1],[1,3],[],['1','2']])assert.throws(()=>checkedReport(d,{sections:[{...s,refs}]}));
  assert.throws(()=>packet({...d,evidence:d.evidence.slice(1)}));
  const report=checkedReport(d,{sections:[s]});
  assert.deepEqual(report[0].refs,['q0','q1']);
  assert.match(documentText({...d,report}),/結果不同。 \[1\] \[2\]/);
  assert.deepEqual(review({...d,evidence:[],report}),[]);
});
test('學術摘要、書目及百科來源格式分明，關鍵字正確編碼',()=>{
  assert.equal(new URL(endpoint('wiki','水&風')).searchParams.get('gsrsearch'),'水&風');
  assert.throws(()=>endpoint('unknown','測試'));
  const rows=parseResults('crossref',{message:{items:[{title:['Title &amp; text'],DOI:'10.1234/abc',author:[{family:'Li',given:'A'}],abstract:'<jats:p>測試原文</jats:p>'}]}});
  assert.deepEqual([rows[0].title,rows[0].author,rows[0].text,rows[0].url],['Title & text','A Li','測試原文','https://doi.org/10.1234/abc']);
  assert.equal(parseResults('library',{docs:[{key:'/works/OL555W',title:'書名'}]})[0].format,'書目');
  assert.equal(parseResults('wiki',{query:{pages:[{pageid:5,title:'範例',extract:'導言'}]}})[0].format,'百科摘要');
});
test('公開搜尋不夾帶憑證、部分來源失敗可保留其他資料、下載中止與容量限制',async t=>{
  for(const s of ['javascript:1','http://example.net','https://u:p@example.net'])assert.throws(()=>publicLink(s));
  const calls=[];
  t.mock.method(globalThis,'fetch',async(u,o)=>{
    calls.push([new URL(u),o]);
    if(u.includes('wikipedia'))return Response.json({query:{pages:[{pageid:99,title:'範例',extract:'摘要'}]}});
    if(u.includes('crossref'))throw Error('offline');
    return new Response('公開網頁的原文內容。',{headers:{'content-type':'text/plain'}});
  });
  const both=await discover(['crossref','wiki'],'天氣');
  assert.equal(both.rows.length,1);assert.equal(both.failed.length,1);
  for(const [,o] of calls)assert.deepEqual([o.credentials,o.referrerPolicy,o.redirect],['omit','no-referrer','error']);
  assert.equal((await articleAt('https://example.com')).text,'公開網頁的原文內容。');
  await assert.rejects(payload('https://example.com',{limit:2}),/太大/);
  await assert.rejects(payload('https://example.com',{signal:AbortSignal.abort()}),/停止/);
  await assert.rejects(articleAt('https://youtu.be/short'),/字幕/);
});

test('匯出引文、標題不會形成外部 Markdown 圖片',()=>{
  const body=documentText({...d,title:'![圖片](https://example.org/log)\n<img src=x>'});
  assert.doesNotMatch(body,/!\[圖片\]\(|\n<img/);
});
