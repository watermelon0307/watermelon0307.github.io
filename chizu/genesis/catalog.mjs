// 元件目錄：每一種元件叫什麼、有哪些屬性、會發生什麼事件。只有資料，沒有畫面（畫面在 kit/），Node 也能讀。
// 檢查規格、編輯器的屬性面板、給模型看的說明都從這裡來，所以加元件時這裡和 kit/ 要一起加。
//   屬性型別 text longtext number toggle select icon tone color image file page dialog action table field fields options items code json date
//   kids：可以放東西進去　data：'list' 要一份清單、'value' 可以算成一個數字、'chart' 圖表　bind：輸入的值要放在哪　make()：拖進來時的樣子
export const TONES = [['', '跟主題'], ['cheese', '起司黃'], ['caramel', '焦糖橘'], ['taro', '芋泥紫'], ['matcha', '抹茶綠'], ['strawberry', '草莓粉'], ['sea', '海鹽藍'], ['cocoa', '可可'], ['red', '紅'], ['gray', '灰']];
export const KIT_GROUPS = [['basic', '基本'], ['layout', '版面'], ['nav', '導覽'], ['input', '輸入'], ['data', '資料'], ['chart', '圖表'], ['media', '影音與檔案'], ['fun', '互動'], ['ai', '芝芝']];
const all = new Map();
const opt = (...l) => l.map((x) => (Array.isArray(x) ? { v: x[0], label: x[1] } : { v: x, label: String(x) }));
const p = (id, label, type, def, more) => ({ id, label, type, ...(def === undefined ? null : { default: def }), ...more });
const pick = (id, label, options, def, more) => p(id, label, 'select', def, { options: opt(...options), ...more });
const T = (id, label, def, more) => p(id, label, 'text', def, more), L = (id, label, def, more) => p(id, label, 'longtext', def, more), N = (id, label, def, more) => p(id, label, 'number', def, more), B = (id, label, def = false, more) => p(id, label, 'toggle', def, more), I = (id = 'icon', label = '圖示', def) => p(id, label, 'icon', def), TONE = p('tone', '顏色', 'tone', '');
const LABEL = T('label', '標籤', ''), HINT = T('hint', '說明', '', { adv: true }), REQ = B('required', '一定要填', false, { adv: true }), GAP = pick('gap', '間距', [[0, '沒有'], [4, '4'], [8, '8'], [12, '12'], [16, '16'], [24, '24'], [32, '32']], 12);
const TITLE = T('title', '標題', ''), EMPTY = T('empty', '沒有資料時說', '', { adv: true });
/** 剛放進畫面時的示範選項；綁到有選項的欄位時編輯器會拿掉 */
export const SAMPLE_OPTIONS = ['選項一', '選項二', '選項三'];
const OPTIONS = p('options', '選項', 'options', undefined, { hint: '綁到資料欄位時可以不填，會用欄位的選項' });
const CLICK = { id: 'click', name: '點一下' }, CHANGE = { id: 'change', name: '改了' }, DONE = { id: 'done', name: '完成' };
const C = (group, type, name, icon, props = [], more = {}) => { all.set(type, { type, name, icon, group, props, events: [], ...more }); };
const input = (type, name, icon, props, more) => C('input', type, name, icon, [LABEL, ...props, HINT, REQ], { bind: true, events: [CHANGE], ...more });

// ---------- 基本 ----------
C('basic', 'heading', '標題', 'heading', [T('text', '文字', '標題'), T('sub', '下面的小字', ''), pick('level', '大小', [[1, '特大'], [2, '大'], [3, '中'], [4, '小']], 2)]);
C('basic', 'text', '文字', 'type', [L('text', '文字', '寫點什麼'), pick('size', '大小', [['l', '大'], ['m', '一般'], ['s', '小'], ['x', '很小']], 'm'), B('bold', '粗體'), N('lines', '最多幾行', undefined, { adv: true })], { keywords: '段落 內文 label' });
C('basic', 'markdown', 'Markdown', 'file-text', [L('text', '內容', '**重點**寫在這裡\n\n- 第一點\n- 第二點')], { keywords: '富文字 rich text' });
C('basic', 'image', '圖片', 'image', [p('src', '圖片', 'image'), T('alt', '圖片說明', '', { hint: '給看不到圖的人' }), pick('ratio', '比例', [['', '原本的'], ['1/1', '方形'], ['4/3', '4:3'], ['16/9', '16:9'], ['3/4', '直的 3:4'], ['2/3', '海報 2:3']], ''), pick('fit', '放法', [['cover', '填滿'], ['contain', '完整放進去']], 'cover'), T('caption', '圖說', '', { adv: true }), B('zoom', '點了放大')], { events: [CLICK], keywords: '照片 photo picture' });
C('basic', 'icon', '圖示', 'shapes', [I('icon', '圖示', 'star'), N('size', '大小', 28), TONE], { events: [CLICK] });
C('basic', 'button', '按鈕', 'mouse-pointer-click', [T('text', '文字', '按鈕'), I(), pick('kind', '樣子', [['primary', '主要'], ['soft', '一般'], ['plain', '純文字'], ['danger', '刪除類']], 'soft'), pick('size', '大小', [['s', '小'], ['m', '中'], ['l', '大']], 'm'), B('block', '佔滿整行'), B('submit', '送出表單', false, { adv: true, hint: '放在表單裡時，按了就送出' }), T('disabled', '不能按的條件', '', { adv: true, placeholder: '{{vars.q == ""}}' })], { events: [CLICK] });
C('basic', 'iconbutton', '圖示按鈕', 'circle-plus', [I('icon', '圖示', 'heart'), T('label', '名稱', '收藏', { hint: '滑過和螢幕閱讀器會用到' }), T('badge', '右上角的數字', '', { adv: true }), T('on', '亮起來的條件', '', { adv: true })], { events: [CLICK] });
C('basic', 'link', '連結', 'link', [T('text', '文字', '看更多'), T('url', '網址', '', { placeholder: 'https://' }), p('page', '或換到哪一頁', 'page')], { events: [CLICK] });
C('basic', 'badge', '標籤', 'tag', [T('text', '文字', '標籤'), I(), TONE], { events: [CLICK] });
C('basic', 'tags', '一組標籤', 'tags', [T('items', '標籤', '{{item.tags}}', { hint: '用頓號分開，或給一份清單' }), TONE], { events: [CLICK] });
C('basic', 'avatar', '頭像', 'circle-user', [T('name', '名字', '芝芝'), p('src', '照片', 'image'), T('sub', '下面的小字', ''), N('size', '大小', 40)], { events: [CLICK] });
C('basic', 'note', '提示框', 'info', [L('text', '文字', '這裡放一句提醒'), pick('kind', '種類', [['info', '說明'], ['ok', '成功'], ['warn', '注意'], ['bad', '錯誤']], 'info')]);
C('basic', 'quote', '引言', 'quote', [L('text', '文字', '你走過的路，都算數。'), T('by', '出處', '')]);
C('basic', 'code', '程式碼', 'code-xml', [L('text', '內容', 'console.log("嗨")'), T('lang', '語言', '')]);
C('basic', 'divider', '分隔線', 'minus', [T('label', '中間的字', '')]);
C('basic', 'spacer', '留白', 'move-vertical', [N('size', '高度', 16)]);
C('basic', 'empty', '空狀態', 'inbox', [T('title', '標題', '還沒有東西'), T('text', '說明', ''), I('icon', '圖示', 'inbox'), pick('art', '插圖', [['', '用圖示'], ['read', '芝芝看書'], ['cheese', '芝芝抱起司'], ['create', '芝芝在創作'], ['idle', '芝芝坐著'], ['rest', '芝芝休息'], ['happy', '開心的芝芝']], ''), T('action', '按鈕文字', '')], { events: [{ id: 'click', name: '按了按鈕' }] });
C('basic', 'facts', '資訊列', 'list', [p('items', '項目', 'items', [{ label: '名稱', value: '內容' }], { of: [T('label', '名稱'), T('value', '內容'), I()] }), pick('look', '排法', [['row', '左右'], ['grid', '兩欄'], ['stack', '上下']], 'row')], { keywords: '欄位 key value' });
C('basic', 'copy', '可複製的文字', 'copy', [T('text', '文字', 'CHIZU-2026'), LABEL]);

