import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

const samples = [
  ['Task: Return books', 'Event: 15:00 Meet Lily', 'Note: Sunflower', 'Return books', 'Meet Lily', 'Sunflower', 'Lunch 120 TWD'],
  ['タスク：本を返す', '予定：15:00 会議', 'ノート：旅行記', '本を返す', '会議', '旅行記', '昼食 120 TWD'],
  ['할 일: 택배 찾기', '일정: 15:00 회의', '노트: 한글', '택배 찾기', '회의', '한글', '점심 120 TWD'],
  ['待办：取书', '日程：15:00 開會', '笔记：旅行', '取书', '開會', '旅行', '午餐 120 元']
];

// 驗證在已經切換介面語言的裝置上，整理時不會翻譯標題、把筆記裡的金額另算一筆。
await withBrowser(async ({open}) => {
  const p = await open({size:'small',language:'en',reduced:true,path:'/chizu/#/chat'});
  p.setDefaultTimeout(30000);
  await p.locator('html[data-ready]').waitFor({state:'attached'});
  const body = '明天下午三點開會\n\n  午餐 120 元\nEvent: sample';
  const data = await p.evaluate(async ({samples,body})=>{
    const {read} = await import('./shell/capture-plan.mjs');
    const out = [];
    for (const [task,event,note,,,,price] of samples) {
      const result = await read([task,event,note,body].join('\n'),'auto');
      const list = await read([task,event,price].join('\n'),'auto');
      out.push({
        plans:result.plans.map(p=>[p.tool.name,p.args.title,p.args.start||p.args.markdown||'']),
        reviewed:!!list.review, remaining:list.remaining
      });
    }
    return out;
  },{samples,body});
  for (const [i, [task,event,,a,b,c]] of samples.entries()) {
    assert.deepEqual(data[i].plans,[
      ['create_task',a,''], ['create_event',b,'15:00'], ['create_note',c,body]
    ]);
    assert.equal(data[i].reviewed,true,task);
    assert.equal(data[i].remaining, [task,event].join('\n'));
  }

  await p.locator('.ch-start button').nth(1).click();
  const cap = p.locator('.sh-cap');
  await cap.locator('textarea').fill('Task: 今天的安排\nEvent: 15:00 會議\nNote: 整理清單\n' + body);
  await cap.locator('.sh-plan').nth(2).waitFor();
  assert.deepEqual(await cap.locator('.sh-plan > div > b').allTextContents(),['今天的安排','會議','整理清單']);
  assert.deepEqual(await p.evaluate(async()=>{
    const {store}=await import('./core/store.mjs');
    return ['task','note','event','expense'].map(k=>store.all(k).length);
  }),[0,0,0,0]);
  assert.deepEqual([...(await overflow(p)),...p.errors],[]);
  console.log('✓ 多語清單保留文字與段落，線索只從筆記以外的行辨識');
});
