// 專屬助手的設定。名字、提示詞、能做什麼寫在規格裡，會跟著應用一起走；用哪個模型、怎麼唸、接了哪些知識是自己的事，寫在 app.helper（模型的部分看 genesis/brain.mjs）。
//   app.helper：{ mode, provider, model, modelSpec, heat, tone, length, refs:[], skills:[], mcp:[], about（帶不帶自我介紹與記憶）, voice, rate, say（回答完自己唸）, persona }
// 真正對話時會變成一位收起來的助手（persona），這樣全站搜尋、讀內容這些工具都照它的範圍擋，不用另外寫一套。
import { store } from '../../../core/store.mjs';
import { wrapData } from '../../../ai/context.mjs';
import { specOf, appTables } from '../../../genesis/install.mjs';

export const CAN = [['read', '看資料', '回答問題、找東西'], ['create', '新增', '幫你記一筆'], ['update', '修改', '改已經有的'], ['delete', '刪除', '每一次都會先問你'], ['external', '用外部工具', '只用你挑的，每一次都先問']];
const START = { read: true, create: true, update: false, delete: false, external: false }, OWN = { provider: null, model: null, modelSpec: null, heat: null, tone: 'warm', length: 'mid', refs: [], skills: [], mcp: [], about: false, voice: '', rate: 1, say: false };
export const MAX_REFS = 20;
export const newHelper = (name) => ({ name: name || '小幫手', greeting: '想找什麼，或要我幫你記一筆？', prompt: '', can: START });
export function helperOf(app) { const a = app && specOf(app)?.assistant; return a ? { ...newHelper(a.name), ...a, name: a.name || '小幫手', can: { ...START, ...a.can }, ...OWN, ...app.helper } : null; }
/** inSpec：寫進規格的部分（null＝不要助手）；own：這台裝置自己的部分 */
export function saveHelper(id, inSpec, own) {
  const app = store.peek(id), old = app.spec.assistant, patch = {}; if (inSpec !== undefined) patch.spec = { ...app.spec, assistant: inSpec === null ? null : { ...(old || newHelper()), ...inSpec, can: { ...START, ...old?.can, ...inSpec.can } } }; if (own) patch.helper = { ...app.helper, ...own };
  store.update(id, patch, { label: `調整「${app.title}」的助手` });
}
const tableLine = (t) => `- ${t.name}（${t.count} 筆）：${(t.fields || []).slice(0, 24).map((f) => f.name + (f.options?.length ? `（${f.options.slice(0, 8).map((o) => o.name).join('/')}）` : '')).join('、')}`;
/** 這個應用的助手 → persona 編號。每次開口前都照現在的設定更新一次 */
export function personaFor(app) {
  const h = helperOf(app) || { ...newHelper(), ...OWN }, tables = appTables(app).filter((t) => !t.missing), no = CAN.filter(([k]) => !h.can[k]).map(([, name]) => name), cols = tables.map((t) => t.collectionId).filter(Boolean);
  const prompt = [`你是「${app.title}」這個應用專屬的助手，只管這一個應用。別的筆記、日程、資料你都看不到，也不要去找。`, wrapData('這個應用的資料表', tables.map(tableLine).join('\n') || '沒有資料表'),
    `呼叫工具時 app 一律填 ${app.id}。先用 app_query 查，再回答；要改或刪時，先查到編號。${no.length ? `你沒有這些權限：${no.join('、')}。使用者要求時直接說沒有權限，可以到助手設定打開。` : ''}${h.can.delete ? '刪除前先說會刪哪幾筆，等使用者同意。' : ''}`, h.refs.length > 8 && `另外有 ${h.refs.length - 8} 份參考內容沒有附在這裡，要用到時用 search_all 找。`, h.prompt].filter(Boolean).join('\n');
  const data = {
    title: h.name, role: `「${app.title}」的助手`, icon: 'sparkles', appId: app.id, archived: true, greeting: h.greeting, prompt, provider: null, about: !!h.about, refs: h.refs, skills: h.skills.length ? h.skills : ['none'], voice: { tone: h.tone, length: h.length, lead: 'wait' },
    tools: { mode: 'pick', modules: [], names: [h.can.create && 'app_add_record', h.can.update && 'app_update_record', h.can.delete && 'app_delete_record'].filter(Boolean), perms: CAN.map(([k]) => k).filter((k) => h.can[k]), mcp: h.can.external ? h.mcp : [], ask: ['external', 'delete'] },
    scope: { mode: 'pick', ids: [app.id, ...cols, ...h.refs] }
  };
  const old = app.helper?.persona && store.peek(app.helper.persona); if (old && !old.deletedAt) { const diff = Object.fromEntries(Object.entries(data).filter(([k, v]) => JSON.stringify(old[k] ?? null) !== JSON.stringify(v ?? null))); if (Object.keys(diff).length) store.update(old.id, diff, { undo: false }); return old.id; }
  const made = store.create('persona', data, { undo: false }); store.update(app.id, { helper: { ...app.helper, persona: made.id } }, { undo: false, keepTime: true }); return made.id;
}
