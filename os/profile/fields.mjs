// 名片的欄位登記表：有哪些欄位、怎麼填、放在卡片的哪一塊。編輯頁、每一套主題、聊天卡片都看這裡，不要另外寫死。
//
// 伺服器存的樣子：data = [{ k:'about', v:…, see?:'friends'｜'me' }]（see 沒寫＝跟著名片）。v 的形狀寫在每一種填法後面。
//   text 一行字          "…"                       long 一段字     "…"
//   pick 挑一個          "…"（可以自己寫）           many 挑好幾個    [{ t, n 說明 }]
//   items 一筆一筆       [{ t, s 說明, by, img, url }]（用到哪些看 with）
//   photo { img }       birthday { d:'2001-03-07'｜'03-07', show:'full'｜'day'｜'sign' }      zodiac 星座的鍵
//   langs [{ t, k:'native'｜'use'｜'learn', s 程度 }]        bars [{ t, v 0–100, n }]
//   talk { snd, secs, wave, text }   bounds { tags:[{t}], text }   games [{ t, s 暱稱, sv 伺服器, r 段位, h 時段 }]
//   resume [{ d:'2024'｜'2024-07', k:'in'｜'make'｜'go'｜'life', t, s }]
//   pixel 像素人的設定（pixel.mjs 的 spec，加上 sg 手寫簽名）
//   now、hundred、sheet：這一欄只是「要不要放」，內容（x）由伺服器在讀的時候補上
// 圖片一律放在 img、聲音 snd、網址 url：伺服器檢查這三個鍵。值是一整個 { } 的欄位（photo、talk、bounds…）要列在伺服器的 warmth_link__pc_fit，沒列的存不進去。
//
// 要加欄位：在 FIELDS 加一行就會出現在編輯頁；沒有對應的排法時，到 render.mjs 的 parts 補一支。

export const PURPOSES = {
  daily: { t: '日常交友', icon: 'smile', theme: 'mist', ask: ['name', 'avatar', 'line', 'tags', 'about'], next: ['mbti', 'birthday', 'langs', 'status', 'seek', 'now', 'motto'] },
  oc: { t: 'OC 交流', icon: 'feather', theme: 'araku', ask: ['name', 'avatar', 'oc', 'makes', 'line'], next: ['about', 'art', 'seek', 'bounds', 'status', 'links'] },
  anime: { t: '動漫同好', icon: 'film', theme: 'araku', ask: ['name', 'avatar', 'works', 'oshi', 'tags'], next: ['line', 'bars', 'about', 'now', 'resume', 'bounds'] },
  game: { t: '遊戲搭子', icon: 'gamepad', theme: 'araku', ask: ['name', 'avatar', 'games', 'hours', 'voice'], next: ['line', 'seek', 'pace', 'game', 'tags', 'about'] },
  creator: { t: '創作者', icon: 'palette', theme: 'araku', ask: ['name', 'avatar', 'roles', 'line', 'art'], next: ['folio', 'links', 'makes', 'about', 'song', 'resume'] },
  custom: { t: '自訂', icon: 'pencil', theme: 'mist', ask: ['name', 'avatar', 'line', 'tags', 'about'], next: ['mbti', 'motto', 'links'] }
};
export const SEE = {
  public: { t: '公開', icon: 'globe', s: '任何人可看' }, friends: { t: '好友', icon: 'users', s: '僅好友可看' }, picked: { t: '指定好友', icon: 'user-check', s: '僅選中的人' },
  link: { t: '有連結的人', icon: 'link', s: '好友與持連結的人' }, private: { t: '僅自己', icon: 'lock', s: '他人不可見' }
};
export const CATS = [['basic', '基本資料'], ['self', '人格屬性'], ['lang', '語言'], ['like', '興趣'], ['fan', '二次元屬性'], ['make', '創作者'], ['seek', '交友偏好'], ['habit', '交流習慣'], ['bound', '互動界線'], ['show', '個人展示'], ['quote', '個人語錄'], ['rpg', '冒險者與像素'], ['link', '社交連結'], ['more', '動態與問答']];

