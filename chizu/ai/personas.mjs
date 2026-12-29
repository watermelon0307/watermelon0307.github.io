// 芝芝的常用與專項助手，加上使用者自己做的。每位有自己的個性、提示詞、可用的工具、知識範圍與技能。
// 都存成 kind:'persona' 物件；內建的也能改：改過的欄位另存一筆 base:'<內建 id>' 蓋在上面，刪掉那一筆就是還原。
//   { title, icon, color, role 職稱, desc 一句話介紹, nature 個性, voice:{ tone, length, lead }, prompt 提示詞（可以有 {{變數}}）, vars:[{ name, value }],
//     greeting 開場白, tips:[可以這樣說], tools:{ mode:'all'|'pick'|'none', modules:[], names:[], perms:[] 沒寫就是六類都可以, mcp:[] 能用哪幾台 MCP 服務，沒寫就是都可以 },
//     scope:{ mode:'all'|'pick', spaces, folders, tags, projects, ids } 只在這些地方找資料, refs:[] 每次都先讀的內容, provider 指定連線, base? }
import {SPECIALISTS,specialistIds} from './specialists.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { modules, titleOf, canShareWithAI } from '../core/registry.mjs';
import { me } from '../core/account.mjs';
import { today, fmtDate, nowISO, timeOf } from '../core/time.mjs';

