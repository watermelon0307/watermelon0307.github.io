// 範例：一篇自己寫的短篇，三章，可以直接翻頁、畫線。
import { blobs } from '../../core/blobs.mjs';
import { addMinutes } from '../../core/time.mjs';
const STORY = `第一章　四點五十分

　　巷口的路燈還亮著，林小滿就聽見鐵門拉起來的聲音。
　　豆漿店每天四點五十分開門，老闆說這是他父親留下來的時間。「早一分鐘，豆子還沒醒；晚一分鐘，客人就醒了。」
　　她把書包放在靠門的椅子上，點了一碗鹹豆漿。油條剪成小段，泡在熱湯裡慢慢變軟，醋讓豆花一朵一朵浮起來。
　　這是她搬回來的第三天，還不太會跟人打招呼。
　　「小滿喔？」老闆把碗放下來，「你外婆以前也坐這一張。」

第二章　舊報紙

　　牆上貼著一張發黃的報紙，邊角用透明膠帶補了又補。
　　照片裡的外婆很年輕，站在鍋子旁邊，袖子捲到手肘。標題寫著：「一碗豆漿，三十年不漲價。」
　　陳阿伯端著飯糰走過來，指著照片說：「那一年颱風，整條巷子停電，她在騎樓點蠟燭賣豆漿，一碗都沒有收錢。」
　　小滿看了很久。原來家裡的人，也有她不認識的樣子。
　　外婆只跟她說過一句話，說了很多年：不急，慢慢來，豆漿要用小火。

第三章　小火

　　星期天，老闆讓她站到鍋子前面。
　　「一直攪，不要停，也不要快。」他說。
　　霧氣往上升，窗戶變成白色的。她想起很多急著做完、後來也沒有比較好的事。
　　豆漿慢慢滾起來的時候，天剛好亮了。
　　第一個客人推門進來，風鈴響了一下。小滿抬起頭，說出了練習很多次的那兩個字。
　　「早安。」
`;
export default async function samples({ create, day, at }) {
  const file = new Blob([STORY], { type: 'text/plain' }), blobId = await blobs.put(file, { name: '小火.txt' });
  const b = create('book', { title: '小火', author: '芝芝的範例短篇', format: 'txt', blobId, fileName: '小火.txt', size: file.size, lang: 'zh-Hant', chars: STORY.length, status: 'reading', pct: .36, place: { c: 1, o: 0 }, readAt: at(-1, '21:30'), startedAt: day(-2), seconds: 1500, shelf: '小說' });
  const two = STORY.slice(STORY.indexOf('第二章'), STORY.indexOf('第三章')).replace(/　　/g, '').replace(/\n+/g, '\n'), mark = (text, more) => { const from = two.indexOf(text); create('mark', { bookId: b.id, c: 1, from, to: from + text.length, text, where: '第二章 舊報紙', ...more }); };
  mark('原來家裡的人，也有她不認識的樣子。', { color: 'cheese', note: '想到外公的那本相簿' }); mark('不急，慢慢來，豆漿要用小火。', { color: 'sea', type: 'underline' });
  for (const [d, t, m] of [[-1, '21:05', 14], [-2, '22:10', 11]]) create('session', { type: 'read', title: '讀《小火》', bookId: b.id, startAt: at(d, t), endAt: addMinutes(at(d, t), m), minutes: m, seconds: m * 60, category: 'study' });
}