export const FIELDS = {
  name: { t: '名字', cat: 'basic', in: 'text', max: 24, hint: '輸入名字', q: '想用什麼名字？' },
  roman: { t: '羅馬字', cat: 'basic', in: 'text', max: 30, hint: '例：ARAKU', raw: true },
  avatar: { t: '頭像', cat: 'basic', in: 'photo', q: '放一張圖' },
  at: { t: '帳號', cat: 'basic', in: 'text', max: 30, hint: '@你的帳號', raw: true },
  line: { t: '一句話', cat: 'basic', in: 'text', max: 40, hint: '例：動漫・OC 創作', q: '一句話介紹自己' },
  tags: { t: '標籤', cat: 'basic', in: 'many', max: 12, tmax: 12, note: true, q: '貼幾個標籤', opts: ['動漫', '遊戲', '音樂', '創作', '攝影', '看展', '追劇', '貓派', '咖啡', '夜貓子', '慢熱', '日語學習'] },
  about: { t: '關於我', cat: 'basic', in: 'long', max: 600, block: 'about', hint: '介紹一下自己', q: '多說一點自己' },
  call: { t: '稱呼', cat: 'basic', in: 'text', max: 20, block: 'facts', hint: '怎麼叫你' },
  pronoun: { t: '代名詞', cat: 'basic', in: 'pick', max: 12, block: 'facts', opts: ['他', '她', 'TA', '都可以'] },
  birthday: { t: '生日', cat: 'basic', in: 'birthday', block: 'facts' },
  status: { t: '交友狀態', cat: 'basic', in: 'pick', max: 14, block: 'facts', opts: ['歡迎同好', '慢慢認識', '想找固定搭子', '只聊作品', '最近潛水'] },

  mbti: { t: 'MBTI', cat: 'self', in: 'pick', max: 12, block: 'facts', raw: true, opts: ['INTJ', 'INTP', 'ENTJ', 'ENTP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP'] },
  zodiac: { t: '星座', cat: 'self', in: 'zodiac', block: 'facts' },
  traits: { t: '人格標籤', cat: 'self', in: 'many', max: 10, tmax: 12, note: true, block: 'traits', opts: ['慢熱', '話癆', '計畫派', '隨性', '笑點低', '容易感動', '社恐', '路癡', '夜行性', '收藏癖'] },

  langs: { t: '使用語言', cat: 'lang', in: 'langs', max: 8, block: 'facts' },

  anime: { t: '動漫', cat: 'like', in: 'items', max: 20, with: ['s'], block: 'like', hint: '作品名稱' },
  music: { t: '音樂', cat: 'like', in: 'items', max: 20, with: ['s'], block: 'like', hint: '歌手或風格' },
  game: { t: '遊戲', cat: 'like', in: 'items', max: 20, with: ['s'], block: 'like', hint: '遊戲名稱' },
  book: { t: '文學', cat: 'like', in: 'items', max: 20, with: ['s'], block: 'like', hint: '書名或作者' },
  bars: { t: '興趣屬性', cat: 'like', in: 'bars', max: 8, block: 'bars', opts: ['動漫作品', 'OC 創作', '音樂企劃', '劇情遊戲', '跑團與劇本', '看展', '收周邊', '寫長文'] },

  works: { t: '在坑作品', cat: 'fan', in: 'items', max: 24, with: ['s', 'img'], block: 'works', hint: '作品名稱', say: '入坑原因', q: '最近在哪些坑裡？' },
  oshi: { t: '推角', cat: 'fan', in: 'items', max: 12, with: ['by', 's', 'img'], block: 'oshi', hint: '角色名字', by: '出自', say: '喜歡的理由', q: '推的是誰？' },
  makes: { t: '創作類型', cat: 'fan', in: 'many', max: 10, tmax: 12, note: true, block: 'make', q: '平常做哪些創作？', opts: ['插畫', '漫畫', '小說', '設定', '手書', '翻唱', '劇本', '模型', '捏臉', '羊毛氈'] },

  roles: { t: '創作身分', cat: 'make', in: 'many', max: 6, tmax: 12, note: true, block: 'make', q: '你是哪一種創作者？', opts: ['繪師', '寫手', '建模師', 'VTuber', '音樂人', '攝影', 'Coser', '剪輯', '遊戲開發', '手作'] },

  seek: { t: '想找', cat: 'seek', in: 'many', max: 8, tmax: 12, note: true, block: 'seek', opts: ['聊天搭子', '遊戲搭子', '創作搭子', '追番搭子', '看展搭子', '學習搭子', '長期筆友'] },

  pace: { t: '回覆頻率', cat: 'habit', in: 'pick', max: 16, block: 'seek', opts: ['看到就回', '有空就回', '晚上比較快', '隔天才回', '意念回覆'] },
  chat: { t: '聊天方式', cat: 'habit', in: 'many', max: 6, tmax: 12, block: 'seek', opts: ['打字為主', '長訊息', '貼圖很多', '突然分享', '深夜長談', '可以已讀'] },
  voice: { t: '語音偏好', cat: 'habit', in: 'pick', max: 16, block: 'seek', q: '方便開語音嗎？', opts: ['可以語音', '先約再打', '只聽不說', '只打字'] },
  hours: { t: '常在時段', cat: 'habit', in: 'pick', max: 20, block: 'seek', q: '通常什麼時候在？', opts: ['平日晚上', '週末', '深夜', '早上', '時間不固定'] },

  bounds: { t: '不想聊的', cat: 'bound', in: 'bounds', max: 12, block: 'bounds', opts: ['感情狀況', '家裡的事', '年齡', '長相', '住在哪裡', '體重', '成績', '政治', '宗教', '劇透'] },

  oc: { t: '原創角色', cat: 'show', in: 'items', max: 6, with: ['s', 'img'], block: 'oc', hint: '角色名字', say: '設定或故事', smax: 200, q: '介紹一位你的角色' },
  art: { t: '插畫', cat: 'show', in: 'items', max: 9, with: ['img'], block: 'art', hint: '作品名稱', need: 'img', q: '放幾張作品' },
  folio: { t: '作品集', cat: 'show', in: 'items', max: 8, with: ['s', 'url'], block: 'folio', hint: '作品名稱', say: '簡短說明' },
  song: { t: '喜歡的歌', cat: 'show', in: 'items', max: 6, with: ['by', 'url'], block: 'song', hint: '歌名', by: '歌手' },

  sign: { t: '個性簽名', cat: 'quote', in: 'text', max: 60, block: 'quote', hint: '寫一句話' },
  motto: { t: '座右銘', cat: 'quote', in: 'items', max: 6, with: ['by'], block: 'quote', tmax: 80, hint: '喜歡的句子', by: '出處' },

  links: { t: '社交連結', cat: 'link', in: 'items', max: 10, with: ['by', 'url'], block: 'links', hint: '平台', by: '帳號', opts: ['Instagram', 'Threads', 'X', 'pixiv', 'Plurk', 'YouTube', 'Discord', 'Bilibili'] },

  job: { t: '職業', cat: 'rpg', in: 'pick', max: 12, block: 'rpg', opts: ['冒險者', '法師', '劍士', '吟遊詩人', '煉金術士', '占星師', '盜賊', '抄寫員', '旅行商人', '馴獸師'] },
  rank: { t: '稱號', cat: 'rpg', in: 'text', max: 16, block: 'rpg', hint: '例：不睡覺的人' },
  stats: { t: '能力值', cat: 'rpg', in: 'bars', max: 6, block: 'rpg', opts: ['體力', '智慧', '運氣', '魅力', '專注', '好奇'] },
  skills: { t: '技能', cat: 'rpg', in: 'items', max: 8, with: ['s'], block: 'rpg', hint: '例：熬夜抗性', say: '技能說明' },
  pix: { t: '像素人物', cat: 'rpg', in: 'pixel' },

  talk: { t: '語音自介', cat: 'more', in: 'talk', block: 'talk' },
  now: { t: '最近', cat: 'more', in: 'now', block: 'now' },
  hundred: { t: '100 問', cat: 'more', in: 'hundred', block: 'qa' },
  sheet: { t: '自介問卷', cat: 'more', in: 'sheet', block: 'qa' },
  resume: { t: '興趣履歷', cat: 'more', in: 'resume', max: 40, block: 'resume' },
  games: { t: '遊戲名片', cat: 'more', in: 'games', max: 6, block: 'games', q: '最近在玩哪一款？' },
  chars: { t: 'AI 角色', cat: 'more', in: 'items', max: 8, with: ['by', 's', 'img'], block: 'chars', hint: '角色名字', by: '出自', say: '寫一句話' }
};
/** 卡片裡面的區塊。順序照名片上欄位第一次出現的先後，主題只決定長相 */
export const BLOCKS = { about: '關於我', facts: '', traits: '個性', now: '最近', bars: '興趣屬性', like: '喜歡', works: '在坑裡', oshi: '推', make: '創作', oc: '原創角色', art: '插畫', folio: '作品集', song: '歌單', seek: '相處', bounds: '不想聊的', quote: '語錄', qa: '問答', resume: '興趣履歷', games: '遊戲名片', rpg: '冒險者', chars: 'AI 角色', talk: '語音自介', links: '社交連結' };

