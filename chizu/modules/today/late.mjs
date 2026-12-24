// 首頁的工具：登記在這裡，做事的在 tools.mjs。第一個畫面出來之後才載入（DEV.md「開機要輕」）。
const S = (title, description, more) => ({ type: 'string', title, ...(description && { description }), ...more }), L = (title, description) => ({ type: 'array', items: { type: 'string' }, title, description }), obj = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
const heavy = () => import('./tools.mjs'), run = (fn) => async (a) => (await heavy())[fn](a), hear = (name) => async (t) => (await import('./say.mjs')).match(name)(t);
// 「要不要先問」要馬上知道答案，所以先備好
let T = null; const ready = heavy().then((m) => { T = m; });
const WIDGETS = L('小工具', '小工具的名稱，例如 習慣、月曆、今天的待辦、倒數'), LAYOUT = S('版面', '版面的名稱：平日、晨間、工作、學習、睡前，或使用者自己取的。不給就是現在這一套'), WHERE = S('放在哪裡', '最上面、最下面、第 2 個、待辦後面、往前'), KEY = '首頁 主頁 小工具 版面';
const tool = (name, title, perm, icon, desc, params, more) => ({ name, title, perm, icon, desc, params, keywords: KEY, match: hear(name), ...more });

export const tools = [
  tool('home_widgets', '看首頁的小工具', 'read', 'squares-four', '看首頁（今日頁）現在放了哪些小工具、還可以放哪些、有哪些版面。find 找某一種小工具有沒有。', obj({ what: S('看什麼', 'board 現在放的、more 還可以放的、layouts 有哪些版面', { enum: ['board', 'more', 'layouts'] }), find: S('找哪一種', '例如 天氣'), layout: LAYOUT }), { run: run('look') }),
  tool('add_home_widget', '在首頁加小工具', 'create', 'squares-four', '在首頁（今日頁）放上小工具。', obj({ widgets: WIDGETS, size: S('大小', 's 小、m 中、l 大', { enum: ['s', 'm', 'l'] }), to: WHERE, layout: LAYOUT }, ['widgets']), { brief: (a) => `在首頁加${(a.widgets || []).map((x) => `「${x}」`).join('、')}`, run: run('add') }),
  tool('change_home', '調整首頁的小工具', 'update', 'squares-four', '拿掉首頁上的小工具、改大小、換位置，或把這一套版面恢復預設排法。', obj({ do: S('做什麼', 'remove 拿掉、resize 改大小、move 換位置、reset 恢復預設排法', { enum: ['remove', 'resize', 'move', 'reset'] }), widgets: WIDGETS, size: S('大小', 's、m、l，或 bigger 大一級、smaller 小一級', { enum: ['s', 'm', 'l', 'bigger', 'smaller'] }), to: WHERE, layout: LAYOUT }, ['do']), { brief: (a) => ({ remove: '從首頁拿掉', resize: '調整大小：', move: '換位置：', reset: '首頁恢復預設排法' })[a.do] + (a.widgets || []).map((x) => `「${x}」`).join('、'), dry: (a) => !!T?.nothingToChange(a), preview: run('changePreview'), run: run('change') }),
  tool('switch_home', '切換首頁版面', 'update', 'squares-four', '把首頁換成另一套版面（平日、晨間、工作、學習、睡前或自己取名的），或打開、關掉「依時間自動切換」。', obj({ layout: LAYOUT, auto: { type: 'boolean', title: '依時間自動切換' } }), { brief: (a) => (a.auto === undefined ? `首頁換成「${a.layout || ''}」` : a.auto ? '首頁依時間自動切換' : '首頁不要自動切換'), dry: (a) => !!T?.sameLayout(a), preview: run('switchPreview'), run: run('switchTo') }),
  tool('add_home_layout', '新增首頁版面', 'create', 'squares-four', '新增一套首頁版面並換過去。widgets 不給就先照現在這一套排好。', obj({ name: S('名稱', '例如 週末', { maxLength: 24 }), widgets: WIDGETS }, ['name']), { brief: (a) => `新增首頁版面「${a.name || ''}」`, run: run('makeLayout') }),
  tool('rename_home_layout', '首頁版面改名', 'update', 'pencil-simple', '把一套首頁版面改名字。', obj({ layout: LAYOUT, name: S('新名字', '', { maxLength: 24 }) }, ['name']), { brief: (a) => `首頁版面「${a.layout || '現在這一套'}」改叫「${a.name || ''}」`, preview: (a) => [{ title: '首頁版面的名字', from: a.layout || '現在這一套', to: a.name }], run: run('renameTo') }),
  tool('delete_home_layout', '刪除首頁版面', 'delete', 'trash', '刪除一套首頁版面。只拿掉排法，內容都不會動。', obj({ layout: LAYOUT }, ['layout']), { brief: (a) => `刪除首頁版面「${a.layout || ''}」`, preview: run('dropPreview'), run: run('drop') })
];
export const prepared = ready;
