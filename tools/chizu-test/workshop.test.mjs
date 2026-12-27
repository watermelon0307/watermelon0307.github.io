import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BUILTIN_SKILLS as all} from '../../chizu/ai/skills-builtin.mjs';
import {WORKSHOP} from '../../chizu/ai/skill-library.mjs';

test('工坊各技能名稱、用途、操作、交付皆獨立，延伸技能預設關閉',async()=>{
  const icons=Object.values(JSON.parse(await readFile(new URL('../../chizu/icons/names.json',import.meta.url)))).flat();
  assert.ok(all.length>=100);
  for(const key of ['title','id','desc','body'])assert.equal(new Set(all.map(s=>s[key])).size,all.length);
  assert.equal(all.filter(x=>x.on).length,10);
  const actions=new Set(),out=new Set();
  for(const s of WORKSHOP){
    assert.ok(icons.includes(s.icon));
    assert.match(s.id,/^[a-z-]+$/);
    assert.equal(s.on,false);
    assert.ok(s.body.length>160&&s.body.includes(s.desc));
    const [before,after]=s.body.split('## 交付內容\n');
    actions.add(before.split('## 處理步驟\n')[1].trim());out.add(after.split('\n')[0]);
    assert.doesNotMatch(s.body,/undefined|NaN|食譜|菜單/);
  }
  assert.equal(actions.size,WORKSHOP.length);assert.equal(out.size,WORKSHOP.length);
});
