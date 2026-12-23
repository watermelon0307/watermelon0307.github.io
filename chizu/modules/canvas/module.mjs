// 無限畫布。畫面、引擎、起點都等打開才載；這裡只登錄資料種類、工具和指令。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const words = (doc) => (doc?.nodes || []).map((n) => [n.data?.text, n.data?.title, n.data?.alt, n.data?.code, ...(n.data?.rows || []).flat()].filter((v) => typeof v === 'string' && v).join(' ')).concat((doc?.edges || []).map((e) => e.label || '')).filter(Boolean).join('\n');
const load = () => import('./tools.mjs'), id = { type: 'string', description: '畫布的 id；沒給就是現在打開的那一張' };
const tool = (name, title, desc, perm, params, required, more) => ({ name, title, desc, perm, params: { type: 'object', required, properties: params }, run: async (a, ctx) => (await load())[name](a, ctx), ...more });

defineModule({
  id: 'canvas', name: '畫布', en: 'Canvas', icon: 'bezier-curve', tint: 'sea', group: 'make', order: 1, base: import.meta.url, desc: '無限畫布、流程圖、UML、心智圖', keywords: '白板 流程圖 架構圖 心智圖 分鏡 情緒板 UML 塗鴉 whiteboard',
  kinds: [{
    kind: 'canvas', name: '畫布', icon: 'bezier-curve', color: 'sea', route: (o) => (o.mode === 'flow' ? '#/flowroom/' : '#/canvas/') + o.id, text: (o) => [o.title, words(o.doc)].filter(Boolean).join('\n'), sub: (o) => (o.count ? `${o.count} 個物件` : '空白'),
    defaults: () => ({ doc: { nodes: [], edges: [] }, mode: 'free', grid: 'dots', marks: [], count: 0, source: '' })
  }],
  commands: [
    { id: 'canvas.new', title: '新增畫布', icon: 'bezier-curve', keywords: '白板 塗鴉 畫圖', run: () => import('./list.mjs').then((m) => m.newCanvas()) },
    { id: 'canvas.mind', title: '畫心智圖', icon: 'tree-structure', keywords: 'mindmap 樹狀', run: () => go('#/canvas/new?start=mind') }, { id: 'canvas.story', title: '畫分鏡', icon: 'film-strip', keywords: 'storyboard', run: () => go('#/canvas/new?start=storyboard') }
  ],
  tools: [
    tool('create_canvas', '開一張畫布', '建立一張新畫布，可以選一種起點（flow 流程圖、mind 心智圖、storyboard 分鏡、mood 情緒板、arch 架構圖、class 類別圖、sequence 循序圖、state 狀態圖、er 資料表、kanban 看板式規劃、timeline 時間軸、swot、journey 使用者旅程、people 角色關係、matrix 四象限、fishbone 魚骨圖、lanes 泳道、roadmap 路線圖、business 商業模式、retro 回顧、week 一週計畫、meeting 會議白板…），或直接給要放上去的東西', 'create', { title: { type: 'string' }, start: { type: 'string', description: '起點的代號，不要就空白' }, items: { type: 'array', items: { type: 'string' }, description: '一開始就貼上去的便利貼' }, outline: { type: 'string', description: '縮排的大綱，會變成心智圖' } }, [], { brief: (a) => `開一張畫布「${a.title || '未命名'}」`, match: (t) => { const m = /(?:開|新增|建立|畫)(?:一張|個|一個)?(?:新的)?(?:空白)?(?:畫布|白板)(?:[叫，,：:]\s*(.+))?$/.exec(t.trim()); return m ? { args: { title: (m[1] || '').trim() }, score: 0.8 } : null; } }),
    tool('add_to_canvas', '放到畫布上', '在一張畫布上加便利貼、文字、圖，或把筆記、待辦、日程、專案放上去（同一份資料）', 'create', { canvas: id, notes: { type: 'array', items: { type: 'string' }, description: '一張便利貼一段字' }, objects: { type: 'array', items: { type: 'string' }, description: '筆記、待辦、日程、專案的 id' }, diagram: { type: 'string', description: '箭頭文字或 Mermaid，會畫成圖放進去' } }, [], { brief: (a) => `放 ${(a.notes || []).length + (a.objects || []).length + (a.diagram ? 1 : 0)} 樣東西到畫布` }),
    tool('draw_flowchart', '畫流程圖', '把步驟畫成流程圖。給文字（「登入 → 驗證 ? 成功 → 首頁 : 錯誤 → 重試」或 Mermaid 的 flowchart、sequenceDiagram、classDiagram、stateDiagram），或給步驟陣列', 'create', { title: { type: 'string' }, text: { type: 'string', description: '箭頭文字、Mermaid，或一行一個步驟' }, steps: { type: 'array', description: '步驟，照順序；要分岔就用 { text, next:[{ label, to }] }', items: { anyOf: [{ type: 'string' }, { type: 'object', properties: { text: { type: 'string' }, next: { type: 'array', items: { type: 'object', properties: { label: { type: 'string' }, to: { type: 'string' } } } } } }] } }, direction: { type: 'string', enum: ['TB', 'LR'] } }, [], { brief: (a) => `畫流程圖「${a.title || '未命名'}」`, preview: (a) => (a.text || (a.steps || []).map((x) => (typeof x === 'string' ? x : x.text)).join(' → ')).slice(0, 400), match: (t) => { const m = /(?:畫|做|產生)(?:一張|一個|個)?\s*(.{0,20}?)(?:的)?流程圖\s*[：:，,]\s*([\s\S]+)$/.exec(t.trim()); return m ? { args: { title: m[1] ? m[1].trim() + '流程' : '', text: m[2].trim() }, score: 0.92 } : null; } }),
    tool('organize_canvas', '整理畫布', '把一張畫布排整齊：照連線、照種類分堆、排成格子，或拉直成一列一列。只改位置，不改內容', 'update', { canvas: id, how: { type: 'string', enum: ['auto', 'type', 'grid', 'rows'], description: 'auto：有連線就照連線，沒有就排格子' } }, [], { brief: () => '整理畫布的位置', preview: async (a, ctx) => (await load()).organize_preview(a, ctx) }),
    tool('export_canvas', '匯出畫布', '把畫布存成 PNG、SVG、PDF、專案檔（JSON）或 Mermaid', 'read', { canvas: id, format: { type: 'string', enum: ['png', 'svg', 'pdf', 'json', 'mermaid'] }, transparent: { type: 'boolean' }, scale: { type: 'number', description: '1 到 4' } }, ['format'], { brief: (a) => `匯出成 ${String(a.format).toUpperCase()}` })
  ],
  samples: async ({ create }) => { const { toDoc, readText } = await import('./diagram/index.mjs'); const doc = toDoc(readText('有想法 → 記到收件箱 → 需要做嗎？ 要 → 排進待辦 : 不用 → 變成筆記\n排進待辦 → 找時間做 → 完成')); create('canvas', { title: '想到一件事之後', mode: 'flow', doc, count: doc.nodes.length, source: '' }); }
});
