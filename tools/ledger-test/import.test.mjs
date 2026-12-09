#!/usr/bin/env node
/* 歲序簿匯入檔案的清理（os/ledger-data.js importJSON）
   為什麼要測：畫面有不少地方把紀錄的編號、類型、N° 直接接進 HTML，匯入的備份檔可能是別人傳來的。
   ・自己匯出的備份，匯入回來要一模一樣（不能因為清理弄丟資料）
   ・別人做的檔案：編號帶引號或角括號的整筆不收、類型只收認得的、N° 變成數字、照片只收整段 base64、預算分類只收認得的
   用法：node tools/ledger-test/import.test.mjs */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
let fail = 0, pass = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } };

function boot() {
  const store = {};
  const localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const ctx = { console, localStorage, setTimeout, clearTimeout, Date, Math, JSON, Promise, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
  ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(join(ROOT, 'os/ledger-data.js'), 'utf8'), ctx, { filename: 'ledger-data.js' });
  return ctx.LG.D;
}

const BAD = '"><img src=x onerror=alert(1)>';
const PNG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

// 1. 自己匯出的備份：匯入回來一模一樣
{
  const D = boot(); await D.ready;
  const a = D.addAccount({ name: '錢包 "日常"', type: 'cash', initial: 1200 });
  const b = D.addAccount({ name: '存款', type: 'bank', initial: 0 });
  const g = D.addGoal({ name: '旅行', target: 30000, flower: 'rose' });
  D.addTx({ type: 'expense', amount: 85, cat: 'food', account: a.id, item: '<午餐>', note: "Tom's 便當" });
  D.addTx({ type: 'income', amount: 3000, cat: 'income', account: b.id });
  D.addTx({ type: 'transfer', amount: 500, account: a.id, toAccount: b.id });
  D.addTx({ type: 'saving', amount: 200, account: b.id, goal: g.id });
  const before = JSON.parse(await D.exportJSON());
  const D2 = boot(); await D2.ready;
  const r = await D2.importJSON(JSON.stringify(before), 'replace');
  const after = JSON.parse(await D2.exportJSON());
  const pick = (x) => JSON.stringify({ tx: x.tx, accounts: x.accounts, goals: x.goals, specimens: x.specimens, budget: x.budget });
  ok(r.added === 4 + 2 + 1 || r.added > 0, '自己的備份：有匯入紀錄（' + JSON.stringify(r) + '）');
  ok(pick(before) === pick(after), '自己的備份：匯入回來一模一樣\n    前：' + pick(before).slice(0, 400) + '\n    後：' + pick(after).slice(0, 400));
}

// 2. 別人做的檔案
{
  const D = boot(); await D.ready;
  const file = {
    app: 'warmth-ledger', version: 1,
    accounts: [{ id: 'a1', name: '帳戶<b>', type: BAD, initial: '12' }, { id: 'a' + BAD, name: 'x', type: 'cash' }],
    goals: [{ id: 'g1', name: 'g', target: 'abc', flower: BAD, done: '5', collected: 'yes' }],
    specimens: [{ id: 's1', name: 's', cat: BAD, price: '-3', no: BAD, photo: BAD, tx: 't1' }],
    tx: [
      { id: 't1', type: BAD, amount: '-85', at: 1765000000000, cat: BAD, account: 'a1', toAccount: BAD, goal: { x: 1 }, no: BAD, item: BAD, photo: 'p1' },
      { id: 't2" onmouseover="alert(1)', type: 'expense', amount: 1, at: 1765000000000 },
      { id: 42, type: 'expense', amount: 1 },
      null, 'x',
      { id: 't3', type: 'income', amount: 10, cat: 'food', at: 1765000000001, no: 7 }
    ],
    photos: [{ id: 'p1', data: PNG }, { id: 'p2', data: PNG + '" onerror="alert(1)' }, { id: 'p' + BAD, data: PNG }, { id: 'p3', data: 'data:image/svg+xml;base64,PHN2Zz4=' }],
    budget: { total: '900', cats: { food: '300', [BAD]: 5, income: 100, transit: -1 } }
  };
  await D.importJSON(JSON.stringify(file), 'replace');
  const S = D.S;
  const html = JSON.stringify({ tx: S.tx, accounts: S.accounts, goals: S.goals, specimens: S.specimens, budget: S.budget });
  ok(S.tx.map((t) => t.id).sort().join() === 't1,t3', '編號有引號、不是字串、不是物件的整筆不收（剩 ' + S.tx.map((t) => t.id).join() + '）');
  ok(S.accounts.map((x) => x.id).join() === 'a1', '帳戶編號有角括號的不收');
  const t1 = S.tx.find((t) => t.id === 't1'), t3 = S.tx.find((t) => t.id === 't3');
  ok(t1.type === 'expense' && t1.cat === 'other', '類型和分類只收認得的（' + t1.type + '／' + t1.cat + '）');
  ok(typeof t1.no === 'number' && typeof t3.no === 'number' && t3.no === 7, 'N° 變成數字（' + t1.no + '、' + t3.no + '）');
  ok(t1.amount === 85, '金額取正數');
  ok(t1.account === 'a1' && !('toAccount' in t1) && !('goal' in t1), '參照別的紀錄的欄位：正常的留著、怪的拿掉');
  ok(t1.item === BAD, '文字欄位原樣保留（畫面會跳脫）');
  ok(t3.cat === 'income', '收入的分類不能是支出分類');
  ok(S.accounts[0].type === 'cash' && S.accounts[0].initial === 12, '帳戶類型只收認得的、期初金額變數字');
  ok(S.goals[0].flower === 'lily' && S.goals[0].target === 1 && S.goals[0].done === 5 && S.goals[0].collected === true, '願望：花只收認得的、數字變數字');
  ok(S.specimens[0].cat === 'other' && S.specimens[0].price === 0 && S.specimens[0].no === 0 && !('photo' in S.specimens[0]) && S.specimens[0].tx === 't1', '收藏：分類、價格、N°、照片參照都整理過');
  ok(JSON.stringify(Object.keys(S.budget.cats)) === '["food"]' && S.budget.cats.food === 300 && S.budget.total === 900, '預算：只收認得的支出分類（' + JSON.stringify(S.budget) + '）');
  const p1 = await D.getPhoto('p1'), p2 = await D.getPhoto('p2'), p3 = await D.getPhoto('p3');
  ok(p1 === PNG && !p2 && !p3, '照片只收整段 base64 的 png／jpeg／webp／gif');
  ok(!/onerror|onmouseover/.test(html.replace(JSON.stringify(BAD).slice(1, -1), '')), '除了文字欄位，哪裡都沒有留下 HTML');
}

console.log(fail ? `\n歲序簿匯入：${pass} 項通過、${fail} 項失敗` : `歲序簿匯入：${pass} 項通過`);
process.exit(fail ? 1 : 0);
