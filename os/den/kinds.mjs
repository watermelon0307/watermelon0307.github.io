// 坑單的種類、作品分類、收藏狀態與它們的說法。只有資料和小工具，沒有畫面。
// 三個大數字怎麼算（伺服器 __den_sum 一樣）：看完＝已看完＋重刷中；還沒看完＝觀看中＋暫時擱置；待看＝想看。待確認的不算進任何一個。

/** 收藏狀態：[代碼, 名稱]；wait（待確認）不是使用者選的，是還沒認過的 */
export const STATES = [['done', '已看完'], ['doing', '觀看中'], ['hold', '暫時擱置'], ['drop', '棄坑'], ['want', '想看'], ['again', '重刷中'], ['in', '已入坑'], ['fade', '淡坑'], ['out', '退坑'], ['heard', '聽過但沒看'], ['unsure', '不確定是否看過']];
const STATE = Object.fromEntries([...STATES, ['wait', '待確認']]);
/** 挑狀態時分成三排：看的進度、坑的深淺、還沒看 */
export const STATE_ROWS = [['進度', ['done', 'doing', 'hold', 'again', 'drop']], ['入坑程度', ['in', 'fade', 'out']], ['還沒看', ['want', 'heard', 'unsure']]];
export const GROUPS = { done: ['done', 'again'], doing: ['doing', 'hold'], want: ['want'], into: ['in', 'doing', 'hold', 'again'], wait: ['wait'] };

/** 十三大類：[代碼, 名稱, 細分] */
export const CATS = [
  ['anime', '動畫', ['TV', 'OVA', 'OAD', 'Web動畫']], ['film', '劇場版', ['動畫電影', '總集篇']], ['manga', '漫畫', ['日漫', '韓漫', '國漫']], ['novel', '小說', ['輕小說', '網路小說']],
  ['game', '遊戲', ['二遊', '音遊', 'RPG', '視覺小說', '其他']], ['project', '音樂企劃', ['MILGRAM', '偶像企劃', '樂團企劃', '其他']], ['vocaloid', 'VOCALOID', ['P主', '歌曲系列', '世界觀']], ['vtuber', 'Vtuber', ['個人勢', '企業勢', '團體']],
  ['stage', '舞台作品', ['音樂劇', '2.5次元舞台']], ['doujin', '同人作品', ['同人遊戲', '同人誌', '自製企劃']], ['oc', '原創作品', ['OC', '世界觀', '個人創作']], ['live', '影視作品', ['電影', '日劇', '韓劇', '影集']], ['trpg', 'TRPG', ['模組', '跑團實況', '角色', '系統']]
];
const CAT = new Map(CATS.map((c) => [c[0], c]));
export const catName = (c) => CAT.get(c)?.[1] || '';
export const subsOf = (c) => CAT.get(c)?.[2] || [];
/** 每一類固定一個色（kit.css 的 t0–t7），書背、標籤、統計都用同一個 */
const TONE = { anime: 0, film: 4, manga: 1, novel: 5, game: 2, project: 3, vocaloid: 6, vtuber: 3, stage: 5, doujin: 1, oc: 4, live: 7, trpg: 2 };
export const catTone = (c) => 't' + (TONE[c] ?? 7);

const F = (id, name, type = 'text', options) => (options ? { id, name, type, options } : { id, name, type });
export const FIELD_TYPES = [['text', '文字'], ['number', '數字'], ['date', '日期'], ['choice', '選項'], ['check', '勾選'], ['link', '連結'], ['stars', '評分'], ['image', '圖片']];

