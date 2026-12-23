/* chizu
{
  "id": "daily-poem", "name": "每日一首", "version": "1.0.0", "author": "芝芝", "icon": "feather", "chizu": ">=1.0.0",
  "desc": "每天一首短詩，喜歡的收進筆記。",
  "permissions": [{ "id": "create:note", "why": "按「收進筆記」時存一則筆記" }],
  "widgets": [{ "id": "today", "name": "每日一首", "desc": "三十五首唐宋絕句輪流出現", "sizes": ["s", "m"] }]
}
*/
// 都是公有領域的唐宋絕句。一行一首：題目｜作者｜四句
const POEMS = `靜夜思｜李白｜床前明月光，疑是地上霜。舉頭望明月，低頭思故鄉。
登鸛雀樓｜王之渙｜白日依山盡，黃河入海流。欲窮千里目，更上一層樓。
春曉｜孟浩然｜春眠不覺曉，處處聞啼鳥。夜來風雨聲，花落知多少。
鹿柴｜王維｜空山不見人，但聞人語響。返景入深林，復照青苔上。
相思｜王維｜紅豆生南國，春來發幾枝。願君多采擷，此物最相思。
江雪｜柳宗元｜千山鳥飛絕，萬徑人蹤滅。孤舟蓑笠翁，獨釣寒江雪。
尋隱者不遇｜賈島｜松下問童子，言師採藥去。只在此山中，雲深不知處。
登樂遊原｜李商隱｜向晚意不適，驅車登古原。夕陽無限好，只是近黃昏。
竹里館｜王維｜獨坐幽篁裡，彈琴復長嘯。深林人不知，明月來相照。
問劉十九｜白居易｜綠螘新醅酒，紅泥小火爐。晚來天欲雪，能飲一杯無？
早發白帝城｜李白｜朝辭白帝彩雲間，千里江陵一日還。兩岸猿聲啼不住，輕舟已過萬重山。
望廬山瀑布｜李白｜日照香爐生紫煙，遙看瀑布掛前川。飛流直下三千尺，疑是銀河落九天。
送孟浩然之廣陵｜李白｜故人西辭黃鶴樓，煙花三月下揚州。孤帆遠影碧空盡，唯見長江天際流。
楓橋夜泊｜張繼｜月落烏啼霜滿天，江楓漁火對愁眠。姑蘇城外寒山寺，夜半鐘聲到客船。
泊秦淮｜杜牧｜煙籠寒水月籠沙，夜泊秦淮近酒家。商女不知亡國恨，隔江猶唱後庭花。
山行｜杜牧｜遠上寒山石徑斜，白雲生處有人家。停車坐愛楓林晚，霜葉紅於二月花。
清明｜杜牧｜清明時節雨紛紛，路上行人欲斷魂。借問酒家何處有？牧童遙指杏花村。
九月九日憶山東兄弟｜王維｜獨在異鄉為異客，每逢佳節倍思親。遙知兄弟登高處，遍插茱萸少一人。
芙蓉樓送辛漸｜王昌齡｜寒雨連江夜入吳，平明送客楚山孤。洛陽親友如相問，一片冰心在玉壺。
出塞｜王昌齡｜秦時明月漢時關，萬里長征人未還。但使龍城飛將在，不教胡馬度陰山。
涼州詞｜王翰｜葡萄美酒夜光杯，欲飲琵琶馬上催。醉臥沙場君莫笑，古來征戰幾人回？
涼州詞｜王之渙｜黃河遠上白雲間，一片孤城萬仞山。羌笛何須怨楊柳，春風不度玉門關。
回鄉偶書｜賀知章｜少小離家老大回，鄉音無改鬢毛衰。兒童相見不相識，笑問客從何處來。
詠柳｜賀知章｜碧玉妝成一樹高，萬條垂下綠絲絛。不知細葉誰裁出，二月春風似剪刀。
絕句｜杜甫｜兩個黃鸝鳴翠柳，一行白鷺上青天。窗含西嶺千秋雪，門泊東吳萬里船。
江南逢李龜年｜杜甫｜岐王宅裡尋常見，崔九堂前幾度聞。正是江南好風景，落花時節又逢君。
夜雨寄北｜李商隱｜君問歸期未有期，巴山夜雨漲秋池。何當共剪西窗燭，卻話巴山夜雨時。
秋夕｜杜牧｜銀燭秋光冷畫屏，輕羅小扇撲流螢。天階夜色涼如水，臥看牽牛織女星。
送元二使安西｜王維｜渭城朝雨浥輕塵，客舍青青柳色新。勸君更盡一杯酒，西出陽關無故人。
滁州西澗｜韋應物｜獨憐幽草澗邊生，上有黃鸝深樹鳴。春潮帶雨晚來急，野渡無人舟自橫。
題西林壁｜蘇軾｜橫看成嶺側成峰，遠近高低各不同。不識廬山真面目，只緣身在此山中。
飲湖上初晴後雨｜蘇軾｜水光瀲灩晴方好，山色空濛雨亦奇。欲把西湖比西子，淡妝濃抹總相宜。
曉出淨慈寺送林子方｜楊萬里｜畢竟西湖六月中，風光不與四時同。接天蓮葉無窮碧，映日荷花別樣紅。
遊園不值｜葉紹翁｜應憐屐齒印蒼苔，小扣柴扉久不開。春色滿園關不住，一枝紅杏出牆來。
元日｜王安石｜爆竹聲中一歲除，春風送暖入屠蘇。千門萬戶曈曈日，總把新桃換舊符。`.split('\n').map((l) => { const [title, by, text] = l.split('｜'); return { title, by, lines: text.match(/[^，。？]+[，。？]/g) }; });
const dayNo = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
chizu.widget('today', {
  state: { move: 0, kept: false },
  view(me) {
    const p = POEMS[(dayNo() + me.state.move) % POEMS.length], short = p.lines[0].length <= 6, lines = short ? [p.lines.slice(0, 2).join(''), p.lines.slice(2).join('')] : p.lines;
    return ui.col([ui.col([ui.text(lines.join('\n'), { serif: true, size: 'l', align: 'center' }), ui.text(`${p.title}・${p.by}`, { size: 's', dim: true, align: 'center' })], { gap: 's', fill: true }), ui.row([ui.button('換一首', 'next', { icon: 'refresh-cw', small: true, kind: 'plain' }), ui.button(me.state.kept ? '收好了' : '收進筆記', 'keep', { icon: me.state.kept ? 'check' : 'bookmark', small: true, kind: 'plain', disabled: me.state.kept })], { align: 'center', spread: true })]);
  },
  on: {
    next(me) { me.state.move += 1; me.state.kept = false; },
    async keep(me) { const p = POEMS[(dayNo() + me.state.move) % POEMS.length]; await chizu.data.create('note', { title: `${p.title}（${p.by}）`, markdown: p.lines.map((l) => '> ' + l).join('\n'), tags: ['詩'] }); me.state.kept = true; chizu.toast('收進筆記了', { tone: 'ok' }); }
  }
});
