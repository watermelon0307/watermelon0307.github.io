import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {IDEAS,byWords} from '../../chizu/modules/genesis/ideas.mjs';
import {library,matching} from '../../chizu/modules/genesis/library.mjs';
test('各設計標題、代號與資料庫內容獨立，分表關聯、狀態、圖示及快捷欄位存在',async()=>{
  assert.ok(IDEAS.length>=200);
  const icons=Object.values(JSON.parse(await readFile(new URL('../../chizu/icons/names.json',import.meta.url)))).flat();
  for(const k of ['id','title'])assert.equal(new Set(IDEAS.map(i=>i[k])).size,IDEAS.length,k);
  assert.equal(new Set(library.map(i=>JSON.stringify(i.tables.map(t=>t.fields)))).size,library.length);
  for(const i of library){
    assert.ok(icons.includes(i.icon),i.title);
    assert.equal(byWords('建立'+i.title)?.id,i.id,i.title);
    assert.ok(!/食譜|菜單|料理|餐單/.test(JSON.stringify(i)));
    for(const t of i.tables){
      const names=[t.main,...t.fields.map(f=>f[0])];
      assert.equal(new Set(names).size,names.length,i.title+' 欄位重名');
      assert.ok(names.every(n=>n&&n.length<=16));
      for(const [n,k,opts] of t.fields){
        if(k==='relation')assert.ok(i.tables.some(x=>x.id===opts.to),n);
        if(k==='status')assert.ok(opts.some(s=>s.endsWith('!')),i.title);
      }
    }
    for(const [,id,c] of i.home){
      const names=i.tables.find(t=>t.id===id).fields.map(x=>x[0]);
      for(const n of [c.field,c.group,...c.fields||[]].filter(Boolean))assert.ok(names.includes(n),i.title+' '+n);
    }
  }
});
test('可依主題、標題和細項欄位搜尋',()=>{
  assert.equal(matching(IDEAS,'快取量','開發與專案')[0].id,'ai-meter');
  assert.equal(matching(IDEAS,'輸入量 快取量','語言').length,0);
});