// ---------- 版面 ----------
const ALIGN = pick('align', '對齊', [['stretch', '撐滿'], ['start', '靠前'], ['center', '置中'], ['end', '靠後']], 'stretch');
C('layout', 'stack', '直排', 'rows-3', [GAP, ALIGN], { kids: true, keywords: 'column container 容器' });
C('layout', 'row', '橫排', 'columns-3', [GAP, pick('align', '上下對齊', [['start', '靠上'], ['center', '置中'], ['end', '靠下'], ['stretch', '撐滿']], 'center'), pick('justify', '左右分配', [['start', '靠左'], ['center', '置中'], ['end', '靠右'], ['between', '兩端']], 'start'), B('wrap', '放不下就換行', true)], { kids: true });
C('layout', 'grid', '格子', 'layout-grid', [N('cols', '一行幾格', undefined, { hint: '不填就看寬度自動排' }), N('min', '每格最窄', 150), GAP], { kids: true });
C('layout', 'card', '卡片', 'square', [TITLE, TONE, GAP], { kids: true, events: [CLICK] });
C('layout', 'section', '區段', 'panel-top', [T('title', '標題', '區段'), T('note', '旁邊的小字', ''), T('action', '右邊的按鈕', ''), GAP], { kids: true, events: [{ id: 'action', name: '按了右邊的按鈕' }] });
C('layout', 'tabs', '分頁籤', 'app-window', [p('items', '分頁', 'items', [{ label: '第一頁' }, { label: '第二頁' }], { of: [T('label', '名稱'), I()], hint: '裡面第幾個元件，就是第幾頁' })], { kids: true, bind: true, events: [CHANGE], make: () => ({ children: [{ type: 'stack', children: [] }, { type: 'stack', children: [] }] }) });
C('layout', 'fold', '摺疊', 'chevrons-down-up', [T('title', '標題', '點開看更多'), B('open', '一開始就打開')], { kids: true, events: [{ id: 'open', name: '打開' }] });
C('layout', 'carousel', '輪播', 'gallery-horizontal', [N('seconds', '幾秒換一張', 0, { hint: '0＝不自動換' }), B('dots', '下面的小點', true), pick('peek', '露出下一張', [['', '不要'], ['some', '一點點']], '')], { kids: true, data: 'list', events: [CHANGE] });
C('layout', 'split', '左右兩欄', 'columns-2', [pick('ratio', '比例', [['1:1', '一樣寬'], ['2:1', '左邊寬'], ['1:2', '右邊寬'], ['side', '右邊是窄欄']], '1:1'), GAP], { kids: true, make: () => ({ children: [{ type: 'stack', children: [] }, { type: 'stack', children: [] }] }) });
C('layout', 'scroll', '橫向滑動', 'move-horizontal', [N('size', '每個多寬', 160), GAP], { kids: true });
C('layout', 'hero', '大橫幅', 'gallery-thumbnails', [T('title', '標題', '歡迎回來'), T('sub', '小字', ''), p('image', '底圖', 'image'), T('action', '按鈕文字', ''), TONE], { events: [CLICK], keywords: 'banner 封面' });
C('layout', 'float', '浮動按鈕', 'circle-plus', [I('icon', '圖示', 'plus'), T('text', '文字', '新增')], { events: [CLICK], keywords: 'FAB 新增' });

// ---------- 導覽 ----------
const LINKS = (def) => p('items', '項目', 'items', def, { of: [T('label', '名稱'), I(), T('sub', '小字'), p('page', '換到哪一頁', 'page')] });
C('nav', 'menu', '選單', 'menu', [LINKS([{ label: '第一項', icon: 'house' }, { label: '第二項', icon: 'star' }]), pick('look', '樣子', [['list', '清單'], ['grid', '圖示格']], 'list')], { events: [CLICK] });
C('nav', 'navbar', '導覽列', 'panel-top-open', [T('title', '標題', '{{page.title}}'), B('back', '返回鍵', true), LINKS([])], { events: [CLICK] });
C('nav', 'tabbar', '底部列', 'panel-bottom', [LINKS([{ label: '首頁', icon: 'house' }, { label: '設定', icon: 'settings' }])], { events: [CLICK] });
C('nav', 'sidebar', '側欄', 'panel-left', [TITLE, LINKS([{ label: '首頁', icon: 'house' }, { label: '設定', icon: 'settings' }])], { events: [CLICK] });
C('nav', 'crumbs', '所在位置', 'chevrons-right', [LINKS([{ label: '首頁', page: 'home' }, { label: '{{page.title}}' }])], { events: [CLICK], keywords: 'breadcrumb 麵包屑' });
C('nav', 'steps', '步驟', 'list-ordered', [p('items', '步驟', 'items', [{ label: '選擇' }, { label: '填寫' }, { label: '完成' }], { of: [T('label', '名稱')] }), T('current', '現在第幾步', '1')], { events: [CLICK] });
C('nav', 'pager', '分頁', 'ellipsis', [T('total', '全部幾筆', '{{100}}'), N('size', '一頁幾筆', 10)], { bind: true, events: [CHANGE], keywords: 'pagination 換頁' });

