// 收藏館有哪些架子。每一種長什麼樣子、主要的人叫什麼、進度用什麼數、狀態怎麼說，都在這張表；加一種只要加一列。
// flat：沒有想看、看完這回事（歌單），不分狀態、不評分，也不算進一年看完幾件；add：新增那顆按鈕怎麼寫
// shape：spine 書架上的書、poster 海報、key 追番卡、volume 一集一集的漫畫、sleeve 唱片、case 遊戲盒、folder 跑團資料夾、link 網頁
const see = { want: '想看', doing: '在看', done: '看過', pause: '先放著', drop: '不看了' };
export const SHELVES = [
  { id: 'movie', name: '電影', icon: 'clapperboard', color: 'strawberry', shape: 'poster', ratio: 0.675, by: '導演', words: { ...see, doing: '看到一半' }, logs: ['times'], style: 'stars' },
  { id: 'anime', name: '動畫', icon: 'tv', color: 'sea', shape: 'key', ratio: 0.72, by: '製作', unit: '集', words: { ...see, doing: '在追', done: '看完', drop: '棄了' }, logs: ['chars', 'times'], style: 'stars' },
  { id: 'comic', name: '漫畫', icon: 'book-image', color: 'caramel', shape: 'volume', ratio: 0.7, by: '作者', unit: '話', words: { ...see, doing: '在追', done: '看完' }, logs: ['chars', 'notes'], style: 'stars' },
  { id: 'book', name: '書', icon: 'book-open', color: 'cocoa', shape: 'spine', ratio: 0.68, by: '作者', unit: '頁', words: { want: '想讀', doing: '在讀', done: '讀完', pause: '先放著', drop: '不讀了' }, logs: ['notes'], style: 'stars' },
  { id: 'music', name: '音樂', icon: 'disc-3', color: 'taro', shape: 'sleeve', ratio: 1, by: '演出', words: { want: '想聽', doing: '最近在聽', done: '收藏', pause: '先放著', drop: '不聽了' }, logs: ['tracks'], style: 'heart' },
  { id: 'playlist', name: '歌單', icon: 'list-music', color: 'sea', shape: 'sleeve', ratio: 1, by: '誰排的', words: { want: '想聽', doing: '最近在聽', done: '收著', pause: '先放著', drop: '不聽了' }, logs: [], style: 'none', flat: true, add: '新歌單' },
  { id: 'game', name: '遊戲', icon: 'gamepad-2', color: 'matcha', shape: 'case', ratio: 0.78, by: '開發', unit: '小時', words: { want: '想玩', doing: '在玩', done: '玩完', pause: '先停著', drop: '不玩了' }, logs: ['goals', 'plays'], style: 'ten' },
  { id: 'trpg', name: 'TRPG', icon: 'dices', color: 'red', shape: 'folder', ratio: 0.71, by: '規則', unit: '場', words: { want: '想跑', doing: '跑團中', done: '結團', pause: '先停著', drop: '散團' }, logs: ['chars', 'plays'], style: 'words' },
  { id: 'web', name: '網頁', icon: 'bookmark', color: 'gray', shape: 'link', ratio: 1, by: '網站', words: { want: '還沒看', doing: '看到一半', done: '看過', pause: '先放著', drop: '不看了' }, logs: ['notes'], style: 'none' }
];
/** 這些有自己的家：這裡只擺出來，點了就過去 */
export const LINKED = [{ id: 'recipe', name: '食譜', icon: 'chef-hat', home: '#/kitchen/recipe' }, { id: 'trip', name: '旅行', icon: 'luggage', home: '#/travel' }, { id: 'wish', name: '願望', icon: 'tree-deciduous', home: '#/wishes' }, { id: 'image', name: '圖片', icon: 'images', home: '#/album/albums' }];
export const STATES = ['want', 'doing', 'done', 'pause', 'drop'], TONE = { want: 'gray', doing: 'cheese', done: 'matcha', pause: 'sea', drop: 'cocoa' };
export const SHAPES = [{ v: 'poster', label: '海報', icon: 'image', ratio: 0.675 }, { v: 'spine', label: '書架', icon: 'library-big', ratio: 0.68 }, { v: 'sleeve', label: '方形', icon: 'disc-3', ratio: 1 }, { v: 'case', label: '盒裝', icon: 'package', ratio: 0.78 }, { v: 'link', label: '清單', icon: 'list', ratio: 1 }];
export const PLATFORMS = [['Switch', '#d6453d'], ['PlayStation', '#2f5fa8'], ['Xbox', '#4d8b3f'], ['Steam', '#2b3644'], ['手機', '#7a6a9c'], ['PC', '#50606b'], ['桌遊', '#a7703a']];
export const platformColor = (name) => PLATFORMS.find(([p]) => String(name || '').toLowerCase().includes(p.toLowerCase()))?.[1] || '#5d5046';

