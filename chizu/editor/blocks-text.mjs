// 文字類區塊的登記：段落、標題、引用、提示框、清單、核取、摺疊、分隔線。
// 這些由編輯器直接畫（dom.mjs），所以沒有 View；這裡只放名稱、選單與轉換規則。
import { defineBlock } from './registry.mjs';

export const TONE_LIST = [
  { id: 'note', name: '備註', icon: 'info', tint: 'sea' },
  { id: 'tip', name: '小提醒', icon: 'lightbulb', tint: 'matcha' },
  { id: 'warn', name: '注意', icon: 'triangle-alert', tint: 'strawberry' },
  { id: 'idea', name: '靈感', icon: 'sparkles', tint: 'cheese' },
  { id: 'quote', name: '摘錄', icon: 'quote', tint: 'gray' }
];
export const toneOf = (id) => TONE_LIST.find((t) => t.id === id) || TONE_LIST[0];

const HEADS = ['大標題', '中標題', '小標題', '標題 4', '標題 5', '標題 6'];
const HEAD_ICONS = ['heading-1', 'heading-2', 'heading-3', 'heading-4', 'heading-5', 'heading-6'];      // 圖示要寫出完整名稱，建圖示的工具才找得到

defineBlock({ type: 'paragraph', name: '文字', group: 'text', icon: 'type', keywords: '段落 內文 text paragraph wenzi', text: true });
defineBlock({
  type: 'heading', name: '標題', group: 'text', icon: 'heading', keywords: 'heading title biaoti', text: true, make: () => ({ level: 2 }),
  variants: HEADS.map((name, i) => ({ id: 'h' + (i + 1), name, icon: HEAD_ICONS[i], keywords: `h${i + 1} 標題${i + 1} ${'#'.repeat(i + 1)}`, fields: { level: i + 1 } })),
  menu: (b, api) => [{ label: b.folded ? '展開底下的內容' : '收起底下的內容', icon: b.folded ? 'chevrons-up-down' : 'chevrons-down-up', run: () => api.toggleFold(b.id) }]
});
defineBlock({ type: 'quote', name: '引用', group: 'text', icon: 'text-quote', keywords: 'quote yinyong > 引言', text: true });
defineBlock({
  type: 'callout', name: '提示框', group: 'text', icon: 'lightbulb', keywords: 'callout tishi !! 重點 注意 備註', text: true, make: () => ({ tone: 'note' }),
  menu: (b, api) => [{ label: '換成別種提示', icon: toneOf(b.tone).icon, sub: TONE_LIST.map((t) => ({ label: t.name, icon: t.icon, checked: b.tone === t.id, run: () => api.update(b.id, { tone: t.id, icon: undefined }, { label: '換提示樣式' }) })) }]
});
defineBlock({ type: 'divider', name: '分隔線', group: 'text', icon: 'minus', keywords: 'divider line --- fengexian 橫線', text: false, toText: () => '' });
defineBlock({ type: 'bullet', name: '項目清單', group: 'list', icon: 'list', keywords: 'bullet list - qingdan 列表 點點', text: true });
defineBlock({ type: 'numbered', name: '編號清單', group: 'list', icon: 'list-ordered', keywords: 'number ordered 1. bianhao 數字 有序', text: true });
defineBlock({ type: 'checkbox', name: '待辦清單', group: 'list', icon: 'square-check', keywords: 'todo check task [] daiban 核取 勾選', text: true, make: () => ({ checked: false }) });
defineBlock({ type: 'toggle', name: '摺疊清單', group: 'list', icon: 'list-collapse', keywords: 'toggle fold zhedie 收合 折疊', text: true, make: () => ({ open: true }) });

// 分頁、換行這類「按 Enter 之後接什麼」：清單接同一種，其餘接一般文字
export const CONTINUES = new Set(['bullet', 'numbered', 'checkbox', 'toggle']);
// 按 Enter 是在同一塊裡換行，空的一行再按才離開
export const MULTILINE = new Set(['quote', 'callout']);
// 可以置中、靠右的。清單的符號固定在左邊，只把字置中反而看不懂
export const ALIGNABLE = new Set(['paragraph', 'heading', 'quote', 'callout']);