// ---------- 輸入 ----------
const KINDS = [['text', '文字'], ['email', '信箱'], ['tel', '電話'], ['url', '網址'], ['password', '密碼']];
input('input', '單行輸入', 'text-cursor-input', [T('placeholder', '提示文字', ''), pick('kind', '內容', KINDS, 'text'), I()], { events: [CHANGE, { id: 'enter', name: '按了 Enter' }] });
input('textarea', '多行輸入', 'align-left', [T('placeholder', '提示文字', ''), N('rows', '高度（行）', 3)]);
input('richtext', '文章編輯', 'pen-line', [T('placeholder', '提示文字', '寫點什麼')], { keywords: '富文字編輯器 rich text editor' });
input('number', '數字輸入', 'hash', [N('min', '最小'), N('max', '最大'), T('unit', '單位', ''), T('placeholder', '提示文字', '', { adv: true })]);
input('stepper', '加減', 'diff', [N('min', '最小', 0), N('max', '最大'), N('step', '一次加多少', 1), T('unit', '單位', '')]);
input('select', '下拉選單', 'square-chevron-down', [OPTIONS, T('placeholder', '還沒選時', '選擇')]);
input('options', '選項格', 'grid-2x2', [OPTIONS, N('cols', '一行幾格', 3), B('multi', '可以選好幾個')]);
input('segment', '分段選擇', 'rectangle-ellipsis', [OPTIONS]);
input('radio', '單選', 'circle-dot', [OPTIONS]);
input('checks', '多選', 'list-checks', [OPTIONS]);
input('check', '勾選', 'square-check', [T('text', '文字', '我知道了')]);
input('toggle', '開關', 'toggle-right', [T('text', '文字', '開啟')]);
input('slider', '滑桿', 'sliders-horizontal', [N('min', '最小', 0), N('max', '最大', 100), N('step', '一格多少', 1), T('unit', '單位', '')]);
input('rating', '評分', 'star', [N('max', '幾顆', 5), pick('look', '圖形', [['star', '星星'], ['heart', '愛心'], ['cookie', '餅乾'], ['paw-print', '腳印']], 'star'), B('readonly', '只能看')]);
input('date', '日期', 'calendar', []); input('time', '時刻', 'clock', []); input('daterange', '日期區間', 'calendar-range', []);
input('color', '顏色', 'palette', []); input('iconpick', '選圖示', 'smile', []);
input('tagfield', '標籤輸入', 'hash', [T('placeholder', '提示文字', '加標籤'), T('suggest', '建議的標籤', '', { adv: true })]);
input('relation', '選一筆資料', 'link-2', [p('table', '從哪張表選', 'table'), B('multi', '可以選好幾筆')]);
input('upload', '上傳檔案', 'upload', [pick('accept', '收什麼', [['image/*', '圖片'], ['audio/*', '聲音'], ['video/*', '影片'], ['', '任何檔案'], ['.pdf', 'PDF'], ['.csv,.xlsx,.json', '表格']], 'image/*'), B('multi', '可以好幾個'), pick('look', '樣子', [['photo', '照片格'], ['drop', '一大塊'], ['button', '按鈕']], 'photo')]);
input('signature', '簽名', 'signature', [N('height', '高度', 160)]); input('draw', '手繪板', 'brush', [N('height', '高度', 280)]);
input('recorder', '錄音', 'mic', []); input('camera', '相機', 'camera', [pick('facing', '鏡頭', [['environment', '後面'], ['user', '前面']], 'environment')]); input('locate', '現在位置', 'locate', []);
C('input', 'form', '表單', 'clipboard-list', [p('table', '存到哪張表', 'table'), p('fields', '要填哪些', 'fields', undefined, { hint: '自己放輸入元件時不用選' }), T('record', '修改哪一筆', '', { placeholder: '{{params.id}}', adv: true }), T('submit', '送出按鈕', '儲存'), B('reset', '送出後清空', true, { adv: true })], { kids: true, events: [DONE, { id: 'submit', name: '送出時（取代直接存）' }] });
C('input', 'search', '搜尋', 'search', [T('placeholder', '提示文字', '搜尋')], { bind: true, events: [CHANGE] });
C('input', 'filter', '篩選', 'funnel', [p('table', '哪張表', 'table'), p('field', '用哪個欄位', 'field', undefined, { types: ['select', 'status', 'multi', 'tags'] }), T('all', '「全部」叫什麼', '全部'), B('count', '顯示幾筆'), pick('look', '樣子', [['chips', '標籤'], ['segment', '分段'], ['select', '下拉']], 'chips'), p('options', '自己的選項', 'options', undefined, { adv: true })], { bind: true, events: [CHANGE] });
C('input', 'sort', '排序', 'arrow-up-down', [OPTIONS], { bind: true, events: [CHANGE] });

