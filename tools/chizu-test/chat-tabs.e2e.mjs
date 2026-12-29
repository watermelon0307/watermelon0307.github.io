import assert from 'node:assert/strict';
import { withBrowser, waitForModuleState } from './browser.mjs';

await withBrowser(async ({ open,url }) => {
  const a = await open({ path:'/chizu/#/chat', size:'phone', reduced:true });
  const ready = async p => {
    p.setDefaultTimeout(35000);
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    await p.locator('.ch-in textarea').waitFor();
  };
  const value = p => p.locator('.ch-in textarea');
  const saved = (p,text) => waitForModuleState(p,'/chizu/core/settings.mjs',({mod,arg})=> !!mod.settings.peek('ai.draft')?.items.some(d=>d.text===arg),text);
  const list = p => p.evaluate(async()=> {
    const {settings}=await import('./core/settings.mjs');
    return (settings.peek('ai.draft')?.items || []).map(i=>i.text).sort();
  });
  await ready(a);
  const b=await a.context().newPage();
  await b.goto(url+'/chizu/#/chat');
  await ready(b);
  const first='圖書館的借書清單', second='明信片與相片', extra='和展覽門票';
  await value(a).fill(first); await saved(b,first);
  assert.equal(await value(b).inputValue(),'');
  await value(b).fill(second); await saved(a,second);
  assert.equal(await value(a).inputValue(),first);
  assert.deepEqual(await list(a),[first,second].sort());
  await value(a).fill(first+extra); await saved(b,first+extra);
  assert.deepEqual(await list(b),[first+extra,second].sort());
  await a.getByRole('button',{name:'之前的對話',exact:true}).first().click();
  await a.locator('.ch-record').filter({hasText:second}).waitFor();
  await value(b).fill('');
  await waitForModuleState(a,'/chizu/core/settings.mjs',({mod})=>mod.settings.peek('ai.draft')?.items.length===1);
  await a.locator('.ch-record').filter({hasText:second}).waitFor({state:'detached'});
  assert.deepEqual(await list(a),[first+extra]);
  await a.keyboard.press('Escape');
  await a.locator('.ch-history').waitFor({state:'detached'});
  await value(a).fill(first);
  await saved(b,first);
  assert.deepEqual(await list(b),[first]);
  // 兩頁的寫入間隔小於設定儲存的緩衝時間，後收到的通知不能清空本頁的輸入。
  for (let i = 0; i < 3; i++) {
    const left = '即將開展 ' + i, right = '剛剛寫下的時間 ' + i;
    const edit = (p,text) => p.evaluate(async v=>{
      const {session}=await import('./modules/chat/session.mjs');
      const {changeDraft}=await import('./modules/chat/drafts.mjs');
      changeDraft(session(),{text:v});
    },text);
    await Promise.all([edit(a,left),edit(b,right)]);
    await Promise.all([saved(b,left),saved(a,right)]);
    for (const [p,expected] of [[a,left],[b,right]]) {
      assert.equal(await value(p).inputValue(),expected);
      assert.deepEqual(await list(p),[left,right].sort());
    }
  }
  await value(b).fill('');
  await waitForModuleState(a,'/chizu/core/settings.mjs',({mod})=>mod.settings.peek('ai.draft')?.items.length===1);
  await value(a).fill(first);
  await saved(b,first);
  await b.close();
  await a.reload();await ready(a);
  assert.equal(await value(a).inputValue(),first);

  // 強制交錯「已清空」與另一頁尚未寫回的舊快照，無需靠計時器撞在一起。
  const race = await a.evaluate(async () => {
    const {session}=await import('./modules/chat/session.mjs');
    const {compose,changeDraft,draftList}=await import('./modules/chat/drafts.mjs');
    const {settings}=await import('./core/settings.mjs');
    const s=session(), d=compose(s);
    const change=text=>changeDraft(s,{text});
    const copy=()=>structuredClone(settings.peek('ai.draft'));
    const apply=(previous, next)=>{
      const encode=data=>JSON.stringify({...settings.dump(),'ai.draft':data});
      dispatchEvent(new StorageEvent('storage',{key:'chizu.settings',oldValue:encode(previous),newValue:encode(next)}));
    };
    const status=()=>[d.data.peek().text,copy().items.map(i=>i.text).sort(),draftList().map(i=>i.data.peek().text).sort()];
    const other={id:'draft_remote',text:'另一頁的行程',at:'2026-12-22T01:00:00.000Z',version:1};
    const stale=copy();
    stale.items.push(other);
    change('');
    const cleared=copy();
    apply(cleared,stale);
    const afterDelete=status();
    change('重寫的內容');
    apply(copy(),cleared);
    const afterTyping=status();
    change('');
    return {afterDelete,afterTyping,stored:JSON.stringify(copy())};
  });
  assert.deepEqual(race.afterDelete,['',['另一頁的行程'],['另一頁的行程']]);
  const both=['另一頁的行程','重寫的內容'].sort();
  assert.deepEqual(race.afterTyping,['重寫的內容',both,both]);
  assert.doesNotMatch(race.stored,/重寫的內容|圖書館的借書清單|剛剛寫下的時間/);
  assert.deepEqual(a.errors,[]);
  console.log('✓ 不同分頁的草稿可各自編輯或清空，歷史清單同步，不用較舊的內容蓋過另一份草稿');
});
