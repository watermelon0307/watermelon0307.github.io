// 資料庫的設計：用欄位的名稱寫，不用自己編號。資料庫範本、匯入的檔案、Genesis 做的應用都走這裡。
//   { title, icon, tint, desc, main:'書名', fields:[['狀態', 'status', ['想讀', '在讀', '讀完!']], ['作者', 'text']], views:[['board', '進度', { group:'狀態', show:['作者'] }]] }
//   選項後面加 ! 是「算完成」。關聯寫 ['角色', 'relation', { to:'characters' }]，to 是同一批裡別份設計的 id。view 沒寫就照欄位猜
import { store } from '../../core/store.mjs';
import { FIELD_TYPES, newField, newOption, newId, PALETTE } from '../../views/fields.mjs';
import { viewId } from '../../views/source.mjs';

const TYPES = new Set(FIELD_TYPES.map((t) => t.type)), LINKS = ['group', 'date', 'cover', 'at', 'x', 'y'];
export function fieldOf([name, type = 'text', x], ids = {}) {
  const f = newField(TYPES.has(type) ? type : 'text', String(name || '').trim().slice(0, 24) || '欄位');
  if (Array.isArray(x) && f.options) f.options = [...new Set(x.map((o) => String(o).trim()).filter(Boolean))].slice(0, 40).reduce((l, o) => [...l, { ...newOption(o.replace(/!$/, ''), l), ...(o.endsWith('!') && { done: true, color: 'matcha' }) }], []);
  else if (x && typeof x === 'object' && !Array.isArray(x)) { const { to, ...more } = x; Object.assign(f, more); if (f.type === 'relation') f.relation = ids[to] ? { collectionId: ids[to], many: x.many !== false } : { kind: 'any', many: true }; }
  if (f.type === 'status' && Array.isArray(x) && f.options.length > 1 && !f.options.some((o) => o.done)) f.options[f.options.length - 1].done = true;
  return f;
}
/** 設計 → { fields, views } */
export function shape(d, ids) {
  const fields = [{ id: 'title', name: d.main || '名稱', type: 'text' }, ...(d.fields || []).map((f) => fieldOf(f, ids))], by = (n) => fields.find((f) => f.name === n)?.id, rest = fields.slice(1).filter((f) => !/^(created|updated|json)$/.test(f.type)).map((f) => f.id);
  const views = (d.views?.length ? d.views : guessViews(fields)).map(([type, name, o = {}]) => {
    const v = { id: viewId(), type, name: name || '', sort: (o.sort || []).map(([n, dir]) => ({ field: by(n), dir: dir || 'asc' })).filter((s) => s.field), filter: { op: 'and', rules: (o.filter || []).map(([n, op, value]) => ({ field: by(n), op, value: optionId(fields, by(n), value) })).filter((r) => r.field) }, show: o.show ? o.show.map(by).filter(Boolean) : rest.slice(0, type === 'table' ? 8 : 3), opts: o.opts || {} };
    for (const k of LINKS) if (o[k]) v[k] = by(o[k]); return v;
  });
  return { fields, views };
}
const optionId = (fields, id, v) => { const f = fields.find((x) => x.id === id), one = (x) => f?.options?.find((o) => o.name === x)?.id || x; return Array.isArray(v) ? v.map(one) : one(v); };
export function guessViews(fields) {
  const n = (...t) => fields.find((f) => t.includes(f.type))?.name, out = [['table', '全部']], s = n('status') || n('select'), day = n('daterange', 'date'), pic = n('image'), at = n('location');
  if (s) out.push(['board', '看板', { group: s }]); if (pic) out.push(['gallery', '圖片', { cover: pic }]); if (day) out.push(['calendar', '日曆', { date: day }]); if (at) out.push(['map', '地圖', { at }]); return out;
}
export const createDB = (d, more = {}, ids) => store.create('collection', { title: d.title || '', icon: d.icon || null, color: d.tint || null, note: d.desc || '', ...shape(d, ids), ...more }, { label: '新增資料庫' });
/** 一次做好幾份，互相的關聯接得起來 @returns { 設計的 id: 資料庫 id } */
export function createMany(list, more = {}) { return store.tx('新增資料庫', () => { const ids = Object.fromEntries(list.map((d) => [d.id, store.create('collection', { title: d.title, icon: d.icon || null, color: d.tint || null, fields: [], views: [], ...more }).id])); for (const d of list) store.update(ids[d.id], shape(d, ids)); return ids; }); }
export { PALETTE, newId };

