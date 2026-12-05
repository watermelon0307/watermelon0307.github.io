/* 日文轉換的測試：常用詞與短句 64 個（不是 *.test.js，不會被當成測試檔跑）
   「ん」後面接な行或母音時要打 nn（konnnichiha、gomennnasai），和一般的日文輸入法一樣。
   每行：羅馬字｜期望的寫法（用「/」隔開的都算對，例如 かわいい／可愛い 兩種都很常見） */
'use strict';
module.exports = `
watashi|私
anata|あなた/貴方
arigatou|ありがとう
konnnichiha|こんにちは
ohayou|おはよう
oyasumi|おやすみ/お休み
sumimasen|すみません
gomennnasai|ごめんなさい
nihon|日本
nihongo|日本語
toukyou|東京
gakkou|学校
sensei|先生
gakusei|学生
tomodachi|友達
kazoku|家族
shigoto|仕事
kaisha|会社
denwa|電話
jikan|時間
kyou|今日
ashita|明日
kinou|昨日
ima|今
tenki|天気
ame|雨
taberu|食べる
nomu|飲む
iku|行く
kuru|来る
miru|見る
kiku|聞く
hanasu|話す
kaku|書く
yomu|読む
kau|買う
suki|好き
daisuki|大好き
kawaii|可愛い/かわいい
oishii|美味しい/おいしい
tanoshii|楽しい
ureshii|嬉しい/うれしい
isogashii|忙しい
atarashii|新しい
ookii|大きい
chiisai|小さい
takai|高い
yasui|安い
ko-hi-|コーヒー
terebi|テレビ
pasokon|パソコン
konbini|コンビニ
resutoran|レストラン
watashihagakuseidesu|私は学生です
kyouhaiitenkidesune|今日はいい天気ですね/今日は良い天気ですね
nihongowobenkyoushiteimasu|日本語を勉強しています
ashitagakkouniikimasu|明日学校に行きます
eigawomimashita|映画を見ました/映画を観ました
gohanwotabemashita|ご飯を食べました/御飯を食べました
aishiteru|愛してる
otsukaresamadesu|お疲れ様です/お疲れさまです
yoroshikuonegaishimasu|よろしくお願いします/宜しくお願いします
ogenkidesuka|お元気ですか
mataashita|また明日
`.trim().split('\n').map((l) => { const p = l.split('|'); return { ro: p[0], want: p[1].split('/') }; });

/* 第二份：上面那 64 個調完之後才寫的 26 個，只量一次、沒有再調。 */
module.exports.fresh = `
okaasan|お母さん
otousan|お父さん
kodomo|子供/子ども
namae|名前
heya|部屋
eki|駅
densha|電車
kuruma|車
mizu|水
gohan|ご飯/御飯
asagohan|朝ご飯/朝御飯
byouin|病院
ryokou|旅行
shashin|写真
ongaku|音楽
benkyou|勉強
wakarimashita|分かりました/わかりました
daijoubudesu|大丈夫です
chottomattekudasai|ちょっと待ってください/ちょっと待って下さい
imananjidesuka|今何時ですか
dokoniikimasuka|どこに行きますか/何処に行きますか
eigogahanasemasu|英語が話せます
ashitahayasumidesu|明日は休みです
ohayougozaimasu|おはようございます
arigatougozaimasu|ありがとうございます
ki-bo-do|キーボード
`.trim().split('\n').map((l) => { const p = l.split('|'); return { ro: p[0], want: p[1].split('/') }; });