// ---------- 資料 ----------
const ROW = [T('title', '標題', '{{item.title}}'), T('sub', '小字', ''), T('badge', '標籤', ''), p('image', '圖片', 'image')];
C('data', 'list', '清單', 'layout-list', [...ROW, I(), T('meta', '右邊的字', ''), pick('look', '樣子', [['plain', '一行一行'], ['card', '一張一張']], 'plain'), B('swipe', '可以左滑刪除', false, { adv: true }), EMPTY, N('page', '一次顯示幾筆', 50, { adv: true })], { kids: true, data: 'list', events: [CLICK], item: true, keywords: 'list 列表' });
C('data', 'cards', '卡片牆', 'gallery-vertical-end', [...ROW, T('rating', '評分', ''), pick('look', '樣子', [['poster', '海報'], ['photo', '照片'], ['card', '圖＋文字'], ['cover', '書封']], 'poster'), N('min', '每張最窄', 150), EMPTY, N('page', '一次顯示幾筆', 60, { adv: true })], { kids: true, data: 'list', events: [CLICK], item: true, keywords: 'gallery 圖庫 卡片格' });
C('data', 'repeat', '重複', 'repeat', [pick('dir', '方向', [['column', '往下'], ['row', '往右'], ['grid', '格子']], 'column'), N('min', '每格最窄', 160), GAP, EMPTY], { kids: true, data: 'list', events: [CLICK], item: true, desc: '每一筆都照裡面排的樣子畫一次' });
C('data', 'table', '表格', 'table', [p('show', '顯示哪些欄位', 'fields'), B('edit', '可以直接改', true), N('height', '高度', 0, { hint: '0＝跟著內容' })], { data: 'list', events: [CLICK], view: 'table' });
C('data', 'board', '看板', 'square-kanban', [p('group', '用哪個欄位分欄', 'field', undefined, { types: ['select', 'status'] }), p('show', '卡片上的欄位', 'fields'), N('height', '高度', 460)], { data: 'list', events: [CLICK], view: 'board' });
C('data', 'calendar', '日曆', 'calendar-days', [p('date', '日期欄位', 'field', undefined, { types: ['date', 'daterange', 'created'] }), T('title', '標題', '{{item.title}}')], { data: 'list', bind: true, events: [CLICK, { id: 'day', name: '點了某一天' }] });
C('data', 'timeline', '時間軸', 'history', [T('date', '日期', '{{item.createdAt}}'), T('title', '標題', '{{item.title}}'), T('text', '內容', ''), EMPTY], { data: 'list', events: [CLICK], item: true });
C('data', 'stat', '統計數字', 'hash', [T('label', '名稱', '全部'), T('value', '數字', '', { hint: '不填就用下面選的資料來算' }), T('unit', '單位', ''), I(), T('sub', '小字', ''), TONE], { data: 'value', events: [CLICK] });
C('data', 'stats', '一排數字', 'chart-no-axes-column', [p('items', '數字', 'items', [{ label: '全部', value: '0' }, { label: '完成', value: '0' }], { of: [T('label', '名稱'), T('value', '數字'), T('unit', '單位'), p('tone', '顏色', 'tone')] })], { events: [CLICK] });
C('data', 'progress', '進度條', 'chart-no-axes-gantt', [LABEL, T('value', '現在', '3'), T('max', '目標', '10'), T('unit', '單位', ''), TONE], { data: 'value' });
C('data', 'ring', '進度環', 'circle-gauge', [LABEL, T('value', '現在', '3'), T('max', '目標', '10'), N('size', '大小', 96), TONE], { data: 'value' });
C('data', 'detail', '一筆資料', 'file-text', [p('table', '哪張表', 'table'), T('record', '哪一筆', '{{params.id}}'), p('fields', '顯示哪些欄位', 'fields'), B('edit', '可以直接改', true), B('title', '顯示標題', true)], { keywords: 'record 詳細 明細' });
C('data', 'field', '一個欄位', 'text-select', [p('field', '欄位', 'field'), B('edit', '可以直接改'), B('label', '顯示欄位名稱', true)], { desc: '放在「重複」或清單裡，顯示這一筆的某個欄位' });
C('data', 'todo', '打勾清單', 'list-todo', [p('done', '打勾的欄位', 'field', undefined, { types: ['check', 'status', 'select'] }), T('add', '新增列的提示', '加一件事'), T('sub', '小字', ''), B('hide', '做完的收起來'), EMPTY], { data: 'list', events: [DONE, CLICK], item: true });
C('data', 'habit', '打卡', 'calendar-check', [p('date', '日期欄位', 'field', undefined, { types: ['date'] }), T('text', '按鈕文字', '今天做到了'), N('weeks', '顯示幾週', 5), TONE], { data: 'list', events: [DONE] });
C('data', 'ranking', '排行榜', 'trophy', [T('title', '標題', '{{item.title}}'), p('field', '比哪個數字', 'field', undefined, { types: ['number', 'currency', 'rating', 'progress', 'percent', 'vote', 'duration', 'formula'] }), T('unit', '單位', ''), N('top', '列幾名', 10)], { data: 'list', events: [CLICK], item: true });
C('data', 'relgraph', '關係圖', 'waypoints', [p('table', '哪張表', 'table'), p('field', '用哪個關聯', 'field', undefined, { types: ['relation', 'person'] }), N('height', '高度', 360)], { events: [CLICK], keywords: '人物關係 圖譜 graph' });
C('data', 'mindmap', '心智圖', 'network', [L('text', '大綱', '主題\n  第一點\n  第二點'), N('height', '高度', 340)], { bind: true, events: [CHANGE] });

// ---------- 圖表 ----------
const AXIS = [T('x', '名稱欄', '', { adv: true, hint: '自己給清單時才要填' }), T('y', '數字欄', '', { adv: true })], UNIT = T('unit', '單位', '');
const chart = (type, name, icon, props = [], more) => C('chart', type, name, icon, [TITLE, ...props, UNIT, ...AXIS], { data: 'chart', events: [{ id: 'click', name: '點了某一塊' }], ...more });
chart('bar', '長條圖', 'chart-column', [pick('sort', '排序', [['', '照原本'], ['desc', '大到小'], ['asc', '小到大']], ''), B('horizontal', '橫的')]); chart('line', '折線圖', 'chart-line', [N('target', '目標線')]); chart('area', '面積圖', 'chart-area'); chart('donut', '圓餅圖', 'chart-pie');
chart('radar', '雷達圖', 'radar'); chart('scatter', '散佈圖', 'chart-scatter', [p('fx', '橫軸欄位', 'field'), p('fy', '縱軸欄位', 'field')]); chart('heatmap', '日曆熱度圖', 'grid-3x3'); chart('treemap', '方塊圖', 'layout-dashboard'); chart('funnel', '漏斗圖', 'filter');
C('chart', 'gauge', '儀表', 'gauge', [TITLE, T('value', '現在', '65'), N('min', '最小', 0), N('max', '最大', 100), UNIT], { data: 'value' });
C('chart', 'spark', '小趨勢線', 'activity', [T('values', '數字', '3,5,4,8,6,9', { hint: '用逗號分開，或給一份清單' }), LABEL, TONE], { data: 'chart' });

