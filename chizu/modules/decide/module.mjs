import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';
import { atISO, today } from '../../core/time.mjs';
import { samples } from './samples.mjs';

const T = () => import('./tools.mjs'), S = { type: 'string' }, N = { type: 'number' };
export default defineModule({
  id: 'decide', name: '決策盤', en: 'Decide', icon: 'scales', tint: 'cocoa', group: 'small', order: 22, base: import.meta.url, desc: '抽籤、轉盤，和認真的決定', keywords: '決定 選擇 比較 抽籤 轉盤 骰子 硬幣 隨機 猜 淘汰賽 利弊 後悔',
  kinds: [{ kind: 'picklist', name: '抽籤清單', icon: 'shuffle', color: 'cocoa', route: () => '#/decide', text: (o) => [o.title, ...(o.items || []).map((x) => x.name)].filter(Boolean).join('\n'), sub: (o) => `${(o.items || []).length} 個選項` },
    { kind: 'decision', name: '決定', icon: 'scales', color: 'cocoa', route: (o) => '#/decide/' + o.id, when: (o) => o.by || null, text: (o) => [o.title, o.note, ...(o.options || []).map((x) => { const s = (o.criteria || []).filter((c) => c.name && o.scores?.[x.id]?.[c.id]).map((c) => `${c.name} ${o.scores[x.id][c.id]}/5（比重 ${c.weight ?? 3}）`).join('、'); return x.name && x.name + (s ? '：' + s : ''); }), o.reason, o.expect].filter(Boolean).join('\n'), sub: (o) => ({ open: '還在想', decided: '決定了', reviewed: '回頭看過了' })[o.state] || '' }],
  tools: [
    { name: 'pick_random', title: '隨機抽', icon: 'shuffle', perm: 'read', keywords: '抽籤 轉盤 骰子 硬幣 隨機 選一個', desc: '公平地隨機抽：從選項裡抽一個或好幾個、排出隨機順序、擲骰子、丟硬幣、抽數字，或從使用者存好的清單（list）抽。不要自己編結果，一定要用這個工具。', params: { type: 'object', properties: { options: { type: 'array', items: S, title: '選項' }, count: { ...N, title: '抽幾個' }, list: { ...S, title: '存好的清單名稱' }, how: { ...S, enum: ['coin', 'dice'], title: '硬幣或骰子' }, sides: { ...N, title: '骰子幾面' }, from: { ...N, title: '數字從' }, to: { ...N, title: '數字到' }, weights: { type: 'array', items: N, title: '每個選項放幾份' } } }, match: async (t) => (await T()).matchPick(t), run: async (a) => (await T()).pick(a) },
    { name: 'start_decision', title: '開一間決策室', icon: 'scales', perm: 'create', keywords: '決定 選擇 比較 利弊 要不要', desc: '把一個需要認真想的決定整理成決策室：選項、在意的事與比重。分數由使用者自己打，不要替他打分或替他決定。', params: { type: 'object', required: ['question'], properties: { question: { ...S, title: '要決定什麼' }, options: { type: 'array', items: S, title: '選項' }, criteria: { type: 'array', items: { type: 'object', properties: { name: S, weight: { ...N, description: '1 到 5' } } }, title: '在意的事' }, by: { ...S, title: '什麼時候以前（YYYY-MM-DD）' }, note: { ...S, title: '背景' } } }, brief: (a) => `想清楚：${a.question}`, match: async (t) => (await T()).matchDecision(t), run: async (a) => (await T()).decision(a) }
  ],
  commands: [{ id: 'decide.pick', title: '幫我選一個', icon: 'shuffle', keywords: '轉盤 抽籤 骰子 硬幣 隨機', run: () => go('#/decide') }, { id: 'decide.new', title: '認真做一個決定', icon: 'scales', keywords: '決策 利弊 比較 要不要', run: async () => { const { createDecision } = await import('./model.mjs'); go(`#/decide/${createDecision({ options: ['', ''] }).id}/options`); } }],
  onBoot() { addReminders('decide', async ({ from, to }) => store.all('decision', { archived: false }).filter((d) => d.state === 'decided' && d.reviewAt).map((d) => ({ key: `decide:${d.id}:${d.reviewAt}`, at: atISO(d.reviewAt, '20:00'), title: `回頭看「${d.title || '那個決定'}」`, body: '那時候猜的，對了嗎？', icon: 'history', open: `#/decide/${d.id}/review` })).filter((r) => r.at >= from && r.at <= to)); },
  badge: () => store.all('decision', { archived: false }).filter((d) => d.state === 'decided' && d.reviewAt && d.reviewAt <= today()).length || null,
  samples
});