// say＝這一種的說法（done 說成「去過」…）；three＝三個大數字；only＝可以選的狀態（沒寫就是十一種全部）
// prog＝進度用什麼算（沒寫就不記，坑單設定可以自己開）；at＝時間軸看哪個日期欄位；by＝沒有大類的坑單照哪個欄位分類
const GO = { done: '去過', want: '想去', again: '再訪', doing: '計畫中', hold: '延期', drop: '不去了', unsure: '不確定' }, GOES = ['want', 'doing', 'done', 'again', 'hold', 'drop'];
const FAN = { done: '畢業', doing: '持續關注', want: '想了解', in: '已入坑', fade: '淡坑', out: '退坑', hold: '暫停關注', heard: '聽過' }, FANS = ['in', 'doing', 'want', 'heard', 'fade', 'hold', 'out'];
const READ = { done: '已讀完', doing: '閱讀中', want: '想讀', again: '重讀中', heard: '聽過但沒讀', unsure: '不確定是否讀過' };
const PLAY = { done: '已通關', doing: '遊玩中', want: '想玩', again: '重玩中', heard: '聽過但沒玩', unsure: '不確定是否玩過' };
const HEAR = { done: '聽完', doing: '循環中', want: '想聽', again: '重聽中', heard: '聽過名字', unsure: '不確定是否聽過' };
const MAKE = { done: '已完成', doing: '製作中', want: '想出', again: '再出一次', hold: '暫停', drop: '放棄' };
const HAVE = { done: '已收藏', doing: '待到貨', want: '想要', hold: '預購中', out: '已轉讓', drop: '不收了' };
const K = (id, name, one, unit, o) => ({ id, name, one, unit, cats: [], fields: [], say: {}, three: null, ...o });
/** 「新增作品」「還沒有 Vtuber」：接在中文後面的英文前面空一格 */
export const withOne = (say, k) => say + (/^[a-z]/i.test(k.one) ? ' ' : '') + k.one;
/** 二十一種：one＝一筆叫什麼（部、張、位…），name 是新增時的名字 */
export const KINDS = [
  K('anime', '動漫', '作品', '部', { cats: ['anime', 'film', 'project', 'vocaloid', 'game', 'manga', 'novel'], prog: '集' }),
  K('manga', '漫畫', '漫畫', '部', { cats: ['manga'], prog: '話', say: READ, three: ['已讀完', '還沒讀完', '想讀'], fields: [F('author', '作者'), F('book', '收藏冊數', 'number')] }),
  K('game', '遊戲', '遊戲', '款', { cats: ['game'], prog: '%', say: PLAY, three: ['已通關', '還沒通關', '想玩'], fields: [F('box', '平台', 'choice', ['手機', 'PC', 'Switch', 'PlayStation', 'Xbox']), F('hours', '遊玩時數', 'number'), F('acc', '遊戲暱稱')] }),
  K('music', '音樂', '專輯', '張', { cats: ['project', 'vocaloid'], prog: '首', say: HEAR, three: ['聽完', '正在聽', '想聽'], fields: [F('artist', '演出者'), F('fav', '最喜歡的一首'), F('url', '試聽連結', 'link')] }),
  K('movie', '電影', '電影', '部', { cats: ['live', 'film'], sub: '電影', prog: '分', at: 'seen', three: ['已看電影', '沒看完', '想看'], fields: [F('seen', '觀影日期', 'date'), F('hall', '戲院'), F('who', '一起看的人')] }),
  K('series', '影集', '影集', '部', { cats: ['live'], prog: '集', three: ['已看影集', '還沒看完', '想看'], fields: [F('where', '觀看平台')] }),
  K('seiyuu', '聲優', '聲優', '位', { say: FAN, only: FANS, three: ['已入坑', '持續關注', '想了解'], count: ['in', 'doing', 'want'], fields: [F('role', '代表角色'), F('birth', '生日'), F('live', '參加過的活動')] }),
  K('vocaloid', 'VOCALOID', '曲子', '首', { cats: ['vocaloid'], say: HEAR, three: ['聽完', '循環中', '想聽'], fields: [F('p', 'P主'), F('sing', '歌姬', 'choice', ['初音未來', '鏡音鈴', '鏡音連', '巡音流歌', 'KAITO', 'MEIKO', '其他']), F('url', '試聽連結', 'link')] }),
  K('vtuber', 'Vtuber', 'Vtuber', '位', { cats: ['vtuber'], say: FAN, only: FANS, three: ['已入坑', '持續關注', '想了解'], count: ['in', 'doing', 'want'], fields: [F('team', '所屬'), F('debut', '出道日', 'date'), F('fan', '粉絲名'), F('url', '頻道連結', 'link')] }),
  K('novel', '輕小說', '小說', '部', { cats: ['novel'], prog: '卷', say: READ, three: ['已讀完', '還沒讀完', '想讀'], fields: [F('author', '作者'), F('art', '插畫')] }),
  K('trpg', 'TRPG', '跑團', '團', { cats: ['trpg'], prog: '次', say: { ...PLAY, done: '已結團', doing: '進行中', want: '想跑', again: '二周目' }, three: ['已結團', '進行中', '想跑'], fields: [F('sys', '規則'), F('pc', '我的角色'), F('gm', '主持人'), F('end', '結局')] }),
  K('stage', '舞台劇', '舞台', '場', { cats: ['stage'], at: 'seen', say: { ...GO, done: '已觀劇', want: '想看', again: '二刷', drop: '沒去成' }, only: GOES, three: ['已觀劇', '已購票', '想看'], fields: [F('seen', '觀劇日期', 'date'), F('hall', '劇場'), F('seat', '座位'), F('cast', '卡司')] }),
  K('artist', '繪師', '繪師', '位', { say: FAN, only: FANS, three: ['已入坑', '持續關注', '想了解'], count: ['in', 'doing', 'want'], fields: [F('style', '畫風'), F('url', '作品連結', 'link'), F('buy', '委託過', 'check')] }),
  K('doujin', '同人創作', '本子', '本', { cats: ['doujin'], at: 'when', say: { ...READ, ...{ doing: '閱讀中' } }, three: ['已讀完', '還沒讀完', '想收'], fields: [F('circle', '社團'), F('from', '原作'), F('cp', '配對'), F('when', '購入日期', 'date')] }),
  K('oshi', '角色推', '角色', '位', { by: 'work', say: { ...FAN, in: '本命', doing: '正在推', want: '想了解', fade: '淡了' }, only: ['in', 'doing', 'want', 'fade', 'done', 'heard', 'hold', 'out'], three: ['本命', '正在推', '想了解'], count: ['in', 'doing', 'want'], fields: [F('work', '作品'), F('birth', '生日'), F('cv', '聲優')] }),
  K('cosplay', 'COSPLAY', '角色', '套', { prog: '%', at: 'due', by: 'work', say: MAKE, only: ['want', 'doing', 'done', 'again', 'hold', 'drop'], three: ['已完成', '製作中', '想出'], fields: [F('work', '作品'), F('due', '活動日期', 'date'), F('cost', '花費', 'number'), F('pho', '攝影師'), F('pic', '成品照', 'image')] }),
  K('goods', '周邊收藏', '周邊', '件', { by: 'type', say: HAVE, only: ['done', 'hold', 'doing', 'want', 'out', 'drop'], three: ['已收藏', '還沒到手', '想要'], fields: [F('type', '種類', 'choice', ['徽章', '立牌', '小卡', '色紙', '掛件', '玩偶', '海報', '其他']), F('num', '數量', 'number'), F('cost', '價格', 'number'), F('place', '收在哪裡'), F('pic', '照片', 'image')] }),
  K('event', '展會活動', '活動', '場', { at: 'when', say: GO, only: GOES, three: ['已參加', '計畫中', '想去'], fields: [F('when', '活動日期', 'date'), F('place', '地點'), F('buy', '戰利品'), F('pic', '照片', 'image')] }),
  K('cafe', '聯名咖啡廳', '聯名', '間', { by: 'work', say: GO, only: GOES, three: ['去過', '計畫中', '想去'], fields: [F('work', '聯名作品'), F('until', '期間到', 'date'), F('menu', '點了什麼'), F('gift', '特典'), F('pic', '照片', 'image')] }),
  K('place', '聖地巡禮', '地點', '處', { at: 'when', by: 'work', say: GO, only: GOES, three: ['去過', '計畫中', '想去'], fields: [F('work', '作品'), F('ep', '哪一集'), F('when', '去的日期', 'date'), F('pic', '照片', 'image')] }),
  K('custom', '自訂坑單', '項目', '項', { prog: '%', three: ['已完成', '進行中', '想要'], say: { done: '已完成', doing: '進行中', want: '想要', again: '再來一次', heard: '聽過', unsure: '不確定' } })
];
const KIND = new Map(KINDS.map((k) => [k.id, k]));
export const kindOf = (id) => KIND.get(id) || KIND.get('custom');
export const isKind = (id) => KIND.has(id);
/** 進度的單位：坑單自己選的 → 這一種本來的 → 沒有就是不記進度（view.unit 是 '-' 也是不記） */
export const UNITS = ['集', '話', '卷', '章', '頁', '首', '次', '%'];
export const unitOf = (l) => (l?.view?.unit === '-' ? '' : l?.view?.unit || kindOf(l?.kind).prog || '');
/** 沒有十三大類的坑單（聖地、展會、自訂…）怎麼分類：自己寫的分類，沒寫就照這一種最自然的欄位 */
export const ownCats = (kind) => !kindOf(kind).cats.length;
export const groupOf = (i, kind) => { const by = kindOf(kind).by, f = by && i.f?.[by] ? String(i.f[by]) : ''; return !ownCats(kind) ? i.cat : kind === 'goods' ? f : i.topic || f; };
/** 同名的周邊可能是兩次買的（退了一部分也會變兩筆）：日期、單價、收回的錢也一樣，才當同一筆 */
export const billOf = (o) => { const at = (k) => o[k] ?? o[k[0]]?.[k.slice(2)] ?? ''; return [o.since || '', at('f.cost'), at('x.back')].join('|'); };
/** 時間軸看的日期：活動那天、看戲那天；沒有就看完成或開始的日期 */
export const whenOf = (i, kind) => { const at = kindOf(kind).at, d = at && i.f?.[at]; return (typeof d === 'string' && /^\d{4}/.test(d) ? d : '') || i.last || i.since || ''; };
export const threeOf = (kind) => kindOf(kind).three || ['已看作品', '尚未看完', '有興趣待看'];
/** 三個數字分別算哪些狀態。推人的坑單（聲優、角色…）沒有「看完」，第一個數字是已入坑 */
export const trio = (kind) => { const c = kindOf(kind).count; return c ? [['in'], ['doing', 'hold'], ['want']] : [GROUPS.done, GROUPS.doing, GROUPS.want]; };
export const statesOf = (kind) => { const o = kindOf(kind).only; return o ? o.map((s) => [s, stateName(s, { kind })]) : STATES.map(([s]) => [s, stateName(s, { kind })]); };
/** 狀態怎麼說。音樂企劃、Vtuber、VOCALOID 這種沒有完結的，「觀看中」說成「持續追蹤」 */
export const stateName = (s, { kind = 'anime', cat = '' } = {}) => (s === 'doing' && kind === 'anime' && ['project', 'vtuber', 'vocaloid'].includes(cat) ? '持續追蹤' : kindOf(kind).say[s] || STATE[s] || '待確認');
export const isState = (s) => !!STATE[s];
/** 狀態的顏色：看完＝主色、進行中＝綠、想看＝暖、離開＝灰。畫面上一定同時有字 */
export const stateTone = (s) => ({ done: 'a', again: 'a', in: 'a', doing: 'b', hold: 'c', want: 'd', wait: 'w' }[s] || 'e');
/** 給人看的一句：類型・題材 */
export const lineOf = (it) => [it.sub && it.cat !== 'project' && it.cat !== 'anime' ? it.sub : catName(it.cat), it.topic].filter((x, i, a) => x && a.indexOf(x) === i).join('・');