// ---------- 影音與檔案 ----------
C('media', 'video', '影片', 'clapperboard', [p('src', '影片', 'file', undefined, { hint: '檔案、影片網址或 YouTube 連結' }), T('title', '標題', ''), B('loop', '重複播放')], { events: [DONE] });
C('media', 'audio', '音樂播放器', 'music', [p('src', '聲音', 'file'), T('title', '曲名', '曲名'), T('by', '演出者', ''), p('cover', '封面', 'image')], { data: 'list', events: [DONE], keywords: '音頻 歌曲 播放清單 player' });
C('media', 'gallery', '相簿', 'images', [T('images', '圖片', '{{item.photos}}', { hint: '給一份圖片清單，或用下面的資料' }), N('min', '每張最窄', 110), pick('ratio', '比例', [['1/1', '方形'], ['4/3', '4:3'], ['3/4', '直的'], ['', '原本的']], '1/1'), EMPTY], { data: 'list', events: [CLICK] });
C('media', 'model3d', '3D 模型', 'box', [p('src', '模型檔', 'file', undefined, { hint: 'STL、OBJ、GLB' }), N('height', '高度', 300), B('spin', '自己慢慢轉', true), p('color', '顏色', 'color')], { keywords: '3d 三維 模型' });
C('media', 'map', '地圖', 'map', [p('field', '地點欄位', 'field', undefined, { types: ['location'] }), T('title', '圖釘的名字', '{{item.title}}'), T('center', '中心', '', { placeholder: '25.03,121.56', adv: true }), N('height', '高度', 300)], { data: 'list', events: [CLICK], desc: '離線的世界地圖，適合標城市與國家；看不到街道' });
C('media', 'embed', '內嵌網頁', 'globe', [T('url', '網址', '', { placeholder: 'https://' }), N('height', '高度', 360), T('title', '說明', '內嵌的網頁')]);
C('media', 'qr', 'QR 碼', 'qr-code', [T('text', '內容', 'https://'), N('size', '大小', 180), T('caption', '下面的字', '')]);
C('media', 'compare', '前後對比', 'square-split-horizontal', [p('before', '之前', 'image'), p('after', '之後', 'image'), T('labels', '兩邊的字', '之前,之後')]);
C('media', 'file', '檔案', 'paperclip', [p('src', '檔案', 'file'), T('name', '顯示的名稱', '')], { events: [CLICK] });

// ---------- 互動 ----------
C('fun', 'timer', '計時器', 'timer', [pick('mode', '種類', [['down', '倒著數'], ['up', '碼表']], 'down'), N('minutes', '幾分鐘', 25), T('label', '名稱', ''), B('sound', '時間到出聲', true)], { events: [DONE, { id: 'start', name: '開始' }] });
C('fun', 'countdown', '倒數日', 'hourglass', [T('date', '哪一天', '', { placeholder: '2027-01-01' }), T('title', '名稱', '新的一年'), TONE], { events: [DONE] });
C('fun', 'clock', '時鐘', 'clock', [pick('look', '樣子', [['digital', '數字'], ['analog', '指針']], 'digital'), B('seconds', '顯示秒'), T('tz', '時區', '', { adv: true, placeholder: 'Asia/Tokyo' })]);
C('fun', 'wheel', '轉盤', 'loader-pinwheel', [T('items', '項目', '火鍋、壽司、咖哩、麵包', { hint: '用頓號分開，或給一份清單' }), T('text', '按鈕文字', '轉一下')], { data: 'list', bind: true, events: [DONE] });
C('fun', 'dice', '骰子', 'dices', [N('count', '幾顆', 2), pick('sides', '幾面', [[4, '4'], [6, '6'], [8, '8'], [10, '10'], [12, '12'], [20, '20']], 6)], { bind: true, events: [DONE] });
C('fun', 'lots', '抽籤', 'ticket', [T('items', '籤', '大吉、中吉、小吉、再等等'), T('text', '按鈕文字', '抽一支'), B('once', '抽過的不再出現')], { data: 'list', bind: true, events: [DONE] });
C('fun', 'flip', '翻牌卡', 'square-stack', [T('front', '正面', '{{item.title}}'), T('back', '背面', '{{item.answer}}'), B('buttons', '記得／忘記按鈕', true)], { data: 'list', events: [{ id: 'good', name: '按了記得' }, { id: 'bad', name: '按了忘記' }, DONE], item: true, keywords: '單字卡 flashcard' });
C('fun', 'quiz', '測驗', 'circle-help', [p('items', '題目', 'items', [{ q: '起司是用什麼做的？', a: '牛奶', b: '豆漿', c: '椰漿', answer: 'a' }], { of: [T('q', '題目'), T('a', '選項一'), T('b', '選項二'), T('c', '選項三'), T('d', '選項四'), pick('answer', '答案', [['a', '一'], ['b', '二'], ['c', '三'], ['d', '四']], 'a')] })], { events: [DONE, { id: 'answer', name: '答了一題' }] });
C('fun', 'counter', '計數器', 'tally-5', [LABEL, N('step', '一次加多少', 1), T('unit', '單位', ''), N('target', '目標')], { bind: true, events: [CHANGE, DONE] });
C('fun', 'poll', '投票', 'vote', [T('question', '問題', '週末想做什麼？'), T('items', '選項', '看電影、爬山、在家')], { bind: true, events: [CHANGE] });
C('fun', 'game', '遊戲畫布', 'gamepad-2', [pick('kind', '玩法', [['catch', '接東西'], ['snake', '貪吃蛇'], ['pairs', '翻牌配對'], ['bricks', '打磚塊']], 'catch'), T('player', '主角', '🐱'), T('good', '要接的', '🧀、🍞'), T('bad', '要躲的', '🌶️'), N('seconds', '幾秒', 45), pick('speed', '速度', [['slow', '慢'], ['mid', '普通'], ['fast', '快']], 'mid'), N('height', '高度', 380)], { bind: true, events: [DONE, { id: 'score', name: '得分' }] });
C('fun', 'mascot', '芝芝', 'cat', [pick('state', '在做什麼', [['idle', '坐著'], ['happy', '開心'], ['read', '看書'], ['work', '工作'], ['cheese', '抱起司'], ['music', '聽音樂'], ['create', '創作'], ['rest', '休息'], ['think', '想事情']], 'idle'), N('size', '大小', 120), T('say', '說的話', '')], { events: [CLICK] });

