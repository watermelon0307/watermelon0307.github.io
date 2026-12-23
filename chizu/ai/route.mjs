// 這句話交給哪個模型。順序：指定的 → 自己訂的規則（由上往下，第一條符合的）→ 這個用途的分配 → 預設；選到的看不了圖而訊息有圖時，換一個看得懂的。
// 每次都說得出原因（why），畫面會顯示。
//   ai.rules：[{ id, on, when:'image'|'short'|'long'|'word'|'tag', value, to: 連線 id }]
import { settings } from '../core/settings.mjs';
import { store } from '../core/store.mjs';
import { providers, pickProvider, usable } from './providers.mjs';

export const USES = [
  { id: 'chat', name: '對話', icon: 'message-circle', sub: '和芝芝說話、操作功能' },
  { id: 'write', name: '寫作', icon: 'pencil-line', sub: '改寫、續寫、摘要' },
  { id: 'extract', name: '整理', icon: 'list-checks', sub: '找出待辦、分類、填表' },
  { id: 'vision', name: '看圖', icon: 'image', sub: '讀圖片、收據、手寫' },
  { id: 'code', name: '寫程式', icon: 'code', sub: '做小 App、自訂節點' }
];
export const WHENS = [
  { v: 'image', label: '有附圖片', say: () => '有附圖片' },
  { v: 'short', label: '字數少於', unit: '字', value: 40, say: (v) => `少於 ${v} 字` },
  { v: 'long', label: '字數超過', unit: '字', value: 6000, say: (v) => `超過 ${v} 字` },
  { v: 'word', label: '提到', placeholder: '程式、報錯、bug', value: '', say: (v) => `提到「${v}」` },
  { v: 'tag', label: '附上的內容有標籤', placeholder: '私密', value: '', say: (v) => `附上的內容有 #${v}` }
];
const words = (v) => String(v || '').split(/[、,，;；\s]+/).map((w) => w.trim().replace(/^#/, '')).filter(Boolean);
export function ruleFits(r, { text = '', images = [], refs = [] } = {}) {
  const long = text.length + refs.reduce((n, id) => n + JSON.stringify(store.peek(id) || '').length / 2, 0);
  if (r.when === 'image') return images.length > 0;
  if (r.when === 'short') return !images.length && !refs.length && long < +r.value;
  if (r.when === 'long') return long > +r.value;
  if (r.when === 'word') return words(r.value).some((w) => text.toLowerCase().includes(w.toLowerCase()));
  if (r.when === 'tag') return refs.some((id) => store.peek(id)?.tags?.some((t) => words(r.value).includes(t)));
  return false;
}
export const rules = () => settings.get('ai.rules', []);
export function routeFor({ use = 'chat', want, reason, text, images = [], refs = [] } = {}) {
  const list = providers(), one = (id) => { const p = list.find((x) => x.id === id); return usable(p) ? p : null; };
  let p = null, why = '';
  if (want && (p = one(want))) why = reason || '這位助手指定用它';
  if (!p) for (const r of rules()) if (r.on !== false && ruleFits(r, { text, images, refs }) && (p = one(r.to))) { why = `${WHENS.find((w) => w.v === r.when).say(r.value)}，照你的規則`; break; }
  const mine = settings.get('ai.route', {})[use];
  if (!p && mine && (p = one(mine))) why = `「${USES.find((u) => u.id === use)?.name || use}」指定用它`;
  if (!p && (p = pickProvider(use))) why = p.id === settings.get('ai.default', 'warmth') ? '預設的連線' : '預設的連線現在不能用，換成這個';
  if (p && images.length && p.vision === false) { const eye = list.find((x) => usable(x) && x.vision); if (eye) { p = eye; why = '有附圖片，換成看得懂圖的'; } }
  return { provider: p, why };
}
