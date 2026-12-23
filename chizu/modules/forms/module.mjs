import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';

const T = () => import('./tools.mjs');
export default defineModule({
  id: 'forms', name: '表單', en: 'Forms', icon: 'list-checks', tint: 'matcha', group: 'tool', order: 3, base: import.meta.url, desc: '問卷、報名、統計', keywords: '問卷 投票 報名 調查 表單 訂購單 小考 資訊站 回覆 統計',
  // forId：活動簿等別的功能借用表單來收回覆，平常不列在表單清單裡
  kinds: [{ kind: 'form', name: '表單', icon: 'clipboard-list', color: 'matcha', route: (o) => (o.home || '#/forms/' + o.id), text: (o) => [o.title, o.desc, ...(o.questions || []).map((q) => q.title)].filter(Boolean).join('\n'), sub: (o) => `${(o.questions || []).filter((q) => q.type !== 'page' && q.type !== 'text').length} 題`, defaults: { title: '', desc: '', mode: 'page', questions: [], rules: [], status: 'open' } }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'forms.new', title: '做一份表單', icon: 'list-checks', keywords: '問卷 報名 調查 新增', run: async () => { go('#/forms'); (await import('./new.mjs')).openNew(); } },
    { id: 'forms.receive', title: '收下表單回覆', icon: 'inbox', keywords: '匯入 代碼 問卷 貼上', run: async () => (await import('./inbox.mjs')).openInbox() }
  ],
  finders: [{ id: 'forms', title: '表單回覆', order: 30, run: async (q) => { if (!/CZ1[pz][\w-]{8}/.test(q)) return []; return [{ id: 'take', icon: 'inbox', title: '收下這份回覆', sub: '表單回覆代碼', run: async () => { const { toast } = await import('../../core/ui.mjs'); try { toast((await (await T()).importAnswers({ text: q })).message, { tone: 'ok' }); } catch (e) { toast(e.message, { tone: 'bad' }); } } }]; } }],
  widgets: [{ id: 'forms.latest', title: '表單回覆', desc: '最近收到幾份、說了什麼', icon: 'clipboard-list', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.Latest) }],
  slots: { overlay: { load: () => import('./kiosk-slot.mjs'), order: 50 } },
  onBoot() {
    const on = async () => (await import('./receive.mjs')).listenAll(), any = () => store.all('form', { archived: false }).some((f) => f.back?.way === 'ntfy');
    // 有表單設成自動送回才去連；設定改了、刪掉表單時再對一次
    if (any()) setTimeout(on, 2500); let t; store.on((e) => { if (e.type === 'change' && e.changes?.some((c) => (c.after || c.before)?.kind === 'form')) { clearTimeout(t); t = setTimeout(() => { if (any()) on(); }, 1200); } });
  },
  badge: () => { const seen = settings.get('forms.seen', {}); return store.all('form', { archived: false }).filter((f) => !f.forId && f.lastAnswerAt && f.lastAnswerAt > (seen[f.id] || '') && f.back?.way === 'ntfy').length || null; },
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
