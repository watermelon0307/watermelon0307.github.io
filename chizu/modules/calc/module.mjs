import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';

const open = (page) => () => go('#/calc' + (page ? '/' + page : ''));
export default defineModule({
  id: 'calc', name: '計算', en: 'Calculator', icon: 'calculator', tint: 'cheese', group: 'tool', order: 9, base: import.meta.url, desc: '計算、換算、成本、報價、公式筆記', keywords: '計算機 單位 匯率 報價 時區 貸款 利息 尺寸 BMI',
  kinds: [
    { kind: 'calcsheet', name: '算式', icon: 'sigma', color: 'cheese', route: (o) => '#/calc/note/' + o.id, text: (o) => [o.title, o.text].filter(Boolean).join('\n'), sub: (o) => (o.text || '').split('\n').find((l) => l.trim()) || '', defaults: { title: '', text: '' } },
    { kind: 'quotation', name: '報價單', icon: 'receipt-text', color: 'caramel', route: (o) => '#/calc/quote/' + o.id, text: (o) => [o.title, o.no, o.client?.name, o.client?.contact, ...(o.items || []).map((i) => i.name)].filter(Boolean).join('\n'), when: (o) => o.date || null, sub: (o) => o.client?.name || o.no || '' },
    { kind: 'costing', name: '專案成本', icon: 'hand-coins', color: 'matcha', route: (o) => '#/calc/cost/' + o.id, text: (o) => [o.title, ...(o.people || []).map((p) => p.role), ...(o.costs || []).map((c) => c.name)].filter(Boolean).join('\n'), sub: () => '專案成本' }
  ],
  tools: () => import('./tools.mjs').then((m) => m.calcTools),
  commands: [
    { id: 'calc.open', title: '計算機', icon: 'calculator', keywords: '計算器 加減乘除 calculator', keys: 'alt+c', run: open('') },
    { id: 'calc.note', title: '公式筆記', icon: 'sigma', keywords: '算式 試算 變數', run: open('note') },
    { id: 'calc.convert', title: '單位換算', icon: 'arrow-left-right', keywords: '公分 英吋 公斤 磅 坪 匯率', run: open('convert') },
    { id: 'calc.money', title: '匯率換算', icon: 'coins', keywords: '美金 日圓 台幣 外幣', run: open('convert/currency') },
    { id: 'calc.zone', title: '時區換算', icon: 'globe', keywords: '時差 國外 幾點', run: open('convert/zone') },
    { id: 'calc.quote', title: '新的報價單', icon: 'receipt-text', keywords: '估價單 開價 客戶 報價', run: async () => go('#/calc/quote/' + (await import('./quote-data.mjs')).newQuote().id) },
    { id: 'calc.cost', title: '估專案成本', icon: 'hand-coins', keywords: '預算 人力 利潤', run: open('cost') },
    { id: 'calc.loan', title: '貸款與分期', icon: 'landmark', keywords: '利息 房貸 信貸 月付 存錢', run: open('loan') },
    { id: 'calc.bmi', title: 'BMI', icon: 'heart-pulse', keywords: '身高 體重', run: open('bmi') }
  ],
  finders: [{ id: 'calc', title: '算出來', order: 1, run: async (...a) => (await import('./finder.mjs')).findAnswers(...a) }],
  widgets: [{ id: 'calc.quick', title: '隨手算', desc: '直接打算式', icon: 'calculator', sizes: ['s', 'm'], load: () => import('./widget.mjs') }],
  templates: [],
  onBoot() { if (settings.peek('calc.history')?.length > 200) settings.set('calc.history', (l) => l.slice(-200)); }
});
