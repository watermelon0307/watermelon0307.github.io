// 芝芝自己用的工具：找工具、問使用者、全站搜尋、讀內容、開畫面、記住事情、請其他助手幫忙、復原。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { tools, toolList, runTool, kinds, kindInfo, titleOf, routeOf, canLeave, canShareWithAI, areaOfObject, allowRead, PERMS, modules } from '../../core/registry.mjs';
import { search } from '../../core/search.mjs';
import { go } from '../../core/router.mjs';
import * as memory from '../../ai/memory.mjs';
import {me} from '../../core/account.mjs';
import {areaOf,readState,writeState} from '../../core/privacy.mjs';
import { objectText } from '../../ai/context.mjs';
import { rankTools, Session } from '../../ai/agent.mjs';
import { readSkill, skillList, skillsFor,filterSkills,groupOf } from '../../ai/skills.mjs';
import { rerank } from '../../ai/embed.mjs';
import { allowedTools, personaList, personaOf, personaRaw, inScope, scoped } from '../../ai/personas.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), obj = (properties, required = []) => ({ type: 'object', properties, required });
// 有指定知識範圍的助手，只找得到範圍裡的內容
const skillsActor=(ctx={})=>ctx.source==='ai'||ctx.personaId?personaOf(ctx.personaId||ctx.session?.persona?.peek()||'chizu'):null;
const talker = (ctx) => { const p = (ctx.session || ctx.personaId) && personaRaw(ctx.personaId || ctx.session.persona.peek()); return p && scoped(p) ? p : null; };
const brief = (o) => ({ id: o.id, 種類: kindInfo(o.kind).name, 標題: titleOf(o), 時間: kindInfo(o.kind).when?.(o) || undefined, 標籤: o.tags?.length ? o.tags : undefined, 更新: o.updatedAt?.slice(0, 16) });

async function readable(id,ctx) {
  const check = () => {
    const o = store.peek(id);
    if (ctx.signal?.aborted) throw Error('已停止');
    if (!o || o.deletedAt) throw Error('找不到這一筆');
    if (ctx.source !== 'user' && !canLeave(o)) throw Error('這一筆上了鎖，或屬於關閉的類別，沒有開放給 AI');
    const who = talker(ctx);
    if (who && !inScope(who,o)) throw Error('這一筆不在助手的知識範圍裡');
    return o;
  };
  const o = check(), area = areaOfObject(o);
  if (ctx.source === 'user') return o;
  if (!(await allowRead([area],ctx))) throw Error('使用者沒有同意讀取「'+area.name+'」');
  // 可能在確認期間上鎖、換專案或改了內容，不回傳舊快照。
  const current = check();
  if (current !== o) throw Error('內容已更新，請重新確認');
  return current;
}

async function searchObjects({query,kinds:only,limit},ctx) {
  const who = talker(ctx), manual = ctx.source === 'user';
  const hits = await search(query,{ kinds:only?.filter(k=>kinds.has(k)),limit:40,forAI:!manual,filter:who && (o=>inScope(who,o)) });
  const valid = hit => {
    const o = store.peek(hit.id);
    return o === hit.object && (manual || canLeave(o)) && (!who || inScope(who,o));
  };
  let many = hits.filter(valid), held = 0;
  if (ctx.source === 'ai' && !ctx.local) {
    const areas = [...new Set(many.map(h=>areaOfObject(h.object)))];
    if (!(await allowRead(areas,ctx))) {
      const available = many.filter(h=>canShareWithAI(h.object,ctx.grants));
      held = many.length - available.length;
      many = available;
    }
  }
  if (ctx.signal?.aborted) throw Error('已停止');
  many = many.filter(valid);
  const ranked = manual ? many : await rerank(query,many,{ valid,ctx });
  if (ctx.signal?.aborted) throw Error('已停止');
  const r = ranked.filter(valid).slice(0,limit);
  return {
    message:(r.length ? '找到 '+r.length+' 筆' : '沒有找到')+(held>0 ? '，另外 '+held+' 筆使用者沒有同意給你看' : ''),
    ids:r.map(h=>h.id), sources:r.slice(0,6).map(h=>({ id:h.id,title:titleOf(h.object) })),
    data:r.map(h=>({ ...brief(h.object),片段:h.hits.map(k=>k.snippet).filter(Boolean).slice(0,3) }))
  };
}

