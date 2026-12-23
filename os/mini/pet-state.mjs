// 共同寵物的狀態與目錄。不碰畫面、不碰網路：寵物頁、房間、桌面小組件共用。
//
// 數字由伺服器算好存在 item.data（20270323_warmth_link_mini_pets.sql）：full 飽足、joy 心情、clean 乾淨，都是「at 那一刻」的值。
// 這裡只用同一套公式換成現在的樣子；手機時間不準也沒關係，請傳 store.now()。
// 目錄（LIKES、WEAR、FOODS）跟 SQL 裡那幾支 warmth_link__pet_… 一樣，mini-pets.sql.test.mjs 會比對。

/** 每小時掉多少、最低停在哪裡。再久沒來也只會想你們 */
export const DECAY = { full: [2, 8], joy: [1.5, 12], clean: [.9, 10] };
export const LIKES = { cat: ['fish', 'pudding'], dog: ['sweetpotato', 'biscuit'], rabbit: ['carrot', 'soup'], fox: ['grape', 'jam'], hamster: ['sunflower', 'popcorn'], penguin: ['fish', 'melon'], dragon: ['pumpkin', 'pudding'], mist: ['strawberry', 'jam'] };
export const FOODS = ['meal', 'biscuit', 'fish', 'jam', 'popcorn', 'pudding', 'soup', 'turnip', 'carrot', 'potato', 'strawberry', 'tomato', 'eggplant', 'corn', 'melon', 'sunflower', 'sweetpotato', 'pumpkin', 'grape', 'spinach', 'daikon', 'cabbage'];
/** 穿戴：slot 穿在哪；bond 要多親密；found 要先找到什麼；own＝在農場換的 */
export const WEAR = {
  ribbon: { name: '蝴蝶結', slot: 'head', bond: 0 }, beret: { name: '貝雷帽', slot: 'head', bond: 0 }, beanie: { name: '毛線帽', slot: 'head', bond: 40 }, nightcap: { name: '睡帽', slot: 'head', bond: 80 }, crown: { name: '紙皇冠', slot: 'head', bond: 160 },
  wreath: { name: '花環', slot: 'head', bond: 0, found: 'petal' }, party: { name: '派對帽', slot: 'head', bond: 0, found: 'polaroid' }, straw: { name: '草帽', slot: 'head', bond: 0, own: true }, pumpkinhat: { name: '南瓜帽', slot: 'head', bond: 0, own: true }, sunpin: { name: '向日葵髮夾', slot: 'head', bond: 0, own: true },
  glasses: { name: '圓框眼鏡', slot: 'face', bond: 20 }, shades: { name: '墨鏡', slot: 'face', bond: 110 },
  scarf: { name: '圍巾', slot: 'neck', bond: 0 }, bandana: { name: '領巾', slot: 'neck', bond: 30 }, bowtie: { name: '領結', slot: 'neck', bond: 60 }, bell: { name: '鈴鐺項圈', slot: 'neck', bond: 0, found: 'bell' },
  pack: { name: '小背包', slot: 'back', bond: 90 }, cape: { name: '披風', slot: 'back', bond: 130 }, wings: { name: '紙翅膀', slot: 'back', bond: 200 }
};
export const SLOTS = [['head', '頭上'], ['face', '臉上'], ['neck', '脖子'], ['back', '背上']];
/** 牠找到的小東西：名字、怎麼找到的。伺服器決定什麼時候找到，沒有隨機 */
export const THINGS = {
  crumb: ['餅乾屑', '第一次餵牠'], thread: ['毛線頭', '第一次陪牠玩'], bubble: ['泡泡瓶', '第一次洗澡'], button: ['成對的鈕扣', '同一天都來過'], marble: ['藍色彈珠', '連續三天有人來'], shell: ['貝殼', '連續七天有人來'],
  bell: ['小鈴鐺', '連續十四天有人來'], star: ['掉下來的星星', '輪流照顧十次'], stone: ['心形石頭', '輪流照顧三十次'], feather: ['灰羽毛', '摸滿三十下'], fav: ['舔乾淨的碗', '吃到最愛的東西'], seed: ['一顆種子', '吃到農場的收成'],
  dew: ['一瓶晨露', '清晨來看牠'], moon: ['月亮碎片', '半夜來看牠'], letter: ['沒寄出的信', '隔三天再見面'], coin: ['舊銅板', '親密一百'], ring: ['草編戒指', '長大那天'], key: ['舊鑰匙', '房間放滿十件家具'],
  petal: ['花瓣', '春天在一起'], wave: ['海玻璃', '夏天在一起'], maple: ['楓葉', '秋天在一起'], snow: ['不會化的雪', '冬天在一起'], polaroid: ['拍立得', '一起三十天'], cake: ['生日蠟燭', '一起一年']
};
export const GROW = [{ bond: 40, days: 2 }, { bond: 160, days: 10 }];   // 幼年→少年→成年

