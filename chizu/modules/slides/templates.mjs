// 範本：每一張都寫好「這裡該放什麼」，直接改字就能用。數字和日期留空，不放編出來的內容。
import { newSlide as N, metaOf } from './model.mjs';
import { today, fmtDate } from '../../core/time.mjs';

const T = (id, title, desc, icon, theme, make, more = {}) => ({ id: 'slides.' + id, title, desc, icon, kind: 'slides', group: '簡報', theme, vars: more.vars || [{ key: 'title', label: '標題', type: 'text' }, { key: 'by', label: '名字', type: 'text' }], ...more, make: (v = {}) => { const slides = make({ title: '', by: '', date: fmtDate(today()), ...v }); return { kind: 'slides', title: v.title || title, slides, ratio: more.ratio || '16:9', look: { theme }, ...metaOf(slides) }; } });
const by = (v) => [v.by, v.date].filter(Boolean).join('\n');

export const list = [
  T('pitch', '提案', '說服別人點頭：問題、做法、時程、要花多少', 'presentation-chart', 'cream', (v) => [
    N('cover', { title: v.title || '提案名稱', sub: '一句話說完：為誰、解決什麼', by: by(v) }),
    N('bullets', { title: '現在遇到什麼問題', items: ['誰遇到、多久發生一次', '現在怎麼處理、要花多少時間', '再放著不管會怎樣'], notes: '先講一個真的發生過的例子，再講問題。' }),
    N('big', { title: '一個數字說明有多要緊', items: [{ t: '＿＿%', d: '寫清楚這個數字代表什麼、從哪裡來' }] }),
    N('steps', { title: '我們打算怎麼做', items: [{ t: '第一步', d: '做什麼，做完會看到什麼' }, { t: '第二步', d: '誰負責，需要誰配合' }, { t: '第三步', d: '怎麼知道有用' }] }),
    N('compare', { title: '做和不做的差別', heads: ['照現在這樣', '照這個提案'], items: [{ t: '每個月要花多少時間或錢', c: 0 }, { t: '最常出錯的地方', c: 0 }, { t: '省下多少', c: 1 }, { t: '多得到什麼', c: 1 }] }),
    N('timeline', { title: '時程', items: [{ w: '第 1 週', t: '開始', d: '確認範圍和人' }, { w: '第 3 週', t: '先做一小塊', d: '找一組人試用' }, { w: '第 6 週', t: '看結果', d: '決定要不要擴大' }] }),
    N('table', { title: '要花多少', table: { rows: [['項目', '金額', '說明'], ['人力', '', ''], ['設備或軟體', '', ''], ['合計', '', '']], head: true } }),
    N('bullets', { title: '今天需要你決定的事', items: ['同意先試做一小塊', '指定一個人一起看結果', '下次什麼時候再討論'] }),
    N('thanks', { title: '謝謝，歡迎提問', sub: '', items: ['聯絡方式'] })
  ]),
  T('weekly', '週報', '這週做了什麼、卡在哪、下週要做什麼', 'calendar-check', 'grid', (v) => [
    N('cover', { title: v.title || '本週進度', sub: v.date, by: v.by }),
    N('bullets', { title: '這週完成的', items: ['做完的事，加上結果', '做完的事，加上結果', '做完的事，加上結果'] }),
    N('two', { title: '還在進行', heads: ['照計畫走', '卡住了'], items: [{ t: '哪件事、做到幾成', c: 0 }, { t: '預計哪天完成', c: 0 }, { t: '哪件事、為什麼卡住', c: 1 }, { t: '需要誰幫忙', c: 1 }] }),
    N('chart', { title: '這幾週的數字', sub: '用一句話說這張圖要看什麼', table: { rows: [['週', '數值'], ['前三週', ''], ['前兩週', ''], ['上週', ''], ['這週', '']], head: true }, chart: { type: 'bar' } }),
    N('timeline', { title: '下週計畫', items: [{ w: '週一', t: '要做的事' }, { w: '週三', t: '要做的事' }, { w: '週五', t: '要交的東西' }] }),
    N('bullets', { title: '要大家幫忙的', items: ['需要決定的事', '需要的資料或權限'] })
  ]),
  T('book', '讀書報告', '一本書講什麼、你怎麼想、帶走什麼', 'book-open', 'page', (v) => [
    N('cover', { title: v.title || '書名', sub: '作者', by: by(v) }),
    N('bullets', { title: '這本書在講什麼', items: ['作者想回答的問題', '他的答案', '寫給誰看的'] }),
    N('quote', { items: [{ t: '抄一句你畫線的句子。', d: '第＿頁' }], notes: '說說為什麼是這一句。' }),
    N('bullets', { title: '三個重點', items: ['第一個重點', { t: '書裡的例子', lv: 1 }, '第二個重點', { t: '書裡的例子', lv: 1 }, '第三個重點', { t: '書裡的例子', lv: 1 }] }),
    N('compare', { title: '我同意的，和我不太同意的', heads: ['同意', '不太同意'], items: [{ t: '哪一個說法、為什麼', c: 0 }, { t: '自己遇過的例子', c: 0 }, { t: '哪一個說法、為什麼', c: 1 }, { t: '我會怎麼改', c: 1 }] }),
    N('bullets', { title: '讀完之後我會做的事', items: ['從明天開始可以做的一件事', '想再找來讀的書'] }),
    N('thanks', { title: '想問大家的問題', sub: '如果是你，你會怎麼選？' })
  ]),
  T('class', '課堂發表', '報告、專題、論文口試，有章節目錄', 'chalkboard-teacher', 'paper', (v) => [
    N('cover', { title: v.title || '題目', sub: '課程名稱', by: [v.by || '組員', v.date].join('\n') }),
    N('section', { title: '研究動機' }),
    N('bullets', { title: '為什麼想做這個題目', items: ['看到什麼現象', '已經有人研究過什麼', '還沒有人回答的問題'] }),
    N('quote', { items: [{ t: '用一句話寫下研究問題。', d: '' }] }),
    N('section', { title: '方法' }),
    N('steps', { title: '怎麼做的', items: [{ t: '對象', d: '找了誰、多少人' }, { t: '工具', d: '問卷、訪談、實驗…' }, { t: '分析', d: '怎麼整理資料' }] }),
    N('section', { title: '結果' }),
    N('chart', { title: '主要結果', sub: '圖要看哪裡，用一句話講完', table: { rows: [['組別', '數值'], ['A', ''], ['B', ''], ['C', '']], head: true }, chart: { type: 'bar' } }),
    N('two', { title: '討論', heads: ['為什麼會這樣', '這份研究的限制'], items: [{ t: '和之前的研究一樣或不一樣', c: 0 }, { t: '可能的原因', c: 0 }, { t: '樣本', c: 1 }, { t: '方法', c: 1 }] }),
    N('section', { title: '結論' }),
    N('bullets', { title: '結論', items: ['回答一開始的問題', '可以怎麼用', '接下來想做的'] }),
    N('bullets', { title: '參考資料', items: ['作者（年份）。篇名。期刊名，卷（期），頁碼。'] }),
    N('thanks', { title: '謝謝聆聽', sub: '歡迎提問' })
  ]),
  T('portfolio', '作品集', '介紹自己和三件作品，圖是主角', 'images', 'grid', (v) => [
    N('cover', { title: v.title || '作品集', sub: '你做什麼的，一句話', by: [v.by, v.date.slice(0, 5)].filter(Boolean).join('\n') }),
    N('image', { title: '關於我', items: ['現在在做什麼', '擅長的三件事', '在找什麼樣的合作'], pics: [] }),
    N('photo', { title: '作品一', sub: '年份・類型' }),
    N('image', { title: '這件作品要解決什麼', items: ['委託人或起因', '我負責的部分', '最難的地方，怎麼過的'], side: 'left' }),
    N('gallery', { title: '過程' }),
    N('photo', { title: '作品二', sub: '年份・類型' }),
    N('gallery', { title: '細節' }),
    N('table', { title: '其他作品', table: { rows: [['年份', '名稱', '我做的部分'], ['', '', ''], ['', '', ''], ['', '', '']], head: true } }),
    N('thanks', { title: '一起做點什麼吧', sub: '', items: ['信箱', '網站'] })
  ]),
  T('game', '遊戲企劃', '一頁一頁把遊戲想清楚：玩法、角色、時程', 'game-controller', 'night', (v) => [
    N('cover', { title: v.title || '遊戲名稱', sub: '一句話介紹：你是誰，要做什麼', by: by(v) }),
    N('table', { title: '基本資料', table: { rows: [['項目', '內容'], ['類型', ''], ['平台', ''], ['一局多久', ''], ['給誰玩', '']], head: true } }),
    N('quote', { items: [{ t: '玩家玩完之後，會跟朋友說什麼？', d: '' }] }),
    N('steps', { title: '核心玩法', items: [{ t: '做什麼', d: '玩家最常按的那個動作' }, { t: '得到什麼', d: '馬上看得到的回饋' }, { t: '變強或變難', d: '下一輪有什麼不一樣' }] }),
    N('two', { title: '世界與角色', heads: ['世界', '主角'], items: [{ t: '在哪裡、什麼時代', c: 0 }, { t: '跟現實最不一樣的一條規則', c: 0 }, { t: '想要什麼', c: 1 }, { t: '怕什麼', c: 1 }] }),
    N('gallery', { title: '畫面參考' }),
    N('compare', { title: '和像的遊戲比', heads: ['一樣的地方', '不一樣的地方'], items: [{ t: '哪一款、哪個部分', c: 0 }, { t: '為什麼要保留', c: 0 }, { t: '我們多做了什麼', c: 1 }, { t: '我們故意不做什麼', c: 1 }] }),
    N('timeline', { title: '時程', items: [{ w: '第 1 月', t: '能玩的雛形', d: '只做核心玩法' }, { w: '第 3 月', t: '第一關', d: '美術和音樂放進來' }, { w: '第 5 月', t: '找人試玩', d: '看他們卡在哪' }, { w: '第 8 月', t: '上架' }] }),
    N('bullets', { title: '最擔心的事', items: ['最可能做不完的部分', '備案是什麼'] }),
    N('thanks', { title: '想聽你的想法', items: ['聯絡方式'] })
  ]),
  T('trip', '旅行回顧', '照片、路線、花費和下次還想去的地方', 'suitcase', 'memo', (v) => [
    N('cover', { title: v.title || '去哪裡玩', sub: '幾天、和誰', by: v.date }),
    N('timeline', { title: '走過的地方', items: [{ w: '第 1 天', t: '地點', d: '最記得的一件事' }, { w: '第 2 天', t: '地點', d: '最記得的一件事' }, { w: '第 3 天', t: '地點', d: '最記得的一件事' }] }),
    N('photo', { title: '最喜歡的一張', sub: '在哪裡拍的' }),
    N('gallery', { title: '一路上' }),
    N('big', { title: '這趟的數字', items: [{ t: '＿ 天', d: '玩了幾天' }, { t: '＿ 公里', d: '走了多遠' }, { t: '＿ 家', d: '吃了幾間店' }] }),
    N('bullets', { title: '一定要吃的', items: ['店名：點什麼', '店名：點什麼', '店名：點什麼'] }),
    N('two', { title: '下次', heads: ['還想再去', '可以跳過'], items: [{ t: '地點，和原因', c: 0 }, { t: '地點，和原因', c: 1 }] }),
    N('thanks', { title: '下一站去哪？' })
  ]),
  T('me', '自我介紹', '新班級、新工作、社群聚會都用得到', 'user', 'round', (v) => [
    N('cover', { title: v.title || (v.by ? `你好，我是${v.by}` : '你好，我是＿＿'), sub: '用一句話說你在做什麼' }),
    N('image', { title: '關於我', items: ['從哪裡來', '現在在做什麼', '怎麼叫我'] }),
    N('two', { title: '喜歡和不太行的', heads: ['喜歡', '不太行'], items: [{ t: '可以聊很久的話題', c: 0 }, { t: '週末會做的事', c: 0 }, { t: '不敢吃的東西', c: 1 }, { t: '容易搞混的事', c: 1 }] }),
    N('timeline', { title: '一路走來', items: [{ w: '小時候', t: '想當什麼' }, { w: '念書時', t: '最投入的一件事' }, { w: '現在', t: '正在做的事' }] }),
    N('bullets', { title: '可以找我幫忙的事', items: ['會做的事', '有興趣一起做的事'] }),
    N('thanks', { title: '很高興認識你', items: ['怎麼找到我'] })
  ]),
  T('lesson', '教一堂課', '目標、示範、練習到回家作業', 'chalkboard', 'round', (v) => [
    N('cover', { title: v.title || '這堂課的名字', sub: '學完會什麼', by: v.by }),
    N('bullets', { title: '今天會學到', items: ['第一件事', '第二件事', '第三件事'] }),
    N('quote', { items: [{ t: '先問大家一個問題。', d: '想一分鐘，再和旁邊的人說' }] }),
    N('steps', { title: '一步一步來', items: [{ t: '看', d: '示範一次' }, { t: '跟著做', d: '大家一起做' }, { t: '自己做', d: '不看步驟試一次' }] }),
    N('bullets', { title: '容易搞錯的地方', items: ['錯的作法', { t: '為什麼不行', lv: 1 }, '對的作法', { t: '怎麼記', lv: 1 }] }),
    N('bullets', { title: '練習', items: [{ t: '題目一', n: 1 }, { t: '題目二', n: 1 }, { t: '題目三', n: 1 }] }),
    N('bullets', { title: '帶回家的', items: ['作業', '下次上課前要準備的東西'] })
  ]),
  T('story', '直式圖文', '9:16，發限時動態或在手機上看', 'device-mobile', 'block', (v) => [
    N('cover', { title: v.title || '一句話標題', sub: '為什麼要看下去', by: v.by }),
    N('bullets', { title: '第一個重點', items: ['一頁只講一件事', '句子短一點'] }),
    N('big', { title: '', items: [{ t: '＿＿', d: '一個讓人停下來的數字' }] }),
    N('photo', { title: '放一張圖', sub: '圖說' }),
    N('quote', { items: [{ t: '最想讓人記住的一句。', d: '' }] }),
    N('thanks', { title: '記得存起來', sub: '下次用得到' })
  ], { ratio: '9:16' })
];
export const templateOf = (id) => list.find((t) => t.id === id || t.id === 'slides.' + id);
