/* 新霓市・故事資料包：四季節慶
   春 7 日「櫻花野餐日」綠帶公園｜夏 7 日「盛夏煙火夜」夕照海灘｜秋 7 日「南瓜夜城」全息廣場｜冬 14 日「雪夜霓虹・跨年」鐘樓廣場
   節慶每年都有：到了當天引擎會把去年的進度清掉，旗標留著，所以第二年來的台詞會不一樣。格式見 docs/neon-city/entry-story.md。 */
(window.NEON_STORIES = window.NEON_STORIES || []).push({
  id: 'fest',
  items: {
    'st.fs_petal': { n: '夾在手冊裡的櫻花瓣' },
    'st.fs_boat': { n: '沒放出去的紙船' },
    'st.fs_mask': { n: '南瓜夜的面具' },
    'st.fs_bell': { n: '跨年夜的鐘聲籤' }
  },
  stories: [
    /* ============ 春：櫻花野餐日 ============ */
    { id: 'fest_spring', n: '櫻花野餐日', kind: 'festival', desc: '春季第 7 天，綠帶公園的樹全開了。整個社區把桌子搬到樹下，一人帶一道菜。',
      fest: { season: 0, dn: 7, hour: [10, 19], did: 'green', vid: 'park', tip: '白天到綠帶公園，野餐木桌那邊最熱鬧。', short: '野餐' },
      beats: [
        { id: 'open', at: { did: 'green', vid: 'park' }, when: { season: 'spring', dn: 7, hour: [10, 19] }, quiet: true, hint: '春季第 7 天的白天，去綠帶住宅區的綠帶公園。',
          scene: [
            { title: '櫻花野餐日', sub: '春・櫻花都市', kicker: 'FESTIVAL' },
            { t: '公園裡每一棵樹都開了。風一來，花瓣像有人在天上撕一封很長的信。' },
            { move: '林奶奶・晨間太極班', near: 'me' },
            { if: { flag: 'fs_spring_once' },
              then: [{ who: '林奶奶・晨間太極班', t: '你又來啦！去年你坐的那個位子，今年我還幫你留著。', ex: 'happy' }],
              else: [{ who: '林奶奶・晨間太極班', t: '新面孔！來來來，今天沒有外人，只有還沒坐下來的鄰居。', ex: 'happy' }] },
            { who: '林奶奶・晨間太極班', t: '規矩很簡單：一人帶一道菜，沒帶的人負責誇別人的菜。野餐桌在那邊。', ex: 'wink' },
            { flag: 'fs_spring_open', fr: { '林奶奶・晨間太極班': 1 } }
          ] },
        { id: 'picnic', at: { did: 'green', vid: 'park', obj: 'picnic' }, when: { season: 'spring', dn: 7, hour: [10, 19] }, label: '加入樹下的野餐', hint: '到綠帶公園的野餐木桌，加入大家。',
          scene: [
            { place: { '小禾・國小生': 690 } },
            { t: '長桌上擺滿了：滷味、三明治、切好的水果、一鍋還在冒煙的湯。沒有一道是買的。' },
            { who: '小禾・國小生', t: '你帶什麼來？我帶我自己！我媽說我很會吃，這也是一種貢獻。', ex: 'laugh' },
            { ch: [
              { t: '拿出帶來的零食，跟大家分。', need: { item: { snack: 1 } }, take: { snack: 1 }, flag: 'fs_spring_shared', then: [{ who: '小禾・國小生', t: '喔喔喔！這個我要！——我是說，謝謝你。', ex: 'starry' }, { fx: { mood: 6 } }] },
              { t: '我沒帶菜。我負責誇。', then: [{ who: 'me', t: '這鍋湯聞起來，像有人花了一整個早上。', ex: 'smile' }, { who: '林奶奶・晨間太極班', t: '是花了一整個早上。你很會誇，坐我旁邊。', ex: 'laugh' }] },
              { t: '我幫忙擺碗筷、鋪野餐墊。', flag: 'fs_spring_helped', then: [{ t: '你把野餐墊的四個角用石頭壓好。風很大，石頭不夠，最後壓了兩隻鞋。' }, { fx: { energy: -4 } }] }] },
            { t: '吃到一半，小禾站到椅子上，宣布今年的比賽項目：「接花瓣」。接到最多片的人，可以許一個願。' },
            { game: { id: 'timing', title: '在花瓣落地之前接住它', pass: 50 },
              win: [{ who: '小禾・國小生', t: '你接到好多！你是不是偷練過！', ex: 'shocked' }, { flag: 'fs_spring_won' }],
              lose: [{ who: '小禾・國小生', t: '一片都沒接到耶。沒關係，我的分你一片。許願的時候算你一半。', ex: 'smile' }] },
            { t: '花瓣躺在掌心，薄得像一口氣。要許什麼願？' },
            { ch: [
              { t: '希望明年還能坐在這張桌子旁邊。', mem: { w: '林奶奶・晨間太極班', t: '櫻花野餐日，你許願：明年還要坐在這張桌子旁邊。' } },
              { t: '希望這座城市裡，我認識的人都平安。', mem: { w: '林奶奶・晨間太極班', t: '櫻花野餐日，你許願：城裡認識的每個人都平安。' } },
              { t: '不說。說出來就不靈了。', mem: { w: '小禾・國小生', t: '櫻花野餐日，你許了一個沒有告訴任何人的願。小禾追問了一整個下午。' } }] },
            { who: '林奶奶・晨間太極班', t: '花一年就開這幾天。所以要找人一起看，以後才有人可以跟你吵「那年開得比較漂亮」。', ex: 'tender' },
            { give: { 'st.fs_petal': 1 }, fx: { hunger: 30, mood: 14 }, pass: 60, fr: { '林奶奶・晨間太極班': 1, '小禾・國小生': 1 }, flag: 'fs_spring_once',
              ending: 'picnic', name: '樹下的一張長桌', sub: '春・櫻花野餐日' }
          ] }
      ] },

    /* ============ 夏：盛夏煙火夜 ============ */
    { id: 'fest_summer', n: '盛夏煙火夜', kind: 'festival', desc: '夏季第 7 天的晚上，海堤外會放一整晚的煙火。全城的人都往海邊走。',
      fest: { season: 1, dn: 7, hour: [18, 24], did: 'seawall', vid: 'beach', tip: '傍晚六點後到海堤區的夕照海灘。', short: '煙火', fireworks: true },
      beats: [
        { id: 'open', at: { did: 'seawall', vid: 'beach' }, when: { season: 'summer', dn: 7, hour: [18, 24] }, quiet: true, hint: '夏季第 7 天傍晚六點後，去海堤區的夕照海灘。',
          scene: [
            { title: '盛夏煙火夜', sub: '夏・盛夏光譜', kicker: 'FESTIVAL' },
            { t: '沙灘上坐滿了人。賣彈珠汽水的、鋪野餐墊的、把小孩扛在肩膀上的。海風裡有烤魷魚的味道。' },
            { enter: '阿浪・救生員', from: 'R', to: 640 }, { move: 'me', to: 590 },
            { who: '阿浪・救生員', t: '今晚我加班。煙火可以看，海不可以下——這句話我今天講了兩百次。', ex: 'sigh' },
            { if: { flag: 'fs_summer_once' },
              then: [{ who: '阿浪・救生員', t: '你去年也來了吧。老位子還在，那艘擱淺的小船旁邊。', ex: 'smile' }],
              else: [{ who: '阿浪・救生員', t: '第一次來？告訴你一個位子：擱淺的小船旁邊。背後有船擋風，前面沒有人擋你。', ex: 'wink' }] },
            { flag: 'fs_summer_open', fr: { '阿浪・救生員': 1 } }
          ] },
        { id: 'watch', at: { did: 'seawall', vid: 'beach', obj: 'wreck' }, when: { season: 'summer', dn: 7, hour: [18, 24] }, label: '在小船旁邊坐下來看煙火', hint: '到夕照海灘那艘擱淺的小船旁邊，找個位子坐下。',
          scene: [
            { t: '你靠著船身坐下。木頭還留著白天的溫度。' },
            { t: '第一發升上去的時候，整片沙灘同時安靜了一秒——然後是一聲很大的「哇」。' }, { sfx: 'ring' }, { emote: '!', on: 'me' },
            { t: '有人在分紙船。規矩是：把今年想放下的一件事寫在船上，等最後一發煙火放完，推進海裡。' },
            { ch: [
              { t: '寫下一件想放下的事，折好。', flag: 'fs_summer_wrote', then: [{ t: '你寫了。寫的時候手有點抖，但字是端正的。' }] },
              { t: '寫下一件「想留著」的事，不放了。', flag: 'fs_summer_kept', give: { 'st.fs_boat': 1 }, then: [{ t: '你把紙船折好，放進口袋。有些事不是用來放下的。' }] },
              { t: '幫旁邊寫不出來的小孩折船。', flag: 'fs_summer_folded', then: [{ t: '小孩寫了「數學」兩個字，非常慎重地交給你折。你折得很慎重。' }, { fx: { mood: 4 } }] }] },
            { t: '煙火一發接一發。紅的、青的、最後是一整片金色，像有人把星星倒進海裡。' },
            { wait: 600 },
            { if: { flag: 'fs_summer_wrote' }, then: [{ t: '最後一發放完，你把紙船推進浪裡。它晃了兩下，跟著幾百艘小船一起，往黑色的海面漂過去。' }, { fx: { mood: 8 } }] },
            { who: '阿浪・救生員', t: '收工。今年沒有人下水，沒有人走丟，只有三個人哭——都是感動哭的。算我贏。', ex: 'happy' },
            { fx: { mood: 14 }, pass: 90, fr: { '阿浪・救生員': 1 }, flag: 'fs_summer_once', mem: { w: '阿浪・救生員', t: '盛夏煙火夜，靠著擱淺的小船看完了整場煙火。最後一發是金色的。' },
              ending: 'watched', name: '最後一發是金色的', sub: '夏・盛夏煙火夜' }
          ] }
      ] },

    /* ============ 秋：南瓜夜城 ============ */
    { id: 'fest_autumn', n: '南瓜夜城', kind: 'festival', desc: '秋季第 7 天的晚上，全息廣場會變成一座橘色的城。規矩只有一條：今晚不能用本來的樣子出門。',
      fest: { season: 2, dn: 7, hour: [17, 24], did: 'center', vid: 'plaza', tip: '傍晚五點後到中央區的全息廣場。', short: '變裝' },
      beats: [
        { id: 'open', at: { did: 'center', vid: 'plaza' }, when: { season: 'autumn', dn: 7, hour: [17, 24] }, quiet: true, hint: '秋季第 7 天傍晚五點後，去中央區的全息廣場。',
          scene: [
            { title: '南瓜夜城', sub: '秋・南瓜夜城', kicker: 'FESTIVAL' },
            { t: '頭頂的全息投影全部換成橘色。噴水池噴的是光做的南瓜籽。廣場上沒有一張本來的臉。' },
            { move: '小樹・街頭藝人', near: 'me' },
            { who: '小樹・街頭藝人', as: '戴著南瓜頭的人', t: '站住！今晚的廣場，沒戴面具的人不能通過。', ex: 'smug' },
            { who: '小樹・街頭藝人', t: '——開玩笑的，是我啦。不過面具是真的要戴。表演區那邊有一箱，自己挑。', ex: 'laugh' },
            { flag: 'fs_autumn_open', fr: { '小樹・街頭藝人': 1 } }
          ] },
        { id: 'mask', at: { did: 'center', vid: 'plaza', obj: 'stage' }, when: { season: 'autumn', dn: 7, hour: [17, 24] }, label: '從箱子裡挑一張面具', hint: '到全息廣場的街頭表演區，挑一張面具。',
          scene: [
            { t: '紙箱裡的面具都是手做的，沒有兩張一樣。你的手停在三張上面。' },
            { ch: [
              { t: '貓。耳朵有一邊折到了。', flag: 'fs_mask_cat', then: [{ t: '你戴上貓面具。折到的那隻耳朵，讓你看起來像剛做錯事。' }] },
              { t: '機器人。眼睛的地方是兩顆螺帽。', flag: 'fs_mask_bot', then: [{ t: '你戴上機器人面具。螺帽有點重，你不自覺地走得很直。' }] },
              { t: '南瓜。笑得很大，缺一顆牙。', flag: 'fs_mask_pumpkin', then: [{ t: '你戴上南瓜面具。它笑得太大了，你在裡面也只好跟著笑。' }] }] },
            { place: { '小樹・街頭藝人': 260 } },
            { who: '小樹・街頭藝人', t: '很適合！好，戴了面具的人有一個特權：今晚上台，沒有人知道是你。', ex: 'excited' },
            { who: '小樹・街頭藝人', t: '我缺一個打拍子的。不用會，跟著燈按就好。來嗎？', ex: 'smile' },
            { ch: [
              { t: '來。反正沒人知道是我。', go: 'play' },
              { t: '我在台下幫你喊安可。', then: [{ t: '你在台下喊得比誰都大聲。戴著面具，連喊安可都比較敢。' }, { who: '小樹・街頭藝人', t: '剛剛那聲安可是你吧。我認得，全場只有你喊在拍子上。', ex: 'laugh' }, { fx: { mood: 8 } }], go: 'after' }] },
            { label: 'play' },
            { game: { id: 'rhythm', title: '跟著小樹的吉他打拍子', pass: 50 },
              win: [{ t: '最後一個音落下，廣場上一片橘色的手舉起來。沒有人知道台上打拍子的是誰。你自己知道。' }, { fx: { mood: 10 }, skill: { music: 1 }, flag: 'fs_autumn_played' }],
              lose: [{ t: '你掉了好幾拍。可是面具笑得很穩，台下以為那是編曲的一部分。' }, { who: '小樹・街頭藝人', t: '剛剛那幾拍很有個性。我們叫它「南瓜切分音」。', ex: 'wink' }, { fx: { mood: 6 }, flag: 'fs_autumn_played' }] },
            { label: 'after' },
            { t: '散場的時候，小孩們挨個跟大人討糖。有個小不點拉住你的衣角，面具後面只露出兩隻眼睛。' },
            { ch: [
              { t: '把零食分給他。', need: { item: { snack: 1 } }, take: { snack: 1 }, then: [{ t: '小不點慎重地鞠了一個躬，然後飛快地跑了。面具歪了也沒扶。' }, { fx: { mood: 6 } }] },
              { t: '沒有糖。變一個把戲給他看。', then: [{ t: '你假裝把自己的拇指拔下來。小不點看了三秒，冷靜地說：「我阿公也會。」' }] },
              { t: '蹲下來，問他扮的是什麼。', then: [{ t: '「我扮的是我自己，可是比較勇敢的那一個。」說完他就跑了。你蹲在原地想了一下。' }] }] },
            { give: { 'st.fs_mask': 1 }, pass: 80, fr: { '小樹・街頭藝人': 1 }, flag: 'fs_autumn_once', mem: { w: '小樹・街頭藝人', t: '南瓜夜城，你戴著手做的面具在全息廣場待到散場。沒有人知道那是你。' },
              ending: 'masked', name: '比較勇敢的那一個', sub: '秋・南瓜夜城' }
          ] }
      ] },

    /* ============ 冬：雪夜霓虹・跨年 ============ */
    { id: 'fest_winter', n: '雪夜霓虹・跨年', kind: 'festival', desc: '冬季最後一天的晚上，全城的人會擠到鐘樓廣場，等鐘敲十二下。',
      fest: { season: 3, dn: 14, hour: [20, 24], did: 'academy', vid: 'clock', tip: '晚上八點後到學院區的鐘樓廣場。', short: '跨年' },
      beats: [
        { id: 'open', at: { did: 'academy', vid: 'clock' }, when: { season: 'winter', dn: 14, hour: [20, 24] }, quiet: true, hint: '冬季第 14 天晚上八點後，去學院區的鐘樓廣場。',
          scene: [
            { title: '雪夜霓虹', sub: '冬・一年的最後一晚', kicker: 'FESTIVAL' },
            { t: '雪落在霓虹燈上，每一片都被染成不同的顏色才掉下來。廣場上擠滿了人，每個人都在呵白氣。' },
            { enter: '梁伯・鐘樓守護人', from: 'L', to: 300 }, { move: 'me', to: 350 },
            { who: '梁伯・鐘樓守護人', t: '今晚我不下班。一年就這一次，鐘是全城的人一起聽的。', ex: 'happy' },
            { who: '梁伯・鐘樓守護人', t: '噴水池那邊在發籤紙。把明年想做的事寫上去，鐘響的時候丟進池裡。', ex: 'smile' },
            { flag: 'fs_winter_open', fr: { '梁伯・鐘樓守護人': 1 } }
          ] },
        { id: 'count', at: { did: 'academy', vid: 'clock', obj: 'fountain' }, when: { season: 'winter', dn: 14, hour: [20, 24] }, label: '拿一張籤紙，等鐘響', hint: '到鐘樓廣場的許願噴水池，拿一張籤紙。',
          scene: [
            { t: '籤紙是紅色的，很薄。旁邊的筆被凍得有點斷水。明年，你想——' },
            { ch: [
              { t: '把現在的日子，好好過下去。', flag: 'fs_wish_steady', mem: { w: '', t: '跨年夜，你在籤紙上寫：把現在的日子，好好過下去。' } },
              { t: '試一件一直不敢試的事。', flag: 'fs_wish_dare', mem: { w: '', t: '跨年夜，你在籤紙上寫：試一件一直不敢試的事。' } },
              { t: '多認識一個人，多記得一個名字。', flag: 'fs_wish_people', mem: { w: '', t: '跨年夜，你在籤紙上寫：多認識一個人，多記得一個名字。' } },
              { t: '什麼都不寫。空白的也算。', flag: 'fs_wish_blank', mem: { w: '', t: '跨年夜，你把一張空白的籤紙丟進了許願池。' } }] },
            { t: '廣場上開始有人倒數。一開始稀稀落落，到「五」的時候，已經是整座城的聲音。' },
            { t: '「五——四——三——二——一——」' }, { sfx: 'ring' }, { emote: '!', on: 'me' },
            { t: '鐘響了。一下，一下，很慢，像有人不想讓這一年走得太快。你把籤紙丟進池裡，它在水面上轉了半圈才沉下去。' },
            { if: { done: 'seventh' },
              then: [{ wait: 500 }, { t: '第十二下之後，鐘沒有停。隔了很久很久，又響了一下。' }, { t: '第十三下。廣場上有人疑惑地抬頭，有人笑著說鐘壞了。只有你知道，那一下是敲給誰的。' }, { fx: { mood: 10 } }],
              else: [{ t: '第十二下的餘音拖得很長。雪停了一下，好像也在聽。' }] },
            { who: '梁伯・鐘樓守護人', t: '新年快樂。去年辛苦了——不管你去年做了什麼，能站在這裡，就是辛苦了。', ex: 'tender' },
            { give: { 'st.fs_bell': 1 }, fx: { mood: 16 }, pass: 60, fr: { '梁伯・鐘樓守護人': 1 }, flag: 'fs_winter_once', hist: '{me}在鐘樓廣場和全城的人一起跨過了這一年。',
              ending: 'newyear', name: '十二下', sub: '冬・雪夜霓虹' }
          ] }
      ] }
  ]
});
