// 區塊的種類表：「/」選單、轉換選單、把手選單都從這裡來。其他模組用 defineBlock 加自己的區塊。
//
// 一項：{ id, type, name, group, icon, keywords, hint（行首縮寫）, fields, turn（可以從文字轉換過來）, ask(ed, id) → 欄位或 null（先問使用者，例如挑檔案） }
import { newBlock } from '../fmt/blocks.mjs';

export const GROUPS = ['基本', '媒體', '內容', '連結', '互動', '芝芝', '更多'];
const T = (type, name, icon, keywords, more = {}) => ({ id: more.id || type, type, name, icon, keywords, group: '基本', ...more });

export const TYPES = [
  T('paragraph', '文字', 'type', 'text wenzi 段落 內文 p', { turn: true }),
  T('heading', '標題 1', 'heading-1', 'h1 biaoti 大標', { id: 'h1', fields: { level: 1 }, hint: '#', turn: true }),
  T('heading', '標題 2', 'heading-2', 'h2 biaoti 中標', { id: 'h2', fields: { level: 2 }, hint: '##', turn: true }),
  T('heading', '標題 3', 'heading-3', 'h3 biaoti 小標', { id: 'h3', fields: { level: 3 }, hint: '###', turn: true }),
  T('checkbox', '待辦', 'list-checks', 'todo daiban 勾選 任務 task', { hint: '[]', turn: true }),
  T('bullet', '項目清單', 'list', 'list xiangmu 列點 ul', { hint: '-', turn: true }),
  T('numbered', '編號清單', 'list-ordered', 'number bianhao 數字 ol', { hint: '1.', turn: true }),
  T('toggle', '摺疊', 'chevrons-down-up', 'toggle zhedie 收合 展開', { hint: '>>', turn: true }),
  T('quote', '引用', 'text-quote', 'quote yinyong 引言', { hint: '>', turn: true }),
  T('callout', '提示框', 'lightbulb', 'callout tishi 重點 注意 note', { hint: '!!', turn: true }),
  T('divider', '分隔線', 'minus', 'hr divider fenge 線', { hint: '---' }),
  T('columns', '兩欄', 'columns-2', 'columns lianglan 分欄 並排', { id: 'columns2' }),
  T('columns', '三欄', 'columns-3', 'columns sanlan 分欄 並排', { id: 'columns3', fields: { cols: [{ w: 33.3, blocks: [] }, { w: 33.3, blocks: [] }, { w: 33.4, blocks: [] }] } }),

  T('image', '圖片', 'image', 'image tupian 照片 photo', { group: '媒體' }),
  T('gallery', '相簿', 'images', 'gallery xiangce 照片牆 多張', { group: '媒體' }),
  T('audio', '錄音', 'mic', 'audio luyin 聲音 音檔 錄音', { group: '媒體' }),
  T('video', '影片', 'video', 'video yingpian 影片', { group: '媒體' }),
  T('file', '檔案', 'paperclip', 'file dangan 附件 pdf', { group: '媒體' }),
  T('embed', '網頁', 'globe', 'embed wangye 網址 連結 嵌入 youtube bookmark', { group: '媒體' }),
  T('model3d', '3D 模型', 'box', 'model 3d moxing stl obj glb', { group: '媒體' }),

  T('table', '表格', 'table', 'table biaoge 格子', { group: '內容' }),
  T('code', '程式碼', 'code', 'code chengshi js python', { group: '內容', hint: '```', turn: true }),
  T('terminal', '終端機', 'square-terminal', 'terminal zhongduanji shell 指令', { group: '內容', turn: true }),
  T('json', 'JSON', 'braces', 'json ziliao 資料', { group: '內容', turn: true }),
  T('math', '數學式', 'sigma', 'math shuxue latex 公式', { group: '內容', hint: '$$', turn: true }),
  T('calc', '算一算', 'calculator', 'calc suan 計算 算式 記帳', { group: '內容', turn: true }),
  T('chart', '圖表', 'chart-column', 'chart tubiao 長條 折線 圓餅', { group: '內容' }),
  T('mindmap', '心智圖', 'network', 'mindmap xinzhitu 發想', { group: '內容', turn: true, fields: { content: '- 主題\n  - 想法一\n  - 想法二' } }),
  T('diagram', '流程圖', 'workflow', 'diagram flowchart liuchengtu 步驟', { group: '內容', turn: true, fields: { content: '開始 --> 準備\n準備 --> 完成' } }),
  T('ink', '手寫', 'pen-tool', 'ink shouxie 畫 塗鴉', { group: '內容' }),

  T('ref', '連到物件', 'link-2', 'ref link lianjie 日程 待辦 筆記 引用', { group: '連結' }),
  T('synced', '同步區塊', 'refresh-cw', 'synced tongbu 另一篇 同一段', { group: '連結' }),
  T('dataview', '資料視圖', 'database', 'dataview ziliao 清單 看板 表格 日曆', { group: '連結' }),
  T('form', '表單', 'clipboard-list', 'form biaodan 填寫 問卷', { group: '連結' }),

  T('button', '按鈕', 'mouse-pointer-click', 'button anniu 一鍵 動作', { group: '互動' }),
  T('poll', '投票', 'vote', 'poll toupiao 選擇 選項', { group: '互動' }),
  T('timer', '計時器', 'timer', 'timer jishiqi 倒數 番茄', { group: '互動' }),

  T('ai', '請芝芝整理重點', 'sparkles', 'ai zhizhi summary 摘要 重點', { id: 'ai-summary', group: '芝芝', fields: { mode: 'summary' } }),
  T('ai', '問芝芝', 'sparkles', 'ai zhizhi qa 問答 問題', { id: 'ai-qa', group: '芝芝', fields: { mode: 'qa' } }),
  T('ai', '請芝芝翻譯', 'languages', 'ai fanyi translate 翻譯 英文 日文', { id: 'ai-translate', group: '芝芝', fields: { mode: 'translate' } })
];

