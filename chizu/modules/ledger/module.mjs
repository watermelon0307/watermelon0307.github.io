import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { ledgerTools, ledgerReminders } from './tools.mjs';

// 記一筆會從別的頁面打開，樣式要自己帶
const css = () => loadCSS(new URL('./style.css', import.meta.url).href), add = (o) => Promise.all([import('./form.mjs'), css()]).then(([m]) => m.openEntry(o)), W = (id, title, desc, icon, sizes, more) => ({ id: 'ledger.' + id, title, desc, icon, sizes, ...more, load: () => import('./widgets.mjs').then((m) => m[id]) });
export default defineModule({
  id: 'ledger', name: '收支管理', short: '收支', en: 'Ledger', icon: 'wallet', tint: 'matcha', group: 'life', order: 1, base: import.meta.url, desc: '記帳、預算、訂閱、共同帳本', keywords: '錢 記帳 花費 支出 收入 預算 帳單 訂閱 薪水 分期 分帳 存錢 發票 帳戶 信用卡',
  // private：AI 不碰；要不要給 AI 看在「隱私與安全」決定
  kinds: [
    { kind: 'account', name: '帳戶', icon: 'wallet', color: 'matcha', private: true, noSearch: true, linkable: false, route: (o) => '#/ledger/' + o.id, defaults: { type: 'cash', start: 0, currency: 'TWD', order: 0, closed: false } },
    { kind: 'budget', name: '預算', icon: 'chart-pie', color: 'matcha', private: true, noSearch: true, linkable: false, route: () => '#/ledger/budget', defaults: { cat: 'all', amount: 0 } },
    { kind: 'sub', name: '固定收支', icon: 'repeat', color: 'matcha', private: true, noSearch: true, linkable: false, route: (o) => '#/ledger/' + o.id, when: (o) => o.next, defaults: { type: 'out', amount: 0, currency: 'TWD', category: null, account: null, every: { unit: 'month', n: 1 }, start: null, next: null, end: null, times: null, auto: true, remind: 1, paused: false } },
    { kind: 'fund', name: '存錢目標', icon: 'piggy-bank', color: 'matcha', private: true, noSearch: true, linkable: false, route: (o) => '#/ledger/' + o.id, when: (o) => o.due, defaults: { goal: 0, logs: [], due: null, look: 'cabin', account: null, done: null } },
    { kind: 'lbook', name: '共同帳本', icon: 'users', color: 'matcha', private: true, noSearch: true, linkable: false, route: (o) => '#/ledger/book/' + o.id, defaults: { members: [], me: null, currency: 'TWD', count: true } }
  ],
  tools: ledgerTools,
  acts: () => [{ label: '這個月花了多少', icon: 'wallet', tool: 'list_expenses', args: { range: 'month' } }, { label: '上個月花在哪', icon: 'history', tool: 'list_expenses', args: { range: 'last' } }],
  quick: [{ id: 'ledger', title: '收支紀錄', act: '記收支', icon: 'wallet', tint: 'matcha', order: 8, tool: 'create_expense', verb: '記下來', hint: '午餐 120、昨天計程車 230 用信用卡、收到薪水 45000', args: async (text) => { const r = (await import('./read.mjs')).read(text); if (!r) return { text }; const { sure, ...a } = r; return a; }, run: ({ date } = {}) => add({ ...(date && { date }) }) }],
  commands: [
    { id: 'ledger.add', title: '記一筆', icon: 'wallet', keywords: '記帳 花錢 支出', run: () => add() },
    { id: 'ledger.in', title: '記收入', icon: 'banknote', keywords: '薪水 收到錢', run: () => add({ type: 'in' }) },
    { id: 'ledger.scan', title: '拍發票或收據', icon: 'camera', keywords: '電子發票 掃描 收據 截圖', run: () => Promise.all([import('./capture.mjs'), css()]).then(([m]) => { m.openScan('photo'); }) },
    { id: 'ledger.many', title: '一次記好幾筆', icon: 'list-checks', keywords: '批次 補記', run: () => Promise.all([import('./capture.mjs'), css()]).then(([m]) => { m.openBatch([]); }) },
    { id: 'ledger.fund', title: '新的存錢目標', icon: 'piggy-bank', keywords: '存錢 目標', run: () => Promise.all([import('./funds.mjs'), css()]).then(([m]) => { m.editFund(); }) },
    { id: 'ledger.fixed', title: '加固定收支', icon: 'repeat', keywords: '房租 訂閱 分期 每月', run: () => Promise.all([import('./fixed.mjs'), css()]).then(([m]) => { m.openSub(); }) },
    { id: 'ledger.export', title: '匯出收支', icon: 'download', keywords: '備份 表格 csv excel pdf', run: () => Promise.all([import('./export.mjs'), css()]).then(([m]) => { m.openExport(); }) }
  ],
  widgets: [W('month', '這個月花費', '花了多少、預算還剩多少', 'wallet', ['s', 'm', 'l']), W('recent', '最近收支', '最近記的幾筆', 'receipt', ['s', 'm', 'l'], { full: true }), W('next', '固定收支', '接下來要付的', 'repeat', ['s', 'm', 'l']), W('fund', '存錢目標', '存到多少、還差多少', 'piggy-bank', ['s', 'm', 'l'])],
  settings: [{ id: 'ledger', title: '固定收支', icon: 'repeat', order: 41, cat: 'alerts', words: '扣款 帳單 訂閱 房租 到期', load: () => import('./settings.mjs') }],
  samples({ create, day }) {
    const cash = create('account', { title: '現金', type: 'cash', start: 5200, order: 0 }), card = create('account', { title: '信用卡', type: 'card', start: 0, order: 1 }), X = (n, title, amount, category, account = cash, more) => create('expense', { type: 'out', title, amount, currency: 'TWD', category, account: account.id, date: day(n), ...more });
    X(0, '午餐', 120, 'food'); X(0, '拿鐵', 85, 'drink', card); X(-1, '計程車', 230, 'move', card); X(-1, '超市', 563, 'daily'); X(-2, '電影', 330, 'fun', card); X(-4, '晚餐', 260, 'food'); X(-6, '襯衫', 890, 'shop', card);
    create('budget', { cat: 'all', amount: 12000 }); create('sub', { type: 'out', title: '音樂訂閱', amount: 149, category: 'fun', account: card.id, every: { unit: 'month', n: 1 }, start: day(3), next: day(3), auto: true, remind: 1 });
    create('fund', { title: '沖繩旅行', goal: 30000, look: 'lighthouse', logs: [{ at: day(-40), n: 5000 }, { at: day(-10), n: 6000 }] });
  },
  onBoot() {
    addReminders('ledger', ledgerReminders); import('./lock.mjs');
    // 到期的固定收支補記。開很多分頁時只讓一頁做；同一筆的編號照日期固定，不會重複
    const run = async () => { const L = await import('./data.mjs'), go = () => L.runAuto(); if (navigator.locks) navigator.locks.request('chizu-ledger', { ifAvailable: true }, (l) => l && go()); else go(); };
    setTimeout(run, 1500); let on = new Date().toDateString(); document.addEventListener('visibilitychange', () => { const d = new Date().toDateString(); if (!document.hidden && d !== on) { on = d; run(); } });
  }
});
