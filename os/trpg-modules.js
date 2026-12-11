/* 餘溫跑團大廳 —— 原創模組（os/trpg-modules.js）
 *
 * 這裡只放餘溫自己寫的原創模組。別人的劇本（包括翻譯）一律走「外部劇本匯入」，只存在使用者自己的裝置上，不放進網站。
 *
 * 模組格式（AI 生成的即興冒險、使用者匯入的 JSON 也用同一種）：
 *   玩家看得到：title、blurb、hook（開場朗讀）、players、minutes、genre、tone、rating、warn、pcHint
 *   只有主持人看得到（劇透）：truth、npcs[].secret、scenes[].gm、clues、endings
 *   scenes[]：{ id, name, art（場景背景）, motif（圖案）, read（描寫，朗讀給玩家）, gm, npcs, spots（可以調查的地方）, exits（往哪裡走）, finale（結局選項）
 *     畫面（都可以省略）：mood（night|day|fog|red|warm|dark）、sign／signSub（月台站名）、figure（車窗外的人影）、time（鐘面 HH:MM）、focus（強調）、
 *     tag（地圖上的短名）、ero（0～100，進場時畫面的黑暗／霧氣程度）、lose（進場時被黑暗吞沒、之後去不了的場景 id）
 *     spots[].at：[x, y]（場景圖上的熱點位置，座標 1000×600；省略就不在畫面上標）
 *   map：要畫在小地圖上的場景 id（依序）；mapKind：train（車廂）或 path（路線）}
 *     spots[]：{ id, label, text, clue } 或帶檢定 { id, label, check:{ attr, why, full:{ text, clue }, cost:{ text, clue, mind/hp }, miss:{ text, mind/hp } } }
 *     exits[]：{ label, to, need:[線索 id]（可省略） }
 *     finale[]：{ label, ending, need:[線索 id]（可省略）, hint（條件不夠時的提示） }
 *   endings[]：{ id, name, kind:best|normal|bad, text }
 */
