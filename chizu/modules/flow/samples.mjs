// 規格第 01 節的五條範例流程。放進來都是停用的，要用再自己打開；步驟的欄位見 flow/FLOW.md 第 4 節。
const note = (title, content, tags) => ({ id: 'note', type: 'note.create', name: '建立筆記', params: { title, content, tags } });
const daily = (cron) => ({ type: 'schedule', cron });
const SAMPLES = [
  { title: '每日晨間簡報', icon: 'sun', tags: ['生活管理'], desc: '把今天的行程和待辦整理成一頁，寫進筆記再提醒你', executionMode: 'approval', trigger: daily('0 7 * * *'), nodes: [
    { id: 'calendar', type: 'calendar.get_events', name: '讀取今日行程', params: { range: 'today' } },
    { id: 'tasks', type: 'tasks.get_pending', name: '讀取待辦', params: { scope: 'today' } },
    { id: 'summary', type: 'ai.generate', name: '芝芝 AI', dependsOn: ['calendar', 'tasks'], params: { prompt: '整理今日行程與待辦事項，快到期的放最前面，三段以內。', input: '今天的行程：\n{{calendar.text}}\n\n待辦：\n{{tasks.text}}', format: 'markdown', maxCost: 300, fallback: 'offline' } },
    { ...note('晨間簡報 {{current_date}}', '{{summary.text}}', ['簡報']), dependsOn: ['summary'] },
    { id: 'notify', type: 'notification.send', name: '發送通知', dependsOn: ['note'], params: { title: '早安，今天的簡報好了', body: '{{calendar.count}} 個行程、{{tasks.count}} 件待辦', channel: 'app', open: '#/notes/{{note.noteId}}' } }
  ] },
  { title: 'WebDAV 自動備份', icon: 'cloud-upload', tags: ['資料同步'], desc: '每天晚上把改過的內容備份出去', executionMode: 'auto', trigger: daily('0 23 * * *'), nodes: [
    { id: 'backup', type: 'backup.run', name: '增量備份', params: { target: '', incremental: true } },
    { id: 'notify', type: 'notification.send', name: '告訴我結果', dependsOn: ['backup'], params: { title: '今天的備份好了', body: '{{backup.text}}', channel: 'app' } }
  ] },
  { title: 'AI 筆記整理', icon: 'notebook-pen', tags: ['知識管理'], desc: '新增筆記之後，挑幾個關鍵字當標籤', executionMode: 'approval', trigger: { type: 'note.created' }, nodes: [
    { id: 'words', type: 'ai.extract', name: '挑關鍵字', params: { input: '{{trigger.note.title}}\n{{trigger.note.text}}', what: 'keywords' } },
    { id: 'tag', type: 'note.tag', name: '加上標籤', dependsOn: ['words'], params: { noteId: '{{trigger.note.id}}', tags: '{{words.items | limit:3}}' } }
  ] },
  { title: '影片智能解析', icon: 'film', tags: ['影音創作'], desc: '匯入影片之後，取出聲音、寫成逐字稿，再整理重點', executionMode: 'approval', trigger: { type: 'file.added', types: ['video'] }, nodes: [
    { id: 'sound', type: 'video.process', name: '取出聲音', params: { file: '{{trigger.file.id}}', op: 'audio' } },
    { id: 'words', type: 'audio.transcribe', name: '寫成逐字稿', dependsOn: ['sound'], params: { file: '{{sound.files | first}}' } },
    { id: 'summary', type: 'ai.summarize', name: '整理重點', dependsOn: ['words'], params: { input: '{{words.text}}', length: 'points' } },
    { ...note('{{trigger.file.name}} 的重點', '{{summary.text}}\n\n## 逐字稿\n\n{{words.text}}', ['影片']), dependsOn: ['summary'] }
  ] },
  { title: '每日單字複習', icon: 'graduation-cap', tags: ['學習計畫'], desc: '到期的卡片超過一張，就提醒你複習', executionMode: 'auto', trigger: daily('0 18 * * *'), nodes: [
    { id: 'cards', type: 'cards.due', name: '看今天有幾張', params: { limit: 50 } },
    { id: 'any', type: 'logic.if', name: '有要複習的嗎', dependsOn: ['cards'], params: { conditions: { op: 'and', rules: [{ left: '{{cards.count}}', op: 'gt', right: 0 }] } } },
    { id: 'notify', type: 'notification.send', name: '提醒我複習', dependsOn: ['any:true'], params: { title: '今天有 {{cards.count}} 張卡片要複習', body: '十分鐘就好，做到哪算到哪。', channel: 'app', open: '#/cards' } }
  ] }
];
// 上面省略沒寫的欄位在這裡補齊，存進去的就是完整的步驟
const full = (s) => ({ ...structuredClone(s), enabled: false, nodes: s.nodes.map((n) => ({ params: {}, dependsOn: [], parent: null, off: false, ...structuredClone(n) })) });
export const addFlowSamples = ({ create }) => { for (const f of SAMPLES) create('flow', full(f)); };
// 給模板工廠：同樣這五條，可以先改時間再放進來。放進來一樣是停用的
const clockOf = (t) => { const m = /(\d{1,2})[:：](\d{2})/.exec(t || ''); return m && +m[1] < 24 && +m[2] < 60 ? [+m[1], +m[2]] : null; };
export const flowTemplates = SAMPLES.map((s, i) => {
  const cron = s.trigger.cron?.split(' '), time = cron && `${cron[1].padStart(2, '0')}:${cron[0].padStart(2, '0')}`;
  return { id: 'flow.sample' + (i + 1), title: s.title, desc: s.desc, icon: s.icon, kind: 'flow', group: '自動化', vars: time ? [{ id: 'time', label: '每天幾點', type: 'text', default: time }] : [],
    make: (v = {}) => { const at = time && clockOf(v.time), f = full(s); if (at) f.trigger.cron = `${at[1]} ${at[0]} * * *`; return f; } };
});
