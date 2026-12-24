// 跟芝芝說到做好的應用（沒有接模型）：每句話到對的工具，問的有看條件，說別的事不會被應用搶走
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withSay, hearAll, wrong } from './say-kit.mjs';

const LIST = [
  ['把動漫收藏館改成抹茶風格', 'modify_app', { change: /抹茶/ }], ['動漫收藏館換成深色', 'modify_app'], ['把芝芝改成抹茶風格', 'change_look'], ['換成深色模式', 'change_look'],
  ['動漫收藏館加一個欄位叫導演', 'modify_app', { change: /導演/ }], ['幫動漫收藏館多一欄導演', 'modify_app'], ['匯出動漫收藏館', 'export_app'], ['把日日帳匯出成 CSV', 'export_app', { as: 'csv' }], ['刪掉動漫收藏館', 'delete_app'], ['删掉动漫收藏馆', 'delete_app'], ['打開動漫收藏館', 'open_app'],
  ['在動漫收藏館加一部葬送的芙莉蓮', 'app_add_record', { text: /葬送的芙莉蓮/ }], ['动漫收藏馆加一部葬送的芙莉莲', 'app_add_record', { text: /葬送的芙莉莲/ }], ['日日帳記一筆午餐 120', 'app_add_record'], ['把動漫收藏館的星空故事 C 改成已看完', 'app_update_record'], ['刪掉動漫收藏館裡的幻想物語 B', 'app_delete_record'],
  ['動漫收藏館有幾部已看完？', 'app_query'], ['想看的有幾部', 'app_query'], ['我的角色有幾個主角', 'app_query'], ['日日帳這個月花了多少', 'app_query'], ['動漫收藏館評分最高的三部', 'app_query'], ['動漫收藏館還沒看完的有哪些', 'app_query'],
  // 沒說是哪個應用，整句又只有一個應用對得上
  ['已看完的有哪些', 'app_query', { ask: '已看完的有哪些' }], ['列出想看的', 'app_query'], ['还没看完的有几部', 'app_query'], ['我想看幾部電影', 'create_task|add_inbox|null|?ask|?find|?make|?log'],
  // 說的不是應用
  ['還沒完成的待辦有幾件', 'list_tasks'], ['今天有幾個會議', 'search_events'],   ['刪掉明天的會議', 'delete_event|null|?delete|?change'], ['記一筆午餐 120', 'log_expense'], ['建立一個客戶資料庫', 'create_database'], ['明天要整理動漫雜誌', 'create_task|create_event']
];
const ANSWERS = [['動漫收藏館有幾部已看完？', /1 筆/, /^(?!.*3 筆)/], ['想看的有幾部', /1 筆/], ['我的角色有幾個主角', /1 筆/], ['日日帳這個月花了多少', /NT\$[1-9]/], ['動漫收藏館還沒看完的有哪些', /幻想物語 B/, /星空故事 C/, /^(?!.*原創動畫 A)/]];
test('說到應用的句子到應用的工具，答案有看條件；做一個 OC 管理器不會變成加資料', async () => {
  await withSay(async (page, warned) => {
    await page.evaluate(async (names) => { const { TEMPLATES } = await import('/chizu/modules/genesis/templates/index.mjs'), { installApp } = await import('/chizu/genesis/install.mjs'); for (const n of names) installApp(TEMPLATES.find((t) => t.name === n).make(), { rows: true, by: 'template' }); }, ['動漫收藏館', '日日帳', '我的角色', '小隊看板']);
    const heard = await hearAll(page, LIST.map(([s]) => s)); assert.deepEqual(heard.map((r, i) => wrong(LIST[i], r)).filter(Boolean), []);
    for (const [s, ...want] of ANSWERS) { const { args } = heard.find((r) => r.s === s), said = await page.evaluate(async (a) => (await (await import('/chizu/core/registry.mjs')).tools.get('app_query').run(a, { source: 'chat' })).message, args); for (const re of want) assert.match(said, re, `${s} → ${said}`); }
    // 已經有一個 OC 管理器資料庫時再說一次，以前會多一筆「我要做一個」
    await page.evaluate(async () => { const { store } = await import('/chizu/core/store.mjs'); store.create('collection', { title: 'OC 管理器', fields: [{ id: 'title', name: '名稱', type: 'title', main: true }, { id: 'born', name: '生日', type: 'date' }] }); }); const oc = ['我要做一個 OC 管理器，能記錄角色姓名、生日、性格、立繪、世界觀及人物關係。', 'create_app']; assert.equal(wrong(oc, (await hearAll(page, [oc[0]]))[0]), null); assert.deepEqual(warned, []);
  });
});
