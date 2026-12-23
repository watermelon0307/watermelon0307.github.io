// 十八種筆記：差別只在「一打開長什麼樣子、上面多給什麼按鈕」，內容都是同一套區塊，隨時可以換。
import { newBlock } from '../../fmt/blocks.mjs';
import { today } from '../../core/time.mjs';

const b = (type, content = '', more = {}) => newBlock(type, { content, ...more }), h = (content) => b('heading', content, { level: 3 }), p = (content = '') => b('paragraph', content), T = (id, name, icon, desc, group, more = {}) => ({ id, name, icon, desc, group, ...more });
export const NOTE_TYPES = [
  T('normal', '空白', 'pen-line', '想到什麼寫什麼', '寫字', { blocks: () => [p()] }),
  T('list', '清單', 'list-checks', '一行一項，做完就勾', '寫字', { blocks: () => [b('checkbox')] }),
  T('sticky', '便條', 'sticky-note', '一張小紙，幾句話', '寫字', { blocks: () => [p()], more: () => ({ color: '#F2B84B' }) }),
  T('journal', '每日筆記', 'calendar-days', '一天一篇，寫今天的事', '寫字', { blocks: () => [p()] }),
  T('markdown', '原始碼', 'hash', '直接寫 Markdown 符號', '寫字', { blocks: () => [p()], source: true }),

  T('voice', '錄音', 'mic', '先錄下來，再補幾句', '用說的、用拍的', { blocks: () => [newBlock('audio'), p()] }),
  T('image', '照片', 'image', '放圖，旁邊寫說明', '用說的、用拍的', { blocks: () => [newBlock('image'), p()] }),
  T('video', '影片', 'video', '邊看邊記，點時間跳回去', '用說的、用拍的', { blocks: () => [newBlock('video'), p()] }),
  T('ink', '手寫', 'pen-tool', '用筆或手指寫', '用說的、用拍的', { blocks: () => [newBlock('ink', { h: 560 })] }),

  T('meeting', '會議', 'users', '討論、決定、接下來誰做', '照格子填', { title: () => `${+today().slice(5, 7)}/${+today().slice(8)} 會議`, blocks: () => [h('討論了什麼'), b('bullet'), h('決定'), b('bullet'), h('接下來要做'), b('checkbox')] }),
  T('lesson', '上課', 'graduation-cap', '左邊重點、右邊筆記、下面總結', '照格子填', { blocks: () => [newBlock('columns', { cols: [{ w: 32, blocks: [h('重點、問題'), b('bullet')] }, { w: 68, blocks: [h('筆記'), p()] }] }), b('callout', '**用一句話總結：**', { tone: 'tip' })] }),
  T('reading', '讀書', 'book-open', '劃線的句子和自己的想法', '照格子填', { blocks: () => [h('想記住的句子'), b('quote'), h('我的想法'), p(), h('之後想查的'), b('bullet')], more: () => ({ reading: { author: '', now: 0, total: 0 } }) }),
  T('creative', '點子', 'lightbulb', '把一個想法想清楚', '照格子填', { blocks: () => [b('callout', '**一句話說完：**', { tone: 'idea' }), h('它長什麼樣子'), p(), h('為什麼有趣'), b('bullet'), h('最小的第一步'), b('checkbox')] }),

  T('mindmap', '心智圖', 'network', '從中間往外長', '圖和表', { blocks: () => [newBlock('mindmap', { content: '- 主題\n  - 想法一\n  - 想法二\n  - 想法三' }), p()] }),
  T('sheet', '表格', 'table', '一格一格填，可以排序', '圖和表', { blocks: () => [newBlock('table', { rows: [['', '', ''], ['', '', ''], ['', '', ''], ['', '', '']] }), p()] }),
  T('code', '程式碼', 'code', '會上色，可以直接執行', '圖和表', { blocks: () => [newBlock('code', { lang: 'js' }), p()] }),
  T('smart', '自動更新', 'refresh-cw', '把待辦、日程拉進來，永遠是最新的', '圖和表', { title: () => '這一週', blocks: () => [h('要做的事'), newBlock('dataview', { source: { kind: 'task' }, view: 'list' }), h('排好的日程'), newBlock('dataview', { source: { kind: 'event' }, view: 'calendar' }), h('想法'), p()] }),
  T('canvas', '畫布', 'frame', '隨意擺放，畫線連起來', '圖和表', { module: 'canvas' })
];
const by = new Map(NOTE_TYPES.map((t) => [t.id, t])); by.set('block_document', by.get('normal'));
export const typeInfo = (o) => by.get(o?.type) || by.get('normal');
export const startOf = (id) => { const t = by.get(id) || by.get('normal'); return { blocks: t.blocks || (() => [p()]), title: t.title, more: t.more }; };

// 寫不出來時換一個問題
export const PROMPTS = {
  journal: ['今天最想記住的一件事是什麼？', '有什麼讓你笑了？', '今天花最多力氣在哪裡？', '有沒有想感謝的人？', '如果今天可以重來一次，想改哪個小地方？', '現在身體感覺怎麼樣？', '明天最想先做哪一件？', '今天學到什麼？', '看到、聽到、吃到什麼好的？', '有什麼事一直放在心上？'],
  creative: ['如果只能留下一個特色，會留哪個？', '誰會第一個喜歡它？為什麼？', '反過來做會怎樣？', '把它縮小十倍，還成立嗎？', '拿掉文字，別人看得懂嗎？', '它的缺點可不可以變成特色？', '如果明天就要給人看，會先做哪一塊？', '把兩個不相干的東西放在一起會怎樣？'],
  reading: ['作者最想說服你的是哪一點？', '你不同意的地方在哪？', '這和你經歷過的哪件事很像？', '如果只能推薦一章給朋友，是哪一章？', '讀完之後，想做的第一件事是什麼？'],
  lesson: ['用自己的話說一次，會怎麼講？', '考試最可能考哪裡？', '哪一段還不太懂？先寫下來再問。', '它和上一堂課的哪個部分有關？']
};