// ---------- 芝芝 ----------
C('ai', 'chat', '聊天室', 'messages-square', [T('who', '誰說的', '{{item.who}}'), T('text', '內容', '{{item.title}}'), T('me', '我的名字', '我'), T('placeholder', '提示文字', '說點什麼'), N('height', '高度', 420)], { data: 'list', events: [{ id: 'send', name: '送出一句' }], item: true, desc: '一來一往的對話，存在資料表裡' });
C('ai', 'aichat', 'AI 對話', 'bot-message-square', [T('greeting', '開場白', '想聊什麼？'), L('prompt', '它是誰、怎麼回答', '你是這個應用的小助手，回答簡短、溫和。', { adv: true }), T('suggest', '建議的問題', '', { hint: '用頓號分開' }), N('height', '高度', 440)], { events: [{ id: 'answer', name: '回答完' }] });
C('ai', 'aitext', '芝芝幫你寫', 'sparkles', [T('text', '按鈕文字', '請芝芝寫'), L('prompt', '要寫什麼', '幫「{{item.title}}」寫一句介紹')], { bind: true, events: [DONE] });
C('ai', 'custom', '自訂元件', 'puzzle', [p('code', '程式', 'code', "// input.props、input.data、input.state 是現在的值；回傳要畫的元件\nconst n = input.state.n || 0;\nreturn [\n  { type: 'heading', props: { text: `按了 ${n} 下`, level: 3 } },\n  { type: 'button', props: { text: '再按一下' }, set: { n: n + 1 } }\n];"), p('props', '帶進去的值', 'json', {}, { adv: true })], { data: 'list', events: [{ id: 'click', name: '程式送出事件' }], desc: '自己寫程式算出要畫什麼。跑在隔離的環境，不能上網' });