export const ZODIAC = { aries: '牡羊座', taurus: '金牛座', gemini: '雙子座', cancer: '巨蟹座', leo: '獅子座', virgo: '處女座', libra: '天秤座', scorpio: '天蠍座', sagittarius: '射手座', capricorn: '魔羯座', aquarius: '水瓶座', pisces: '雙魚座' };
export const LANG_KIND = { native: '母語', use: '日常', learn: '學習中' };
export const LANGS = ['中文', '台語', '粵語', '日本語', 'English', '한국어', '客語', 'Français', 'Deutsch', 'Español'];
export const NOW = { watch: '在看', read: '在讀', play: '在玩', listen: '在聽' };
export const RESUME = { in: '入坑', make: '創作', go: '活動', life: '其他' };
export const BIRTH = { full: '完整生日', day: '只有月日', sign: '只有星座' };

/** 欄位的內容；沒有就是 undefined */
export const val = (card, k) => card?.data?.find?.((f) => f.k === k)?.v;
export const field = (card, k) => card?.data?.find?.((f) => f.k === k);
/** 清單型欄位不管有沒有都給陣列 */
export const listOf = (card, k) => { const v = val(card, k); return Array.isArray(v) ? v : []; };
const EMPTY = new Set(['', '[]', '{}', 'null']);
export const blank = (v) => v == null || EMPTY.has(typeof v === 'string' ? v.trim() : JSON.stringify(v)) || (v && typeof v === 'object' && !Array.isArray(v) && 'tags' in v && !v.text && !v.tags.length);
/** 卡上的名字：自己寫的 → 帳號暱稱（另一個身分不會退回帳號暱稱，不然就認出來了） */
export const nameOn = (card) => String(val(card, 'name') || (card?.alias ? '' : card?.owner?.nickname) || (card?.alias || !card?.owner ? card?.title : '') || '').trim() || '沒有名字';
/** 放二維碼、複製連結之前問一句：打開之後誰會看得到 */
export const linkAsk = (card) => ({ title: '開啟連結分享', text: (card.alias ? '' : '好友與') + '持有連結或二維碼的人都能查看這張名片。', ok: '開啟' });
export const purposeName = (card) => PURPOSES[card?.purpose]?.t || '名片';

