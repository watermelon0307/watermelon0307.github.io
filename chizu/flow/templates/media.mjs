// 創作與多媒體：31～40，另有官方的「影音魔法」「靈感收集器」
import { SRT, captionPrompt } from '../gen/srt.mjs';
import { template, n, daily, weekly, iff, write, part, parts, save, tell, openNote, V, DAY } from './kit.mjs';

const VOICE = '逐字稿要用能聽錄音的模型，先在 AI 中心選好。影片很長時會花比較久。';
const listen = [n('sound', 'video.process', '取出影片的聲音', { file: '{{trigger.fileId}}', op: 'audio' }), n('transcript', 'audio.transcribe', '轉成文字', { file: '{{sound.files | first}}' }, 'sound')];
const marks = n('marks', 'data.transform', '排成時間戳記', { list: '{{transcript.lines}}', as: 'text', template: '- {{item.time}}　{{item.text}}' }, 'transcript');
const LANGS = [{ v: '繁體中文', label: '繁體中文' }, { v: '英文', label: '英文' }, { v: '日文', label: '日文' }, { v: '韓文', label: '韓文' }];
const kinds = (def) => ({ id: 'kinds', label: '分成哪幾類', type: 'tags', default: def, required: true });

export const MEDIA = [
  template({
    id: 'video-magic', title: '影音魔法', sub: '影片轉知識卡片', desc: '匯入影片，自動轉成文字、抓出重點，再把重要概念做成可以複習的卡片。', about: VOICE, group: 'media', icon: 'clapperboard', official: true, vars: [V.folder()],
    steps: (v) => ({ limits: { timeoutSeconds: 1800 }, trigger: { type: 'file.added', types: ['video'] }, nodes: [
      ...listen, n('summary', 'ai.summarize', '抓出重點', { input: '{{transcript.text}}', length: 'points' }, 'transcript'), n('facts', 'ai.extract', '挑出重要概念', { input: '{{transcript.text}}', what: 'facts' }, 'transcript'),
      n('note', 'note.create', '存成筆記', save('{{trigger.name}} 重點', '## 重點\n{{summary.text}}\n\n## 重要概念\n{{facts.text}}\n\n## 逐字稿\n{{transcript.text}}', v, { tags: ['影片'] }), ['summary', 'facts']), n('cards', 'cards.create', '做成知識卡片', { list: '{{facts.items}}', noteId: '{{note.noteId}}' }, 'note'),
      n('notify', 'notification.send', '通知我', tell('影片整理好了', '{{trigger.name}}：重點筆記和 {{cards.count}} 張卡片', openNote()), 'cards')
    ] })
  }),
  template({
    id: 'inspiration', title: '靈感收集器', sub: '自動整理美術素材', desc: '匯入圖片後，寫下畫面內容、分好類、抓出配色，存成一則素材筆記。', group: 'media', icon: 'lightbulb', official: true, vars: [kinds(['角色', '場景', '介面', '配色', '其他']), V.folder()],
    steps: (v) => ({ trigger: { type: 'file.added', types: ['image'] }, nodes: [
      n('look', 'image.describe', '看懂這張圖', { file: '{{trigger.fileId}}', prompt: '用兩三句話說明畫面內容、構圖、光線和風格，給畫圖的人參考。' }), n('palette', 'image.process', '抓出配色', { file: '{{trigger.fileId}}', op: 'palette', count: 6 }), n('swatches', 'data.transform', '排成色卡', { list: '{{palette.colors}}', as: 'text', template: '- {{item.hex}}　{{item.name}}' }, 'palette'), n('kind', 'ai.classify', '分類', { input: '{{look.text}}', options: v.kinds }, 'look'),
      n('note', 'note.create', '存成素材筆記', save('{{trigger.name}}', '{{look.text}}\n\n## 配色\n{{swatches.text}}', v, { tags: ['素材', '{{kind.label}}'] }), ['kind', 'swatches'])
    ] })
  }),
  template({
    id: 'video-summary', no: 31, title: '影音解析', sub: '生成影片摘要', desc: '匯入影片後寫好摘要，並附上每一段的時間，方便跳回去看。', about: VOICE, group: 'media', icon: 'film', vars: [V.folder()],
    steps: (v) => ({ limits: { timeoutSeconds: 1800 }, trigger: { type: 'file.added', types: ['video'] }, nodes: [
      ...listen, n('summary', 'ai.summarize', '寫摘要', { input: '{{transcript.text}}', length: 'points' }, 'transcript'), marks, n('note', 'note.create', '存成筆記', save('{{trigger.name}} 摘要', '## 重點\n{{summary.text}}\n\n## 時間戳記\n{{marks.text}}', v), ['summary', 'marks']), n('notify', 'notification.send', '通知我', tell('影片摘要好了', '{{trigger.name}}', openNote()), 'note')
    ] })
  }),
  template({
    id: 'transcribe', no: 32, title: '音頻轉錄', sub: '將錄音轉成筆記', desc: '匯入錄音後轉成逐字稿，最前面放重點，找得到也讀得快。', about: VOICE, group: 'media', icon: 'audio-lines', vars: [V.folder()],
    steps: (v) => ({ limits: { timeoutSeconds: 1800 }, trigger: { type: 'file.added', types: ['audio'] }, nodes: [
      n('transcript', 'audio.transcribe', '轉成文字', { file: '{{trigger.fileId}}' }), n('summary', 'ai.summarize', '抓出重點', { input: '{{transcript.text}}', length: 'points' }, 'transcript'), n('note', 'note.create', '存成筆記', save('{{trigger.name}} 逐字稿', '## 重點\n{{summary.text}}\n\n## 逐字稿\n{{transcript.text}}', v, { tags: ['錄音'] }), 'summary'), n('notify', 'notification.send', '通知我', tell('錄音整理好了', '{{trigger.name}}', openNote()), 'note')
    ] })
  }),
  template({
    id: 'subtitles', no: 33, title: '字幕翻譯', sub: '生成雙語字幕草稿', desc: '匯入影片後產生雙語字幕檔（.srt），原文在上、譯文在下。', about: `${VOICE}機器翻譯的字幕要再看過一次才適合公開。`, group: 'media', icon: 'captions', vars: [{ id: 'to', label: '翻成什麼', type: 'select', default: '繁體中文', options: LANGS }],
    steps: (v) => ({ limits: { timeoutSeconds: 1800, maxCostRainbowCoins: 1000 }, trigger: { type: 'file.added', types: ['video'] }, nodes: [
      ...listen, n('captions', 'code.js', '排成字幕格式', { input: { lines: '{{transcript.lines}}' }, code: SRT }, 'transcript'),
      n('both', 'ai.generate', '加上譯文', { prompt: captionPrompt(v.to, true), input: '{{captions.text}}', format: 'text', maxCost: 800 }, 'captions'),
      n('file', 'file.write', '存成字幕檔', { name: '{{trigger.name}}.srt', content: '{{both.text}}' }, 'both'), n('notify', 'notification.send', '通知我', tell('雙語字幕草稿好了', '{{file.name}}，公開前記得看過一次', '#/files'), 'file')
    ] })
  }),
  template({
    id: 'reference-board', no: 34, title: '參考板整理', sub: '分類匯入的美術素材', desc: '匯入參考圖後看懂內容、分好類，寫進你的素材資料庫。', about: '先建一個素材資料庫，放「分類」「說明」這兩個欄位；欄位名稱不一樣時，套用後到「寫進素材庫」那一步改。', group: 'media', icon: 'images',
    vars: [{ id: 'collection', label: '寫進哪個資料庫', type: 'collection', required: true, need: '一個素材資料庫' }, kinds(['角色', '場景', '介面', '配色', '其他'])],
    steps: (v) => ({ mode: 'approval', trigger: { type: 'file.added', types: ['image'] }, nodes: [
      n('look', 'image.describe', '看懂這張圖', { file: '{{trigger.fileId}}' }), n('kind', 'ai.classify', '分類', { input: '{{trigger.name}}\n{{look.text}}', options: v.kinds }, 'look'), n('record', 'record.save', '寫進素材庫', { collectionId: v.collection, values: { 標題: '{{trigger.name}}', 分類: '{{kind.label}}', 說明: '{{look.text}}' }, matchBy: '標題' }, 'kind')
    ] })
  }),
  template({
    id: 'palette', no: 35, title: '色卡提取', sub: '從圖片生成調色盤', desc: '匯入圖片後抓出主要顏色和色碼，存成一則色卡筆記。', group: 'media', icon: 'palette', vars: [V.number('count', '抓幾個顏色', 6, { min: 3, max: 12 }), V.folder()],
    steps: (v) => ({ trigger: { type: 'file.added', types: ['image'] }, nodes: [n('palette', 'image.process', '抓出主要顏色', { file: '{{trigger.fileId}}', op: 'palette', count: Number(v.count) }), n('swatches', 'data.transform', '排成色卡', { list: '{{palette.colors}}', as: 'text', template: '- {{item.hex}}　{{item.name}}' }, 'palette'), n('note', 'note.create', '存成筆記', save('{{trigger.name}} 色卡', '{{swatches.text}}', v, { tags: ['色卡'] }), 'swatches')] })
  }),
  template({
    id: 'characters', no: 36, title: '角色資料整理', sub: '更新 OC 資料庫', desc: '寫角色筆記後，抓出外觀、個性和關係，更新到你的角色資料庫。', about: '先建一個角色資料庫，放「外觀」「個性」「關係」這三個欄位。同名的角色會更新，不會多出一筆。', group: 'media', icon: 'users',
    vars: [V.tag('角色', '角色筆記的標籤'), { id: 'collection', label: '哪個角色資料庫', type: 'collection', required: true, need: '一個角色資料庫' }],
    steps: (v) => ({ mode: 'approval', trigger: { type: 'note.created', tags: [v.tag] }, nodes: [
      n('who', 'ai.extract', '抓出角色設定', { input: '{{trigger.title}}\n\n{{trigger.text}}', what: 'custom', schema: { 名稱: '角色的名字', 外觀: '髮色、眼睛、服裝', 個性: '幾個形容詞', 關係: '和誰是什麼關係' } }), n('each', 'logic.foreach', '每個角色', { list: '{{who.items}}', max: 10 }, 'who'),
      n('record', 'record.save', '更新資料庫', { collectionId: v.collection, values: { 標題: '{{item.名稱}}', 外觀: '{{item.外觀}}', 個性: '{{item.個性}}', 關係: '{{item.關係}}' }, matchBy: '標題' }, [], { parent: 'each' })
    ] })
  }),
  template({
    id: 'asset-index', no: 37, title: '素材索引', sub: '建立素材搜尋索引', desc: '每週把新匯入的圖片寫上說明，存成一份索引，之後用文字就找得到圖。', about: '一次最多看 20 張，避免花太多。', group: 'media', icon: 'search', vars: [V.day(7), V.time('21:00')],
    steps: (v) => ({ limits: { timeoutSeconds: 900 }, trigger: weekly(v.day, v.time), nodes: [
      n('files', 'file.list', '列出這週的新圖片', { types: ['image'], days: 7, limit: 20 }), n('check', 'logic.if', '如果有新圖片', iff('{{files.count}}', 'gt', 0), 'files'), n('each', 'logic.foreach', '每一張', { list: '{{files.files}}', max: 20 }, 'check:true'),
      n('look', 'image.describe', '寫下畫面內容', { file: '{{item.id}}', prompt: '用一句話說明這張圖，再列五個適合拿來搜尋的關鍵字。' }, [], { parent: 'each' }), n('line', 'data.set', '排成一行', { vars: { text: '**{{item.name}}**：{{look.text}}' } }, 'look', { parent: 'each' }),
      n('note', 'note.create', '存成索引', save(`素材索引 ${DAY}`, '{{each.results | list}}', {}, { tags: ['素材索引'] }), 'each'), n('notify', 'notification.send', '通知我', tell('素材索引更新了', '這週新增 {{files.count}} 張', openNote()), 'note')
    ] })
  }),
  template({
    id: 'storyboard', no: 38, title: '分鏡整理', sub: '將劇本拆成場景草稿', desc: '寫好劇本後拆成一場一場：地點、人物、動作和建議的鏡頭。', group: 'media', icon: 'clapperboard', vars: [V.tag('劇本', '劇本筆記的標籤'), V.folder()],
    steps: (v) => ({ trigger: { type: 'note.created', tags: [v.tag] }, nodes: [
      n('scenes', 'ai.extract', '拆成場景', { input: '{{trigger.text}}', what: 'custom', schema: { 場景: '地點與時間', 人物: '出場的人', 動作: '發生什麼事', 鏡頭: '建議的鏡頭' } }), n('board', 'data.transform', '排成分鏡表', { list: '{{scenes.items}}', as: 'text', template: '### {{item.場景}}\n- 人物：{{item.人物}}\n- 動作：{{item.動作}}\n- 鏡頭：{{item.鏡頭}}' }, 'scenes'),
      n('note', 'note.create', '存成草稿', save('{{trigger.title}} 分鏡草稿', '{{board.text}}', v, { tags: ['分鏡'] }), 'board'), n('notify', 'notification.send', '通知我', tell('分鏡草稿好了', '拆成 {{scenes.count}} 場', openNote()), 'note')
    ] })
  }),
  template({
    id: 'creative-weekly', no: 39, title: '創作週報', sub: '整理作品製作進度', desc: '每週整理做完了什麼、還差什麼、花了多少時間，寫成一份創作進度。', group: 'media', icon: 'swatch-book', vars: [V.project('哪個作品的專案'), V.day(7), V.time('21:00'), V.folder()],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('done', 'tasks.done', '讀取這週做完的', { range: 'week', projectId: v.project || '' }), n('left', 'tasks.get_pending', '讀取還沒做完的', { scope: 'all', projectId: v.project || '' }), n('focus', 'focus.stats', '統計這週的專注時間', { range: 'week' }),
      n('report', 'ai.generate', '寫創作週報', write('寫一份創作週報：這週完成的、進行中的、卡住的地方、下週先做哪三件。語氣像寫給自己看的工作日誌。', parts(part('做完的', '{{done.text}}'), part('還沒做完的', '{{left.text}}'), part('專注時間', '{{focus.text}}'))), ['done', 'left', 'focus']),
      n('note', 'note.create', '存成筆記', save(`創作週報 ${DAY}`, '{{report.text}}', v, { tags: ['週報'] }), 'report'), n('notify', 'notification.send', '通知我', tell('創作週報好了', '這週做完 {{done.count}} 件，還有 {{left.count}} 件', openNote()), 'note')
    ] })
  }),
  template({
    id: 'prompt-backup', no: 40, title: '提示詞備份', sub: '保存提示詞修改版本', desc: '每天把改過的提示詞另存一份檔案，改壞了還找得回舊的。', about: '提示詞寫成筆記並加上「提示詞」標籤。沒有修改的日子不會多出檔案。', group: 'media', icon: 'history', vars: [V.tag('提示詞', '提示詞筆記的標籤'), V.time('23:30')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('prompts', 'notes.search', '找今天改過的提示詞', { tags: [v.tag], days: 1, limit: 100, detail: 'full' }), n('check', 'logic.if', '如果有改過', iff('{{prompts.count}}', 'gt', 0), 'prompts'), n('file', 'file.write', '另存一份', { name: '提示詞 {{current_date}}.md', content: '{{prompts.text}}' }, 'check:true')
    ] })
  })
];