/** 每一件底下的小紀錄：觀影、角色、讀書筆記、曲目、成就、跑團。欄位照 home/life/form.mjs 的寫法 */
export const LOGS = {
  times: { title: '看過幾次', icon: 'ticket', add: '記一次', fields: () => [{ id: 'date', label: '哪天', type: 'date', required: '選一下日期' }, { id: 'place', label: '在哪看', type: 'text', placeholder: '電影院、家裡' }, { id: 'who', label: '和誰', type: 'text' }, { id: 'note', label: '一句話', type: 'area' }], head: (x) => x.date, side: (x) => [x.place, x.who && `和${x.who}`].filter(Boolean).join('・'), text: (x) => x.note },
  chars: { title: '角色', icon: 'users', add: '加角色', fields: (s) => [{ id: 'name', label: '名字', type: 'text', required: '寫一下名字' }, { id: 'role', label: s.id === 'trpg' ? '職業' : '聲優、身分', type: 'text' }, ...(s.id === 'trpg' ? [{ id: 'who', label: '誰扮演', type: 'text' }, { id: 'stats', label: '數值', type: 'area', placeholder: '力量 60　敏捷 75　SAN 55' }] : []), { id: 'photo', label: '照片', type: 'photo', ratio: '1' }, { id: 'note', label: s.id === 'trpg' ? '背景' : '為什麼喜歡', type: 'area' }], head: (x) => x.name, side: (x) => [x.role, x.who].filter(Boolean).join('・'), text: (x) => [x.stats, x.note].filter(Boolean).join('\n'), face: true },
  notes: { title: '筆記', icon: 'quote', add: '抄一句、記一筆', fields: (s) => [{ id: 'text', label: '內容', type: 'area', rows: 4, required: '寫點什麼' }, { id: 'page', label: s.unit ? `第幾${s.unit}` : '在哪一段', type: 'text', half: true }, { id: 'own', label: '這是誰的話', type: 'seg', half: true, options: [{ v: 'quote', label: '書裡的' }, { v: 'mine', label: '我的' }] }], start: { own: 'quote' }, head: null, side: (x, s) => (x.page ? `第 ${x.page} ${s.unit || '段'}` : ''), text: (x) => x.text },
  tracks: { title: '曲目', icon: 'list-music', add: '加歌', fields: () => [{ id: 'title', label: '歌名', type: 'area', rows: 4, placeholder: '一行一首，可以一次貼很多', required: '寫一下歌名' }], head: (x) => x.title, side: (x) => x.min || '', text: (x) => x.note, many: 'title', star: true },
  goals: { title: '成就', icon: 'trophy', add: '加成就', fields: () => [{ id: 'title', label: '成就', type: 'area', rows: 3, placeholder: '一行一個', required: '寫一下名稱' }], head: (x) => x.title, side: (x) => x.at || '', text: (x) => x.note, many: 'title', check: true },
  plays: { title: '紀錄', icon: 'scroll-text', add: '記一次', fields: (s) => [{ id: 'date', label: '哪天', type: 'date', required: '選一下日期', half: true }, { id: 'hours', label: '多久', type: 'number', unit: '小時', half: true }, ...(s.id === 'trpg' ? [{ id: 'who', label: '誰在場', type: 'text' }] : []), { id: 'note', label: s.id === 'trpg' ? '這次發生了什麼' : '玩到哪裡', type: 'area', rows: 4 }], head: (x) => x.date, side: (x) => [x.hours && `${x.hours} 小時`, x.who].filter(Boolean).join('・'), text: (x) => x.note }
};