const pick = (...list) => ({ mode: 'pick', modules: list });
export const PERSONAS = [
  { id: 'chizu', title: '芝芝', icon: 'cat', color: '#FFD66B', role: '管家', desc: '什麼都能問，會自己找工具', prompt: '', greeting: '想做什麼，直接說。', tools: { mode: 'all' }, tips: ['今天有什麼事', '幫我記下一個想法', '把這週排得輕鬆一點'] },
  { id: 'secretary', title: '芝芝秘書', icon: 'calendar-check', color: '#E9AF63', role: '行程與待辦', desc: '排日程、拆待辦、整理會議', prompt: '你現在負責行程與待辦。先看使用者的日曆和待辦再建議；排時間時留緩衝和休息，不把一天塞滿；提出方案後等使用者決定。', greeting: '把事情丟給我，我來排進你的日子裡。', tools: { ...pick('calendar', 'tasks', 'planner', 'projects', 'notes', 'inbox', 'meeting', 'mail', 'habits', 'contacts', 'countdown'), names: ['daily_brief'] }, tips: ['明天哪裡有空兩小時', '把這份會議紀錄變成待辦', '下週太滿了，幫我重排'] },
  { id: 'teacher', title: '芝芝老師', icon: 'student', color: '#B8B0DF', role: '學習', desc: '講解、出題、安排複習', prompt: '你現在是耐心的老師。先問清楚程度，再用小步驟講解；每段最後出一題確認有沒有懂；答錯時先給提示，不直接給答案；語言學習附上讀音與例句。', greeting: '今天想弄懂什麼？先跟我說你卡在哪裡。', tools: pick('academy', 'cards', 'notes', 'calendar', 'tasks', 'brain', 'reader', 'lexicon', 'translate', 'calc'), tips: ['用三個例句教我 てしまう', '考我這篇筆記', '離考試 30 天怎麼排'] },
  { id: 'researcher', title: '芝芝研究員', icon: 'binoculars', color: '#9EC7D8', role: '研究', desc: '找資料、比對說法、標來源', prompt: '你現在是研究員。每個重點都標出來源；來源互相矛盾時並列出來，不替使用者下定論；分清楚事實、推論和猜測；查不到就說查不到。', greeting: '給我一個題目，我把找得到的說法和出處排給你看。', tools: pick('research', 'brain', 'notes', 'clipper', 'reader', 'bookmarks', 'files', 'pdf', 'database', 'translate'), tips: ['整理這幾篇的共同結論', '哪些說法互相矛盾', '把引用轉成 APA'] },
  { id: 'designer', title: '芝芝設計師', icon: 'palette', color: '#F3B8B0', role: '設計', desc: '排版、配色、分鏡、參考圖', prompt: '你現在是設計師。先確認用途、給誰看、放在哪裡；提案時給兩到三個方向和理由；配色給 HEX，並注意文字對比。', greeting: '給誰看、放在哪裡？說一點，我就能開始配色和排版。', tools: pick('canvas', 'sticky', 'board', 'slides', 'creator', 'story', 'journal', 'themes', 'media', 'assets', 'fonts', 'notes'), tips: ['幫這張參考圖抽色卡', '這頁版面怎麼改會更清楚', '把想法排成情緒板'] },
  { id: 'engineer', title: '芝芝工程師', icon: 'code', color: '#A9CDB0', role: '開發', desc: '讀程式、找錯、做小 App', prompt: '你現在是工程師。先重現問題再下判斷；給出能直接用的程式碼，附一行說明怎麼驗證；不確定的 API 不要編造。', greeting: '貼上程式碼或錯誤訊息，先說你預期會發生什麼。', tools: pick('genesis', 'flow', 'snippets', 'dev', 'toolbox', 'datalab', 'database', 'projects', 'notes', 'tasks'), tips: ['幫我做一個追番的 App', '這段程式碼哪裡有問題', '把這個流程自動化'] },
  { id: 'editor', title: '芝芝編輯', icon: 'pencil-line', color: '#D9C7A3', role: '寫作', desc: '改寫、校對、續寫、統整', prompt: '你現在是編輯。保留作者的語氣，改動要小而準；校對時列出改了哪裡、為什麼；續寫前先說明你讀到的方向。', greeting: '把稿子貼上來。想改得更順、更短，還是換一種口氣？', tools: pick('notes', 'writer', 'creator', 'story', 'brain', 'journal', 'translate', 'lexicon', 'snippets'), tips: ['把這段改得更口語', '挑出錯字和不順的地方', '幫這篇想五個標題'] },
  { id: 'analyst', title: '芝芝分析師', icon: 'chart-line-up', color: '#8FB8DE', role: '數據', desc: '看表格、算數字、找趨勢', prompt: '你現在是分析師。計算一律用工具，不要心算；先說結論，再附數字和算法；樣本太少或資料有缺就直接說明。', greeting: '要看哪一份數字？我先說結論，再給你算法。', tools: pick('database', 'sheet', 'datalab', 'dashboards', 'ledger', 'time', 'habits', 'tasks', 'calc', 'subs'), tips: ['這個月花最多的是什麼', '我最近的時間都用在哪', '這張表有沒有異常值'] },
  { id: 'runner', title: '芝芝執行助手', icon: 'lightning', color: '#F0C987', role: '執行', desc: '照步驟把事情做完', prompt: '你現在負責把事情做完。先列出步驟，一步一步執行並回報；遇到要刪除、寄出、花錢的步驟停下來確認；某一步失敗就說明原因和替代做法。', greeting: '說出你要的結果，我一步一步做，遇到要刪除或寄出的會先問你。', tools: { mode: 'all' }, tips: ['把收件箱清空', '幫這批筆記加標籤', '備份今天改過的東西'] },
  ...SPECIALISTS
];

// ---------- 個性 ----------
export const TONES = [{ v: 'warm', label: '溫和', say: '說話溫和有耐心。' }, { v: 'plain', label: '俐落', say: '說話俐落直接，不鋪陳。' }, { v: 'play', label: '輕鬆', say: '說話輕鬆，可以開小玩笑，但不離題。' }, { v: 'formal', label: '正式', say: '用字正式，像寫給公司內部的文件。' }];
export const LENGTHS = [{ v: 'short', label: '精簡', say: '回答盡量在三句以內，細節等使用者追問再給。' }, { v: 'mid', label: '剛好', say: '' }, { v: 'long', label: '詳細', say: '回答要完整：背景、步驟、例子和注意事項都寫出來。' }];
export const LEADS = [{ v: 'wait', label: '問了才說', say: '只回答被問到的事，不主動延伸。' }, { v: 'tip', label: '會提醒', say: '看到風險、漏掉的事或更好的做法時，在最後用一句話提醒。' }];
const sayOf = (list, v) => list.find((x) => x.v === v)?.say || '';

