import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {readFile} from 'node:fs/promises';
import {SPECIALISTS} from '../../chizu/ai/specialists.mjs';
const icons=Object.values(JSON.parse(await readFile(new URL('../../chizu/icons/names.json',import.meta.url)))).flat();
for(const p of SPECIALISTS)assert.ok(icons.includes(p.icon),p.icon);
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/agents/helpers',size:'small'});
  p.setDefaultTimeout(75000);
  const input=p.getByPlaceholder('搜尋助手或用途');
  await input.waitFor();
  await p.waitForFunction(async()=>!(await import('/chizu/shell/state.mjs')).booting.value);
  const result=await p.evaluate(async()=>{
    const [P,R,C]=await Promise.all(['ai/personas','core/registry','ai/context'].map(f=>import('/chizu/'+f+'.mjs')));
    const list=P.personaList({all:true}),bad=[],tools=R.toolList();
    const query=(name,args,id)=>R.tools.get(name).run(args,{source:'ai',personaId:id});
    C.place.value={title:'不可以附上',text:'私人螢幕內容'};
    for(const person of list.filter(x=>x.tools?.limited)){
      const allowed=P.allowedTools(person,tools);
      if(allowed.some(x=>x.perm!=='read'||x.mcp||['ask_agent','get_object','search_all','search_memory'].includes(x.name)))bad.push(person.id);
      for(const n of person.tools.names)if(!allowed.some(x=>x.name===n))bad.push(n);
      if(C.systemPrompt(person).includes('私人螢幕內容'))bad.push(person.id+'畫面');
      const search=await query('find_tools',{need:'花園 移除 待辦 新增 私密 寫入'},person.id);
      if(search.data.some(x=>!allowed.find(t=>t.name===x.name)))bad.push(person.id+'搜尋');
      try{await query('use_tool',{name:'list_tasks',args:{}},person.id);if(!person.tools.names.includes('list_tasks'))bad.push(person.id+'轉呼叫');}catch{}
    }
    C.place.value=null;
    const active=R.isOn('genesis');
    if(!active)bad.push('Genesis 未啟用');
    return {all:list.length,bad,on:P.personaList().length,active};

  });
  if(result.bad.length)console.log(result,p.errors);
  assert.deepEqual(result.bad,[]);
  assert.equal(result.all,result.on+SPECIALISTS.length);
  assert.ok(result.all>=30);
  await input.fill('專案試算師');
  const toggle=p.getByLabel('顯示芝芝專案試算師');
  await toggle.click();
  await p.getByLabel('和芝芝專案試算師說話').waitFor();
  assert.deepEqual(await overflow(p),[]);
  await p.getByText('芝芝專案試算師',{exact:true}).first().click();
  await p.getByText('只讀查詢',{exact:true}).first().waitFor();
  await p.keyboard.press('Escape');
  await p.reload();
  await input.fill('專案試算師');
  await p.getByLabel('和芝芝專案試算師說話').click();
  await p.waitForSelector('.ch-in');
  assert.match(await p.locator('.ch-who').first().innerText(),/專案試算師/);
  assert.deepEqual(await overflow(p),[]);assert.deepEqual(p.errors,[]);
  console.log('✓ 助手分類、縮小權限、開啟與持久化、切換對話',result);
});
