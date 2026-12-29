import {settings} from '../../core/settings.mjs';
import {watchDay} from './rollover.mjs';
import {toolAllows} from './ai-access.mjs';
import {watchHistory} from './audit-data.mjs';
import { shell } from '../../core/account.mjs';
import { tile,moneyTiles } from './widget-catalog.mjs';
import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { ledgerTools, ledgerReminders } from './tools.mjs';

// 其他模組還在載入時就可能記帳。先接收變更，實際有異動才寫入操作紀錄。
watchHistory();

// 記一筆會從別的頁面打開，樣式要自己帶
const planDefaults=fields=>()=>({...fields,currency:settings.get('ledger.currency','TWD')});
const css = () => loadCSS(new URL('./style.css', import.meta.url).href), add = (o, valid) => Promise.all([import('./form.mjs'), css()]).then(([m]) => {
  if (!valid || valid()) return m.openEntry(o);
}), W = (id, title, desc, icon, sizes, more) => tile({id,title,desc,icon,sizes,...more});
export default defineModule({
  id: 'ledger', aiAllows:toolAllows, name: '起司錢包', short: '起司錢包', en: 'Cheese Wallet', icon: 'wallet', tint: 'cheese', group: 'life', order: 1, base: import.meta.url, desc: '記帳、預算、訂閱、共同帳本', keywords: 'CHIZHI MONEY CHEESE MONEY Cheese Wallet 小金庫 芝芝記帳 小金库 芝芝记账 起司钱包 收支管理 消費手帳 物品 專案成本 錢 記帳 花費 支出 收入 預算 帳單 訂閱 薪水 分期 分帳 存錢 發票 帳戶 信用卡',
  // private：AI 不碰；要不要給 AI 看在「隱私與安全」決定
  kinds: [
    {kind:'moneyorder',name:'購物訂單',icon:'shopping-bag',color:'cheese',private:true,noSearch:true,linkable:false,route:o=>'#/ledger/orders?id='+o.id,
      defaults:{date:null,shop:'',amount:0,currency:'TWD',service:'',cancelled:false,photos:[],history:[]}},
    {kind:'moneycoupon',name:'優惠券',icon:'ticket',color:'matcha',private:true,noSearch:true,linkable:false,route:()=>'#/ledger/orders?t=coupon',
      defaults:{discount:0,currency:'TWD',expires:null,used:false}},
    {kind:'moneytemplate',name:'交易範本',icon:'copy',color:'cheese',private:true,ai:false,noSearch:true,linkable:false,route:()=>'#/ledger/presets',defaults:{}},
    {kind:'moneyrule',name:'財務規則',icon:'workflow',color:'cheese',private:true,ai:false,noSearch:true,linkable:false,route:()=>'#/ledger/rules',defaults:{}},
    {kind:'moneydraft',name:'待確認帳單',icon:'receipt',color:'cheese',private:true,noSearch:true,linkable:false,route:()=>'#/ledger/review',defaults:{origin:'text',processed:false}},
    {kind:'assetshot',name:'資產快照',icon:'camera',color:'matcha',private:true,noSearch:true,linkable:false,route:()=>'#/ledger/accounts',defaults:{date:null,currency:'TWD',net:0,assets:0,liabilities:0,rows:[]}},
    {kind:'envelope',name:'信封預算',icon:'mail',color:'matcha',private:true,noSearch:true,linkable:false,route:()=>'#/ledger/budget',defaults:planDefaults({amount:0,period:'month',alert:80,cat:null,projectId:null,tag:''})},
    { kind: 'moneyday', name: '消費手帳', icon: 'notebook-pen', color: 'matcha', private: true, noSearch: true, linkable: false, route: o => '#/ledger/journal?day=' + o.date, defaults: { date:null, bookId:null, caption:'', photos:[] } },
    { kind: 'possession', name: '我的物品', icon: 'package', color: 'matcha', private: true, noSearch: true, linkable: false, route: o => '#/ledger/items?id=' + o.id, defaults: { state:'owned', expenseId:null, bookId:null, uses:[] } },
    { kind: 'account', name: '帳戶', icon: 'wallet', color: 'matcha', private: true, noSearch: true, linkable: false, route: (o) => '#/ledger/' + o.id, defaults: { type: 'cash', start: 0, currency: 'TWD', order: 0, closed: false } },
    { kind: 'budget', name: '預算', icon: 'chart-pie', color: 'matcha', private: true, noSearch: true, linkable: false, route: () => '#/ledger/budget', defaults: planDefaults({ cat: 'all', amount: 0 }) },
    { kind: 'sub', name: '固定收支', icon: 'repeat', color: 'matcha', private: true, noSearch: true, linkable: false, route: (o) => '#/ledger/' + o.id, when: (o) => o.next, defaults: { type: 'out', amount: 0, currency: 'TWD', category: null, account: null, every: { unit: 'month', n: 1 }, start: null, next: null, end: null, times: null, auto: true, remind: 1, paused: false } },
    { kind: 'fund', name: '存錢目標', icon: 'piggy-bank', color: 'matcha', private: true, noSearch: true, linkable: false, route: (o) => '#/ledger/' + o.id, when: (o) => o.due, defaults: planDefaults({ goal: 0, logs: [], due: null, look: 'cabin', account: null, done: null }) },
    { kind: 'lbook', name: '共同帳本', icon: 'users', color: 'matcha', private: true, noSearch: true, linkable: false, route: (o) => '#/ledger/book/' + o.id, defaults: { members: [], me: null, currency: 'TWD', count: true } }
  ],
  tools: ledgerTools,
  acts: () => [{ label: '這個月花了多少', icon: 'wallet', tool: 'list_expenses', args: { range: 'month' } }, { label: '上個月花在哪', icon: 'history', tool: 'list_expenses', args: { range: 'last' } }],
  quick: [{ id: 'ledger', title: '收支紀錄', act: '記收支', icon: 'wallet', tint: 'matcha', order: 8, tool: 'create_expense', verb: '記下來',
    review: {
      tools: ['create_expense','create_expenses'],
      preview: async (plans, stated) => {
        const prices=await import('./short-price.mjs').catch(()=>null);
        if(prices && stated)return prices.statedSummary(stated);
        return prices ? ()=>prices.captureSummary(plans) : ()=>({title:'收支紀錄',detail:'核對收支'});
      },
      open: (text, ctx) => Promise.all([import('./capture.mjs'), css()]).then(([m]) => m.reviewFromShell(text,ctx))
    }, hint: '午餐 120、昨天計程車 230 用信用卡、收到薪水 45000', args: async (text) => { const r = (await import('./read.mjs')).read(text); if (!r) return { text }; const { sure, ...a } = r; return a; }, run: ({ date, valid } = {}) => add({ ...(date && { date }) }, valid) }],
  commands: [
    { id: 'ledger.add', title: '記一筆', icon: 'wallet', keywords: '記帳 花錢 支出 記一筆 记一笔 快速記帳 起司錢包 起司钱包 小金庫 小金库 芝芝記帳 芝芝记账 CHEESE MONEY', run: () => add() },
    { id: 'ledger.in', title: '記收入', icon: 'banknote', keywords: '薪水 收到錢', run: () => add({ type: 'in' }) },
    { id: 'ledger.scan', title: '拍發票或收據', icon: 'camera', keywords: '電子發票 掃描 收據 截圖', run: () => Promise.all([import('./capture.mjs'), css()]).then(([m]) => { m.openScan('photo'); }) },
    { id: 'ledger.many', title: '一次記好幾筆', icon: 'list-checks', keywords: '批次 補記', run: () => Promise.all([import('./capture.mjs'), css()]).then(([m]) => { m.openBatch([]); }) },
    { id: 'ledger.fund', title: '新的存錢目標', icon: 'piggy-bank', keywords: '存錢 目標', run: () => Promise.all([import('./funds.mjs'), css()]).then(([m]) => { m.editFund(); }) },
    { id: 'ledger.fixed', title: '加固定收支', icon: 'repeat', keywords: '房租 訂閱 分期 每月', run: () => Promise.all([import('./fixed.mjs'), css()]).then(([m]) => { m.openSub(); }) },
    { id: 'ledger.export', title: '匯出收支', icon: 'download', keywords: '備份 表格 csv excel pdf', run: () => Promise.all([import('./export.mjs'), css()]).then(([m]) => { m.openExport(); }) }
  ],
  widgets: [
    W('daySpend','今日支出','今天的支出與快速記帳','receipt',['s','m']),
    W('budgetLeft','本月預算剩餘','查看本期可用額度','wallet',['s','m']),
    W('renewal','下次訂閱扣款','最近一次扣款的日期和費用','repeat',['s','m']),
    W('month', '這個月花費', '花了多少、預算還剩多少', 'wallet', ['s', 'm', 'l']), W('recent', '最近收支', '最近記的幾筆', 'receipt', ['s', 'm', 'l'], { full: true }), W('next', '固定收支', '接下來要付的', 'repeat', ['s', 'm', 'l']), W('fund', '存錢目標', '存到多少、還差多少', 'piggy-bank', ['s', 'm', 'l']), ...moneyTiles],
  settings: [{ id: 'ledger', title: '固定收支', icon: 'repeat', order: 41, cat: 'alerts', words: '扣款 帳單 訂閱 房租 到期', load: () => import('./settings.mjs') }],
  samples({ create, day }) {
    const cash = create('account', { title: '現金', type: 'cash', start: 5200, order: 0 }), card = create('account', { title: '信用卡', type: 'card', start: 0, order: 1 }), X = (n, title, amount, category, account = cash, more) => create('expense', { type: 'out', title, amount, currency: 'TWD', category, account: account.id, date: day(n), ...more });
    X(0, '午餐', 120, 'food'); X(0, '拿鐵', 85, 'drink', card); X(-1, '計程車', 230, 'move', card); X(-1, '超市', 563, 'daily'); X(-2, '電影', 330, 'fun', card); X(-4, '晚餐', 260, 'food'); X(-6, '襯衫', 890, 'shop', card);
    create('budget', { cat: 'all', amount: 12000 }); create('sub', { type: 'out', title: '音樂訂閱', amount: 149, category: 'fun', account: card.id, every: { unit: 'month', n: 1 }, start: day(3), next: day(3), auto: true, remind: 1 });
    create('fund', { title: '沖繩旅行', goal: 30000, look: 'lighthouse', logs: [{ at: day(-40), n: 5000 }, { at: day(-10), n: 6000 }] });
  },
  onBoot() {
    addReminders('ledger', ledgerReminders);
    const loading = [import('./lock.mjs')];
    if(['ios-native','android-native'].includes(shell()?.YWDevice?.platform))loading.push(import('./native-card.mjs').then(m=>m.watchCard()));
    // 到期的固定收支補記。開很多分頁時只讓一頁做；同一筆的編號照日期固定，不會重複
    const run = async () => {
      try {
        const L = await import('./data.mjs');
        if (navigator.locks) await navigator.locks.request('chizu-ledger', { ifAvailable: true }, l => l && L.runAuto());
        else L.runAuto();
      } catch (e) {
        // 首次下載中斷時，保留到期日，下一次啟動仍可補記。
        console.warn('起司錢包未能檢查到期收支', e);
      }
    };
    setTimeout(run, 1500);
    watchDay(run);
    return Promise.all(loading);
  }
});