// ---------- 第二批（畫面在 kit/more*.mjs、records.mjs、chart.mjs） ----------
const NUMS = ['number', 'currency', 'percent', 'rating', 'progress', 'duration'], CHOICE = ['select', 'status', 'multi', 'tags'], ADV = { adv: true }, F = (id, label, types, more) => p(id, label, 'field', undefined, { types, ...more }), H = (def, more) => N('height', '高度', def, { hint: def ? undefined : '0＝跟著內容', ...more });
C('basic', 'contact', '名片', 'contact', [T('title', '名字', '芝芝'), T('sub', '下面的小字', '起司店店長'), p('image', '照片', 'image'), T('phone', '電話', ''), T('email', 'Email', ''), T('address', '地址', ''), T('url', '網站', '')], { events: [CLICK], desc: '電話、信箱、地址點了就能用' });
C('basic', 'highlight', '螢光筆', 'highlighter', [L('text', '文字', '選一段字，再按「畫起來」。'), TONE], { bind: true, events: [CHANGE], keywords: '畫重點 標記 marker', desc: '重點存成 ==這樣== 的寫法' });
C('basic', 'announce', '公告', 'megaphone', [L('text', '公告（一行一則）', '今天也慢慢來\n記得喝水'), T('line', '資料的文字', '{{item.title}}', ADV), I('icon', '圖示', 'megaphone'), N('seconds', '幾秒換一則', 5), TONE], { data: 'list', item: true, events: [CLICK], keywords: '跑馬燈 輪播文字' });
C('layout', 'accordion', '手風琴', 'list-collapse', [p('items', '項目', 'items', [{ label: '怎麼開始？', text: '先新增第一筆資料。' }, { label: '資料放在哪裡？', text: '放在你的裝置上。' }], { of: [T('label', '標題'), L('text', '內容')], hint: '有選資料時改用資料的' }), T('title', '資料的標題', '{{item.title}}', ADV), T('text', '資料的內容', '', ADV), B('first', '第一個先打開', true)], { kids: true, data: 'list', item: true, events: [{ id: 'open', name: '打開一個' }], keywords: '常見問題 faq 收合' });
input('datetime', '日期和時間', 'calendar-clock', []);
input('month', '月份', 'calendar', [T('placeholder', '提示文字', '選月份')]);
input('weekdays', '星期幾', 'calendar-days', [], { keywords: '每週 重複' });
input('combobox', '可以打字的選單', 'text-cursor-input', [T('placeholder', '提示文字', '打字或挑一個'), OPTIONS, p('table', '或從這張表的名稱挑', 'table')], { keywords: '自動完成 建議' });
input('rangeslider', '範圍滑桿', 'sliders-horizontal', [N('min', '最小', 0), N('max', '最大', 100), N('step', '一格多少', 1), T('unit', '單位', '')], { keywords: '區間 從幾到幾' });
input('tel', '電話', 'phone', [T('placeholder', '提示文字', '0912-345-678')], { desc: '離開時自動加上分隔，旁邊可以直接撥' });
input('address', '地址', 'map-pin', [T('placeholder', '提示文字', '區、路名、門牌')]);
input('otp', '驗證碼格', 'rectangle-ellipsis', [N('length', '幾個字', 6), B('letters', '可以有英文')], { events: [CHANGE, DONE], keywords: 'pin 密碼格' });
input('mood', '心情', 'smile', [T('labels', '五個名稱', '很差、不太好、普通、不錯、很好')], { desc: '存成 1 到 5' });
input('likert', '量表題組', 'list-checks', [L('questions', '題目（一行一題）', '最近睡得好嗎？\n最近有力氣做想做的事嗎？'), T('scale', '選項', '從不、偶爾、有時、常常、總是'), B('total', '答完算總分', true)], { events: [CHANGE, DONE], keywords: '問卷 自評' });
input('slots', '預約時段', 'calendar-check-2', [T('from', '從', '09:00'), T('to', '到', '18:00'), N('step', '一格幾分鐘', 30), T('date', '哪一天', '', { hint: '給了今天，過去的時段就不能選' }), F('field', '已經有人的時段', ['time', 'text', 'date', ...CHOICE])], { data: 'list' });
input('seats', '選座位', 'armchair', [N('rows', '幾排', 5), N('cols', '一排幾個', 8), N('aisle', '走道在第幾個後面', 4), N('max', '最多選幾個', 0, { hint: '0＝不限' }), T('front', '前面寫什麼', '舞台'), F('field', '已經有人的座位', ['text', ...CHOICE])], { data: 'list' });
C('data', 'comments', '留言', 'message-square-text', [T('who', '誰說的', '{{item.who}}'), T('text', '內容', '{{item.title}}'), T('me', '我的名字', '我'), T('placeholder', '提示文字', '寫下留言'), EMPTY], { data: 'list', item: true, events: [{ id: 'send', name: '送出留言' }], desc: '每則有名字和時間，存在資料表裡' });
C('data', 'versus', '比較表', 'scale', [T('title', '名稱', '{{item.title}}'), p('image', '圖片', 'image'), p('fields', '比哪些欄位', 'fields'), N('max', '最多比幾個', 4), B('best', '標出最好的', true), EMPTY], { data: 'list', item: true, events: [CLICK], keywords: '規格 對照' });
C('data', 'pricing', '價目卡', 'badge-dollar-sign', [p('items', '方案', 'items', [{ label: '輕巧', price: 'NT$0', unit: '／月', text: '一個人用、三本筆記' }, { label: '標準', price: 'NT$90', unit: '／月', text: '不限筆記、全部主題、可以匯出', tag: '推薦' }], { of: [T('label', '名稱'), T('price', '價錢'), T('unit', '單位'), T('text', '包含什麼（用頓號分開）'), T('tag', '標籤')], hint: '有選資料時改用資料的' }), T('action', '按鈕文字', '選這個'), T('title', '資料的名稱', '{{item.title}}', ADV), T('price', '資料的價錢', '', ADV), T('unit', '資料的單位', '', ADV), T('text', '資料的內容', '', ADV), T('tag', '資料的標籤', '', ADV)], { data: 'list', item: true, bind: true, events: [CLICK, CHANGE], keywords: '方案 菜單' });
C('data', 'tagcloud', '標籤雲', 'tags', [F('field', '用哪個欄位', CHOICE), N('top', '最多幾個', 40), B('count', '顯示幾筆', true)], { data: 'list', bind: true, events: [CLICK, CHANGE], keywords: '文字雲' });
C('data', 'pivot', '交叉表', 'table-2', [F('rows', '左邊用', [...CHOICE, 'date', 'person', 'relation', 'text', 'check']), F('cols', '上面用', [...CHOICE, 'date', 'person', 'relation', 'check']), pick('bucket', '日期怎麼分', [['day', '每天'], ['week', '每週'], ['month', '每月'], ['year', '每年']], 'month'), pick('calc', '算什麼', [['count', '筆數'], ['sum', '加總'], ['avg', '平均'], ['min', '最小'], ['max', '最大']], 'count'), F('field', '算哪個欄位', NUMS), TONE, EMPTY], { data: 'list', events: [CLICK], keywords: '樞紐分析 pivot' });
C('data', 'trend', '跟上期比', 'trending-up', [T('label', '名稱', '這個月'), pick('by', '跟什麼比', [['day', '昨天'], ['week', '上週'], ['month', '上個月']], 'month'), F('date', '日期欄位', ['date']), T('unit', '單位', ''), B('less', '變少才是好事')], { data: 'value', events: [CLICK], keywords: '成長 變化 趨勢' });
C('data', 'cart', '明細', 'receipt-text', [T('title', '名稱', '{{item.title}}'), T('sub', '小字', ''), F('price', '價錢欄位', ['currency', 'number']), F('qty', '數量欄位', ['number']), T('unit', '錢的單位', '$'), B('edit', '可以改數量', true), T('action', '按鈕文字', ''), EMPTY], { data: 'list', item: true, events: [{ id: 'pay', name: '按了按鈕' }], keywords: '購物車 帳單 收據 合計' });
C('data', 'timetable', '週課表', 'calendar-range', [T('title', '課名', '{{item.title}}'), T('sub', '小字', ''), F('day', '星期欄位', [...CHOICE, 'text', 'number', 'date']), F('time', '節次或時間欄位', ['select', 'text', 'number', 'time']), EMPTY], { data: 'list', item: true, events: [CLICK, { id: 'empty', name: '點了空的格子' }], keywords: '課程表 班表' });
C('data', 'gantt', '甘特圖', 'chart-gantt', [F('date', '日期欄位', ['daterange', 'date']), F('end', '結束欄位', ['date'], ADV), F('parent', '上一層的欄位', ['relation'], ADV), H(420)], { data: 'list', events: [CLICK], view: 'gantt', keywords: '進度 時程 專案' });
C('data', 'tree', '樹狀選單', 'list-tree', [F('parent', '上一層的欄位', ['relation']), p('show', '後面的欄位', 'fields'), H(0)], { data: 'list', events: [CLICK], view: 'tree', keywords: '階層 目錄 分類' });
C('data', 'quadrant', '四象限', 'grid-2x2', [F('y', '上下看什麼', ['check', 'status', 'date', ...NUMS, 'select']), F('x', '左右看什麼', ['check', 'status', 'date', ...NUMS, 'select']), H(520)], { data: 'list', events: [CLICK], view: 'matrix', keywords: '重要 緊急 矩陣' });
C('data', 'wall', '貼圖牆', 'gallery-vertical-end', [F('cover', '圖片欄位', ['image', 'file']), p('show', '圖片下面的欄位', 'fields'), H(0)], { data: 'list', events: [CLICK], view: 'masonry', keywords: '瀑布流 照片牆 靈感' });
chart('stackbar', '堆疊長條', 'chart-column-stacked', [F('by', '每條再分', [...CHOICE, 'person', 'relation', 'check']), pick('look', '樣子', [['stack', '疊起來'], ['percent', '看比例'], ['side', '並排']], 'stack'), B('horizontal', '橫的')]);
C('media', 'barcode', '條碼', 'barcode', [T('text', '內容', 'CHIZU-0001'), N('size', '最寬', 260), T('caption', '下面的字', '')], { events: [CLICK], desc: 'Code 128，會員卡、貨號都能掃' });
C('fun', 'scoreboard', '計分板', 'medal', [T('items', '名字', '紅隊、藍隊', { hint: '有選資料時改用資料的' }), T('title', '資料的名字', '{{item.title}}', ADV), F('field', '記分的欄位', ['number']), N('step', '一次加多少', 1), pick('look', '樣子', [['big', '大數字'], ['list', '一行一個']], 'big')], { data: 'list', item: true, bind: true, events: [CHANGE], keywords: '記分 比賽 球賽' });
C('fun', 'coin', '擲硬幣', 'coins', [T('heads', '正面', '正面'), T('tails', '反面', '反面')], { bind: true, events: [DONE] });
C('fun', 'random', '隨機數字', 'hash', [N('min', '最小', 1), N('max', '最大', 100), N('count', '一次抽幾個', 1), B('once', '不重複', true), B('sort', '照大小排'), T('text', '按鈕文字', '抽一個')], { bind: true, events: [DONE] });
C('fun', 'teams', '隨機分組', 'users', [T('items', '名字', '小明、小華、小美、阿福', { hint: '用頓號分開，或選一張表' }), N('teams', '分幾組', 2), T('text', '按鈕文字', '分組')], { data: 'list', bind: true, events: [DONE] });
C('fun', 'bingo', '賓果', 'grid-3x3', [pick('size', '大小', [[3, '3 × 3'], [4, '4 × 4'], [5, '5 × 5']], 5), T('items', '格子裡寫什麼', '', { hint: '用頓號分開；空著就用數字' })], { data: 'list', events: [{ id: 'done', name: '連成一條線' }] });
C('fun', 'scratch', '刮刮卡', 'gift', [T('text', '刮開後看到的', '恭喜中獎'), T('sub', '上面的小字', ''), T('cover', '蓋著的字', '刮開看看')], { events: [DONE] });
C('fun', 'breath', '跟著呼吸', 'wind', [N('in', '吸幾秒', 4), N('hold', '停幾秒', 2), N('out', '吐幾秒', 6), N('rounds', '幾次', 5)], { events: [{ id: 'start', name: '開始' }, DONE], keywords: '放鬆 冥想' });
C('fun', 'metronome', '節拍器', 'metronome', [N('bpm', '每分鐘幾拍', 90), N('beats', '幾拍一小節', 4)], { events: [{ id: 'start', name: '開始' }], keywords: '音樂 練習' });