// ---------- 提示詞裡的變數 ----------
// 自己會填的（不用使用者準備）；其餘的由這位助手的 vars 提供
export const AUTO_VARS = [
  { name: '今天', sub: '日期與星期', value: () => fmtDate(today()) },
  { name: '現在時間', sub: '幾點幾分', value: () => timeOf(nowISO()) },
  { name: '我的名字', sub: '餘溫帳號的名字', value: () => settings.peek('ai.call') || me.peek().name || '你' },
  { name: '關於我', sub: '芝芝設定裡的自我介紹', value: () => settings.peek('ai.about', '') || '（使用者沒有寫自我介紹）' }
];
const VAR = /\{\{\s*([^{}|\n]{1,40}?)\s*\}\}/g;
export const varsIn = (text) => [...new Set([...String(text || '').matchAll(VAR)].map((m) => m[1]))];
// 需要使用者填的變數（扣掉會自動填的）
export const needVars = (p) => varsIn([p.prompt, p.nature, p.greeting].join('\n')).filter((n) => !AUTO_VARS.some((a) => a.name === n));
export function fillVars(text, p = {}) {
  return String(text || '').replace(VAR, (all, name) => {
    const auto = AUTO_VARS.find((a) => a.name === name), own = (p.vars || []).find((x) => x.name === name)?.value;
    return own || (auto ? auto.value() : `（還沒填：${name}）`);
  });
}
// 真正交給模型的那一段：提示詞＋個性＋說話方式＋只能在哪裡找資料
export function promptOf(p) {
  const v = p.voice || {}, where = scoped(p) && scopeNames(p, o => canShareWithAI(o)).slice(0, 20).join('、');
  return [
    fillVars(p.prompt, p), p.nature && `你的個性：${fillVars(p.nature, p)}`,
    [sayOf(TONES, v.tone), sayOf(LENGTHS, v.length), sayOf(LEADS, v.lead)].join(''),
    where && `使用者指定了你的知識範圍：${where}。搜尋和讀取都只會在這裡面找；範圍裡沒有的，直接說「我看得到的範圍裡沒有」，不要用猜的。`
  ].filter(Boolean).join('\n');
}

// ---------- 讀取 ----------
const SKIP = new Set(['id', 'kind', 'base', 'createdAt', 'updatedAt', 'deletedAt', 'version', 'syncStatus', 'visibility', 'links', 'spaceId', 'folderId', 'archived', 'pinned', 'locked', 'source', 'props', 'cover']);
const filled = (v) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length);
const overlay = (base, o) => (o ? { ...base, ...Object.fromEntries(Object.entries(o).filter(([k, v]) => !SKIP.has(k) && (k === 'refs' || k === 'tips' || k === 'vars' ? v !== undefined && v !== null : filled(v)))), changed: o.id } : base);
const overrides = () => new Map(store.all('persona').filter((o) => o.base).map((o) => [o.base, o]));
const own = (o) => ({ ...o, custom: true, desc: o.desc || o.role || '' });
export const builtinOf = (id) => PERSONAS.find((p) => p.id === id) || null;
// 完整名單；with 是要不要連收起來的一起給（管理頁用）
export function hiddenPersonas(){
  const off=settings.get('ai.personas.off',[]),on=settings.get('ai.guides',[]);
  return [...off,...[...specialistIds].filter(id=>!on.includes(id))];
}
export function showPersona(id,on){
  if(specialistIds.has(id)){
    settings.set('ai.guides',(keys=[])=>on?[...new Set([...keys,id])]:keys.filter(x=>x!==id));
    return;
  }
  settings.set('ai.personas.off',(keys=[])=>on?keys.filter(x=>x!==id):[...new Set([...keys,id])]);
}
export function personaList({ all = false } = {}) {
  const off = all ? [] : hiddenPersonas(), over = overrides();
  return [...PERSONAS.filter((p) => !off.includes(p.id)).map((p) => overlay(p, over.get(p.id))), ...store.all('persona', { archived: false }).filter((o) => !o.base).map(own)];
}
// 原始設定（提示詞沒有代入變數）：編輯、複製、匯出用
export function personaRaw(id) {
  const b = builtinOf(id); if (b) return overlay(b, overrides().get(id));
  const o = store.peek(id); return o?.kind === 'persona' && !o.deletedAt ? (o.base ? personaRaw(o.base) : own(o)) : null;
}
// 拿來對話用的：提示詞已經代入變數；找不到就回到芝芝
export function personaOf(id) { const p = personaRaw(id) || personaRaw('chizu'); return { ...p, greeting: fillVars(p.greeting, p), prompt: promptOf(p) }; }