const MD = (s) => { const [m, d] = s.slice(-5).split('-'); return +m + ' 月 ' + +d + ' 日'; };
/** 星座：從月日算（跟伺服器 warmth_link__pc_sign 同一張表） */
export function signOf(d) { const n = +String(d || '').slice(-5).replace('-', ''); if (!n) return ''; for (const [to, k] of [[120, 'capricorn'], [219, 'aquarius'], [321, 'pisces'], [420, 'aries'], [521, 'taurus'], [622, 'gemini'], [723, 'cancer'], [823, 'leo'], [923, 'virgo'], [1024, 'libra'], [1123, 'scorpio'], [1222, 'sagittarius']]) if (n < to) return k; return 'capricorn'; }
/** 生日給人看的字。本人看到的是原始資料，也照他選的程度顯示 */
export function birthText(v) {
  if (!v) return ''; const sign = ZODIAC[v.sign || signOf(v.d)] || '';
  if (v.show === 'sign') return sign;
  if (v.show === 'full' && v.d?.length > 5) return v.d.slice(0, 4) + ' 年 ' + MD(v.d);
  return v.d ? MD(v.d) : '';
}
export const dateText = (d) => { const [y, m] = String(d || '').split('-'); return m ? y + '.' + m : y; };
/** 編輯頁那一列右邊的狀態：填了什麼 */
export function say(k, v) {
  const f = FIELDS[k]; if (blank(v) || !f) return '';
  if (f.in === 'text' || f.in === 'pick' || f.in === 'long') return String(v).replace(/\s+/g, ' ');
  if (f.in === 'birthday') return birthText(v);
  if (f.in === 'zodiac') return ZODIAC[v] || '';
  if (f.in === 'photo') return '已放';
  if (f.in === 'pixel') return '已建立';
  if (f.in === 'talk') return Math.round(v.secs || 0) + ' 秒';
  if (['now', 'hundred', 'sheet'].includes(f.in)) return '已放上';
  const l = f.in === 'bounds' ? v.tags || [] : v; if (!Array.isArray(l)) return '';
  return l.length > 2 || !l.length ? (l.length || 1) + ' 項' : l.map((x) => x.t).filter(Boolean).join('・') || l.length + ' 項';
}
/** 這張卡有哪些區塊要畫，照欄位的順序 */
export function blocksOf(card) {
  const out = []; for (const f of card?.data || []) { const b = FIELDS[f.k]?.block; if (b && !blank(f.v) && !out.includes(b) && (!['now', 'hundred', 'sheet'].includes(f.k) || f.x)) out.push(b); }
  return out;
}