export const chatTools = [
  { name:'local_math', title:'本機計算', perm:'read', keywords:'計算 算式 單位換算', redactLog:true,
    desc:'計算單行數字算式或常見單位換算，不讀取帳本。',params:obj({ expression:S('算式') },['expression']),
    async run({expression}) { return (await import('../../ai/calculation.mjs')).solveLocal(expression); } },
  { name:'device_time', title:'裝置時間', perm:'read', keywords:'現在幾點 星期幾 日期 時間',
    desc:'使用這台裝置的日期或時間，不讀取行事曆。',
    params:obj({ part:{type:'string',enum:['date','time'],default:'time',title:'日期或時間'},
      locale:{type:'string',enum:['zh-TW','en','ja','ko'],default:'zh-TW',title:'語言'} }),
    run({part,locale}) {
      const options = part === 'date' ? {dateStyle:'full'} : {hour:'2-digit',minute:'2-digit',hourCycle:'h23'};
      const text = new Intl.DateTimeFormat(locale,options).format(Date.now());
      return { message:part === 'time' && locale === 'zh-TW' ? '現在是 ' + text + '。' : text };
    } },
  { name: 'find_tools', title: '找工具', quiet: true, perm: 'read', desc: '現有工具做不到時，用一句話描述想做的事，找出其他可以用的工具與它們的參數。找到後用 use_tool 執行。', params: obj({ need: S('想做的事') }, ['need']),
    run: ({ need }, ctx) => { const p=skillsActor(ctx); const list = rankTools(need, (p?allowedTools(p,toolList()):toolList()).filter((t) => t.name !== 'find_tools' && t.name !== 'use_tool')).slice(0, 8); return { message: list.length ? `找到 ${list.length} 個工具` : '沒有找到合適的工具', data: list.map((t) => ({ name: t.name, 用途: `${t.title}：${t.desc}`, 權限: PERMS[t.perm], params: t.params })) }; } },
  { name: 'use_tool', title: '使用工具', quiet: true, perm: 'read', desc: '執行用 find_tools 找到的工具。name 是工具名稱，args 是那個工具的參數。', params: obj({ name: S('工具名稱'), args: { type: 'object', title: '參數' } }, ['name']), run: ({ name, args }, ctx) => {
      const t=tools.get(name),p=skillsActor(ctx);
      if(!t||name==='use_tool'||p&&!allowedTools(p,[t]).length)throw Error('沒有使用這項工具的權限。');
      return runTool(name,args||{},ctx);
    } },
  { name: 'ask_user', title: '問你一個問題', quiet: true, perm: 'read', desc: '缺少必要資訊、或有幾個方向要使用者決定時，問一個問題並給 2–4 個選項。能自己判斷的小事不要問。', params: obj({ question: S('問題'), options: { type: 'array', items: { type: 'string' }, title: '選項' } }, ['question']),
    async run({ question, options = [] }, ctx) { if (!ctx.ask) throw new Error('現在沒辦法問使用者'); const v = await ctx.ask(question, options.slice(0, 6)); return { message: v == null ? '使用者沒有回答，先停下來' : `使用者選了：${v}`, data: { answer: v } }; } },
  { name: 'search_all', title: '搜尋全部內容', core: true, perm: 'read', keywords: '找 查 在哪 哪裡 之前 寫過', desc: '在筆記、待辦、日程、收藏、附件文字等所有內容裡搜尋，回傳最相關的幾筆與片段。回答和使用者自己的資料有關的問題前先用它。',
    params: obj({ query: S('關鍵字或問題'), kinds: { type: 'array', items: { type: 'string' }, title: '只找哪些種類（例如 note、task、event、record）' }, limit: { type: 'integer', minimum: 1, maximum: 20, default: 8, title: '幾筆' } }, ['query']),
    run:searchObjects },
  { name: 'get_object', title: '讀內容', core: true, perm: 'read', desc: '用編號讀一筆內容的全文（筆記、待辦、日程、收藏…）。', params: obj({ id: S('編號') }, ['id']),
    async run({id},ctx) {
      const o = await readable(id,ctx);
      return { message:titleOf(o),ids:[id],sources:[{ id,title:titleOf(o) }],data:objectText(o,12000) };
    } },
  { name: 'open_page', title: '打開畫面', core: true, perm: 'read', keywords: '打開 開啟 切到 帶我去 顯示', desc: '打開某個功能的畫面，或打開某一筆內容。page 填功能代號，id 填內容編號，二選一。', params: obj({ page: S('功能代號'), id: S('內容編號') }),
    async run({ page, id },ctx) { const o = id && await readable(id,ctx), h = o ? routeOf(o) : page && modules.has(page.split('/')[0]) && !modules.get(page.split('/')[0]).hidden ? '#/' + page : null; if (!h) throw new Error(`沒有這個畫面。可用的有：${[...modules.values()].filter((m) => !m.hidden).map((m) => `${m.id}（${m.name}）`).join('、')}`); go(h); return { message: `已打開${o ? `「${titleOf(o)}」` : modules.get(page.split('/')[0]).name}`, open: h }; },
    match(text) { const m = /^(?:請|幫我)?(?:打開|開啟|開|切到|切換到|去|到|帶我去|顯示)\s*(.+?)(?:頁面|畫面|功能)?[。.！!]?$/.exec(text.trim()); if (!m) return null; const w = m[1].trim(), hit = [...modules.values()].find((x) => !x.hidden && (x.name === w || x.id === w.toLowerCase() || x.alias?.includes(w))); return hit ? { args: { page: hit.id }, score: 0.97 } : null; } },
  { name:'find_skills',title:'尋找啟用的技能',perm:'read',desc:'在目前助手可用的技能中搜尋名稱、領域或用途。',params:obj({query:S('關鍵字')}),
    run({query},ctx){const actor=skillsActor(ctx);
      const hits=filterSkills(actor?skillsFor(actor):skillList(),String(query||''));
      return {message:'找到 '+hits.length+' 個技能',data:hits.slice(0,24).map(s=>({name:s.id,title:s.title,topic:groupOf(s),desc:s.desc}))};} },
  { name: 'use_skill', title: '讀技能', perm: 'read', desc: '讀取一個技能的完整做法，然後照著做。', params: obj({ name: S('技能名稱'), file: S('附檔名稱（要讀附檔才填）') }, ['name']), run({ name, file }, ctx) { const r = readSkill(name, file,skillsActor(ctx)); return { message: `已讀「${r.skill.title}」${file ? '的附檔' : ''}`, data: r.text }; },
    match(text) { const m = /^(?:請|幫我)?(?:用|使用|套用|打開)\s*[「『]?(.+?)[」』]?\s*(?:這個)?技能/.exec(text.trim()), s = m && skillList().find((x) => x.title === m[1].trim()); return s ? { args: { name: s.title }, score: 0.9 } : null; } },
  { name: 'remember', redactLog:true, title: '記住一件事', perm: 'create', keywords: '記得 記住 以後都', desc: '使用者明確請你記住關於他的偏好或事實時使用。只記他說的，不記推測，也不記密碼、健康、證件資料。', params: obj({ text: S('要記住的內容') }, ['text']),
    match(text) {
      const m = /^(?:請|幫我)?記住[：: ]*(.+)$/.exec(text.trim());
      return m && { args:{ text:m[1] }, score:0.98 };
    },
    preview: ({ text }) => text,
    async run({ text }, ctx = {}) {
      if (ctx.session?.temporary) throw new Error('臨時對話不執行工具。');
      const input = { text, source:ctx.session?.id || null };
      const permit=m=>memory.contextual(m)&&memory.searchable(m);
      const owner=me.peek().id,area=areaOf('mind'),state=()=>[readState(area),writeState(area)].join('.'),before=state();
      if(writeState(area)==='off')throw new Error('未變更記憶。');
      const older = memory.conflicts(input).filter(permit);
      if (older.length && !(await ctx.confirm?.({tool:tools.get('remember'),args:{text},
        preview:{text:'要停用舊記憶並儲存新的內容嗎？',changes:older.map(m=>({from:m.text,to:text}))}}))) throw new Error('未變更記憶。');
      if(ctx.signal?.aborted||ctx.session?.temporary||owner!==me.peek().id||state()!==before)throw new Error('未變更記憶。');
      const {undo}=memory.saveChecked(input,older,permit);
      return { message:'記住了，可以在芝芝設定裡查看或刪除',open:'#/settings/jar',
        undo:()=>{ if(owner!==me.peek().id)throw new Error(memory.changed);undo(); } };
    } },
  { name:'search_memory',redactLog:true,title:'搜尋記憶',area:'mind',perm:'read',desc:'在起司罐查找可用的個人記憶。',params:obj({query:S('關鍵字')}),
    run({query=''},ctx={}) {
      if(ctx.session?.temporary||readState(areaOf('mind'))==='off')throw new Error('無法讀取記憶。');
      const items=memory.relevant(query,memory.memories().filter(memory.searchable)).slice(0,20);
      ctx.readMemories?.(items);
      const data=items.map(({id,text,type,tags})=>({id,text,type,tags}));
      return { message:data.map(x=>x.text).join('／') || '沒有符合的記憶',data,open:'#/settings/jar' };
    } },
  { name: 'undo_last', title: '復原上一步', perm: 'update', keywords: '復原 還原 取消剛剛 不要了 undo', desc: '復原最近一次的資料變更。', params: obj({}), preview: () => `會復原：${store.history()[0]?.label || '（沒有可以復原的步驟）'}`, run() { const l = store.undo(); if (!l) throw new Error('沒有可以復原的步驟'); return { message: `已復原「${l}」` }; },
    match: (t) => (/^(復原|還原|undo|取消剛剛(那|的)(步|操作|動作)?|剛剛那步不要)[。.]?$/i.test(t.trim()) ? { args: {}, score: 0.95 } : null) },
  { name:'list_assistants',title:'查看可用助手',perm:'read',desc:'依名稱或用途搜尋已顯示的助手，只列出代號、名稱和職責。',params:obj({query:S('用途')}),
    run({query}){
      const term=String(query||'').toLowerCase();
      const data=personaList().filter(x=>[x.id,x.title,x.role,x.desc].join(' ').toLowerCase().includes(term)).map(({id,title,role})=>({id,title,role}));
      return {message:'找到 '+data.length+' 位助手',data,open:'#/agents/helpers'};
    } },
  { name: 'ask_agent', title: '請其他助手幫忙', perm: 'read', desc: '把獨立子任務交給開啟中的助手。先用 list_assistants 查詢助手代號。task 要寫清楚目標與需要的背景。', params: obj({ persona: S('助手代號'), task: S('任務') }, ['persona', 'task']),
    async run({ persona, task }, ctx) {
      const p = personaList().find((x) => x.id === persona || x.title === persona); if (!p) throw new Error('沒有這位助手'); if (ctx.session?.sub) throw new Error('助手不能再叫其他助手');
      const s = new Session({ persona: p.id, save: false, sub: true, spaceId: ctx.spaceId, parent: ctx.session?.current, consent: ctx.consent }); const off = () => s.stop(); ctx.signal?.addEventListener('abort', off, { once: true });
      // 子任務遇到需要確認的操作，一樣由使用者決定
      const stopWatch = s.messages.subscribe((l) => { const m = l.at(-1); for (const x of m?.parts || []) { if (x.t === 'step' && x.status === 'ask' && !x.asked) { x.asked = true; ctx.confirm?.({ tool: tools.get(x.name), args: x.args, preview: x.preview }).then((v) => s.reply(x.id, v)); } if (x.t === 'ask' && !x.done && !x.asked) { x.asked = true; ctx.ask?.(`${p.title}想問：${x.question}`, x.options).then((v) => s.reply(x.id, v)); } } });
      try { const m = await s.send(task); if (m?.state === 'error') throw new Error(m.error?.message || '沒有完成'); return { message: `${p.title}完成了`, sources: m.sources, data: m.parts.filter((x) => x.t === 'text').map((x) => x.text).join('\n\n') || '（沒有文字結果）' }; } finally { stopWatch(); ctx.signal?.removeEventListener('abort', off); }
    } }
];
export { personaOf };
