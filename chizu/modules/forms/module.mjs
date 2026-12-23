import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';

const T = () => import('./tools.mjs'), S = { type: 'string' }, form = { ...S, title: '表單', description: '表單的名稱或編號；不給就用最近的一份' };
const TYPES = 'short 短答、long 長答、single 單選、multi 複選、select 下拉、picture 圖片選擇、rating 評分、scale 量表、matrix 矩陣、date 日期、number 數字、slider 滑桿、file 檔案、sign 簽名、rank 排序、text 說明文字、page 分頁';
export default defineModule({
  id: 'forms', name: '表單', en: 'Forms', icon: 'list-checks', tint: 'matcha', group: 'tool', order: 3, base: import.meta.url, desc: '問卷、報名、統計', keywords: '問卷 投票 報名 調查 表單 訂購單 小考 資訊站 回覆 統計',
  // forId：活動簿等別的功能借用表單來收回覆，平常不列在表單清單裡
  kinds: [{ kind: 'form', name: '表單', icon: 'clipboard-list', color: 'matcha', route: (o) => (o.home || '#/forms/' + o.id), text: (o) => [o.title, o.desc, ...(o.questions || []).map((q) => q.title)].filter(Boolean).join('\n'), sub: (o) => `${(o.questions || []).filter((q) => q.type !== 'page' && q.type !== 'text').length} 題`, defaults: { title: '', desc: '', mode: 'page', questions: [], rules: [], status: 'open' } }],
  tools: [
    { name: 'create_form', title: '做一份表單', icon: 'list-checks', perm: 'create', keywords: '問卷 調查 報名表 訂購單 小考 投票', desc: '做一份問卷、報名表、調查、訂購單或小考。可以給一句話需求或整份題目（text），也可以直接給題目清單（questions）。做好會打開讓使用者看過再傳出去。', params: { type: 'object', properties: { text: { ...S, title: '想問什麼', description: '一句話需求，或整份貼上的題目' }, title: { ...S, title: '名稱' }, questions: { type: 'array', title: '題目', items: { type: 'object', required: ['title'], properties: { title: S, type: { ...S, description: TYPES }, required: { type: 'boolean' }, options: { type: 'array', items: S }, rows: { type: 'array', items: S }, cols: { type: 'array', items: S } } } } } },
      brief: (a) => `做表單：${a.title || String(a.text || '').slice(0, 30)}`, match: async (t) => (await T()).matchCreate(t), run: async (a) => (await T()).create(a) },
    { name: 'form_results', title: '看表單結果', icon: 'chart-column', perm: 'read', keywords: '問卷 統計 回覆 結果', desc: '看一份表單收到的回覆與各題統計。question 只看一題；by 依某一題的選項分開比較（例如依年級看滿意度）。', params: { type: 'object', properties: { form, question: { ...S, title: '只看哪一題' }, by: { ...S, title: '依哪一題分開看' } } }, match: async (t) => (await T()).matchResults(t), run: async (a, ctx) => (await T()).results(a, ctx) },
    { name: 'add_form_question', title: '在表單加一題', icon: 'plus', perm: 'update', desc: '在一份表單裡加一題。type 可以是：' + TYPES + '；不給就從題目猜。', params: { type: 'object', required: ['title'], properties: { form, title: { ...S, title: '題目' }, type: { ...S, title: '題型' }, options: { type: 'array', items: S, title: '選項' }, required: { type: 'boolean', title: '必填' }, after: { ...S, title: '放在哪一題後面' } } }, brief: (a) => `加一題：${a.title}`, preview: async (a) => { const { findForm } = await T(); return `在《${findForm(a.form).title || '未命名表單'}》加上「${a.title}」${a.options?.length ? `：${a.options.join('、')}` : ''}`; }, run: async (a) => (await T()).addQuestion(a) },
    { name: 'remove_form_question', title: '刪掉表單的一題', icon: 'trash-2', perm: 'delete', desc: '刪掉表單裡的一題，已經收到的回覆會留著。', params: { type: 'object', required: ['question'], properties: { form, question: { ...S, title: '哪一題' } } }, brief: (a) => `刪掉一題：${a.question}`, preview: async (a) => { const m = await T(), f = m.findForm(a.form); return `從《${f.title}》刪掉「${m.questionFor(f, a.question).title}」`; }, run: async (a) => (await T()).removeQuestion(a) },
    { name: 'import_form_answers', title: '收下表單回覆', icon: 'inbox', perm: 'create', keywords: '回覆代碼 匯入', desc: '把別人傳回來的表單回覆代碼（CZ1 開頭）收進來，可以一次貼好幾份。', params: { type: 'object', required: ['text'], properties: { text: { ...S, title: '回覆代碼' } } }, brief: () => '收下表單回覆', match: (t) => (/CZ1[pz][\w-]{8}/.test(t) ? { args: { text: t }, score: 0.99 } : null), run: async (a) => (await T()).importAnswers(a) },
    { name: 'share_form', title: '表單的連結', icon: 'link', perm: 'share', desc: '做出一份表單的填寫連結。題目放在網址裡，不會上傳到任何地方。', params: { type: 'object', properties: { form } }, brief: () => '做表單連結', preview: async (a) => `拿到《${(await T()).findForm(a.form).title || '未命名表單'}》的連結之後，知道連結的人都看得到題目`, run: async (a) => (await T()).shareLink(a) }
  ],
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
