// 不符合任何指令時的對話搜尋，仍須遵守工具、筆記類別與角色的知識範圍。
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({open}) => {
  const p = await open({size:'phone', path:'/chizu/#/chat', reduced:true});
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  await p.locator('.ch-in textarea').waitFor();
  const ids = await p.evaluate(async () => {
    const {store} = await import('/chizu/core/store.mjs');
    const {makeNote} = await import('/chizu/modules/notes/data.mjs');
    const {setRead, areaOf} = await import('/chizu/core/privacy.mjs');
    setRead(areaOf('know'), 'ask');
    const visible = makeNote({ title:'風鈴手札藍本' });
    const hidden = makeNote({ title:'風鈴手札上鎖', secret:true });
    const locked = makeNote({ title:'風鈴手札唯讀', locked:true });
    const other = makeNote({ title:'風鈴手札校園版' });
    const actor = store.create('persona', { title:'手札助手', prompt:'依指定範圍提供結果',
      tools:{mode:'all'}, scope:{mode:'pick', ids:[visible.id]} });
    return Object.fromEntries(Object.entries({visible,hidden,locked,other,actor}).map(([key,o]) => [key,o.id]));
  });
  const send = (who='chizu',text='風鈴手札') => p.evaluate(async ({who,text}) => {
    const {session} = await import('/chizu/modules/chat/session.mjs');
    const s = session();
    s.persona.value = who;
    const timer = setTimeout(() => s.stop(), 20000);
    try {
      await s.send(text);
      const m = s.messages.peek().at(-1);
      return {via:m.via?.id, kinds:m.parts.filter(x=>x.t==='step').map(x=>x.name), hits:m.parts.filter(x => x.t==='objects').flatMap(x => x.ids), err:m.error?.message};
    } finally { clearTimeout(timer); }
  }, {who,text});
  const set = (on) => p.evaluate(async on => (await import('/chizu/core/privacy.mjs')).setKind('note',on), on);
  const matches = p.locator('.ch-local-results').first();
  const changes = () => p.evaluate(async () => {
    const {store} = await import('/chizu/core/store.mjs');
    return ['task','event'].map(k => store.all(k).length);
  });
  const before = await changes(), first = await send();
  assert.equal(first.via,'rules',JSON.stringify(first));
  assert.deepEqual(first.hits.slice().sort(), [ids.visible,ids.other].sort());
  await matches.getByText('風鈴手札藍本',{exact:true}).waitFor();
  await set(false);
  await matches.getByText('已隱藏目前不能讀取的項目。').waitFor();
  assert.doesNotMatch(await matches.innerText(),/風鈴手札/);
  assert.ok(!(await send()).hits.some(id => Object.values(ids).includes(id)));
  await set(true);
  await matches.getByText('風鈴手札藍本',{exact:true}).waitFor();
  console.log('✓ 在舊訊息關閉及恢復讀取時，相關筆記同步隱藏與顯示');
  const recent = await send('chizu','最近有哪些筆記？');
  assert.deepEqual(recent.kinds, ['list_notes']);
  assert.deepEqual(recent.hits.sort(),[ids.visible,ids.other].sort());
  const latest = p.locator('.ch-local-results').last();
  await latest.getByText('風鈴手札校園版',{exact:true}).waitFor();
  const edit = patch => p.evaluate(async ({id,patch}) => (await import('/chizu/core/store.mjs')).store.update(id,patch),{id:ids.other,patch});
  await edit({archived:true});
  await latest.getByText('風鈴手札校園版',{exact:true}).waitFor({state:'hidden'});
  await latest.getByText('風鈴手札藍本',{exact:true}).waitFor();
  const saved = await p.evaluate(async () => {
    const {store} = await import('/chizu/core/store.mjs');
    const {session} = await import('/chizu/modules/chat/session.mjs');
    const {toolLog} = await import('/chizu/core/registry.mjs');
    await store.flush();
    const obj = store.peek(session().id), entry = toolLog.peek().find(e=>e.tool==='list_notes');
    return { messages:obj.messages, entry };
  });
  assert.equal(saved.entry?.private,true);
  assert.doesNotMatch(JSON.stringify(saved),/風鈴手札(?:藍本|校園版|上鎖|唯讀)/);
  await p.reload();
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  await latest.getByText('1 篇筆記').waitFor();
  await edit({archived:false});
  await latest.getByText('風鈴手札校園版',{exact:true}).waitFor();
  const one = await send('chizu','帮我找一下「风铃手札蓝本」的笔记');
  assert.deepEqual(one.hits,[ids.visible]);
  console.log('✓ 最近筆記、關鍵字查詢、封存與重開，不把標題或段落複製進歷史及操作紀錄');
  const lure = await p.evaluate(async () => {
    const {makeNote}=await import('/chizu/modules/notes/data.mjs');
    const media = makeNote({title:'今天的心情與電影，也想看明天的新聞和天氣'}).id;
    const photo = makeNote({title:'花，花，花'}).id;
    return {media,photo};
  });
  assert.ok((await send('chizu','電影')).hits.includes(lure.media));
  assert.ok((await send('chizu','花')).hits.includes(lure.photo));
  assert.ok(!(await send('chizu','乾燥花保養指南')).hits.includes(lure.photo));
  assert.ok((await send('chizu','幫我找一下風鈴手札')).hits.includes(ids.visible));
  for (const text of ['你好呀','明天下雨嗎','今天好開心','昨天吃了蘋果','測試','今天的新聞是什麼？',
    '昨晚 9 點看了一部電影','今天心情很好','今天有什麼新聞','今天上完課了','我喜歡 6 點起床','我早上 7 點起床了','明天天氣如何']) {
    const result = await send('chizu',text);
    assert.deepEqual(result.kinds,[],text);
    assert.deepEqual(result.hits,[],text);
  }
  console.log('✓ 近況和即時問題不帶出碰巧命中相同字詞的筆記');
  assert.deepEqual((await send('chizu','幫我找明天的行程')).kinds,['list_events']);
  assert.deepEqual((await send('chizu','明天的聚會幾點')).kinds,['list_events']);
  assert.deepEqual((await send('chizu','請問現在幾點')).kinds,['device_time']);
  assert.deepEqual((await send('chizu','今天有哪些筆記')).kinds,['list_notes']);
  assert.deepEqual(await changes(),before);
  console.log('✓ 一般對話和查詢不建立日程或待辦');
  const inScope = await send(ids.actor);
  assert.deepEqual(inScope.hits,[ids.visible]);
  await matches.getByText('風鈴手札校園版',{exact:true}).waitFor({state:'hidden'});
  await p.evaluate(async id => (await import('/chizu/core/store.mjs')).store.update(id,{secret:true}), ids.visible);
  await p.locator('.ch-local-results').getByText('風鈴手札藍本',{exact:true}).last().waitFor({state:'hidden'});
  assert.deepEqual((await send(ids.actor)).hits, []);
  console.log('✓ 角色可讀範圍與臨時上鎖都會套用到本機搜尋');
  await p.evaluate(async () => (await import('/chizu/core/settings.mjs')).settings.set('perm.tool',{search_all:'deny'}));
  assert.deepEqual((await send()).hits, []);
  assert.doesNotMatch(await matches.innerText(),/風鈴手札/);
  console.log('✓ 停用搜尋工具時不會改用其他途徑顯示筆記');
  const genuine = await send('chizu','待辦：風鈴手札');
  assert.deepEqual(genuine.kinds,['create_task']);
  assert.deepEqual(await changes(),[before[0]+1,before[1]]);
  console.log('✓ 明確指定待辦時建立一筆');
  await p.context().close();
});