const H = 3600000, r1 = (x) => Math.round(x * 10) / 10;
export function petNow(d, now) {
  const h = Math.max(0, now - (d.at || now)) / H, v = (k) => Math.max(DECAY[k][1], r1((d[k] ?? 60) - h * DECAY[k][0]));
  return { full: v('full'), joy: v('joy'), clean: v('clean'), away: d.last ? Math.max(0, now - d.last.at) / H : 0 };
}
/** 給 drawPet 用的 */
export const petSpec = (x) => ({ sp: x.data.sp, coat: x.data.coat || 0, stage: x.data.stage || 0, wear: x.data.wear || {}, seed: x.id });
/** 現在在不在睡：晚上十一點到早上六點，剛被照顧過十分鐘內會醒著 */
export const asleep = (d, now) => { const t = new Date(now), h = t.getHours(); return (h >= 23 || h < 6) && now - (d.last?.at || 0) > 10 * 60000; };
/** 現在的樣子：want 牠想要什麼、face 表情、line 一句話 */
export function petMood(d, now) {
  const s = petNow(d, now);
  if (asleep(d, now)) return { ...s, want: null, face: 'sleep', line: '睡著了' };
  if (s.away >= 48) return { ...s, want: 'pat', face: 'sad', line: '好想你們' };
  if (s.full < 34) return { ...s, want: 'feed', face: 'sad', line: '肚子餓了' };
  if (s.clean < 34) return { ...s, want: 'wash', face: 'half', line: '想洗澡' };
  if (s.joy < 38) return { ...s, want: 'play', face: 'half', line: '有點無聊' };
  if (s.joy > 80 && s.full > 55) return { ...s, want: null, face: 'happy', line: '今天很開心' };
  return { ...s, want: null, face: 'open', line: '在等你們' };
}
/** 離下一個階段還差多少 { bond, days }；已經成年就是 null */
export function toGrow(d, now) { const g = GROW[d.stage || 0]; if (!g) return null; return { bond: Math.max(0, g.bond - d.bond), days: Math.max(0, Math.ceil(g.days - (now - d.born) / (24 * H))), part: Math.min(1, d.bond / g.bond, (now - d.born) / (g.days * 24 * H)) }; }

// ---------- 小日記：牠的口氣，一天一頁 ----------
const pick = (list, seed) => { let n = 7; for (const c of seed) n = (n * 31 + c.codePointAt(0)) >>> 0; return list[n % list.length]; };
const N = ['', '一', '兩', '三', '四', '五', '六', '七', '八', '九', '十'], num = (n) => (n <= 10 ? N[n] : String(n));
/** 一句話是一串字和人：{ p: 編號 } 由畫面換成名字。me 是現在在看的人（寫「你」） */
export function diary(day, { me, foods = {}, seed = '' } = {}) {
  const w = day.data, who = Object.entries(w.who || {}), key = seed + day.slot, say = (k, ...l) => pick(l, key + k), P = (id) => (id === me ? '你' : { p: id }), out = [];
  const did = (act) => who.filter(([, a]) => a[act]).map(([id, a]) => [id, a[act]]), join = (list) => list.flatMap(([id], i) => [i ? (i === list.length - 1 ? '和' : '、') : '', P(id)]), sum = (list) => list.reduce((n, [, c]) => n + c, 0);
  if (w.came) out.push([say('came', '今天搬進來。先把每個角落都聞過一遍。', '今天搬進來。墊子是軟的，窗戶是亮的。', '新家到了。我決定喜歡這裡。')]);
  if (w.away) out.push([say('away', '好多天沒有人來。我把毛線排成一排，等你們數。', '門一直沒有開。後來開了。', '等得有點久，所以先不撲上去，等三秒。')]);
  const fed = did('feed'); if (fed.length) {
    const ate = Object.keys(w.food || {}).filter((k) => k !== 'meal').map((k) => foods[k]).filter(Boolean).slice(0, 2);
    out.push([...join(fed), ate.length ? '餵我吃了' + ate.join('和') + '。' : '餵了我。', ate.length ? say('ate', '我把碗舔到發亮。', '聞起來有太陽的味道。', '下次還要。') : say('meal', '吃得很飽。', '最後一口留到晚上。', '碗空了，是我吃的。')]);
  }
  const play = did('play'); if (play.length) out.push([...join(play), '陪我玩了' + num(sum(play)) + '次。', say('play', '球滾到櫃子底下，明天再撿。', '我贏了，應該吧。', '跑太快，撞到自己的尾巴。', '我們發明了新的規則。')]);
  const wash = did('wash'); if (wash.length) out.push([...join(wash), '幫我洗澡。', say('wash', '不喜歡水，喜歡洗完的毛巾。', '泡泡飛走一個，我追了一下。', '現在聞起來像新的。')]);
  const pat = did('pat'); if (pat.length) out.push([...join(pat), '摸了我' + num(sum(pat)) + '下。', say('pat', '耳朵後面最好。', '我假裝睡著。', '有認真數。')]);
  for (const k of w.found || []) if (THINGS[k]) out.push([say('f' + k, '撿到', '找到', '叼回來') + '「' + THINGS[k][0] + '」，' + say('g' + k, '藏在墊子下面。', '先不告訴別人。', '想分你們一半。')]);
  if (w.grew) out.push([w.grew === 2 ? '今天門把變得很近。我長大了。' : '影子好像變長了一點。']);
  if (w.both && who.length === 2) out.push([say('both', '今天你們兩個都來了。', '兩個人的腳步聲，我都認得。')]); else if (who.length > 2) out.push(['今天來了' + num(who.length) + '個人。']);
  return out;
}