// ── 別的模組加的區塊 ──
// 存成 raw（format＝種類名稱、content＝JSON），所以就算那個模組關掉了、或匯出到別處，內容都還在
export const custom = new Map();
export function defineBlock(def) {
  custom.set(def.type, def);
  TYPES.push(T(def.type, def.name, def.icon || 'box', def.keywords || '', { group: def.group || '更多', custom: true, when: def.when }));
}
export const packCustom = (type, fields = {}) => { const { id, indent, type: _t, ...rest } = fields; return newBlock('raw', { id, indent, format: type, content: JSON.stringify(rest) }); };
export function unpackCustom(b) { const def = b?.type === 'raw' && custom.get(b.format); if (!def) return null; let data = {}; try { data = JSON.parse(b.content || '{}'); } catch { /* 壞掉的內容當成新的 */ } return { def, block: { ...data, id: b.id, indent: b.indent, type: b.format } }; }

export const makeBlock = (t, more = {}) => { const def = custom.get(t.type); return def ? packCustom(t.type, { ...(def.make?.() || {}), ...more }) : newBlock(t.type, { ...structuredClone(t.fields || {}), ...more }); };
export const typeOf = (b) => { const x = b.type === 'raw' && custom.get(b.format); if (x) return { name: x.name, icon: x.icon || 'box' }; return TYPES.find((t) => t.type === b.type && (t.type !== 'heading' || t.fields.level === Math.min(3, b.level)) && (t.type !== 'columns' || t.fields?.cols?.length === b.cols.length || b.cols.length !== 3)) || (b.type === 'raw' ? { name: '原文', icon: 'file-code' } : TYPES[0]); };

const fold = (s) => s.toLowerCase().normalize('NFKC');
export function searchTypes(q, { only } = {}) {
  const s = fold(q.trim()), list = TYPES.filter((t) => (!only || only(t)) && (!t.when || t.when()));
  if (!s) return list;
  return list.map((t) => { const name = fold(t.name), keys = fold(t.keywords); const i = name.indexOf(s), k = keys.split(' ').findIndex((w) => w.startsWith(s)); return { t, r: i === 0 ? 0 : i > 0 ? 1 : k >= 0 ? 2 : keys.includes(s) ? 3 : 9 }; }).filter((x) => x.r < 9).sort((a, b) => a.r - b.r).map((x) => x.t);
}

export const COLORS = [['taro', '芋泥紫'], ['sea', '海鹽藍'], ['matcha', '抹茶綠'], ['cheese', '起司黃'], ['caramel', '焦糖橘'], ['strawberry', '草莓紅'], ['cocoa', '可可棕']];
export const TONES = [['note', '筆記', 'info'], ['tip', '小技巧', 'lightbulb'], ['warn', '注意', 'triangle-alert'], ['idea', '想法', 'sprout'], ['quote', '引述', 'text-quote']];