export const kit = () => [...all.values()];
export const compOf = (type) => all.get(type) || null;
export const propsOf = (type) => all.get(type)?.props || [];
export const defaultsOf = (type) => Object.fromEntries(propsOf(type).filter((x) => x.default !== undefined).map((x) => [x.id, structuredClone(x.default)]));
/** 拖進畫面時的新節點（不含 id） */
export const makeNode = (type, patch = {}) => { const d = all.get(type); if (!d) throw new Error(`沒有「${type}」這種元件`); const made = d.make?.() || (d.group === 'input' && d.props.includes(OPTIONS) ? { props: { options: [...SAMPLE_OPTIONS] } } : {}); return { type, props: { ...defaultsOf(type), ...made.props, ...patch.props }, ...(d.kids ? { children: made.children || [] } : null), ...Object.fromEntries(Object.entries({ ...made, ...patch }).filter(([k]) => k !== 'props')) }; };
// 模型和舊格式常用的別名
export const ALIAS = { title: 'heading', h1: 'heading', h2: 'heading', label: 'text', paragraph: 'text', p: 'text', richtexteditor: 'richtext', editor: 'richtext', img: 'image', picture: 'image', photo: 'image', btn: 'button', fab: 'float', floatingbutton: 'float', container: 'stack', column: 'stack', vstack: 'stack', box: 'stack', div: 'stack', group: 'stack', hstack: 'row', columns: 'grid', panel: 'card', collapse: 'fold', faq: 'accordion', slideshow: 'carousel', swiper: 'carousel', banner: 'hero', cover: 'hero', textinput: 'input', textfield: 'input', password: 'input', email: 'input', textbox: 'input', multiline: 'textarea', numberinput: 'number', dropdown: 'select', picker: 'select', checkbox: 'check', switch: 'toggle', range: 'slider', stars: 'rating', datepicker: 'date', timepicker: 'time', colorpicker: 'color', fileupload: 'upload', imageupload: 'upload', filepicker: 'upload', searchbar: 'search', searchbox: 'search', chips: 'filter', filters: 'filter', listview: 'list', datalist: 'list', cardgrid: 'cards', cardlist: 'cards', poster: 'cards', datatable: 'table', kanban: 'board', statistic: 'stat', metric: 'stat', kpi: 'stat', metrics: 'stats', progressbar: 'progress', progressring: 'ring', recorddetail: 'detail', details: 'detail', checklist: 'todo', todolist: 'todo', barchart: 'bar', linechart: 'line', areachart: 'area', piechart: 'donut', pie: 'donut', donutchart: 'donut', radarchart: 'radar', scatterchart: 'scatter', sparkline: 'spark', music: 'audio', player: 'audio', audioplayer: 'audio', videoplayer: 'video', album: 'gallery', model: 'model3d', threed: 'model3d', iframe: 'embed', webview: 'embed', qrcode: 'qr', stopwatch: 'timer', pomodoro: 'timer', roulette: 'wheel', flashcard: 'flip', flashcards: 'flip', chatroom: 'chat', assistant: 'aichat', aiassistant: 'aichat', callout: 'note', alert: 'note', separator: 'divider', space: 'spacer', canvas: 'draw', whiteboard: 'draw', graph: 'relgraph', breadcrumb: 'crumbs', pagination: 'pager', keyvalue: 'facts', leaderboard: 'ranking', bottomnav: 'tabbar', navigation: 'navbar',
  businesscard: 'contact', vcard: 'contact', contactcard: 'contact', highlighter: 'highlight', marker: 'highlight', marquee: 'announce', ticker: 'announce', announcement: 'announce', datetimepicker: 'datetime', monthpicker: 'month', weekdaypicker: 'weekdays', daysofweek: 'weekdays', autocomplete: 'combobox', typeahead: 'combobox', dualslider: 'rangeslider', phone: 'tel', phonenumber: 'tel', pin: 'otp', pincode: 'otp', passcode: 'otp', verificationcode: 'otp', moodpicker: 'mood', emotion: 'mood', questionnaire: 'likert', timeslots: 'slots', booking: 'slots', appointment: 'slots', seatmap: 'seats', seating: 'seats', comment: 'comments', commentlist: 'comments', replies: 'comments', comparison: 'versus', comparetable: 'versus', comparisontable: 'versus', plans: 'pricing', pricecard: 'pricing', pricetable: 'pricing', pricingtable: 'pricing', wordcloud: 'tagcloud', pivottable: 'pivot', crosstab: 'pivot', delta: 'trend', receipt: 'cart', shoppingcart: 'cart', invoice: 'cart', schedule: 'timetable', classschedule: 'timetable', ganttchart: 'gantt', treeview: 'tree', treemenu: 'tree', matrix: 'quadrant', eisenhower: 'quadrant', masonry: 'wall', pinboard: 'wall', stickerwall: 'wall', stackedbar: 'stackbar', stackedbarchart: 'stackbar', code128: 'barcode', scorekeeper: 'scoreboard', coinflip: 'coin', cointoss: 'coin', randomnumber: 'random', teammaker: 'teams', scratchcard: 'scratch', breathing: 'breath', meditation: 'breath' };
