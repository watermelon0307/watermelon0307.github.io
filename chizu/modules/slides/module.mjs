// 起司簡報。畫面、播放、匯出都等用到才載；這裡只登錄資料種類、工具和指令。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { deckText } from './words.mjs';
import { DECK, nameAt } from '../../canvas/which.mjs';

// 認句子的規則用到才載：句子裡連一個相關的字都沒有，就不用問它
const IT = /簡報|投影片|ppt|powerpoint|keynote/i, hear = (name, about) => async (t, ctx) => (about.test(t) ? (await import('./say.mjs'))[name](t, ctx) : null), at = (a) => `「${nameAt(DECK, a.deck) || '簡報'}」`;
const load = () => import('./tools.mjs'), deckId = { type: 'string', description: '簡報的 id 或名稱；沒給就是現在打開的那一份，沒有打開就是最近用的' }, lays = 'cover 封面、section 章節、bullets 標題＋重點、two 兩欄、image 圖＋文、photo 滿版圖、gallery 圖片集、quote 引言、big 大數字、compare 比較、timeline 時間軸、steps 流程、table 表格、chart 圖表、thanks 感謝頁';
const tool = (name, title, desc, perm, params, required, more) => ({ name, title, desc, perm, params: { type: 'object', required, properties: params }, run: async (a, ctx) => (await load())[name](a, ctx), ...more });
const slide = { layout: { type: 'string', description: `版型：${lays}` }, title: { type: 'string' }, points: { type: 'array', items: { type: 'string' }, description: '重點，一個一句，短一點。時間軸、流程、大數字寫成「時間：事情」「數字：說明」；比較和兩欄用 left、right' }, left: { type: 'array', items: { type: 'string' } }, right: { type: 'array', items: { type: 'string' } }, heads: { type: 'array', items: { type: 'string' }, description: '兩欄的小標題' }, table: { type: 'array', items: { type: 'array', items: { type: 'string' } }, description: '表格或圖表的資料，第一列是欄名' }, chart: { type: 'string', enum: ['bar', 'hbar', 'stacked', 'line', 'area', 'donut', 'radar'] }, notes: { type: 'string', description: '演講者備註，要講的話' } };

defineModule({
  id: 'slides', name: '簡報', en: 'Slides', icon: 'presentation-chart', tint: 'caramel', group: 'make', order: 6, base: import.meta.url, desc: '投影片、動畫、演講者備註', keywords: 'PPT 投影片 presentation 上台 報告 演講 pptx keynote',
  kinds: [{ kind: 'slides', name: '簡報', icon: 'presentation-chart', color: 'caramel', route: (o) => '#/slides/' + o.id, text: deckText, sub: (o) => `${o.count || o.slides?.length || 0} 張`, defaults: () => ({ slides: [], ratio: '16:9', look: { theme: 'cream' }, trans: 'fade', count: 0, excerpt: '' }) }],
  commands: [
    { id: 'slides.new', title: '新增簡報', icon: 'presentation-chart', keywords: 'PPT 投影片 報告', run: () => go('#/slides/new') }, { id: 'slides.import', title: '匯入 PowerPoint', icon: 'folder-input', keywords: 'pptx 投影片', run: () => import('./list.mjs').then((m) => m.importFile()) },
    { id: 'slides.remote', title: '拿這台當簡報遙控器', icon: 'device-mobile', keywords: '簡報筆 翻頁', run: () => go('#/slides/remote') }
  ],
  tools: [
    tool('create_slides', '做一份簡報', '把大綱變成一份簡報。outline 用 Markdown：# 是章節，## 是一張投影片，- 是重點，> 是引言，表格會變成表格或圖表。一張不要超過五個重點，每個重點一句話。沒有大綱就給 start，先排好封面、大綱和這一種簡報通常有的頁', 'create', { title: { type: 'string' }, outline: { type: 'string', description: 'Markdown 大綱' }, start: { type: 'string', enum: ['blank', 'outline', 'class', 'pitch', 'weekly', 'book', 'portfolio', 'game', 'trip', 'me', 'lesson'], description: '沒有大綱時從哪裡開始：blank 只有封面、outline 一般的、class 課堂發表或專題、pitch 提案、weekly 週報、book 讀書報告、portfolio 作品集、game 遊戲企劃、trip 旅行回顧、me 自我介紹、lesson 教一堂課' }, theme: { type: 'string', enum: ['cream', 'grid', 'page', 'night', 'block', 'paper', 'round', 'memo'], description: 'cream 奶油、grid 格線、page 書頁、night 夜場、block 色塊、paper 學報、round 圓圓、memo 手帳' }, ratio: { type: 'string', enum: ['16:9', '4:3', '9:16', 'a4', 'a4p'] } }, ['title'], { brief: (a) => `做一份簡報「${a.title}」`, preview: async (a) => (await load()).create_slides_preview(a), match: hear('create', IT) }),
    tool('slides_from_note', '筆記變成簡報', '把一則筆記排成投影片：標題變成一張，條列變成重點，圖片和表格會放進去', 'create', { note: { type: 'string', description: '筆記的 id 或標題' }, theme: { type: 'string' }, title: { type: 'string' } }, ['note'], { brief: () => '把筆記排成簡報', match: hear('fromNote', IT) }),
    tool('add_slide', '加一張投影片', '在簡報裡加一張。不說位置就加在最後', 'create', { deck: deckId, at: { type: 'number', description: '第幾張（從 1 開始）' }, ...slide }, [], { brief: (a) => `在${at(a)}加一張投影片「${a.title || ''}」`, match: hear('add', /[張頁]|簡報|投影片/) }),
    tool('update_slide', '改一張投影片', '改第幾張的標題、重點、版型或備註。沒給的欄位不動', 'update', { deck: deckId, at: { type: 'number', description: '第幾張（從 1 開始）' }, ...slide }, ['at'], { brief: (a) => `改${at(a)}第 ${a.at} 張投影片` }),
    tool('read_slides', '看一份簡報', '讀出每一張的版型、標題、重點和備註', 'read', { deck: deckId, at: { type: 'number', description: '只看第幾張' } }, []),
    tool('export_slides', '匯出簡報', '存成 PowerPoint（.pptx）、單一網頁檔、圖片或 Markdown。PDF 會打開列印視窗', 'read', { deck: deckId, format: { type: 'string', enum: ['pptx', 'pdf', 'html', 'png', 'md'] } }, ['format'], { brief: (a) => `把${at(a)}匯出成 ${String(a.format).toUpperCase()}`, match: hear('save', IT) })
  ],
  opens: [{ title: '變成能改的簡報', icon: 'presentation-chart', exts: ['pptx', 'potx'], ask: true, run: async ({ id, name }) => { const [{ blobs }, { openFile }] = await Promise.all([import('../../core/blobs.mjs'), import('./import.mjs')]), o = await openFile(new File([await blobs.blob(id)], name)); return o && '#/slides/' + o.id; } }],
  templates: () => import('./templates.mjs').then((m) => m.list), blocks: () => import('./block.mjs'),
  samples: async ({ create }) => { const [{ sampleDeck }, { metaOf }] = await Promise.all([import('./sample.mjs'), import('./model.mjs')]), d = sampleDeck(); create('slides', { ...d, ...metaOf(d.slides) }); }
});
