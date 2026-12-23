// 範例：一本小說、一場短劇本、一支短影片、一篇有參考資料的文章，四種作品各看得到一次。
import { newBlock } from '../../fmt/blocks.mjs';
import { today, addDays, nowISO } from '../../core/time.mjs';
import { createBook, partsOf, lastPart } from './data.mjs';
import { store } from '../../core/store.mjs';
import { citeText } from './cite.mjs';
import { newShot } from './script/format.mjs';
import { shortId } from '../../core/id.mjs';

const paras = (text) => text.trim().split('\n').map((t) => t.trim()).filter(Boolean).map((content) => newBlock('paragraph', { content }));
const lines = (rows) => rows.map(([type, content]) => ({ ...newBlock('paragraph', { content }), type: 's-' + type }));
const ONE = `鐵捲門卡在一半。許清蹲下來，從縫裡看見地上有一道光，是後面的窗戶沒有關好。
三年沒有人來過這裡。她側著身子鑽進去，灰塵的味道先到，然後是藥水，酸酸的，像放太久的醋。阿嬤以前總說，聞習慣了就會想它。
「有人在嗎？」她喊完覺得好笑。
沒有人。只有櫃台上那隻手錶，錶面朝下扣著。她翻過來，指針停在三點整。
隔壁的鐘錶行亮著燈。江文正站在門口，手裡還拿著放大鏡，像是站了很久。
「妳是許清吧。」他說，「妳阿嬤說，妳二十九歲會回來。」
許清想說她下個月才滿二十九，話到嘴邊又收回去。門外那隻貓叫了一聲，往店裡看，又走開了。`;
const TWO = `暗房的門要用肩膀頂。紅色的安全燈居然還會亮，她站在那片紅裡，覺得自己像一張還沒有顯影的紙。
架子上排著十二個底片盒，盒蓋上貼著阿嬤的字：日期、客人的名字、付了錢沒有。字寫得很小，每一筆都收得很緊。
第十三個沒有名字，只有日期。
許清把它拿到燈下看了兩次。上面寫的是明年的十月二十一日。
「寫錯了吧。」她對自己說。可是阿嬤從來不寫錯日期。她連鹽罐上都會寫哪一天開的。
她把盒子放回去，又拿下來，放進外套的口袋。底片很輕，走路的時候會在裡面輕輕地響。`;
const THREE = `江文政的店裡有四十幾個鐘，沒有兩個走得一樣。
「不調嗎？」許清問。
「調了，它們就都一樣了。」他說得很認真，好像那是一件可惜的事。
他把阿嬤的手錶打開，用鑷子夾出一小片東西，比指甲還薄。
是一截底片。
「難怪它不走。」江文正把放大鏡遞給她。
畫面很小。是照相館的門口，有個人蹲在鐵捲門前面，側著身子，正要鑽進去。外套是她現在身上這一件。`;
const FOUR = `前一天清晨，河堤上只有小椿。她背著書包，書包裡沒有書，是一台比她年紀還大的相機。
「妳擋到我的光了。」小椿說。
許清往旁邊退了一步。
「妳阿嬤教我的。她說等光跟等公車一樣，妳一低頭，它就過去了。」`;
const refs = () => [
  { id: shortId(8), type: 'paper', title: 'A brief afternoon nap following nocturnal sleep restriction: Which nap duration is most recuperative?', authors: ['Brooks, Amber', 'Lack, Leon'], year: '2006', source: 'Sleep', vol: '29', issue: '6', pages: '831–840', url: '', doi: '10.1093/sleep/29.6.831' },
  { id: shortId(8), type: 'paper', title: 'The post-lunch dip in performance', authors: ['Monk, Timothy H.'], year: '2005', source: 'Clinics in Sports Medicine', vol: '24', issue: '2', pages: 'e15–e23', url: '', doi: '' },
  { id: shortId(8), type: 'paper', title: 'Sleep-dependent learning: a nap is as good as a night', authors: ['Mednick, Sara', 'Nakayama, Ken', 'Stickgold, Robert'], year: '2003', source: 'Nature Neuroscience', vol: '6', issue: '7', pages: '697–698', url: '', doi: '10.1038/nn1078' }
];
export const samples = () => {
  const S = { sample: true }, T = today(), log = Object.fromEntries([[9, 214], [8, 96], [6, 268], [5, 121], [3, 187], [1, 142]].map(([d, n]) => [addDays(T, -d), n]));
  const novel = createBook({ ...S, title: '星期三的燈', form: 'novel', line: '回到關了三年的照相館，她找到一捲還沒發生的底片。', color: 'caramel', goal: { day: 500 }, log,
    people: [{ id: shortId(8), name: '許清', aliases: ['小清'], role: '主角', age: 28, note: '在台北修圖。看照片先看影子。', say: '話少，想說的常常吞回去。', color: 'caramel' }, { id: shortId(8), name: '江文正', aliases: [], role: '隔壁鐘錶行', age: 41, note: '修得好別人的鐘，自己的從來不調。', say: '每句話都很認真，聽起來像在開玩笑。', color: 'sea' }, { id: shortId(8), name: '小椿', aliases: [], role: '國中生', age: 14, note: '阿嬤最後一個學生。', color: 'matcha' }, { id: shortId(8), name: '阿嬤', aliases: ['許月娥'], role: '照相館主人', age: '', note: '三年前過世。日期從來不寫錯。', color: 'taro' }],
    places: [{ id: shortId(8), name: '照相館', note: '明光照相館。鐵捲門卡在一半，後面有暗房。' }, { id: shortId(8), name: '河堤', note: '早上六點的光最好。' }],
    parts: [{ type: 'volume', title: '顯影', kids: [{ type: 'chapter', title: '鐵捲門', status: 'done', when: '第一天傍晚', place: '照相館', line: '許清回到阿嬤的照相館，手錶停在三點。', blocks: paras(ONE) }, { type: 'chapter', title: '第十三捲', status: 'edit', when: '第一天晚上', place: '照相館', line: '暗房裡多了一捲底片，日期是明年。', blocks: paras(TWO) }, { type: 'chapter', title: '三點整', status: 'draft', when: '第三天下午', place: '鐘錶行', line: '手錶裡藏著一截底片，拍到她回來那一天。', blocks: paras(THREE) }, { type: 'chapter', title: '等光', status: 'draft', when: '第二天清晨', place: '河堤', line: '小椿說，是阿嬤教她拍照的。', blocks: paras(FOUR) }] }, { type: 'volume', title: '定影', kids: [{ type: 'chapter', title: '鑰匙', status: 'idea', line: '江文正承認，他一直有照相館的鑰匙。' }] }] });
  const rows = partsOf(novel.id).filter((p) => p.type === 'chapter').sort((a, b) => (a.parentId === b.parentId ? a.order - b.order : 0)), by = (t) => rows.find((p) => p.title === t)?.id;
  store.update(novel.id, { clues: [{ id: shortId(8), text: '手錶為什麼停在三點', plant: by('鐵捲門'), pay: by('三點整') }, { id: shortId(8), text: '第十三捲的日期是明年', plant: by('第十三捲'), pay: null }, { id: shortId(8), text: '門口的貓往店裡看', plant: by('鐵捲門'), pay: null }], last: { part: by('等光'), at: nowISO() } }, { undo: false });
  const film = createBook({ ...S, title: '末班車', form: 'script', style: 'film', line: '開了三十年的末班車，今晚只剩一個乘客。', color: 'sea', people: [{ id: shortId(8), name: '老周', aliases: [], role: '司機', age: 58, note: '明天退休。' }, { id: shortId(8), name: '小蔓', aliases: [], role: '乘客', age: 19, note: '第一次一個人搭末班車。' }],
    parts: [{ type: 'chapter', title: '', status: 'draft', blocks: lines([['scene', '外景　公車站牌　夜'], ['action', '雨剛停。站牌的燈閃了兩下，亮了。小蔓抱著一個紙箱，看著空空的馬路。'], ['action', '一輛公車慢慢靠過來，車裡只有司機。'], ['scene', '內景　公車　夜'], ['char', '老周'], ['paren', '看著後照鏡'], ['line', '這班車只到河堤喔。'], ['char', '小蔓'], ['line', '我知道。我就是要去河堤。'], ['action', '老周沒有馬上開車。他把收音機轉小聲。'], ['char', '老周'], ['line', '箱子裡是什麼？'], ['char', '小蔓'], ['line', '我爸的東西。他以前都坐這一班。'], ['scene', '外景　河堤　清晨'], ['action', '公車停在路的盡頭，門開著。兩個人坐在階梯上，紙箱放在中間。'], ['char', '老周'], ['line', '他每次都坐最後一排，說那裡看得到整條河。'], ['trans', '淡出']]) }] });
  createBook({ ...S, title: '半熟蛋只要一個數字', form: 'script', style: 'short', line: '三十秒，講清楚一件事', color: 'cheese', parts: [{ type: 'chapter', title: '', status: 'draft', shots: [newShot({ sec: 3, view: '蛋切開，蛋黃慢慢流下來', say: '想要這種蛋黃，記一個數字就好。', cap: '6 分 30 秒' }), newShot({ sec: 5, view: '水滾，用湯匙把蛋放進鍋裡', say: '水滾了再放蛋，冰箱拿出來直接下鍋。' }), newShot({ sec: 4, view: '計時器特寫', say: '計時六分半，中間不用管它。', cap: '中火' }), newShot({ sec: 5, view: '蛋撈進冰水', say: '時間到馬上泡冰水，不然它會自己繼續熟。', cap: '冰水 3 分鐘' }), newShot({ sec: 4, view: '剝殼，手邊有飯', say: '泡三分鐘再剝，殼會很好剝。' }), newShot({ sec: 4, view: '蛋放在飯上，淋醬油', say: '淋一點醬油，今天的午餐就有了。' })] }] });
  const list = refs(), [nap, dip, learn] = list, c = (r) => citeText(r, 'apa'), h = (content) => newBlock('heading', { level: 1, content });
  createBook({ ...S, title: '午睡多久剛好', form: 'article', line: '整理三篇研究，找出適合上班日的午睡長度', refs: list, parts: [{ type: 'chapter', status: 'draft', blocks: [h('下午為什麼會想睡'), ...paras(`下午一兩點精神變差，不一定是因為午餐。研究發現，沒有吃午餐、也不知道現在幾點的人，一樣會在這段時間變慢${c(dip)}。這是身體的節律，不是意志力的問題。`), h('十分鐘、二十分鐘、三十分鐘'), ...paras(`有一個實驗讓前一晚沒睡飽的人，在下午睡五、十、二十或三十分鐘${c(nap)}。結果差很多：`), newBlock('bullet', { content: '五分鐘：和沒睡差不多。' }), newBlock('bullet', { content: '**十分鐘**：醒來馬上變好，有些效果維持超過兩個半小時。' }), newBlock('bullet', { content: '二十分鐘：醒來半個多小時之後才開始變好。' }), newBlock('bullet', { content: '三十分鐘：剛醒的時候反而更昏沉，之後才變好。' }), h('什麼時候可以睡久一點'), ...paras(`如果是為了把剛學的東西記牢，六十到九十分鐘的午睡也有幫助${c(learn)}。平常上班日大概沒有這麼長的空檔，週末複習的時候可以試試。`), h('我打算怎麼做'), newBlock('checkbox', { content: '平日鬧鐘設十五分鐘：五分鐘入睡，睡十分鐘', checked: false }), newBlock('checkbox', { content: '試兩個星期，記下三點的精神', checked: false })] }] });
  const last = lastPart(store.peek(film.id), partsOf(film.id)); store.update(film.id, { last: { part: last.id, at: new Date(Date.now() - 864e5).toISOString() } }, { undo: false });
};
