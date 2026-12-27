import test from 'node:test';
import assert from 'node:assert/strict';
import {endpoint,namesFor,canTest,parseTest,testOutput} from '../../chizu/ai/mcp-policy.mjs';

test('MCP 服務位址只接受完整 HTTPS 或本機 HTTP，認證資料獨立保存',()=>{
  assert.equal(endpoint('http://localhost:31111/mcp').port,'31111');
  assert.equal(endpoint('https://app.example.org/mcp').pathname,'/mcp');
  for(const url of ['htt://localhost/mcp','http://localhost.example.org/','http://127.example.org','https://a:b@example.org','https://app.example.org/?k=1'])
    assert.throws(()=>endpoint(url));
});
test('每個端點和工具有各自的登記名稱，長文字與中文名稱不重疊',()=>{
  const rows=['$$','**','檔案','圖書','讀取','a'.repeat(70)+'b','a'.repeat(70)+'a'].map(name=>({name,sid:'service'}));
  const names=namesFor(rows);
  assert.equal(new Set(names).size,names.length);
  assert.ok(names.every(n=>/^mcp_[A-Za-z0-9_-]{1,60}$/.test(n)));
  assert.deepEqual(namesFor([...rows].reverse()),[...names].reverse());
});
test('檢查 JSON 與唯讀測試的條件，拒絕巢狀憑證欄位',()=>{
  const t={need:'read',schema:{type:'object',properties:{count:{type:'integer',minimum:1,maximum:8},filters:{type:'array'}},additionalProperties:false,required:['count']}};
  assert.equal(canTest(t),true);assert.equal(canTest({need:'post'}),false);
  assert.deepEqual(parseTest(t,'{"count":"5"}'),{count:5});
  for(const raw of ['[]','null','{"count":0}','{}','{"count":4,"unknown":1}', '{"count":5,"filters":[{"accessToken":"example"}]}','{"count":3','{"count":3,"constructor":1}'])
    assert.throws(()=>parseTest(t,raw));
  assert.doesNotMatch(testOutput({structured:{query:[{token:'Bearer secret-value',api_key:'nevershow'}]}}),/secret-value|nevershow/);
});
