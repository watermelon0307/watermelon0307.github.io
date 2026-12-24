// 靈感抽卡的另外三疊：角色、主題、構圖（純資料）。和故事牌一樣，每一疊隨便配都要唸得通。
// 角色、主題後面的字母：d 日常、f 奇幻、s 科幻、m 懸疑；構圖的是 b 分鏡、p 海報、h 人像。沒有寫就是都可以。
import { DECKS as STORY, TASTES, drawOne as storyOne, sayIt } from './spark-words.mjs';

const deck = (text) => text.trim().split('\n').map((l) => { const [t, tags = ''] = l.split('|'); return { t: t.trim(), tags: tags.trim() }; });
const LOOK = deck(`左眼戴著單片眼鏡
頭髮只剪了一半
手腕上綁著褪色的緞帶
外套口袋永遠鼓鼓的|d
走路沒有腳步聲|m
笑的時候會露出虎牙
右手一直戴著手套|m
影子比本人慢半拍|f
身上有海水的味道
制服扣子少了最上面那一顆|d
背後有一對收不起來的小翅膀|f
瞳孔裡有一圈字|s
耳朵後面有條碼|s
圍巾長到拖地
指甲縫裡都是顏料|d
頭髮在黑暗裡會發亮|f
永遠穿著不合身的大衣
臉上有一道從來不解釋的疤|m
說話時眼睛看著別的地方
脖子上掛著一把打不開任何鎖的鑰匙|m
半邊身體是後來修好的|s
抱著一隻不會動的貓|d
鞋子左右不同顏色|d
頭上的角一邊是斷的|f`), HABIT = deck(`每天記下遇到的第一個人
只喝別人倒的水
會幫路邊的石頭取名字|d
睡前一定把門檢查三次|m
看到貓就停下來問好|d
不管去哪裡都先找出口|m
把吃完的糖果紙摺成船|d
生氣的時候話反而變多
只在下雨天寫信
用左手做重要的事
每到一個地方就留下一枚鈕扣
一緊張就數星星|f
對機器比對人有禮貌|s
從不接第一通電話|m
什麼都要湊成雙數
會把別人的話重複一次
早上會跟自己的影子道早安|f
收集別人不要的票根|d
每天備份一次自己的記憶|s
吃飯時一定留一口
說謊之前會先道歉|m
走路只踩同一種顏色的磚|d
看見火就移不開眼睛|f
替每一把武器唱搖籃曲|f`), SECRET = deck(`其實不會游泳
早就知道結局|m
是逃出來的那一個
欠了一個人一條命
每天都在練習說再見
忘了自己真正的名字|f
把最重要的東西弄丟了
曾經是對面那一邊的人
看得到別人剩下的時間|fm
一直在等一個不會來的人
替別人背了一個罪名|m
其實是第二個|s
是全家唯一知道真相的人|m
偷偷學會了被禁止的語言|f
從來沒有贏過
聽得見房子說話|f
身體裡有別人的心臟|s
每年都收到同一張沒署名的卡片|dm
撿到過一封寫給自己的遺書|m
其實比誰都怕黑
答應過不再使用那份力量|f
還留著要還給別人的傘|d
已經被系統註銷了|s
想辭掉這份工作很久了|d`), MOTIF = deck(`打烊以後的水族館|d
雨停之後的操場|d
只在滿月開門的郵局|f
浮在空中的舊車站|f
長滿植物的太空艙|s
沒有人記得的生日|d
最後一家照相館|d
巨人留下的廚房|f
搬家那天的空房間|d
城市上空的鯨魚|f
會下雪的圖書館|f
機器人的午休|s
海底的十字路口|f
不該亮著燈的那一層樓|m
祖母的抽屜|d
月球上的菜市場|s
迷路的節慶遊行|f
少了一個人的合照|m
沉睡的火山與茶館|f
用信件蓋成的房子
末班車上的陌生人|dm
裝著天氣的玻璃瓶|f
被藤蔓接管的遊樂園|m
換季那天的衣櫃|d
兩個太陽的黃昏|s
送貨員與龍|f
忘記關掉的全像廣告|s
只剩聲音的房間|m`), FEEL = deck(`安靜但有一點期待
熱鬧裡的孤單
剛哭完的輕鬆
像做夢一樣不太對勁|m
很暖、很小聲
快要來不及了
終於到家
被看著的感覺|m
懷念但不難過
巨大又溫柔|f
冷清、乾淨|s
吵吵鬧鬧的幸福|d
故事快要開始之前
大家都在忍笑|d
什麼都還沒說出口
神祕但不可怕|f
慶典前一晚
沒有危險卻想逃跑|m
像被月光蓋著|f
訊號快要斷掉|s`), LIGHT = deck(`逆光，邊緣一圈亮
窗光從左邊進來
只有一盞燈
夕陽，影子拉得很長
藍色調，只留一個暖色
陰天，顏色都淡一點
霓虹的兩種顏色打在臉上|s
月光加螢火|f
從水面反射上來的光
正中午，影子很短
低彩度，只有紅色是滿的|m
透過樹葉的光斑
雪地的反光
螢幕的冷光|s
燭光，四周全暗|fm
清晨的粉色和灰色
老照片的黃
只用三種顏色`), TWIST = deck(`主角不要露臉
畫面裡藏一隻貓|d
只能用曲線
把最重要的東西畫得最小
前景放一樣模糊的東西
讓觀眾站在桌子底下看
畫下一秒會發生的事
把季節畫錯|f
不能出現文字
讓兩個人的視線對不上
地平線放在很低的地方
畫面要有風
只畫手和物件
重複同一個形狀三次
留下一半的空白
把白天的場景改成晚上
讓背景說出主角沒說的話|m
試著從水裡往上看`);