export const DESIGNS = [
  { id: 'books', title: '讀書清單', icon: 'book-open', tint: 'taro', desc: '想讀、在讀、讀完', main: '書名', fields: [['狀態', 'status', ['想讀', '在讀', '讀完!']], ['作者', 'text'], ['類型', 'multi', ['小說', '散文', '商業', '歷史', '漫畫']], ['評分', 'rating'], ['讀完日期', 'date'], ['封面', 'image'], ['心得', 'longtext']], views: [['board', '進度', { group: '狀態', cover: '封面', show: ['作者', '評分'] }], ['gallery', '書架', { cover: '封面', show: ['作者', '評分'] }], ['table', '全部']] },
  { id: 'shows', title: '電影與影集', icon: 'clapperboard', tint: 'strawberry', desc: '追到哪一集、想看什麼', main: '片名', fields: [['狀態', 'status', ['想看', '在看', '看完!']], ['種類', 'select', ['電影', '影集', '動畫', '紀錄片']], ['看到第幾集', 'number'], ['平台', 'select', ['電影院', 'Netflix', 'Disney+', '其他']], ['評分', 'rating'], ['看完日期', 'date'], ['海報', 'image']], views: [['board', '進度', { group: '狀態', cover: '海報', show: ['種類', '看到第幾集'] }], ['gallery', '海報牆', { cover: '海報', show: ['評分'] }], ['table', '全部']] },
  { id: 'wish', title: '想買的', icon: 'gift', tint: 'caramel', desc: '價格、連結、想要的程度', main: '東西', fields: [['狀態', 'status', ['考慮中', '等特價', '買了!', '不買了!']], ['價格', 'currency'], ['想要的程度', 'rating'], ['連結', 'url'], ['圖片', 'image'], ['備註', 'text']], views: [['gallery', '願望牆', { cover: '圖片', show: ['價格', '狀態'] }], ['board', '看板', { group: '狀態', show: ['價格', '想要的程度'] }], ['table', '全部', { sort: [['想要的程度', 'desc']] }]] },
  { id: 'stock', title: '家裡的東西', icon: 'package', tint: 'matcha', desc: '放哪裡、剩多少、哪天到期', main: '東西', fields: [['位置', 'select', ['廚房', '冰箱', '浴室', '房間', '玄關']], ['數量', 'number'], ['到期日', 'date'], ['照片', 'image'], ['備註', 'text']], views: [['board', '依位置', { group: '位置', show: ['數量', '到期日'] }], ['table', '快到期的', { sort: [['到期日', 'asc']], filter: [['到期日', 'filled']] }], ['table', '全部']] },
  { id: 'people', title: '聯絡人', icon: 'contact', tint: 'sea', desc: '怎麼認識的、上次什麼時候見', main: '名字', fields: [['關係', 'select', ['家人', '朋友', '同學', '同事', '客戶']], ['電話', 'phone'], ['Email', 'email'], ['生日', 'date'], ['上次見面', 'date'], ['喜好', 'longtext']], views: [['table', '全部'], ['board', '依關係', { group: '關係', show: ['電話', '上次見面'] }], ['calendar', '生日', { date: '生日' }]] },
  { id: 'places', title: '想去的地方', icon: 'map-pinned', tint: 'sea', desc: '地圖上看，去過就打勾', main: '地點', fields: [['狀態', 'status', ['想去', '安排中', '去過了!']], ['種類', 'select', ['景點', '餐廳', '咖啡店', '展覽', '住宿']], ['位置', 'location'], ['日期', 'date'], ['照片', 'image'], ['心得', 'longtext']], views: [['map', '地圖', { at: '位置' }], ['board', '看板', { group: '狀態', show: ['種類', '日期'] }], ['gallery', '照片', { cover: '照片' }], ['table', '全部']] },
  { id: 'courses', title: '課程與作業', icon: 'graduation-cap', tint: 'matcha', desc: '每一科的作業和成績', main: '作業', fields: [['科目', 'select', []], ['狀態', 'status', ['還沒寫', '在寫', '交了!']], ['期限', 'date'], ['占比', 'percent'], ['成績', 'number'], ['檔案', 'file']], views: [['board', '進度', { group: '狀態', show: ['科目', '期限'] }], ['calendar', '期限', { date: '期限' }], ['table', '依科目', { group: '科目' }]] },
  { id: 'posts', title: '內容企劃', icon: 'megaphone', tint: 'caramel', desc: '寫到哪、哪天發、發在哪', main: '標題', fields: [['狀態', 'status', ['點子', '在寫', '排好了', '發布了!']], ['平台', 'multi', ['Instagram', 'Threads', 'YouTube', '部落格']], ['發布日', 'date'], ['負責的人', 'person'], ['封面', 'image'], ['連結', 'url']], views: [['board', '進度', { group: '狀態', show: ['平台', '發布日'] }], ['calendar', '排程', { date: '發布日' }], ['table', '全部']] },
  { id: 'cast', title: '角色設定集', icon: 'users', tint: 'taro', desc: '外貌、個性、彼此的關係', main: '名字', fields: [['定位', 'select', ['主角', '配角', '反派', '路人']], ['年齡', 'number'], ['外貌', 'longtext'], ['個性', 'multi', ['冷靜', '熱情', '毒舌', '溫柔']], ['人物關係', 'relation'], ['立繪', 'image'], ['代表色', 'color']], views: [['gallery', '角色卡', { cover: '立繪', show: ['定位', '個性'] }], ['graph', '關係圖'], ['table', '全部']] },
  { id: 'recipes', title: '食譜', icon: 'cooking-pot', tint: 'strawberry', desc: '材料、時間、做過幾次', main: '菜名', fields: [['種類', 'select', ['主餐', '湯', '甜點', '飲料', '小菜']], ['時間', 'duration'], ['材料', 'longtext'], ['做法', 'longtext'], ['評分', 'rating'], ['照片', 'image'], ['來源', 'url']], views: [['gallery', '照片', { cover: '照片', show: ['種類', '時間'] }], ['board', '依種類', { group: '種類', show: ['時間', '評分'] }], ['table', '全部']] },
  { id: 'cases', title: '接案管理', icon: 'briefcase', tint: 'cocoa', desc: '客戶、報價、交件日', main: '案子', fields: [['狀態', 'status', ['洽談', '進行中', '等回覆', '結案!']], ['客戶', 'text'], ['報價', 'currency'], ['期間', 'daterange'], ['收款', 'check'], ['檔案', 'file']], views: [['board', '進度', { group: '狀態', show: ['客戶', '報價'] }], ['gantt', '時間軸', { date: '期間' }], ['table', '全部']] }
];
