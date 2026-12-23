import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';
import { atISO, today } from '../../core/time.mjs';

export default defineModule({
  id: 'decide', name: '決策盤', en: 'Decide', icon: 'scales', tint: 'cocoa', group: 'small', order: 22, base: import.meta.url, desc: '抽籤、轉盤，和認真的決定', keywords: '決定 選擇 比較 抽籤 轉盤 骰子 硬幣 隨機 猜 淘汰賽 利弊 後悔',
  kinds: [{ kind: 'picklist', name: '抽籤清單', icon: 'shuffle', color: 'cocoa', route: () => '#/decide', text: (o) => [o.title, ...(o.items || []).map((x) => x.name)].filter(Boolean).join('\n'), sub: (o) => `${(o.items || []).length} 個選項`, defaults: { items: [] } },
    { kind: 'decision', name: '決定', icon: 'scales', color: 'cocoa', route: (o) => '#/decide/' + o.id, when: (o) => o.by || null, text: (o) => [o.title, o.note, ...(o.options || []).map((x) => { const s = (o.criteria || []).filter((c) => c.name && o.scores?.[x.id]?.[c.id]).map((c) => `${c.name} ${o.scores[x.id][c.id]}/5（比重 ${c.weight ?? 3}）`).join('、'); return x.name && x.name + (s ? '：' + s : ''); }), o.reason, o.expect].filter(Boolean).join('\n'), sub: (o) => ({ open: '還在想', decided: '決定了', reviewed: '回頭看過了' })[o.state] || '' }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'decide.pick', title: '幫我選一個', icon: 'shuffle', keywords: '轉盤 抽籤 骰子 硬幣 隨機', run: () => go('#/decide') }, { id: 'decide.new', title: '認真做一個決定', icon: 'scales', keywords: '決策 利弊 比較 要不要', run: async () => { const { createDecision } = await import('./model.mjs'); go(`#/decide/${createDecision({ options: ['', ''] }).id}/options`); } }],
  onBoot() { addReminders('decide', async () => store.all('decision', { archived: false }).filter((d) => d.state === 'decided' && d.reviewAt).map((d) => ({ key: `decide:${d.id}:${d.reviewAt}`, at: atISO(d.reviewAt, '20:00'), title: `回頭看「${d.title || '那個決定'}」`, body: '那時候猜的，對了嗎？', icon: 'history', open: `#/decide/${d.id}/review` }))); },
  badge: () => store.all('decision', { archived: false }).filter((d) => d.state === 'decided' && d.reviewAt && d.reviewAt <= today()).length || null,
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