const SIZE = deck(`大遠景：人很小，先看見地方|bp
遠景：看得到整個人和四周
全身：從頭到腳，看姿勢和衣服|ph
七分身：到膝蓋，適合走路和拿東西
半身：到腰，手的動作看得到
胸上：表情和一點點衣服|bh
臉部特寫：眼睛放在上面三分之一|bh
大特寫：只留眼睛或嘴巴|b
手或物件的局部：先不要給看臉|b
背影：看他正在看的東西`), ANGLE = deck(`平視，和主角一樣高
稍微從下往上，人會比較有氣勢
很低的仰角，腳很大、頭很小|bp
從上往下，人會顯得小
正上方往下看，像地圖|bp
從肩膀後面看出去|b
從門縫或樹葉之間偷看|b
鏡頭歪一點，讓人不安|b
貼著地面或水面
側面，看得出兩個人的距離|bh
四分之三側臉，最好認也最自然|h
跟著主角一起移動|b`), RAY = deck(`光從後面來，邊緣留一圈亮
光從左上來，右邊臉留影子|h
窗格的影子落在身上
只打亮要看的那一樣東西
前景暗、後景亮
前景亮、後景暗下去
光從下面來，不太對勁|b
陰天柔光，靠線條說話
兩側不同顏色的光|ph
影子拉長，指向主角
頂光，眼睛留在陰影裡|b
逆光剪影，只看得到形狀|bp`);
/** 構圖：名字、什麼時候用、怎麼擺。旁邊那張線稿在 muse-art.mjs，用同一個 id */
export const FRAMES = [
  { id: 'thirds', t: '三分法', tags: '', use: '最不會出錯，什麼都能用', how: '畫面切成九格，主角放在格線交叉的地方，看的方向多留一點空。' }, { id: 'center', t: '置中對稱', tags: 'ph', use: '莊重、像在宣布什麼事', how: '主角在正中間，左右的東西差不多重；一點點不對稱會更有戲。' },
  { id: 'diagonal', t: '對角線', tags: 'bp', use: '速度、衝突、快要跌倒', how: '主要的線條從一個角連到對面的角，人順著它傾斜。' }, { id: 'triangle', t: '三角形', tags: 'ph', use: '三個人，或站得很穩的一個人', how: '頭是尖端、底邊放寬；倒過來的三角形會變得不安。' },
  { id: 'inner', t: '框中框', tags: '', use: '偷看、被困住、回憶', how: '用門、窗、樹枝在畫面裡再框一次，框要比主角暗。' }, { id: 'lead', t: '引導線', tags: 'bp', use: '把眼睛帶到要看的地方', how: '路、欄杆、電線往同一點收，主角站在收起來的地方。' },
  { id: 'space', t: '大片留白', tags: 'ph', use: '寂靜、要放標題的海報', how: '主角只佔四分之一，其他留白；留白的那一邊就是情緒。' }, { id: 'over', t: '過肩', tags: 'b', use: '兩個人說話', how: '前面的人只露出肩膀和一點頭，焦點在對面那個人的臉。' },
  { id: 'curve', t: 'S 形', tags: 'h', use: '站姿、長裙、蜿蜒的路', how: '頭、腰、腳往左右各偏一點，連起來是一條 S。' }, { id: 'layers', t: '前中後三層', tags: 'bp', use: '一張圖交代整個地方', how: '前景暗而大、中景放主角、後景淡而小，三層明暗要分得開。' },
  { id: 'bird', t: '鳥瞰', tags: 'b', use: '場景第一格、迷路、被包圍', how: '從高處往下看，人變成小點，路和影子變成圖案。' }, { id: 'worm', t: '極低角度', tags: 'bp', use: '登場、巨大的對手', how: '地平線壓到最底，人往上收窄，天空佔大部分。' },
  { id: 'cut', t: '切掉一角的特寫', tags: 'bh', use: '情緒最滿的那一格', how: '臉大到出框，額頭或下巴切掉一點，眼睛放在上三分之一。' }, { id: 'back', t: '逆光剪影', tags: 'bp', use: '還不能讓人看到臉', how: '背景最亮、主角全黑，靠外輪廓認出是誰，動作要清楚。' },
  { id: 'mirror', t: '上下倒影', tags: 'p', use: '兩個世界、真假、水邊', how: '地平線放中間，下面是倒影；讓倒影和上面有一個地方不一樣。' }, { id: 'half', t: '左右對切', tags: 'bp', use: '對立、同時發生的兩件事', how: '中間一條線分成兩半，兩邊明暗或顏色相反，視線互看。' },
  { id: 'group', t: '群像環繞', tags: 'p', use: '作品主視覺、很多角色', how: '最重要的人最大放中間，其他人一圈圈往外變小，頭的高度錯開。' }, { id: 'profile', t: '四分之三側臉', tags: 'h', use: '頭像、角色介紹', how: '鼻尖不要超出臉頰線，看的方向多留三分之一的空。' }
];
const end = (s) => (/[。！？」]$/.test(s) ? s : s + '。'), head = (s) => s.split('：')[0];
const by = { frame: (t) => FRAMES.find((f) => f.t === t) || null };
export const frameOf = by.frame;
export const USES = [['', '都可以'], ['b', '分鏡'], ['p', '海報'], ['h', '人像']];
/** 每一種靈感：有哪幾疊牌、味道怎麼分、唸成一句話、要請芝芝延伸時怎麼問 */
export const TYPES = [
  { id: 'story', name: '故事', tastes: TASTES, decks: STORY, say: sayIt, more: '往下想三個不同方向，每個方向一段、六十字以內，開頭用「一、」「二、」「三、」。要具體：第一場戲發生什麼、他會失去什麼、結局可能的轉折。' },
  { id: 'who', name: '角色', tastes: TASTES, decks: [{ ...STORY[0], id: 'who', name: '身分' }, { id: 'look', name: '樣子', color: 'sea', hint: '像是「總是抱著一把傘」', cards: LOOK }, { id: 'habit', name: '習慣', color: 'cheese', hint: '像是「只喝別人倒的水」', cards: HABIT }, { id: 'secret', name: '秘密', color: 'taro', hint: '接在「沒有人知道他」後面', cards: SECRET }], say: (h) => `${h.who}。${h.look}，${h.habit}。沒有人知道，這個人${end(h.secret)}`, more: '替這個角色補三件事，每件一段、六十字以內，開頭用「一、」「二、」「三、」：說話的方式和一句口頭禪、最怕失去的東西、和另一個人的關係。' },
  { id: 'theme', name: '主題', tastes: TASTES, decks: [{ id: 'motif', name: '題材', color: 'strawberry', hint: '像是「打烊以後的水族館」', cards: MOTIF }, { id: 'feel', name: '氣氛', color: 'taro', hint: '像是「終於到家」', cards: FEEL }, { id: 'light', name: '光線', color: 'cheese', hint: '像是「只有一盞燈」', cards: LIGHT }, { id: 'twist', name: '試試看', color: 'matcha', hint: '給自己一個小限制', cards: TWIST }], say: (h) => `畫「${h.motif}」。氣氛是${h.feel}；光線：${h.light}。試試看：${end(h.twist)}`, more: '照這個主題想三個可以直接動筆的畫面，每個一段、六十字以內，開頭用「一、」「二、」「三、」：畫面裡有誰、正在做什麼、最先看到的是哪裡。' },
  { id: 'frame', name: '構圖', tastes: USES, decks: [{ id: 'frame', name: '構圖', color: 'sea', art: true, cards: FRAMES }, { id: 'size', name: '景別', color: 'cheese', hint: '像是「半身：到腰」', cards: SIZE }, { id: 'angle', name: '角度', color: 'taro', hint: '像是「從門縫偷看」', cards: ANGLE }, { id: 'ray', name: '光', color: 'caramel', hint: '像是「逆光，邊緣一圈亮」', cards: RAY }], say: (h) => { const f = by.frame(h.frame); return `${h.frame}${f ? `（${f.use}）` : ''}，${head(h.size)}，${h.angle.replace(/，.*$/, '')}。${f ? f.how : ''}${end(h.ray)}`; }, more: '照這個構圖想三個不同的畫面，每個一段、六十字以內，開頭用「一、」「二、」「三、」：主角在畫面的哪裡、看向哪裡、前景和背景各放什麼。' }
];
/** 設定存在哪：故事牌沿用原本的位置，之前抽到的不會不見 */
export const keyOf = (type, k) => (type === 'story' ? `creator.spark.${k}` : `creator.spark.${type}.${k}`);
export const museOf = (id) => TYPES.find((t) => t.id === id) || TYPES[0];
/** 抽一張：照味道挑，最近抽過的先避開；own 是使用者自己加的牌 */
export function pickCard(type, id, { taste = '', avoid = [], own = [], random = Math.random } = {}) {
  if (type === 'story' || id === 'who') return storyOne(id, { taste, avoid, own, random });
  const all = [...own.map((t) => ({ t, tags: '' })), ...museOf(type).decks.find((d) => d.id === id).cards].filter((c) => !taste || !c.tags || c.tags.includes(taste)), fresh = all.filter((c) => !avoid.includes(c.t)), list = fresh.length ? fresh : all; return list[Math.floor(random() * list.length)].t;
}
/** 一次抽好整組；keep 是鎖住、不要換的那幾張 */
export const pickAll = (type, opts = {}, keep = {}) => Object.fromEntries(museOf(type).decks.map((d) => [d.id, keep[d.id] || pickCard(type, d.id, { ...opts, own: opts.own?.[d.id] || [] })]));