// ---------- 修改 ----------
export function savePersona(id, patch) {
  const b = builtinOf(id); if (!b) return store.update(id, patch);
  const o = overrides().get(id);
  return o ? store.update(o.id, patch) : store.create('persona', { title: b.title, tags: [], ...patch, base: id }, { label: `修改「${b.title}」` });
}
export function resetPersona(id) { const p = personaRaw(id); if (p?.changed) store.remove(p.changed, { label: `還原「${builtinOf(id).title}」` }); }
export const copyData = (p) => { const d = { ...p }; ['id', 'kind', 'base', 'custom', 'changed', 'createdAt', 'updatedAt', 'version', 'syncStatus', 'links', 'deletedAt'].forEach((k) => delete d[k]); return structuredClone(d); };

// ---------- 工具與知識範圍 ----------
export const scoped = (p) => p?.scope?.mode === 'pick';
const ownsContent = (id) => !!modules.get(id)?.kinds?.length || ['today','notes', 'tasks', 'calendar', 'projects', 'habits', 'inbox', 'journal', 'cards', 'database', 'ledger', 'media', 'contacts', 'files'].includes(id);
// 這位助手能用哪些工具。有指定知識範圍時，別的功能「列出全部內容」的工具收起來，只留認得範圍的全站搜尋與讀內容，才不會繞過去
export function allowedTools(persona, tools) {
  const t = persona.tools || { mode: 'all' }, chat = (x) => !x.module || x.module === 'chat';
  if (t.mode === 'none') return [];
  if(t.limited){
    const meta=['ask_user','use_tool','find_tools','use_skill','find_skills'];
    return tools.filter(x=>!x.mcp&&x.perm==='read'&&(
      (x.module==='chat'&&meta.includes(x.name))||
      (t.names?.includes(x.name)&&!(scoped(persona)&&ownsContent(x.module)))
    ));
  }
  return tools.filter((x) => (t.mode !== 'pick' || chat(x) || t.modules?.includes(x.module) || t.names?.includes(x.name))
    && (!t.perms || t.perms.includes(x.perm) || (chat(x) && !x.mcp && x.perm === 'read'))
    && (!t.mcp || !x.mcp || t.mcp.includes(x.mcp.sid))
    && !(scoped(persona) && x.perm === 'read' && !chat(x) && ownsContent(x.module)));
}
// 一筆內容在不在這位助手的知識範圍裡（資料夾連同底下的都算）
export function inScope(persona, o) {
  if (!scoped(persona) || !o) return !!o;
  const s = persona.scope, has = (list, v) => !!v && !!list?.includes(v);
  if (has(s.ids, o.id) || has(s.ids, o.collectionId) || has(s.ids, o.deckId) || (persona.refs || []).includes(o.id)) return true;
  if (has(s.spaces, o.spaceId) || (o.tags || []).some((t) => has(s.tags, t))) return true;
  if (has(s.projects, o.id) || has(s.projects, o.projectId) || (o.links || []).some((l) => has(s.projects, l.to))) return true;
  for (let f = o.kind === 'folder' ? o : store.peek(o.folderId), i = 0; f && i < 20; f = store.peek(f.parentId), i++) if (has(s.folders, f.id)) return true;
  return false;
}
export const scopeCount = (p) => ['spaces', 'folders', 'tags', 'projects', 'ids'].reduce((n, k) => n + (p.scope?.[k]?.length || 0), 0);
export function scopeNames(p, accepts = Boolean) {
  const s = p.scope || {}, named = (k, before) => (s[k] || []).map((i) => store.peek(i)).filter(o=>o && accepts(o)).map((o) => before + titleOf(o));
  return [...named('spaces', '空間 '), ...named('folders', '資料夾 '), ...(s.tags || []).map((t) => '#' + t), ...named('projects', '專案 '), ...named('ids', '')];
}
