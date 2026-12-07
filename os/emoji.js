/* 聊天室的表情鍵盤（像 QQ、微信那樣一大盤）
   - 分類：最近使用、笑臉、手勢、愛心、人物、動物、食物、活動、旅行、物品、符號、旗幟。
   - 點一下把表情加進輸入框（不直接送出）；長按（或右鍵）看它的名字。
   - 最近使用存在這台裝置（localStorage warmth.emoji.recent），最多 32 個。
   - 掛在聊天室的輸入列：笑臉鍵旁邊多一顆表情鍵（和「表情包」分開，那個是 TA 會用的貼圖）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__ywEmoji) return;
  window.__ywEmoji = true;
  var RK = 'warmth.emoji.recent';

  // 每一類：[代號, 名稱, '表情 名字,表情 名字,…']
  var CATS = [
    ['smile', '笑臉', '😀 笑,😃 開心,😄 大笑,😁 咧嘴,😆 笑翻,😅 乾笑,🤣 笑哭,😂 笑出淚,🙂 微笑,🙃 倒著笑,😉 眨眼,😊 害羞笑,😇 天使,🥰 好喜歡,😍 冒愛心,🤩 星星眼,😘 飛吻,😗 親,😚 閉眼親,😙 微笑親,🥲 含淚笑,😋 好吃,😛 吐舌,😜 眨眼吐舌,🤪 瘋癲,😝 鬼臉,🤑 財迷,🤗 抱抱,🤭 摀嘴笑,🤫 噓,🤔 思考,🤐 閉嘴,🤨 挑眉,😐 面無表情,😑 無言,😶 沉默,😶‍🌫️ 恍神,😏 得意,😒 無聊,🙄 翻白眼,😬 尷尬,😮‍💨 鬆口氣,🤥 說謊,😌 放心,😔 失落,😪 想睡,🤤 流口水,😴 睡著,😷 口罩,🤒 發燒,🤕 受傷,🤢 想吐,🤮 吐了,🤧 哈啾,🥵 熱爆,🥶 冷死,🥴 暈,😵 昏,😵‍💫 頭暈,🤯 腦袋炸了,🤠 牛仔,🥳 慶祝,🥸 偽裝,😎 酷,🤓 書呆,🧐 細看,😕 困惑,😟 擔心,🙁 不開心,☹️ 難過,😮 驚訝,😯 噢,😲 嚇到,😳 臉紅,🥺 拜託,🥹 感動,😦 皺眉,😧 痛苦,😨 害怕,😰 冷汗,😥 失望,😢 哭,😭 大哭,😱 尖叫,😖 糾結,😣 忍耐,😞 沮喪,😓 流汗,😩 累,😫 崩潰,🥱 打呵欠,😤 生悶氣,😡 生氣,😠 怒,🤬 罵人,😈 壞笑,👿 惡魔,💀 骷髏,☠️ 骷髏頭,💩 便便,🤡 小丑,👻 鬼,👽 外星人,🤖 機器人,🎃 南瓜燈,😺 貓笑,😸 貓咧嘴,😹 貓笑哭,😻 貓愛心,😼 貓得意,😽 貓親,🙀 貓嚇到,😿 貓哭,😾 貓生氣'],
    ['hand', '手勢', '👍 讚,👎 爛,👌 OK,🤌 捏,🤏 一點點,✌️ 耶,🤞 祈禱,🫰 比心,🤟 愛你,🤘 搖滾,🤙 打給我,👈 左,👉 右,👆 上,👇 下,☝️ 一,✋ 停,🤚 舉手,🖐️ 五,🖖 瓦肯禮,👋 揮手,🤝 握手,🙏 拜託,✍️ 寫字,💅 美甲,🤳 自拍,💪 加油,🦾 機械手,🦵 腿,🦶 腳,👂 耳朵,👃 鼻子,🧠 腦,🫀 心臟,🫁 肺,🦷 牙,🦴 骨頭,👀 看,👁️ 眼,👅 舌頭,👄 嘴唇,🫵 就是你,🫶 愛心手,🤲 捧,👐 張開手,🙌 歡呼,👏 拍手,🫱 右手,🫲 左手,🫳 向下,🫴 向上,✊ 拳,👊 揍,🤛 左拳,🤜 右拳,🖕 比中指'],
    ['heart', '愛心', '❤️ 紅心,🩷 粉心,🧡 橘心,💛 黃心,💚 綠心,💙 藍心,🩵 淺藍心,💜 紫心,🖤 黑心,🩶 灰心,🤍 白心,🤎 棕心,💔 心碎,❤️‍🔥 燃燒的心,❤️‍🩹 修補的心,💕 兩顆心,💞 旋轉的心,💓 心跳,💗 心動,💖 閃亮的心,💘 邱比特,💝 心禮物,💟 心裝飾,♥️ 紅心牌,💌 情書,💋 唇印,💐 花束,🌹 玫瑰,🌺 扶桑,🌸 櫻花,🌼 小花,🌻 向日葵,🏵️ 玫瑰花結,💍 戒指,💎 鑽石,🔮 水晶球,🫂 擁抱,👩‍❤️‍👨 情侶,💑 相愛,💏 接吻'],
    ['people', '人物', '👶 寶寶,🧒 小孩,👦 男孩,👧 女孩,🧑 人,👱 金髮,👨 男人,🧔 鬍子,👩 女人,🧓 老人,👴 爺爺,👵 奶奶,🙍 不高興,🙎 嘟嘴,🙅 不要,🙆 可以,💁 服務台,🙋 舉手,🧏 聽障,🙇 鞠躬,🤦 扶額,🤷 聳肩,👨‍⚕️ 醫生,👩‍🎓 畢業生,👨‍🏫 老師,👩‍🍳 廚師,👨‍🔧 技師,👩‍🎤 歌手,👨‍🎨 畫家,👩‍🚀 太空人,👮 警察,🕵️ 偵探,💂 衛兵,👷 工人,🤴 王子,👸 公主,👰 新娘,🤵 新郎,🦸 超人,🦹 反派,🤶 聖誕奶奶,🎅 聖誕老人,🧙 巫師,🧚 精靈,🧛 吸血鬼,🧜 人魚,🧝 精靈族,🚶 走路,🧍 站著,🧎 跪著,🏃 跑步,💃 跳舞,🕺 男舞者,👯 兔女郎,🧖 蒸氣浴,🧘 冥想,🛀 泡澡,🛌 睡覺'],
    ['animal', '動物', '🐶 狗,🐱 貓,🐭 老鼠,🐹 倉鼠,🐰 兔子,🦊 狐狸,🐻 熊,🐼 熊貓,🐻‍❄️ 北極熊,🐨 無尾熊,🐯 老虎,🦁 獅子,🐮 牛,🐷 豬,🐽 豬鼻,🐸 青蛙,🐵 猴臉,🙈 不看,🙉 不聽,🙊 不說,🐒 猴子,🐔 雞,🐧 企鵝,🐦 鳥,🐤 小雞,🦆 鴨,🦅 老鷹,🦉 貓頭鷹,🦇 蝙蝠,🐺 狼,🐗 山豬,🐴 馬,🦄 獨角獸,🐝 蜜蜂,🪲 甲蟲,🦋 蝴蝶,🐌 蝸牛,🐞 瓢蟲,🐜 螞蟻,🦗 蟋蟀,🕷️ 蜘蛛,🦂 蠍子,🐢 烏龜,🐍 蛇,🦎 蜥蜴,🦖 恐龍,🐙 章魚,🦑 魷魚,🦐 蝦,🦀 螃蟹,🐠 熱帶魚,🐟 魚,🐬 海豚,🐳 鯨魚,🦈 鯊魚,🐊 鱷魚,🐅 虎,🦓 斑馬,🦍 大猩猩,🐘 大象,🦛 河馬,🦏 犀牛,🐪 駱駝,🦒 長頸鹿,🦘 袋鼠,🐃 水牛,🐂 公牛,🐄 乳牛,🐎 賽馬,🐖 豬隻,🐑 綿羊,🐐 山羊,🦌 鹿,🐕 小狗,🦮 導盲犬,🐩 貴賓狗,🐈 家貓,🐈‍⬛ 黑貓,🪶 羽毛,🐓 公雞,🦃 火雞,🦚 孔雀,🦜 鸚鵡,🦢 天鵝,🦩 紅鶴,🕊️ 鴿子,🐇 兔,🦝 浣熊,🦨 臭鼬,🦡 獾,🦔 刺蝟,🐾 腳印'],
    ['food', '食物', '🍎 蘋果,🍏 青蘋果,🍐 梨,🍊 橘子,🍋 檸檬,🍌 香蕉,🍉 西瓜,🍇 葡萄,🍓 草莓,🫐 藍莓,🍈 哈密瓜,🍒 櫻桃,🍑 桃子,🥭 芒果,🍍 鳳梨,🥥 椰子,🥝 奇異果,🍅 番茄,🍆 茄子,🥑 酪梨,🥦 花椰菜,🥬 青菜,🥒 小黃瓜,🌶️ 辣椒,🌽 玉米,🥕 紅蘿蔔,🧄 大蒜,🧅 洋蔥,🥔 馬鈴薯,🍠 地瓜,🥐 可頌,🥯 貝果,🍞 吐司,🥖 法國麵包,🧀 起司,🥚 蛋,🍳 煎蛋,🧈 奶油,🥞 鬆餅,🧇 鬆餅格,🥓 培根,🍔 漢堡,🍟 薯條,🌭 熱狗,🍕 披薩,🥪 三明治,🌮 塔可,🌯 捲餅,🥗 沙拉,🥘 燉菜,🍝 義大利麵,🍜 拉麵,🍲 火鍋,🍛 咖哩,🍣 壽司,🍱 便當,🥟 餃子,🍤 炸蝦,🍚 白飯,🍙 飯糰,🍘 米餅,🍥 魚板,🥠 籤餅,🍢 關東煮,🍡 糰子,🍧 刨冰,🍨 冰淇淋,🍦 霜淇淋,🥧 派,🧁 杯子蛋糕,🍰 蛋糕,🎂 生日蛋糕,🍮 布丁,🍭 棒棒糖,🍬 糖果,🍫 巧克力,🍿 爆米花,🍩 甜甜圈,🍪 餅乾,🌰 栗子,🥜 花生,🍯 蜂蜜,🥛 牛奶,🍼 奶瓶,☕ 咖啡,🍵 茶,🧋 珍奶,🥤 飲料,🧃 果汁,🍺 啤酒,🍻 乾杯,🍷 紅酒,🥂 慶祝,🍸 調酒,🍹 熱帶飲料,🧊 冰塊'],
    ['party', '活動', '🎉 派對,🎊 彩帶,🎈 氣球,🎁 禮物,🎀 蝴蝶結,🪅 皮納塔,🎄 聖誕樹,✨ 閃亮,🎆 煙火,🎇 仙女棒,🧨 鞭炮,🎏 鯉魚旗,🎐 風鈴,🎑 賞月,🧧 紅包,🏮 燈籠,🪔 油燈,🎗️ 緞帶,🎟️ 票,🎫 門票,🏆 獎盃,🏅 獎牌,🥇 金牌,🥈 銀牌,🥉 銅牌,⚽ 足球,🏀 籃球,🏈 橄欖球,⚾ 棒球,🥎 壘球,🎾 網球,🏐 排球,🏉 橄欖,🥏 飛盤,🎱 撞球,🪀 溜溜球,🏓 桌球,🏸 羽球,🥅 球門,⛳ 高爾夫,🪁 風箏,🏹 射箭,🎣 釣魚,🤿 潛水,🥊 拳擊,🥋 柔道,🛹 滑板,🛼 直排輪,🎿 滑雪,🛷 雪橇,🥌 冰壺,🎯 射靶,🎮 電玩,🕹️ 搖桿,🎲 骰子,🧩 拼圖,🪄 魔杖,🎭 面具,🎨 畫畫,🎤 麥克風,🎧 耳機,🎼 樂譜,🎵 音符,🎶 音樂,🎹 鋼琴,🥁 鼓,🎷 薩克斯風,🎺 小號,🎸 吉他,🪕 斑鳩琴,🎻 小提琴'],
    ['travel', '旅行', '🚗 車,🚕 計程車,🚙 休旅車,🚌 公車,🚎 電車,🏎️ 賽車,🚓 警車,🚑 救護車,🚒 消防車,🚐 廂型車,🛻 皮卡,🚚 貨車,🚛 聯結車,🚜 曳引機,🦽 輪椅,🛴 滑板車,🚲 腳踏車,🛵 機車,🏍️ 重機,🛺 嘟嘟車,🚨 警示燈,🚔 巡邏車,🚍 公車來了,🚅 高鐵,🚄 子彈列車,🚈 捷運,🚂 蒸汽火車,🚃 車廂,🚋 路面電車,🚞 山區鐵路,🚝 單軌,🚟 懸吊鐵路,🚠 纜車,🚡 空中纜車,🛰️ 衛星,🚀 火箭,🛸 飛碟,🚁 直升機,🛩️ 小飛機,✈️ 飛機,🛫 起飛,🛬 降落,🪂 跳傘,💺 座位,🛶 獨木舟,⛵ 帆船,🚤 快艇,🛥️ 遊艇,🛳️ 郵輪,⛴️ 渡輪,🚢 船,⚓ 錨,🪝 鉤,⛽ 加油,🚧 施工,🚦 紅綠燈,🚥 號誌,🗺️ 地圖,🗿 石像,🗽 自由女神,🗼 鐵塔,🏰 城堡,🏯 日式城,🏟️ 體育場,🎡 摩天輪,🎢 雲霄飛車,🎠 旋轉木馬,⛲ 噴泉,⛱️ 陽傘,🏖️ 海灘,🏝️ 小島,🏜️ 沙漠,🌋 火山,⛰️ 山,🏔️ 雪山,🗻 富士山,🏕️ 露營,⛺ 帳篷,🏠 家,🏡 房子,🏘️ 社區,🏚️ 老屋,🏗️ 建設中,🏭 工廠,🏢 辦公大樓,🏬 百貨,🏣 郵局,🏥 醫院,🏦 銀行,🏨 飯店,🏪 便利商店,🏫 學校,💒 教堂婚禮,⛩️ 鳥居,🕌 清真寺,🕍 猶太會堂,⛪ 教堂,🌅 日出,🌄 山間日出,🌠 流星,🎇 煙花,🌃 夜景,🌆 黃昏,🌇 日落,🌉 夜橋,🌌 銀河'],
    ['object', '物品', '⌚ 手錶,📱 手機,💻 筆電,🖥️ 電腦,🖨️ 印表機,⌨️ 鍵盤,🖱️ 滑鼠,💽 光碟,💾 磁碟,📷 相機,📸 閃光,📹 攝影機,🎥 電影,📽️ 放映機,🎞️ 底片,📞 電話,☎️ 市話,📟 呼叫器,📠 傳真,📺 電視,📻 收音機,🎙️ 錄音,⏱️ 碼錶,⏰ 鬧鐘,⌛ 沙漏,🔋 電池,🔌 插頭,💡 燈泡,🔦 手電筒,🕯️ 蠟燭,🧯 滅火器,🛢️ 油桶,💸 鈔票飛,💵 美金,💴 日圓,💶 歐元,💷 英鎊,🪙 硬幣,💰 錢袋,💳 信用卡,🧾 收據,✉️ 信,📩 來信,📨 收信,📧 電子郵件,📮 郵筒,📪 信箱,📦 包裹,📫 郵件,📝 寫字,📄 文件,📃 紙,📑 書籤,📊 長條圖,📈 上升,📉 下降,📋 剪貼板,📁 資料夾,📂 開啟資料夾,🗂️ 分類,📅 日曆,📆 日期,🗒️ 筆記,🗓️ 行事曆,📇 名片,🗃️ 檔案盒,🗳️ 投票,🗄️ 檔案櫃,📌 圖釘,📍 位置,📎 迴紋針,🖇️ 迴紋針串,📏 尺,📐 三角尺,✂️ 剪刀,🖊️ 筆,🖋️ 鋼筆,✒️ 墨水筆,🖌️ 畫筆,🖍️ 蠟筆,📝 備忘,📚 書,📖 看書,📗 綠書,📘 藍書,📙 橘書,📔 筆記本,🔖 書籤,🧷 別針,🔗 連結,📿 念珠,🧸 泰迪熊,🪆 娃娃,🖼️ 畫框,🪞 鏡子,🪟 窗,🛏️ 床,🛋️ 沙發,🪑 椅子,🚪 門,🪜 梯子,🧹 掃把,🧺 籃子,🧻 衛生紙,🪣 水桶,🧼 肥皂,🪥 牙刷,🧽 海綿,🔑 鑰匙,🗝️ 舊鑰匙,🔨 鎚子,🪓 斧頭,⛏️ 鎬,🔧 扳手,🔩 螺絲,⚙️ 齒輪,🧰 工具箱,🧲 磁鐵,🪛 螺絲起子,🔬 顯微鏡,🔭 望遠鏡,📡 天線,💉 針筒,🩹 OK 繃,🩺 聽診器,💊 藥,🚽 馬桶,🚿 淋浴,🛁 浴缸,🧴 乳液,👑 皇冠,👒 帽子,🎩 禮帽,🎓 學士帽,⛑️ 安全帽,👓 眼鏡,🕶️ 墨鏡,🥽 護目鏡,👔 領帶,👕 T恤,👖 牛仔褲,🧣 圍巾,🧤 手套,🧥 外套,🥼 白袍,👗 洋裝,👚 女裝,👘 和服,🥻 紗麗,👙 泳衣,👛 零錢包,👜 手提包,👝 小包,🎒 背包,👞 皮鞋,👟 運動鞋,🥾 登山鞋,👠 高跟鞋,👡 涼鞋,🩰 芭蕾舞鞋,👢 靴子,☂️ 傘,🌂 收起的傘,🧵 線,🪡 針,🧶 毛線'],
    ['nature', '自然', '🌱 發芽,🌿 葉子,☘️ 三葉草,🍀 四葉草,🎍 門松,🎋 七夕,🍃 風中葉,🍂 落葉,🍁 楓葉,🌾 稻穗,🌳 樹,🌲 松樹,🌴 椰子樹,🌵 仙人掌,🪴 盆栽,🌷 鬱金香,🌸 櫻花,💐 花束,🪷 蓮花,🍄 蘑菇,🌰 果實,🌎 地球,🌍 地球歐非,🌏 地球亞澳,🌕 滿月,🌖 虧凸月,🌗 下弦月,🌘 殘月,🌑 新月,🌒 眉月,🌓 上弦月,🌔 盈凸月,🌙 月亮,🌛 月亮笑,🌜 月亮臉,☀️ 太陽,🌝 滿月臉,🌞 太陽臉,⭐ 星星,🌟 閃星,💫 暈,✨ 亮晶晶,☄️ 彗星,🌈 彩虹,☁️ 雲,⛅ 多雲,⛈️ 雷雨,🌤️ 晴時多雲,🌥️ 多雲時晴,🌦️ 陣雨,🌧️ 下雨,🌨️ 下雪,🌩️ 打雷,🌪️ 龍捲風,🌫️ 霧,🌬️ 風,❄️ 雪花,☃️ 雪人,⛄ 雪人無雪,🔥 火,💧 水滴,🌊 海浪,💦 汗水,🫧 泡泡'],
    ['symbol', '符號', '💯 一百分,💢 生氣,💥 爆炸,💫 暈眩,💨 咻,🕳️ 洞,💬 對話,👁️‍🗨️ 目擊,🗨️ 左對話,🗯️ 怒氣框,💭 想法,💤 睡,🔇 靜音,🔈 音量,🔉 中音量,🔊 大聲,📢 喇叭,📣 廣播,📯 號角,🔔 鈴鐺,🔕 關鈴,✅ 打勾,☑️ 勾選,✔️ 勾,❌ 叉,❎ 叉選,➕ 加,➖ 減,➗ 除,✖️ 乘,♾️ 無限,❓ 問號,❔ 白問號,❗ 驚嘆,❕ 白驚嘆,‼️ 雙驚嘆,⁉️ 驚問,〽️ 部分符,⚠️ 警告,🚸 兒童穿越,🔱 三叉戟,⚜️ 百合花,🔰 新手,♻️ 回收,✳️ 星號,❇️ 閃爍,🌐 網路,Ⓜ️ M,🆎 AB,🅰️ A,🅱️ B,🆑 CL,🆒 酷,🆓 免費,🆕 新,🆖 NG,🆗 OK,🆙 UP,🆚 VS,🈁 這裡,🈚 無料,🈯 指定,🉐 得,🈹 折扣,🈲 禁,🅾️ O,🆘 求救,⛔ 禁止,📵 禁用手機,🚭 禁菸,❗ 注意,🔞 十八禁,☢️ 輻射,☣️ 生化,⬆️ 上,↗️ 右上,➡️ 右,↘️ 右下,⬇️ 下,↙️ 左下,⬅️ 左,↖️ 左上,↕️ 上下,↔️ 左右,↩️ 返回,↪️ 前進,⤴️ 向上彎,⤵️ 向下彎,🔃 順時針,🔄 逆時針,🔙 BACK,🔚 END,🔛 ON,🔜 SOON,🔝 TOP,🛐 禮拜,⚛️ 原子,🕉️ 唵,✡️ 大衛星,☸️ 法輪,☯️ 陰陽,✝️ 十字,☦️ 東正十字,☪️ 星月,☮️ 和平,🕎 燭台,🔯 六芒星,♈ 牡羊,♉ 金牛,♊ 雙子,♋ 巨蟹,♌ 獅子,♍ 處女,♎ 天秤,♏ 天蠍,♐ 射手,♑ 摩羯,♒ 水瓶,♓ 雙魚,⛎ 蛇夫,🔀 隨機,🔁 重複,🔂 單曲,▶️ 播放,⏩ 快轉,⏭️ 下一首,⏯️ 播放暫停,◀️ 倒轉,⏪ 倒帶,⏮️ 上一首,🔼 上三角,⏫ 雙上,🔽 下三角,⏬ 雙下,⏸️ 暫停,⏹️ 停止,⏺️ 錄音,⏏️ 退出,🎦 電影,🔅 調暗,🔆 調亮,📶 訊號,📳 震動,📴 關機,♀️ 女,♂️ 男,⚧️ 跨性別,✖️ 乘號,🟰 等於,♠️ 黑桃,♥️ 紅心,♦️ 方塊,♣️ 梅花,🃏 鬼牌,🀄 麻將,🎴 花牌,🔴 紅,🟠 橘,🟡 黃,🟢 綠,🔵 藍,🟣 紫,🟤 棕,⚫ 黑,⚪ 白,🟥 紅方,🟧 橘方,🟨 黃方,🟩 綠方,🟦 藍方,🟪 紫方,🟫 棕方,⬛ 黑方,⬜ 白方,◼️ 中黑,◻️ 中白,🔶 橘鑽,🔷 藍鑽,🔸 小橘鑽,🔹 小藍鑽,🔺 紅三角,🔻 倒紅三角,💠 鑽石,🔘 圓鈕,🔳 白框,🔲 黑框']
  ];

  // 字串表 → [{ e, n }]
  var DATA = CATS.map(function (c) {
    return { k: c[0], n: c[1], items: c[2].split(',').map(function (x) { var i = x.indexOf(' '); return { e: x.slice(0, i), n: x.slice(i + 1) }; }) };
  });
  // 餘溫自己畫的那套排在最前面；它插進訊息的是代號（像 [微笑]），送出後再換成圖
  var WE = window.WEMO;
  if (WE) DATA.unshift({ k: 'wemo', n: '餘溫', items: WE.list.map(function (o) { return { e: o.tok, n: o.n, src: o.uri }; }) });
  var ALL = {}, SRC = {};
  DATA.forEach(function (c) { c.items.forEach(function (it) { ALL[it.e] = it.n; if (it.src) SRC[it.e] = it.src; }); });

  function recent() { try { var l = JSON.parse(localStorage.getItem(RK) || '[]'); return Array.isArray(l) ? l.filter(function (e) { return ALL[e]; }).slice(0, 32) : []; } catch (e) { return []; } }
  function push(e) {
    var l = recent().filter(function (x) { return x !== e; });
    l.unshift(e);
    try { localStorage.setItem(RK, JSON.stringify(l.slice(0, 32))); } catch (er) { /* 存不了就算了 */ }
  }

  // ── 訊息裡的代號換成圖 ───────────────────────────────────
  // 氣泡是 React 畫的純文字，所以等它畫完再把 [微笑] 這種代號換成 <img>，
  // 重畫一次就再換一次（和繁簡轉換同一套做法）。
  function paintNode(el) {
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), hit = [], n;
    while ((n = w.nextNode())) { var v = n.nodeValue; if (v && v.indexOf('[') >= 0 && WE.has(v)) hit.push(n); }
    hit.forEach(function (node) {
      var s0 = node.nodeValue, re = WE.re(), frag = document.createDocumentFragment(), last = 0, m;
      while ((m = re.exec(s0))) {
        if (m.index > last) frag.appendChild(document.createTextNode(s0.slice(last, m.index)));
        var o = WE.get(m[0]), img = document.createElement('img');
        img.className = 'wemi'; img.src = o.uri; img.alt = o.tok; img.title = o.n; img.draggable = false;
        frag.appendChild(img); last = m.index + m[0].length;
      }
      if (last < s0.length) frag.appendChild(document.createTextNode(s0.slice(last)));
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    });
  }
  function paintAll(root) {
    var list = root.querySelectorAll('.xp-bub, .xp-card, .stkm');
    for (var i = 0; i < list.length; i++) paintNode(list[i]);
  }
  function paintOn(root) {
    if (!WE || !root || root.__wemiOn) return;
    root.__wemiOn = true;
    var busy = false;
    function go() { if (busy) return; busy = true; requestAnimationFrame(function () { busy = false; try { paintAll(root); } catch (e) { /* 略過 */ } }); }
    new MutationObserver(go).observe(root, { childList: true, subtree: true, characterData: true });
    go();
  }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__emo) return;
    inst.__emo = true;
    // 狀態放進聊天室自己的 state，setState 才會重畫
    function on() { return !!inst.state.emoOn; }
    function tab() { return inst.state.emoK || (WE ? 'wemo' : 'recent'); }

    function insert(e) {
      push(e);
      var cur = String(inst.state.draft || '');
      if (cur.length + Array.from(e).length > 300) return;
      inst.setState({ draft: cur + e });
    }
    function toggle() {
      var next = !on();
      inst.setState({ emoOn: next, stkOn: false, sheet: '' });
      if (next) { var el = document.getElementById('draft'); if (el && el.blur) el.blur(); }
    }
    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var open = on() && !this.state.stkOn, k = tab();                          // 開了表情包就收起表情鍵盤
        var rc = recent(), cat = k === 'recent' ? null : DATA.filter(function (c) { return c.k === k; })[0];
        var list = k === 'recent' ? rc.map(function (e) { return { e: e, n: ALL[e], src: SRC[e] }; }) : (cat ? cat.items : []);
        v.emo = {
          on: open, toggle: toggle, onS: String(open),
          btnAria: open ? '收起表情' : '表情',
          empty: !list.length, emptyT: '還沒有用過表情，先到別的分類挑一個吧',
          tabs: [{ k: 'recent', n: '最近', on: String(k === 'recent') }].concat(DATA.map(function (c) { return { k: c.k, n: c.n, on: String(k === c.k) }; })),
          items: list.map(function (it) { return { e: it.e, n: it.n, aria: it.n, t: it.src ? '' : it.e, bg: it.src ? 'url("' + it.src + '")' : 'none' }; })
        };
      } catch (e) { console.warn('[emoji]', e); }
      return v;
    };
    // 這個檔案是聊天室畫好之後才載入的，模板裡的事件早就綁完了，所以自己接：用委派處理點擊
    var root = W.root();
    if (root && !root.__emoTap) {
      root.__emoTap = true;
      root.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-emo]');
        if (!b || !root.contains(b)) return;
        var a = b.getAttribute('data-emo');
        if (a === 'toggle') { e.preventDefault(); toggle(); }
        else if (a === 'tab') { e.preventDefault(); inst.setState({ emoK: b.getAttribute('data-k') || 'recent' }); }
        else if (a === 'pick') { e.preventDefault(); insert(b.getAttribute('data-e') || ''); }
      });
    }
    paintOn(root);
    // ---------- 收起表情／表情包面板：再點一次按鈕、點輸入框、點訊息區、按 Esc、按返回（外殼返回鍵、手機返回）都要收得起來 ----------
    // 以前：表情面板只能再點一次按鈕關；開過表情包再關掉時，表情面板又冒出來（emoOn 沒清）；點輸入框只收表情包
    function panelOpen() { return !!(inst.state.emoOn || inst.state.stkOn); }
    function closePanels() { if (panelOpen()) inst.setState({ emoOn: false, stkOn: false }); }
    var origStk = inst.stkToggle;
    if (typeof origStk === 'function') inst.stkToggle = function () {
      var r = origStk.apply(inst, arguments);
      if (inst.state.emoOn) inst.setState({ emoOn: false });   // 開或關表情包，都不留著表情面板
      return r;
    };
    document.addEventListener('focusin', function (e) { if (e.target && e.target.id === 'draft') closePanels(); });
    document.addEventListener('pointerdown', function (e) {
      if (!panelOpen() || !e.target || !e.target.closest) return;
      if (e.target.closest('#msglist')) closePanels();   // 點訊息區＝點面板外
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && panelOpen()) { e.preventDefault(); closePanels(); } });
    if (typeof W.handleBack === 'function' && !W.__emoBack) {
      W.__emoBack = true;
      var origBack = W.handleBack;
      W.handleBack = function () { if (panelOpen() && inst.state.view === 'chat') { closePanels(); return true; } return origBack.apply(this, arguments); };
    }
    try { inst.setState({ emoOn: false, emoK: WE ? 'wemo' : 'recent' }); } catch (e) { /* 略過 */ }   // 讓畫面重畫一次，按鍵才接得上
  });
})();