(function (G) {
  'use strict';

  var LIST = [
    {
      id: 'w-bell', title: '雨夜鐘樓的失物招領', en: 'Lost & Found at the Rain Bell',
      system: 'warmth', source: 'original', author: '餘溫原創', license: '餘溫 WARMTH 原創模組',
      players: [1, 4], minutes: [45, 75], genre: ['奇幻', '解謎', '溫柔'], tone: '雨夜、紙頁、懷舊', rating: '全年齡', warn: ['親人過世（回憶）'],
      theme: 'library', cover: { hue: 152, motif: 'clock' },
      blurb: '停了十年的鐘樓在雨夜響了十三下。隔天起，城裡的人陸續收到寫著自己名字的「失物」——可是那些東西，他們從來沒有弄丟過。',
      hook: '雨下到第三天，白鴉圖書館的失物招領處已經堆不下了。\n櫃檯上每一件東西都繫著一張手寫標籤：舊雨傘、半張車票、一隻打不開的音樂盒……標籤上寫的，全是城裡真實存在的名字。\n你們是圖書館的夜間志工。館長艾琳把鑰匙交給你們的時候，手在發抖：「拜託，在鐘再響一次以前，查出是怎麼回事。」',
      pcHint: '適合任何人：夜間志工、路過避雨的旅人、來領東西的失主，都可以。',
      truth: '已故的守鐘人莫爾懂一種溫柔的魔法：人們「放下」的回憶不會消失，他把它們收進鐘樓第十三個齒輪裡，等主人準備好再還回去。十年前莫爾過世，鐘停了。三天前雷擊讓鐘重新走動，被收藏的回憶開始化成實物回到主人手上。\n館長艾琳十年前失去了妹妹莉亞，因為太痛，她放下了「莉亞的聲音」這段回憶，現在後悔了。她每晚偷偷上緊發條，想讓鐘走快一點找回那段聲音——但如果鐘連續三晚響滿十三下，所有回憶會一口氣湧回來，整座城會被淹沒在一夜的眼淚裡。今晚就是第三晚。\n最好的解法：找到莉亞的回憶（刻在齒輪上），陪艾琳好好聽一次、好好道別，鐘就會自己停在十二點。',
      npcs: [
        { id: 'irene', name: '艾琳', role: '白鴉圖書館館長', look: '三十多歲，灰色開襟毛衣，總是戴著一枚舊懷錶。', voice: '說話很輕，習慣先道歉。', secret: '每晚偷偷替鐘樓上緊發條，想找回已故妹妹莉亞的聲音。', hue: 200 },
        { id: 'grace', name: '葛蕾絲婆婆', role: '來領失物的老太太', look: '撐著一把黑色舊雨傘，傘骨斷了一根。', voice: '慢慢的、帶著笑。', secret: '雨傘是她和過世的丈夫最後一次散步時用的，她曾經以為自己想忘掉。', hue: 30 },
        { id: 'crow', name: '白鴉', role: '住在鐘樓的白色烏鴉', look: '比一般烏鴉大一圈，眼睛是琥珀色。', voice: '只會說三個字以內的話。', secret: '守鐘人莫爾養的鳥，知道齒輪的祕密，會帶路但不會直接說答案。', hue: 50 },
        { id: 'moore', name: '莫爾（回聲）', role: '已故的守鐘人', look: '只在鐘聲裡出現的模糊身影。', voice: '像隔著一層雨的老人聲音。', secret: '他的回聲會告訴有共感的人：「讓鐘停下的不是鎖，是道別。」', hue: 260 }
      ],
      clues: [
        { id: 'c1', name: '同一支鋼筆', text: '所有失物標籤的筆跡都一樣，用的是老式鋼筆墨水——像是很多年前寫好的。' },
        { id: 'c2', name: '被放下的東西', text: '回來的都不是「弄丟」的東西，而是主人曾經「想要忘掉」的回憶。' },
        { id: 'c3', name: '空的鑰匙鉤', text: '館長室裡掛鐘樓鑰匙的鉤子是空的，旁邊有新的機油漬。' },
        { id: 'c4', name: '十年前的報導', text: '十年前的同一天，鐘樓停擺，守鐘人莫爾在樓上安詳過世。' },
        { id: 'c5', name: '守鐘人日誌', text: '「被放下的回憶不會消失。我把它們收在第十三個齒輪裡，等它們的主人準備好。」' },
        { id: 'c6', name: '借閱卡', text: '這個月每天晚上，都有人借《鐘錶修護入門》，簽名是「艾琳」。' },
        { id: 'c7', name: '齒輪上的名字', text: '第十三個齒輪刻滿了名字。最新的一行是「艾琳——莉亞的聲音」。' },
        { id: 'c8', name: '新上緊的發條', text: '發條是最近才上緊的；如果今晚再響滿十三下，就是連續第三晚。' },
        { id: 'c9', name: '回聲的話', text: '莫爾的回聲：「讓鐘停下的不是鎖，是道別。」' }
      ],
      scenes: [
        {
          id: 's1', name: '失物招領處', art: 'library', motif: 'umbrella', npcs: ['grace', 'irene'],
          read: '一樓大廳只亮著櫃檯的綠色檯燈。雨水順著高窗往下流，把影子拉得很長。\n失物堆成一座小山，每一件都繫著泛黃的標籤。葛蕾絲婆婆抱著一把斷了傘骨的黑傘，坐在長椅上，安安靜靜地掉眼淚。',
          gm: '讓玩家先感受「失物不是弄丟的東西」這件事。婆婆很溫和，願意說故事。館長艾琳此時在場但很快藉口離開（回館長室）。',
          spots: [
            { id: 'pile', at: [735, 530], label: '翻看失物堆', text: '舊車票、髮夾、一封沒寄出的信……每張標籤都是同一種筆跡，墨水是老派的藍黑色。', clue: 'c1' },
            { id: 'grace', label: '和葛蕾絲婆婆聊聊', check: { attr: 'heart', why: '讓婆婆願意說出雨傘的故事', full: { text: '婆婆笑著擦眼淚：「這是我和老伴最後一次散步撐的傘。我以為我想忘掉那天……原來我只是捨不得。」她把傘抱得更緊了。', clue: 'c2' }, cost: { text: '婆婆說了雨傘的來歷，但說到一半就哭得說不下去，你們的心也跟著揪了一下。', clue: 'c2', mind: -1 }, miss: { text: '婆婆只是搖頭：「人老了，記性不好。」她看起來不想被打擾。' } } },
            { id: 'office', at: [500, 270], label: '看看館長室', check: { attr: 'grace', why: '趁艾琳不注意，從門縫看清楚館長室', full: { text: '牆上一排鑰匙鉤，最舊的那個寫著「鐘樓」——鉤子是空的，底下的牆紙有新鮮的機油漬。', clue: 'c3' }, cost: { text: '你看到鐘樓鑰匙不見了，但艾琳剛好回頭，和你對上眼。她很快把門關上。', clue: 'c3' }, miss: { text: '門把一轉就發出聲響，艾琳從裡面探頭：「需要什麼嗎？」你只好說沒事。' } } }
          ],
          exits: [{ label: '去地下閱覽室找舊資料', to: 's2' }, { label: '直接爬上鐘樓', to: 's3' }]
        },
        {
          id: 's2', name: '地下閱覽室', art: 'archive', motif: 'book', npcs: [],
          read: '地下室比外面更冷。成排的檔案櫃像沉睡的巨獸，空氣裡是紙和灰塵的味道。\n角落的書桌上，攤著一本皮面日誌，旁邊是借閱登記簿。',
          gm: '這裡是「真相的一半」。日誌需要洞察檢定；借閱卡直接給線索（指向艾琳）。',
          spots: [
            { id: 'news', at: [200, 535], label: '翻十年前的報紙', text: '頭版小小一則：「白鴉鐘樓停擺，守鐘人莫爾在樓上安詳辭世。」日期正好是十年前的今天。', clue: 'c4' },
            { id: 'diary', at: [500, 250], label: '讀守鐘人的日誌', check: { attr: 'wit', why: '在潦草的筆跡和齒輪草圖裡讀懂莫爾想說什麼', full: { text: '最後一頁寫著：「被放下的回憶不會消失。我把它們收在第十三個齒輪裡，等它們的主人準備好。」字跡和失物標籤一模一樣。', clue: 'c5' }, cost: { text: '你讀懂了關鍵的一句，但翻頁時一張乾掉的花瓣碎成粉末——那可能也是誰的回憶。', clue: 'c5', mind: -1 }, miss: { text: '日誌大半是齒輪的草圖，你看得頭昏眼花，只記得「十三」這個數字反覆出現。' } } },
            { id: 'card', at: [830, 300], label: '看借閱登記簿', text: '《鐘錶修護入門》這個月被借了三十次，每一次的簽名都是「艾琳」，時間都在深夜。', clue: 'c6' }
          ],
          exits: [{ label: '上鐘樓', to: 's3' }, { label: '回去找館長艾琳', to: 's4' }]
        },
        {
          id: 's3', name: '鐘樓・第十三個齒輪', art: 'clocktower', motif: 'gear', npcs: ['crow', 'moore'],
          read: '螺旋梯一圈一圈往上，雨聲越來越大。推開最後一道門，巨大的齒輪在黑暗裡慢慢轉動，每一聲「喀」都像心跳。\n一隻白色的烏鴉站在橫樑上看著你們。「來了。」它說。',
          gm: '白鴉可以帶路但只說短句。共感高的人可以聽見莫爾的回聲（c9）。若玩家在這裡太久，可以讓鐘開始準備敲響，製造時間壓力。',
          spots: [
            { id: 'gear', at: [870, 470], label: '靠近第十三個齒輪', check: { attr: 'body', why: '踩著濕滑的橫樑靠近轉動中的齒輪', full: { text: '齒輪表面刻滿了細小的名字。最新的一行還很亮：「艾琳——莉亞的聲音」。', clue: 'c7' }, cost: { text: '你看清了齒輪上的名字「艾琳——莉亞的聲音」，但手臂被齒輪邊緣擦傷了。', clue: 'c7', hp: -1 }, miss: { text: '腳下一滑，你及時抓住欄杆，齒輪從鼻尖前轉過去。差一點。', hp: -1 } } },
            { id: 'spring', at: [150, 440], label: '檢查發條', text: '發條上了新油，鬆緊剛好——有人每晚都來上緊它。白鴉歪著頭：「第三晚。」', clue: 'c8' },
            { id: 'echo', at: [500, 250], label: '閉上眼聽鐘聲', check: { attr: 'heart', why: '在雨聲和齒輪聲之間，聽見某個人的聲音', full: { text: '一個老人的聲音，像隔著一層雨：「讓鐘停下的不是鎖，是道別。」', clue: 'c9' }, cost: { text: '你聽見了那句話，也聽見了上百個陌生人的回憶一起低語，頭痛欲裂。', clue: 'c9', mind: -2 }, miss: { text: '你只聽見雨聲，還有自己的心跳。', mind: -1 } } }
          ],
          exits: [{ label: '下樓找艾琳談談', to: 's4' }, { label: '在鐘樓等午夜', to: 's5', need: ['c7'] }]
        },
        {
          id: 's4', name: '館長室・艾琳', art: 'study', motif: 'watch', npcs: ['irene'],
          read: '館長室裡只點著一盞小燈。艾琳坐在桌前，手裡握著那枚舊懷錶，錶蓋內側夾著一張小女孩的照片。\n「你們都知道了，對吧。」她沒有抬頭。',
          gm: '如果玩家拿出 c6 或 c7，艾琳會坦白。用共感檢定讓她願意一起上樓。她不是壞人，只是太想念妹妹。',
          spots: [
            { id: 'talk', label: '問她妹妹的事', check: { attr: 'heart', why: '讓艾琳說出真話，並願意一起去鐘樓', full: { text: '艾琳終於哭出來：「莉亞走的時候才十二歲。我太痛了，所以把她的聲音『放下』了……現在我連她怎麼叫我都想不起來。」她站起來：「帶我上去吧。」' }, cost: { text: '艾琳說了實話，但她很怕：「如果聽到了，我會不會又崩潰一次？」她還是跟了上來，腳步很沉。', mind: -1 }, miss: { text: '艾琳把懷錶握得更緊：「請你們離開。」……不過當你們要走時，她低聲說：「午夜。我會在鐘樓。」' } } },
            { id: 'watch', at: [675, 475], label: '看那枚懷錶', text: '懷錶停在十二點整。錶蓋內側刻著「給姐姐，莉亞」。' }
          ],
          exits: [{ label: '和艾琳一起上鐘樓等午夜', to: 's5' }]
        },
        {
          id: 's5', name: '午夜・第十三響', art: 'storm', motif: 'bell', npcs: ['irene', 'crow', 'moore'], end: true,
          read: '午夜到了。鐘聲一下一下敲響，每一聲都有回憶化成紙鳥從齒輪間飛出來，在雨夜裡盤旋。\n第十一響、第十二響——第十三響之前，你們只剩一口氣的時間。',
          gm: '高潮。依玩家收集到的線索提供選項。沒有 c7 就找不到莉亞的回憶；沒有 c5 或 c9 就不知道「道別」才是關鍵。',
          spots: [],
          finale: [
            { label: '找出莉亞的回憶，陪艾琳好好聽一次、好好道別', ending: 'e1', need: ['c7', 'c9'], hint: '你們還不知道該從哪個齒輪找、也不知道怎樣才能讓鐘停下。' },
            { label: '找出莉亞的回憶，陪艾琳好好道別', ending: 'e1', need: ['c7', 'c5'], hint: '你們還不知道回憶收在哪裡、也不確定這樣做有沒有用。' },
            { label: '用身體卡住齒輪，硬是讓鐘停下來', ending: 'e2' },
            { label: '什麼都不做，看看第十三響之後會發生什麼', ending: 'e3' }
          ]
        }
      ],
      endings: [
        { id: 'e1', name: '溫柔的停擺', kind: 'best', text: '齒輪間傳來一個小女孩的聲音：「姐姐，我先走囉。」艾琳哭著笑了，對著雨夜說：「路上小心。」\n鐘停在十二點。紙鳥一隻一隻落回齒輪裡，安靜地睡著。\n從那天起，白鴉圖書館的失物招領處多了一張告示：「想念的時候，可以來看看。」' },
        { id: 'e2', name: '上鎖的鐘', kind: 'normal', text: '齒輪發出刺耳的聲音，終於卡住。紙鳥全部僵在半空，然後化成灰。\n城市恢復平靜。只是艾琳再也沒有提起妹妹，那枚懷錶也一直停在十二點。' },
        { id: 'e3', name: '第十三響', kind: 'bad', text: '第十三響落下的瞬間，整座城的回憶一起湧回來。那一夜，每一扇窗後都有人在哭。\n天亮的時候，館長室空無一人，只有一枚懷錶放在桌上，滴答滴答地走著。' }
      ]
    },
    {
      id: 'w-tea', title: '白兔茶會的第十三張椅子', en: 'The Thirteenth Chair',
      system: 'warmth', source: 'original', author: '餘溫原創', license: '餘溫 WARMTH 原創模組',
      players: [1, 4], minutes: [40, 60], genre: ['童話', '輕恐怖', '解謎'], tone: '蕾絲、紅茶、停住的下午', rating: '全年齡', warn: ['住院、昏迷（暗示）'],
      theme: 'rabbit', cover: { hue: 340, motif: 'teacup' },
      blurb: '一張蕾絲邀請函寫著：「給準時抵達的人。」花園裡的時間停在下午三點五十九分，長桌旁有十三張椅子、十二位客人。白兔主人笑著說：千萬別坐第十三張椅子。',
      hook: '你們醒來的時候，手裡都捏著同一張邀請函，蕾絲邊有淡淡的紅茶香。\n「歡迎、歡迎！準時抵達的客人！」一隻穿著燕尾服的白兔捧著懷錶跳出來，「茶會馬上開始——喔，請隨便坐，只有一件事：千萬別坐第十三張椅子。」\n花園盡頭的時鐘，指針停在三點五十九分。',
      pcHint: '任何角色都會被邀請；擅長觀察或說話的角色在這裡特別有用。',
      truth: '這場茶會是一個叫「米絲」的女孩做的夢。她在醫院裡昏睡，不想讓和奶奶一起喝下午茶的那個午後結束，所以時間停在三點五十九分——四點，是奶奶要離開的時間。\n白兔是米絲懷錶的守護者，牠一邊守著夢，一邊偷偷希望有人能讓米絲醒來。第十三張椅子是米絲自己的位子：坐上去就會承認「茶會結束了」。\n要讓她醒來，需要找到三樣東西：奶奶的食譜卡、懷錶的鑰匙、以及米絲自己的名字（客人們都忘了）。然後由米絲自己坐上第十三張椅子。如果玩家坐上去，就會被困在茶會裡，成為新的客人。',
      npcs: [
        { id: 'rabbit', name: '白兔', role: '茶會主人', look: '燕尾服、單片眼鏡，懷錶永遠停在 3:59。', voice: '說話很快，常常自己打斷自己。', secret: '牠是米絲懷錶的守護者，其實希望有人讓米絲醒來，但不能直說。', hue: 0 },
        { id: 'hatter', name: '帽匠', role: '第七位客人', look: '帽子比人高，帽沿插著一張紙卡。', voice: '每句話都是謎語。', secret: '帽沿那張紙卡就是奶奶的食譜卡，他用謎語保護它。', hue: 280 },
        { id: 'girl', name: '沒有名字的女孩', role: '在玫瑰迷宮裡迷路的孩子', look: '穿著住院服，外面套了一件太大的毛衣。', voice: '小聲、怕生。', secret: '她就是米絲。她忘了自己的名字。', hue: 320 },
        { id: 'grandma', name: '奶奶（影子）', role: '時鐘下的剪影', look: '只看得到織毛衣的背影。', voice: '溫暖的哼歌聲。', secret: '她是米絲記憶中的奶奶，最後會說：「乖孩子，該醒囉。」', hue: 30 }
      ],
      clues: [
        { id: 't1', name: '停住的時間', text: '花園的時鐘、白兔的懷錶、所有茶杯裡的倒影，都停在 3:59。' },
        { id: 't2', name: '十二位客人', text: '客人都是布偶和茶具變成的，只有第十三張椅子上放著一件小毛衣。' },
        { id: 't3', name: '奶奶的食譜卡', text: '帽匠帽沿上的紙卡：「米絲最愛的司康：要等四點鐘出爐。」' },
        { id: 't4', name: '懷錶的鑰匙', text: '玫瑰迷宮中心的小鑰匙，上面刻著「給米絲，奶奶」。' },
        { id: 't5', name: '女孩的名字', text: '迷宮裡的女孩想起來了：她叫「米絲」。' },
        { id: 't6', name: '白兔的真心話', text: '白兔小聲說：「如果她不坐下，下午茶就永遠不會結束……也就永遠見不到四點了。」' }
      ],
      scenes: [
        {
          id: 's1', name: '蕾絲邀請函', art: 'garden', motif: 'rabbit', npcs: ['rabbit'],
          read: '修剪整齊的花園裡，一張長桌鋪著白蕾絲桌巾，十三張椅子，十二位客人已經就座——仔細一看，牠們都是布偶和茶具。\n白兔忙著倒茶，嘴裡唸著：「時間剛好、時間剛好……」',
          gm: '建立氣氛：可愛但有點不對勁。白兔會一直催大家坐下（但不是第十三張）。',
          spots: [
            { id: 'clock', at: [500, 280], label: '看花園盡頭的時鐘', text: '時鐘停在三點五十九分。茶杯裡的倒影、白兔的懷錶，也都是三點五十九分。', clue: 't1' },
            { id: 'guests', label: '觀察其他客人', check: { attr: 'wit', why: '看出客人們的真面目', full: { text: '客人們是泰迪熊、瓷茶壺、毛線兔……全都是小孩子房間裡會有的東西。第十三張椅子上，放著一件折好的小毛衣。', clue: 't2' }, cost: { text: '你看出客人都是布偶和茶具，但盯太久了，一隻泰迪熊慢慢把頭轉過來看你。', clue: 't2', mind: -1 }, miss: { text: '客人們優雅地喝茶，你說不出哪裡不對，只覺得背脊發涼。', mind: -1 } } }
          ],
          exits: [{ label: '在長桌旁坐下', to: 's2' }, { label: '偷偷溜進玫瑰迷宮', to: 's3' }]
        },
        {
          id: 's2', name: '長桌與帽匠', art: 'tea', motif: 'teacup', npcs: ['hatter', 'rabbit'],
          read: '茶很香，司康卻一直沒有出爐。帽匠坐在你們對面，帽子高得快碰到樹枝，帽沿上插著一張紙卡。\n「為什麼烏鴉像寫字台？」他問，然後自己大笑。',
          gm: '帽匠用謎語保護食譜卡。玩家可以用洞察解謎、或用共感讓他說真話。',
          spots: [
            { id: 'riddle', at: [500, 305], label: '解帽匠的謎語', check: { attr: 'wit', why: '帽匠的謎：「什麼東西一直在等，卻永遠等不到？」', full: { text: '「四點鐘！」你回答。帽匠的笑容一下子消失了，他把紙卡遞給你：「她最愛的司康，要四點才出爐。」', clue: 't3' }, cost: { text: '你猜對了，但帽匠生氣地把茶潑過來：「不准說出來！」紙卡掉在你腳邊。', clue: 't3', hp: -1 }, miss: { text: '「錯錯錯！」帽匠拍桌大笑，所有客人跟著笑，笑聲一直停不下來。', mind: -1 } } },
            { id: 'rabbit', label: '追問白兔', check: { attr: 'heart', why: '讓慌張的白兔說出心裡話', full: { text: '白兔的耳朵垂下來：「如果她不坐下，下午茶就永遠不會結束……也就永遠見不到四點了。」牠馬上摀住嘴。', clue: 't6' }, cost: { text: '白兔說漏了一句真心話，然後尖叫著跑開，打翻了一整壺茶。', clue: 't6' }, miss: { text: '「沒時間了沒時間了！」白兔跳開，完全不理你。' } } }
          ],
          exits: [{ label: '去玫瑰迷宮', to: 's3' }, { label: '去花園盡頭的時鐘', to: 's4' }]
        },
        {
          id: 's3', name: '玫瑰迷宮', art: 'maze', motif: 'rose', npcs: ['girl'],
          read: '玫瑰長得比人還高，花瓣是紅茶的顏色。迷宮深處傳來小聲的哭泣。\n一個穿著住院服、外面套著大毛衣的女孩縮在角落：「我……我找不到回去的路，也想不起我叫什麼。」',
          gm: '女孩就是米絲。陪她走出迷宮、幫她想起名字。迷宮中心有懷錶鑰匙。',
          spots: [
            { id: 'center', at: [500, 330], label: '找到迷宮中心', check: { attr: 'grace', why: '在會移動的玫瑰牆之間找到路', full: { text: '迷宮中心的石台上，放著一把小小的銀鑰匙，上面刻著「給米絲，奶奶」。', clue: 't4' }, cost: { text: '你拿到了刻著「給米絲，奶奶」的鑰匙，但手臂被玫瑰刺劃了好幾道。', clue: 't4', hp: -1 }, miss: { text: '玫瑰牆在你身後合起來，你繞了好久才回到原地。', hp: -1 } } },
            { id: 'name', label: '陪女孩想起名字', check: { attr: 'heart', why: '讓女孩想起自己是誰', full: { text: '「米……米絲。」女孩眼睛亮了，「奶奶都叫我米絲！」她緊緊牽住你的手。', clue: 't5' }, cost: { text: '女孩想起自己叫米絲，然後哭了好久：「奶奶四點就要走了……我不要四點。」', clue: 't5', mind: -1 }, miss: { text: '女孩搖頭，把臉埋進毛衣裡。', mind: -1 } } }
          ],
          exits: [{ label: '帶女孩回到長桌', to: 's5', need: ['t5'] }, { label: '去花園盡頭的時鐘', to: 's4' }, { label: '回長桌', to: 's2' }]
        },
        {
          id: 's4', name: '停在 3:59 的時鐘', art: 'clock', motif: 'clock', npcs: ['grandma'],
          read: '時鐘底下坐著一個織毛衣的身影，只看得到背影。她哼著一首很老的歌。\n時鐘的鐘面上有一個小小的鑰匙孔。',
          gm: '奶奶的影子不會轉身。有鑰匙（t4）可以讓時鐘準備好走到四點，但真正讓時間前進的是米絲自己坐下。',
          spots: [
            { id: 'hum', label: '靜靜聽她哼歌', text: '是一首搖籃曲。歌詞的最後一句是：「乖孩子，睡飽了，就要醒來囉。」' },
            { id: 'keyhole', at: [500, 165], label: '看鐘面的鑰匙孔', text: '鑰匙孔很小，像是給懷錶用的。旁邊刻著一行字：「四點鐘，司康出爐。」' }
          ],
          exits: [{ label: '回到長桌', to: 's5', need: ['t5'] }, { label: '去玫瑰迷宮找人', to: 's3' }, { label: '回長桌', to: 's2' }]
        },
        {
          id: 's5', name: '第十三張椅子', art: 'tea', motif: 'chair', npcs: ['girl', 'rabbit', 'grandma'], end: true,
          read: '所有客人同時放下茶杯，轉頭看著你們。白兔的懷錶發出「喀」的一聲。\n第十三張椅子空在那裡，椅背上掛著那件小毛衣。\n米絲抓著你的衣角，小小聲地問：「如果我坐下，奶奶就會走了嗎？」',
          gm: '高潮。最好的結局需要米絲的名字、奶奶的食譜卡和鑰匙，然後由米絲自己坐下。玩家若自己坐上第十三張椅子，就會被困住。',
          spots: [],
          finale: [
            { label: '把食譜卡和鑰匙交給米絲，陪她自己坐上第十三張椅子', ending: 'e1', need: ['t3', 't4', 't5'], hint: '米絲還少了一些能讓她安心的東西（食譜卡？鑰匙？）。' },
            { label: '自己坐上第十三張椅子，代替她留下', ending: 'e2' },
            { label: '帶米絲逃出花園', ending: 'e3' }
          ]
        }
      ],
      endings: [
        { id: 'e1', name: '四點鐘的司康', kind: 'best', text: '米絲坐下的瞬間，時鐘「噹」地走到四點。烤箱叮了一聲，司康的香味飄滿整座花園。\n奶奶的影子終於轉過身來，摸摸她的頭：「乖孩子，該醒囉。」\n很遠很遠的地方，醫院的病床上，一個女孩睜開了眼睛。' },
        { id: 'e2', name: '永遠的下午茶', kind: 'bad', text: '你坐下的那一刻，身體變得好輕。你低頭，看見自己變成了一隻布偶。\n白兔替你倒了一杯茶：「歡迎，第十三位客人。」時鐘仍然停在三點五十九分。' },
        { id: 'e3', name: '被趕出茶會', kind: 'normal', text: '你們拉著米絲衝出花園，蕾絲邀請函在手裡燒成灰。你們在自己的床上醒來。\n那天下午，新聞說某家醫院裡昏睡的女孩，手指動了一下——然後就沒有然後了。也許，還要再一次邀請。' }
      ]
    },
    {
      id: 'w-train', title: '零號月台的末班車', en: 'The Last Train to Platform Zero',
      system: 'warmth', source: 'original', author: '餘溫原創', license: '餘溫 WARMTH 原創模組',
      players: [1, 4], minutes: [40, 70], genre: ['輕恐怖', '溫柔', '解謎'], tone: '夜車、冷光、沒說出口的話', rating: '全年齡', warn: ['黑暗與孤單的描寫', '親子吵架（回憶）'],
      theme: 'office', cover: { hue: 160, motif: 'ticket', art: 'train', mood: 'night' },
      map: ['s2', 's1', 's3', 's5', 's4'], mapKind: 'train',
      blurb: '你在 23:58 的末班車上睡著了。醒來時，車廂裡只剩下低著頭的乘客，手機的時間一直停在 23:58。廣播說：「下一站，零號月台。」——路線圖上，沒有這一站。',
      hook: '車廂輕輕搖晃，日光燈發出細細的嗡嗡聲。\n你醒來的時候，窗外一片漆黑，沒有路燈，也沒有月亮。手機的時間停在 23:58，口袋裡多了一張你沒有買過的車票。\n「各位旅客，下一站——零號月台。」廣播停了一下，「還沒說再見的旅客，請準備下車。」',
      pcHint: '任何人都可能搭上這班車：加班到很晚的上班族、補習完的學生、剛跟家人吵完架的人。想一想：你有沒有一句一直沒說出口的話？',
      truth: '這班末班車只會出現在「心裡有一句話沒說出口」的人面前。它行駛在今天和明天之間，終點是零號月台——23:59 到 00:00 之間的那一分鐘。\n想回到明天，要在車票背面寫下那句沒說出口的話，在零點以前投進月台上的紅色郵筒；郵筒會把話寄到該去的地方，售票機就會吐出回程票。\n車上的「影子乘客」是話放太久、慢慢褪成影子的人——他們不可怕，只是太累了。推車阿姨綿綿以前也是乘客，她寫完了自己的話，卻選擇留下來，賣「記得的味道」給迷路的人。她的鋼筆是車上唯一寫得出字的筆。\n月台上的女孩小站十歲，三天前對媽媽說了「我討厭你」就跑出家門，搭上了這班車。她一直寫不出那句「對不起」，腳尖已經開始變成影子。她需要有人陪她寫。',
      npcs: [
        { id: 'mian', name: '綿綿', role: '推著零食推車的阿姨', look: '圓眼鏡、碎花圍裙，推車上的玻璃罐裝滿五顏六色的糖。', voice: '慢慢的，喜歡叫人「孩子」。', secret: '她以前也是這班車的乘客。她寫完了自己的話，卻選擇留下來，幫後來的人找到回去的路。她的鋼筆是唯一寫得出字的筆。', hue: 32 },
        { id: 'shade', name: '影子乘客', role: '低著頭坐在座位上的人們', look: '只看得到輪廓的影子，每個人膝上都放著一封沒有地址的信。', voice: '很小聲，像隔著一層玻璃。', secret: '他們是話放太久、慢慢褪色的人。只要有人好好聽完他們的話，他們就會輕一點。', hue: 200 },
        { id: 'zhan', name: '小站', role: '月台上的女孩', look: '十歲左右的少女，及肩長髮，穿著太大的黃色雨衣，手裡捏著一張空白車票。', voice: '倔強，說到一半會突然變小聲。', secret: '三天前她對媽媽說了「我討厭你」就跑出家門。她其實想說：「對不起，我只是太生氣了，我最喜歡媽媽了。」', hue: 48 }
      ],
      clues: [
        { id: 'z1', name: '停住的時間', text: '手機、車廂的電子看板、你的手錶，全都停在 23:58。' },
        { id: 'z2', name: '空白車票', text: '口袋裡的車票：起站寫著「今天」，終點是空白的。背面有一行小字：「請寫下要說的話」。' },
        { id: 'z3', name: '褪色的信', text: '影子乘客膝上的信，字已經淡得看不見。話放太久沒說，人就會慢慢變成影子。' },
        { id: 'z4', name: '車廂裡的廣告', text: '中吊廣告：「零號月台・每晚 23:59 營業・回程票只收一句話」。角落的小字：「筆，請向推車借。」' },
        { id: 'z5', name: '回程的規則', text: '綿綿說：在車票背面寫下沒說出口的話，零點以前投進月台的紅色郵筒，售票機就會吐出回程票。' },
        { id: 'z6', name: '綿綿的鋼筆', text: '一支舊鋼筆，握起來是溫的。這班車上，只有這支筆寫得出字。' },
        { id: 'z7', name: '小站的話', text: '小站小聲說：「我說討厭媽媽，是騙人的。我只是……太生氣了。」' },
        { id: 'z8', name: '零點的期限', text: '廣播說：本列車將在零點整離開零號月台，開往「明天」以外的地方。' }
      ],
      scenes: [
        {
          id: 's1', name: '第三節車廂・醒來', tag: '3 號車', art: 'train', mood: 'night', motif: 'ticket', npcs: [], ero: 0,
          read: '日光燈有一盞在閃。長椅上零零落落坐著幾個低著頭的乘客，看不清楚臉。\n車廂盡頭的門開著一條縫，門的另一邊傳來推車輪子喀啦喀啦的聲音。\n電子看板跑著紅字：「下一站　零號月台」。',
          gm: '開場。讓玩家慢慢發現時間停住、車票是空白的。不要急著嚇人，重點是「安靜得不太對勁」。',
          spots: [
            { id: 'phone', at: [190, 470], label: '看手機', text: '手機有訊號，卻怎麼也打不出去。時間停在 23:58。聊天室的輸入框裡，還躺著一句你一直沒按下「傳送」的話。', clue: 'z1' },
            { id: 'ticket', label: '摸摸口袋裡的車票', text: '車票摸起來是溫的。起站印著「今天」，終點那一格是空白的。翻到背面，有一行小字：「請寫下要說的話」。', clue: 'z2' },
            { id: 'window', at: [860, 215], label: '看向車窗', check: { attr: 'heart', why: '直視車窗裡的倒影，不被嚇到', full: { text: '窗外沒有風景，只有你的倒影。倒影慢了半拍才眨眼——然後對你比了一個「往前走」的手勢。你忽然不那麼怕了。' }, cost: { text: '倒影慢了半拍才眨眼。你知道它沒有惡意，但心臟還是跳得好快。', mind: -1 }, miss: { text: '你轉開視線的時候，倒影沒有跟著轉。它一直看著你。', mind: -1 } } },
            { id: 'speaker', at: [500, 70], label: '仔細聽廣播', check: { attr: 'wit', why: '在沙沙的雜音裡聽清楚廣播', full: { text: '「……下一站，零號月台。要回到明天的旅客，請準備好您的一句話。本列車將在零點整，離開零號月台。」', clue: 'z8' }, cost: { text: '雜音刺得耳朵好痛，你只聽清楚最後一句：「本列車將在零點整，離開零號月台。」', clue: 'z8', mind: -1 }, miss: { text: '廣播全是沙沙聲。等你回過神，車廂裡有一個乘客抬起了頭——又慢慢低下去。', mind: -1 } } }
          ],
          exits: [{ label: '往前一節車廂走', to: 's2' }, { label: '跟著推車的聲音往後走', to: 's3' }]
        },
        {
          id: 's2', name: '第二節車廂・影子乘客', tag: '2 號車', art: 'train', mood: 'fog', motif: 'mask', npcs: ['shade'], ero: 18,
          read: '一拉開門，冷冷的白霧就漫過腳踝。\n這節車廂坐滿了人——不，是人的影子。他們安靜地坐著，每個人的膝上都放著一封信。\n頭頂的中吊廣告輕輕搖晃，霧裡的日光燈一盞比一盞遠。',
          gm: '影子乘客不會攻擊人，只是很悲傷。好好聽完他們說話，他們會變輕一點，並提醒玩家去找推車阿姨。',
          spots: [
            { id: 'letters', at: [800, 420], label: '看看影子膝上的信', text: '信封上沒有地址。你看了一眼信紙——字已經淡得幾乎看不見，只剩下開頭：「其實那天我想說……」', clue: 'z3' },
            { id: 'ad', at: [500, 195], label: '抬頭看中吊廣告', text: '廣告上印著一座空蕩蕩的月台：「零號月台・每晚 23:59 營業・回程票只收一句話」。角落有一行更小的字：「筆，請向推車借。」', clue: 'z4' },
            { id: 'listen', label: '坐下來聽影子說話', check: { attr: 'heart', why: '好好聽完一個影子的故事', full: { text: '影子說，他一直以為還有明天可以說。說完以後，他的輪廓變淡了，像鬆了一口氣：「別像我一樣……推車的阿姨知道怎麼回去。」', mind: 1 }, cost: { text: '影子的故事好長、好重。聽完的時候，你的指尖冷得像冰——但他小聲說了謝謝：「去找推車的阿姨。」', mind: -1 }, miss: { text: '影子說到一半就沒了聲音。你膝上，不知道什麼時候多了一張空白的信紙。', mind: -2 } } }
          ],
          exits: [{ label: '回到第三節車廂', to: 's1' }, { label: '去找推車阿姨', to: 's3' }, { label: '列車進站了——下車', to: 's4', need: ['z4'] }]
        },
        {
          id: 's3', name: '餐車・綿綿的推車', tag: '餐車', art: 'train', mood: 'warm', motif: 'teacup', npcs: ['mian'], ero: 6,
          read: '後面這節車廂的燈是暖黃色的，像老家的廚房。\n一台木頭推車停在走道中間，玻璃罐裡裝滿了糖。戴圓眼鏡的阿姨朝你們招手：「孩子，迷路了吧？先吃顆糖，暖暖身子。」',
          gm: '安全的喘息場景。綿綿知道回去的規則，也有唯一寫得出字的鋼筆。借筆之前，她會先問：「你要寫給誰？」',
          spots: [
            { id: 'candy', at: [500, 400], label: '吃一顆糖', text: '糖在嘴裡化開，是你很小的時候，巷口雜貨店的味道。你突然很想回家。' },
            { id: 'rules', label: '問綿綿怎麼回去', text: '綿綿推了推眼鏡：「在車票背面寫下那句話，零點以前投進月台的紅郵筒。郵筒會把話送到該去的地方，售票機就會給你回程票。」', clue: 'z5' },
            { id: 'pen', label: '向綿綿借筆', check: { attr: 'heart', why: '讓綿綿相信你真的想寫', full: { text: '「你的眼神，跟我當年一樣。」綿綿把一支舊鋼筆放進你手心，握起來是溫的。「這車上只有它寫得出字。記得還我喔——不還也沒關係。」', clue: 'z6' }, cost: { text: '綿綿先問你：「你要寫給誰？」你說出那個名字的時候，喉嚨好痛。她點點頭，把鋼筆放進你手心。', clue: 'z6', mind: -1 }, miss: { text: '「還不是時候，孩子。」綿綿搖搖頭，「先想清楚你要寫給誰，再來找我。」（可以再試一次）', mind: -1 } } },
            { id: 'photo', at: [640, 330], label: '看推車上的舊照片', text: '一張褪色的合照：年輕的綿綿抱著一個小女孩，背景就是這條線的月台。照片背面寫著：「囡囡，媽媽說到做到。」' }
          ],
          exits: [{ label: '回到第三節車廂', to: 's1' }, { label: '去前面的車廂看看', to: 's2' }, { label: '列車進站了——下車', to: 's4', need: ['z5'] }]
        },
        {
          id: 's4', name: '零號月台', tag: '月台', art: 'platform', mood: 'fog', sign: '零號月台', signSub: 'PLATFORM ZERO', motif: 'ticket', npcs: ['zhan'], ero: 32,
          read: '車門「噗」地打開，濃霧灌了進來。\n月台上沒有別的乘客，只有一台亮著的售票機、一個紅色郵筒，和一個穿著黃色雨衣的女孩。\n頭頂的時鐘，秒針停在 23:59 的前一格。',
          gm: '小站是關鍵。她很倔強，一開始會說「我才不要回去」。用共感陪她，她才會說出真心話。售票機要等郵筒收到信才會吐出回程票。',
          spots: [
            { id: 'machine', at: [215, 350], label: '看看售票機', text: '螢幕上寫著：「回程票　請先投遞您的一句話」。出票口空空的，旁邊貼著一張手寫紙條：「郵筒在右手邊」。' },
            { id: 'postbox', at: [305, 420], label: '看紅色郵筒', text: '投信口上方刻著：「寄往明天」。郵筒裡傳來很多很多人小聲說話的聲音——有對不起，有我愛你，有謝謝。' },
            { id: 'sign', at: [370, 162], label: '抬頭看站名牌', check: { attr: 'wit', why: '看出站名牌的祕密', full: { text: '站名牌下面還有一行褪色的小字：「前一站：今天　下一站：明天」。原來這裡是兩天之間的縫隙。' }, cost: { text: '你看出了「前一站：今天」，再往下看時霧突然變濃，眼睛刺刺的。', mind: -1 }, miss: { text: '霧太濃了。你再抬頭的時候，站名牌上的字好像少了一個。', mind: -1 } } },
            { id: 'zhan', label: '和穿雨衣的女孩說話', check: { attr: 'heart', why: '讓倔強的小站說出真心話', full: { text: '小站把車票捏得皺皺的：「我跟媽媽說我討厭她……是騙人的。我只是太生氣了。」她低頭看自己的腳——鞋尖已經變成了影子。「可是我寫不出來。」', clue: 'z7' }, cost: { text: '小站哭著吼你：「你懂什麼！」吼完才小聲說：「我跟媽媽說討厭她……是騙人的。」她的鞋尖已經變成影子了。', clue: 'z7', mind: -1 }, miss: { text: '「我才不要回去！」小站轉過身，雨衣的帽子蓋住了臉。（再陪她一下，也許她會願意說）', mind: -1 } } }
          ],
          exits: [{ label: '帶著車票回到最後一節車廂', to: 's5' }]
        },
        {
          id: 's5', name: '末節車廂・零點前', tag: '末節', art: 'window', mood: 'night', figure: true, motif: 'clock', npcs: [], end: true, ero: 55,
          read: '最後一節車廂只剩一盞燈亮著。小站坐在窗邊，背對著你們，雨水在玻璃上爬成一條一條的線。\n車門外就是紅色郵筒。頭頂的時鐘「喀」地一聲，秒針開始走了——\n23:59:01。',
          gm: '高潮。最好的結局需要：回程的規則、綿綿的鋼筆、小站的話。只寫自己的話，小站會留下來；什麼都不寫，玩家會慢慢變成影子乘客。',
          spots: [],
          finale: [
            { label: '寫下你的話，也陪小站寫下她的，一起投進郵筒', ending: 'e1', need: ['z5', 'z6', 'z7'], hint: '小站還寫不出她的話——也許要先好好聽她說。' },
            { label: '在車票背面寫下你的話，投進郵筒', ending: 'e2', need: ['z5', 'z6'], hint: '要先知道回程的規則，還要有一支寫得出字的筆。' },
            { label: '把車票收回口袋：「明天再說吧。」', ending: 'e3' }
          ]
        }
      ],
      endings: [
        { id: 'e1', name: '開往明天', kind: 'best', text: '你在車票背面寫下那句話，然後把鋼筆遞給小站。她咬著嘴唇，一筆一畫地寫：「媽媽，對不起，我最喜歡你了。」\n兩張車票一起落進郵筒的瞬間，售票機「叮」地吐出兩張回程票。秒針跨過了十二點——\n你在晨光裡醒來，車窗外是熟悉的站名。手機跳出一則通知：「訊息已傳送」。\n很遠很遠的月台上，一個穿黃色雨衣的女孩，撲進了一直在等她的大人懷裡。' },
        { id: 'e2', name: '一個人的回程', kind: 'normal', text: '你寫下那句話，投進郵筒。售票機吐出一張回程票。\n車門關上以前，你回頭看了一眼——小站還站在霧裡，捏著那張空白的車票。\n你在晨光裡醒來，訊息已經傳出去了。只是很久很久以後，你還是會在末班車上，下意識地尋找一件黃色的雨衣。' },
        { id: 'e3', name: '褪色的乘客', kind: 'bad', text: '你把車票收回口袋。秒針停了下來。\n車廂的燈一盞一盞暗下去，你的膝上，多了一封沒有地址的信。\n下一班末班車進站的時候，新的乘客會看見一個安靜的影子，低著頭，坐在你的位子上。' }
      ]
    }
  ];

  // ───────── 模組檢查（匯入、AI 生成都要過一次） ─────────
  var MOODS = ['night', 'day', 'fog', 'red', 'warm', 'dark'];
  function str(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').slice(0, n); }
  var ATTR = ['body', 'grace', 'wit', 'heart'];
  /** 整理成合法模組；回傳 { ok, mod, issues:[] }。不認得的欄位丟掉，長度都有上限 */
  function clean(o, src) {
    var issues = [];
    if (!o || typeof o !== 'object') return { ok: false, mod: null, issues: ['不是模組格式'] };
    var m = {
      id: str(o.id, 40).replace(/[^\w.-]/g, '') || ('m' + Math.floor(Math.random() * 1e9).toString(36)),
      title: str(o.title, 60) || '未命名的冒險', en: str(o.en, 60), system: ['warmth', 'generic'].indexOf(o.system) >= 0 ? o.system : 'warmth',
      source: src || (o.source === 'original' ? 'original' : 'custom'), author: str(o.author, 60), translator: str(o.translator, 60), license: str(o.license, 200),
      players: range(o.players, 1, 8, [1, 4]), minutes: range(o.minutes, 10, 600, [45, 90]),
      genre: list(o.genre, 6, 12), tone: str(o.tone, 60), rating: str(o.rating, 20) || '全年齡', warn: list(o.warn, 8, 24),
      theme: str(o.theme, 20), cover: { hue: Math.abs(Math.round(+(o.cover && o.cover.hue) || 0)) % 360, motif: str(o.cover && o.cover.motif, 20) || 'book' },
      blurb: str(o.blurb, 600), hook: str(o.hook, 1500), pcHint: str(o.pcHint, 300), truth: str(o.truth, 3000),
      npcs: [], clues: [], scenes: [], endings: []
    };
    if (o.cover && o.cover.art) m.cover.art = str(o.cover.art, 20).replace(/[^\w-]/g, '');
    if (o.cover && MOODS.indexOf(o.cover.mood) >= 0) m.cover.mood = o.cover.mood;
    (Array.isArray(o.npcs) ? o.npcs : []).slice(0, 16).forEach(function (n, i) {
      if (!n || !n.name) return;
      m.npcs.push({ id: sid(n.id, 'n' + i), name: str(n.name, 30), role: str(n.role, 60), look: str(n.look, 300), voice: str(n.voice, 120), secret: str(n.secret, 500), hue: Math.abs(Math.round(+n.hue || i * 47)) % 360 });
    });
    (Array.isArray(o.clues) ? o.clues : []).slice(0, 40).forEach(function (c, i) {
      if (!c || !c.text) return;
      m.clues.push({ id: sid(c.id, 'c' + i), name: str(c.name, 30) || ('線索 ' + (i + 1)), text: str(c.text, 500) });
    });
    var clueIds = m.clues.map(function (c) { return c.id; });
    (Array.isArray(o.endings) ? o.endings : []).slice(0, 8).forEach(function (e, i) {
      if (!e || !e.text) return;
      m.endings.push({ id: sid(e.id, 'e' + i), name: str(e.name, 30) || ('結局 ' + (i + 1)), kind: ['best', 'normal', 'bad'].indexOf(e.kind) >= 0 ? e.kind : 'normal', text: str(e.text, 1500) });
    });
    var endIds = m.endings.map(function (e) { return e.id; });
    var raw = Array.isArray(o.scenes) ? o.scenes.slice(0, 20) : [];
    var sceneIds = raw.map(function (s, i) { return sid(s && s.id, 's' + (i + 1)); });
    var npcIds = m.npcs.map(function (n) { return n.id; });
    raw.forEach(function (s, i) {
      if (!s) return;
      var sc = { id: sceneIds[i], name: str(s.name, 40) || ('場景 ' + (i + 1)), art: str(s.art, 20).replace(/[^\w-]/g, '') || 'library', motif: str(s.motif, 20), read: str(s.read, 1500), gm: str(s.gm, 1500), npcs: list(s.npcs, 8, 40).filter(function (x) { return npcIds.indexOf(x) >= 0; }), spots: [], exits: [], end: !!s.end };
      if (MOODS.indexOf(s.mood) >= 0) sc.mood = s.mood;
      if (s.sign) sc.sign = str(s.sign, 24);
      if (s.signSub) sc.signSub = str(s.signSub, 30);
      if (s.figure) sc.figure = true;
      if (s.focus) sc.focus = true;
      if (/^\d{1,2}:\d{2}$/.test(String(s.time || ''))) sc.time = String(s.time);
      if (s.tag) sc.tag = str(s.tag, 6);
      if (s.ero != null && isFinite(+s.ero)) sc.ero = Math.max(0, Math.min(100, Math.round(+s.ero)));
      var lose = list(s.lose, 8, 30).filter(function (x) { return sceneIds.indexOf(x) >= 0 && x !== sceneIds[i]; });
      if (lose.length) sc.lose = lose;
      (Array.isArray(s.spots) ? s.spots : []).slice(0, 8).forEach(function (p, k) {
        if (!p || !p.label) return;
        var sp = { id: sid(p.id, 'p' + k), label: str(p.label, 40), text: str(p.text, 800) };
        if (Array.isArray(p.at) && p.at.length === 2 && isFinite(+p.at[0]) && isFinite(+p.at[1])) sp.at = [Math.max(0, Math.min(1000, Math.round(+p.at[0]))), Math.max(0, Math.min(600, Math.round(+p.at[1])))];
        if (p.clue && clueIds.indexOf(p.clue) >= 0) sp.clue = p.clue;
        if (p.check && ATTR.indexOf(p.check.attr) >= 0) {
          sp.check = { attr: p.check.attr, why: str(p.check.why, 120) };
          ['full', 'cost', 'miss'].forEach(function (b) {
            var r = p.check[b] || {}; var x = { text: str(r.text, 800) || '' };
            if (r.clue && clueIds.indexOf(r.clue) >= 0) x.clue = r.clue;
            if (r.hp) x.hp = Math.max(-5, Math.min(5, Math.round(+r.hp) || 0));
            if (r.mind) x.mind = Math.max(-5, Math.min(5, Math.round(+r.mind) || 0));
            sp.check[b] = x;
          });
        }
        if (!sp.text && !sp.check) return;
        sc.spots.push(sp);
      });
      (Array.isArray(s.exits) ? s.exits : []).slice(0, 6).forEach(function (x) {
        if (!x || sceneIds.indexOf(x.to) < 0) return;
        sc.exits.push({ label: str(x.label, 60) || '前往', to: x.to, need: list(x.need, 6, 40).filter(function (c) { return clueIds.indexOf(c) >= 0; }) });
      });
      if (Array.isArray(s.finale)) {
        sc.finale = [];
        s.finale.slice(0, 6).forEach(function (f) {
          if (!f || endIds.indexOf(f.ending) < 0) return;
          sc.finale.push({ label: str(f.label, 80), ending: f.ending, need: list(f.need, 6, 40).filter(function (c) { return clueIds.indexOf(c) >= 0; }), hint: str(f.hint, 120) });
        });
        if (sc.finale.length) sc.end = true; else delete sc.finale;
      }
      m.scenes.push(sc);
    });
    var mapIds = list(o.map, 12, 30).filter(function (x, k, a) { return sceneIds.indexOf(x) >= 0 && a.indexOf(x) === k; });
    if (mapIds.length >= 2) { m.map = mapIds; m.mapKind = o.mapKind === 'train' ? 'train' : 'path'; }
    // 被吞掉的場景不能是開頭或結局場景（否則一定卡關）
    m.scenes.forEach(function (s) { if (s.lose) { s.lose = s.lose.filter(function (x) { var t = m.scenes.filter(function (y) { return y.id === x; })[0]; return t && !t.end && x !== m.scenes[0].id; }); if (!s.lose.length) delete s.lose; } });
    if (!m.scenes.length) issues.push('沒有任何場景');
    if (!m.endings.length) issues.push('沒有結局');
    m.scenes.forEach(function (s) { if (!s.exits.length && !s.end) issues.push('「' + s.name + '」走不出去（沒有出口，也不是結局場景）'); });
    return { ok: !issues.length || (m.scenes.length > 0 && m.endings.length > 0), mod: m, issues: issues };
  }
  function sid(v, d) { var s = str(v, 30).replace(/[^\w.-]/g, ''); return s || d; }
  function list(v, n, len) { return (Array.isArray(v) ? v : []).map(function (x) { return str(x, len).trim(); }).filter(Boolean).slice(0, n); }
  function range(v, lo, hi, d) { if (!Array.isArray(v) || v.length < 2) return d.slice(); var a = Math.max(lo, Math.min(hi, Math.round(+v[0]) || d[0])), b = Math.max(a, Math.min(hi, Math.round(+v[1]) || d[1])); return [a, b]; }

  /** 玩家版：拿掉所有劇透欄位（書庫、招募頁只能用這個） */
  function playerView(m) {
    return { id: m.id, title: m.title, en: m.en, system: m.system, source: m.source, author: m.author, translator: m.translator, license: m.license, players: m.players, minutes: m.minutes, genre: m.genre, tone: m.tone, rating: m.rating, warn: m.warn, theme: m.theme, cover: m.cover, blurb: m.blurb, hook: m.hook, pcHint: m.pcHint, scenes: m.scenes.length, endings: m.endings.length };
  }
  function get(id) { return LIST.filter(function (m) { return m.id === id; })[0] || null; }

  var API = { LIST: LIST, get: get, clean: clean, playerView: playerView };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.TRPGModules = API;
})(typeof window !== 'undefined' ? window : this);
