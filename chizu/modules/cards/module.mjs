// 知識卡片。開機只載入這份設定；畫面、匯入、排程都是要用的時候才拿。
import { defineModule } from '../../core/registry.mjs';
import { signal } from '../../core/lib.mjs';
import cardSamples from './samples.mjs';                                             // 放範例要在同一個復原步驟裡完成，不能等到用時才載入
export const dueNow = signal(0);                                                     // 今天還有幾張，由 boot.mjs 在閒下來時算
const str = (description) => ({ type: 'string', description }), obj = (properties, required = []) => ({ type: 'object', properties, required });
const tool = (name, title, icon, perm, desc, params, more = {}) => ({ name, title, icon, perm, desc, params, match: async (t, c) => (await import('./tools.mjs')).match(name, t, c), run: async (a, c) => (await import('./tools.mjs')).run(name, a, c), ...more });
const item = obj({ front: str('正面：題目、單字'), back: str('背面：答案、意思'), type: { type: 'string', enum: ['basic', 'both', 'cloze', 'type', 'choice', 'listen', 'spell'], description: '題型，預設 basic。cloze 用 text' }, text: str('填空的整句，要挖掉的寫成 {{c1::答案}}'), extra: str('補充：例句、說明'), options: { type: 'array', items: { type: 'string' }, description: '選擇題的選項' }, answer: { type: 'array', items: { type: 'integer' }, description: '選擇題第幾個選項是對的，從 0 開始' } });

export default defineModule({
  id: 'cards', name: '知識卡', en: 'Flashcards', icon: 'cards-three', tint: 'cheese', group: 'learn', order: 2, base: import.meta.url, desc: '閃卡、背單字、間隔複習', keywords: 'Anki 單字 背單字 複習 閃卡 記憶 考試 牌組 quiz',
  badge: () => dueNow.value || null,
  slots: { overlay: { load: () => import('./overlay.mjs'), order: 4 } },
  onBoot() { (globalThis.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => import('./boot.mjs').then((m) => m.watch(dueNow)).catch((e) => console.warn('知識卡的提醒沒有載入', e)), { timeout: 5000 }); },
  commands: [
    { id: 'cards-review', title: '開始複習', icon: 'cards-three', keywords: '背單字 今天的卡片 review', run: () => import('./session.mjs').then((m) => m.openReview()) },
    { id: 'cards-new', title: '新增卡片', icon: 'square-plus', keywords: '閃卡 字卡 做卡片', run: () => import('./edit.mjs').then((m) => m.openEditor()) },
    { id: 'cards-make', title: '從筆記或文字出卡', icon: 'wand-sparkles', keywords: '自動出題 筆記變卡片', run: () => import('../../core/router.mjs').then((m) => m.go('#/cards/make')) },
    { id: 'cards-import', title: '匯入牌組', icon: 'file-down', keywords: 'Anki apkg CSV Quizlet', run: () => import('../../core/router.mjs').then((m) => m.go('#/cards/import')) }
  ],
  tools: [
    tool('create_cards', '做卡片', 'square-plus', 'create', '一次做多張記憶卡，放進指定的牌組。每張只問一件事，答案要短。', obj({ cards: { type: 'array', items: item, description: '要做的卡片' }, deck: str('牌組名稱，沒有就建立；可以寫成「日文 › N5」') }, ['cards']), { bulk: (a) => a.cards?.length || 0, brief: (a) => `做 ${a.cards?.length || 0} 張卡片${a.deck ? `，放進「${a.deck}」` : ''}`, inbox: { label: '變成卡片', icon: 'square-plus', verb: '做成卡片', match: (it, text) => /[=＝｜]/.test(text) && text.split('\n').length <= 30 } }),
    tool('cards_from_note', '從筆記出卡', 'wand-sparkles', 'create', '把一則筆記或一段文字整理成卡片。給 noteId 或 text 其中一個。', obj({ noteId: str('筆記的 id'), text: str('一段文字'), deck: str('牌組名稱'), count: { type: 'integer', description: '最多幾張，預設 12' } }), { bulk: (a) => a.count || 12, brief: () => '從筆記整理卡片' }),
    tool('review_due', '今天要複習什麼', 'cards-three', 'read', '看今天有幾張要複習、各牌組幾張、記得住的比例；open 為 true 就直接開始。', obj({ deck: str('只看這一副'), open: { type: 'boolean', description: '直接打開複習畫面' } })),
    tool('quiz_me', '考考我', 'graduation-cap', 'read', '用某一副牌組出一份測驗並打開。', obj({ deck: str('牌組名稱，不給就用全部'), count: { type: 'integer', description: '幾題，預設 10' } })),
    tool('import_deck', '匯入牌組', 'file-down', 'create', '把 CSV、TSV 或 Quizlet 貼上的文字變成卡片。', obj({ text: str('表格文字，一行一張'), deck: str('牌組名稱') }, ['text']), { bulk: (a) => String(a.text || '').split('\n').filter((l) => l.trim()).length, brief: (a) => `匯入到「${a.deck || '匯入的卡片'}」` })
  ],
  widgets: [{ id: 'cards-due', title: '今天要複習', desc: '還有幾張，點一下開始', icon: 'cards-three', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.DueWidget) }],
  settings: [{ id: 'cards', title: '知識卡', icon: 'cards-three', order: 40, load: () => import('./settings.mjs') }],
  samples: cardSamples
});
