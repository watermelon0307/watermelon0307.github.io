// 願望清單的欄位與檢視。獨立一個檔，放範例時才不用等其他程式載入
const opt = (id, name, color, done) => ({ id, name, color, ...(done && { done }) });
export const FIELDS = [
  { id: 'type', name: '種類', type: 'select', options: [opt('want', '想要的', 'cheese'), opt('go', '想去的', 'sea'), opt('do', '想做的', 'strawberry'), opt('be', '想成為的', 'matcha'), opt('gift', '送人的', 'taro')] },
  { id: 'state', name: '狀態', type: 'status', options: [opt('want', '還想要', 'matcha'), opt('wait', '先放著', 'gray'), opt('done', '實現了', 'cheese', true), opt('drop', '放下了', 'gray', true)] },
  { id: 'price', name: '價格', type: 'currency', currency: 'TWD' }, { id: 'saved', name: '存到', type: 'currency', currency: 'TWD' }, { id: 'stars', name: '多想要', type: 'rating', max: 5 }, { id: 'why', name: '為什麼', type: 'longtext' }, { id: 'photo', name: '照片', type: 'image' }, { id: 'url', name: '連結', type: 'url' }, { id: 'tags', name: '標籤', type: 'tags' },
  { id: 'until', name: '放到哪天再決定', type: 'date' }, { id: 'done', name: '實現的日子', type: 'date' }, { id: 'forName', name: '送給', type: 'text' }, { id: 'by', name: '哪天之前', type: 'date' }
];
export const VIEWS = [{ id: 'cards', type: 'gallery', name: '卡片', sort: [], filter: { op: 'and', rules: [] }, show: ['type', 'price'], cover: 'photo', opts: {} }, { id: 'table', type: 'table', name: '表格', sort: [], filter: { op: 'and', rules: [] }, show: ['type', 'state', 'price', 'saved', 'stars'], opts: {} }];
