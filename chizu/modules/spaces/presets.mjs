// 七個預設空間和九個預設情境。只是起點，進去以後怎麼改都會記住。
export const SPACES = [
  { id: 'space_study', title: '學習', icon: 'graduation-cap', color: '#A9CBE0', desc: '課表、教材、考試、複習', theme: 'sea', today: 'study', persona: 'teacher', first: '#/academy', pins: ['today', 'academy', 'calendar', 'notes', 'cards', 'focus', 'tasks'] },
  { id: 'space_create', title: '創作', icon: 'palette', color: '#F2B5BC', desc: '立繪、素材、劇本、參考板', theme: 'berry', today: 'day', persona: 'designer', first: '#/gallery', pins: ['today', 'gallery', 'assets', 'board', 'canvas', 'writer', 'projects'] },
  { id: 'space_dev', title: '開發', icon: 'code-xml', color: '#9ED3BD', desc: '程式碼、需求、GitHub', theme: 'mint', today: 'work', persona: 'engineer', first: '#/projects', pins: ['today', 'projects', 'dev', 'tasks', 'snippets', 'notes', 'canvas'] },
  { id: 'space_life', title: '生活', icon: 'sprout', color: '#B5CC95', desc: '日記、生活紀錄、待辦', theme: 'matcha', today: 'morning', persona: 'chizu', first: '#/today', pins: ['today', 'journal', 'tasks', 'calendar', 'habits', 'ledger', 'kitchen'] },
  { id: 'space_family', title: '家庭', icon: 'users', color: '#EBC08B', desc: '家裡的日程、家事、採買', theme: 'caramel', today: 'morning', persona: 'chizu', first: '#/home/us', pins: ['today', 'home', 'calendar', 'kitchen', 'things', 'contacts', 'album'] },
  { id: 'space_office', title: '辦公', icon: 'briefcase', color: '#CFCBC4', desc: '文件、會議、專案', theme: 'plain', today: 'work', persona: 'secretary', first: '#/today', pins: ['today', 'inbox', 'tasks', 'calendar', 'meeting', 'projects', 'notes', 'contacts'] },
  { id: 'space_private', title: '私人', icon: 'lock-keyhole', color: '#B8B0DF', desc: '私密筆記、個人收藏', theme: 'taro', today: 'night', persona: 'chizu', first: '#/notes', pins: ['today', 'notes', 'journal', 'collection', 'keepsake', 'mood'] }
];
export const USUAL = { id: null, title: '平常', icon: 'house', color: '#FFD66B', desc: '沒有特別分的時候' };

// notify：all 全開｜key 只留重要｜quiet 全部安靜。mode/theme/today/pet 沒寫就是不改。tools 是情境裡最常用的頁
export const CONTEXTS = [
  { id: 'class', title: '上課', icon: 'school', notify: 'key', today: 'study', pet: 'quiet', tools: ['academy', 'notes', 'ink'], cat: 'study' },
  { id: 'exam', title: '考試', icon: 'file-pen', notify: 'quiet', today: 'study', pet: 'hide', tools: ['countdown', 'academy', 'cards'], cat: 'study', word: '考試' },
  { id: 'create', title: '創作', icon: 'palette', notify: 'key', pet: 'quiet', tools: ['board', 'canvas', 'assets'], cat: 'create' },
  { id: 'dev', title: '開發', icon: 'code-xml', notify: 'key', today: 'work', tools: ['projects', 'dev', 'tasks'], cat: 'work' },
  { id: 'meeting', title: '會議', icon: 'users', notify: 'quiet', pet: 'hide', tools: ['calendar', 'canvas', 'meeting'], cat: 'work', word: '會議' },
  { id: 'out', title: '出門', icon: 'footprints', notify: 'all', offline: true, tools: ['calendar', 'travel', 'tasks'], word: '出門' },
  { id: 'travel', title: '旅行', icon: 'plane', notify: 'key', offline: true, tools: ['travel', 'calendar', 'ledger'], word: '旅行' },
  { id: 'night', title: '睡前', icon: 'moon', notify: 'quiet', mode: 'dark', today: 'night', pet: 'sleepy', tools: ['calendar', 'journal', 'noise'], from: '22:30', to: '23:59' },
  { id: 'off', title: '休假', icon: 'palmtree', notify: 'key', today: 'morning', tools: ['journal', 'media', 'mood'], word: '休假' }
];
export const NOTIFY = [{ v: 'all', label: '全開', icon: 'bell-ring' }, { v: 'key', label: '只留重要', icon: 'bell-dot' }, { v: 'quiet', label: '安靜', icon: 'bell-off' }];
