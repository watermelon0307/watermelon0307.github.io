// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { store } from '../../core/store.mjs';

const str = (description) => ({ type: 'string', description }), obj = (properties, required = []) => ({ type: 'object', properties, required });
const tool = (name, title, icon, perm, desc, params, more = {}) => ({ name, title, icon, perm, desc, params, match: async (t, c) => (await import('./tools.mjs')).match(name, t, c), run: async (a, c) => (await import('./tools.mjs')).run(name, a, c), ...more });
const noteOf = (a) => a.noteId && store.peek(a.noteId);
const item = obj({ front: str('正面：題目、單字'), back: str('背面：答案、意思'), type: { type: 'string', enum: ['basic', 'both', 'cloze', 'type', 'choice', 'listen', 'spell'], description: '題型，預設 basic。cloze 用 text' }, text: str('填空的整句，要挖掉的寫成 {{c1::答案}}'), extra: str('補充：例句、說明'), options: { type: 'array', items: { type: 'string' }, description: '選擇題的選項' }, answer: { type: 'array', items: { type: 'integer' }, description: '選擇題第幾個選項是對的，從 0 開始' } });

export const tools = [
  tool('create_cards', '做卡片', 'square-plus', 'create', '一次做多張記憶卡，放進指定的牌組。每張只問一件事，答案要短。', obj({ cards: { type: 'array', items: item, description: '要做的卡片' }, deck: str('牌組名稱，沒有就建立；可以寫成「日文 › N5」') }, ['cards']), { bulk: (a) => a.cards?.length || 0, brief: (a) => `做 ${a.cards?.length || 0} 張卡片${a.deck ? `，放進「${a.deck}」` : ''}`, inbox: { label: '變成卡片', icon: 'square-plus', verb: '做成卡片', match: (it, text) => /[=＝｜]/.test(text) && text.split('\n').length <= 30 } }),
  tool('cards_from_note', '從筆記出卡', 'wand-sparkles', 'create', '把一則筆記或一段文字整理成卡片。給 noteId 或 text 其中一個。', obj({ noteId: str('筆記的 id'), text: str('一段文字'), deck: str('牌組名稱'), count: { type: 'integer', description: '最多幾張，預設 12' } }), { bulk: (a) => a.count || 12, dry: (a) => !!a.noteId && !noteOf(a), brief: (a) => `把${noteOf(a) ? `「${noteOf(a).title || '沒有標題的筆記'}」` : '這段文字'}整理成閃卡，最多 ${a.count || 12} 張` }),
  tool('review_due', '今天要複習什麼', 'cards-three', 'read', '看今天有幾張要複習、各牌組幾張、記得住的比例；open 為 true 就直接開始。', obj({ deck: str('只看這一副'), open: { type: 'boolean', description: '直接打開複習畫面' } })),
  tool('quiz_me', '考考我', 'graduation-cap', 'read', '用某一副牌組出一份測驗並打開。', obj({ deck: str('牌組名稱，不給就用全部'), count: { type: 'integer', description: '幾題，預設 10' } })),
  tool('import_deck', '匯入牌組', 'file-down', 'create', '把 CSV、TSV 或 Quizlet 貼上的文字變成卡片。', obj({ text: str('表格文字，一行一張'), deck: str('牌組名稱') }, ['text']), { bulk: (a) => String(a.text || '').split('\n').filter((l) => l.trim()).length, brief: (a) => `匯入到「${a.deck || '匯入的卡片'}」` })
];
