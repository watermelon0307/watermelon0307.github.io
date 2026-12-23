// 第一次打開看得到的範例：一篇讀到一半、有畫線的，一篇英文附對照的，一個只有網址的，一組分頁。
import { store } from '../../core/store.mjs';
import { mdToBlocks } from '../../fmt/md.mjs';

const RAIN = `山上的雨下來之後，不會馬上流走。大約三成滲進土裡，慢慢往下走。這個過程可能要好幾個月，也可能要幾十年。

## 土壤是第一層濾網

落葉和腐植土像海綿一樣，**先把水留住**，再一點一點放出來。因為水走得慢，懸浮的泥沙會留在土裡，一部分礦物質則會溶進水中。

- 落葉層：擋住雨滴的衝擊，不讓土壤被沖走
- 腐植土：留住水分，也養著分解落葉的小生物
- 風化的岩石：縫隙愈小，水走得愈慢

> 水走得愈慢，就愈乾淨。

## 泉口是岩層決定的

往下滲的水遇到不透水的岩層，就會沿著交界面走。這個交界面露出地表的地方，就是泉口。所以同一座山的幾個泉口，常常排在差不多的高度。

| 岩層 | 透水 | 常見的樣子 |
| --- | --- | --- |
| 砂岩 | 容易 | 泉口多，雨後水量變化大 |
| 頁岩 | 很慢 | 水沿著上緣流出來 |
| 石灰岩 | 看裂縫 | 可能形成地下河 |

## 泉水不一定能直接喝

上游如果有農地，肥料會跟著滲下去。看起來清澈，不代表裡面沒有細菌。登山時取水，還是要煮沸或過濾。

下次在山路旁看到一條細細的水，可以抬頭看看上面是什麼樣的林子。那片林子留住的雨，正從你腳邊流過去。`;
const NAMES = [['We forget names faster than faces, and there is a simple reason for it.', '我們忘記名字比忘記臉快，原因其實很簡單。'], ['A face gives the brain many details to hold on to: the shape of the eyes, the voice, the way someone laughs. A name is only a label. It tells us nothing about the person who carries it.', '一張臉給大腦很多可以抓住的細節：眼睛的形狀、聲音、笑起來的樣子。名字只是一個標籤，沒有告訴我們這個人是什麼樣子。'], ['Try the baker test', '試試「麵包師傅」測驗'], ['Tell one group that a man is a baker, and tell another group that his name is Baker. A few days later, more people remember the job than the name, even though the word sounds the same.', '跟一群人說這個人是麵包師傅（baker），跟另一群人說他姓 Baker。幾天之後，記得職業的人比記得姓氏的人多，雖然這兩個字聽起來一模一樣。'], ['The job comes with pictures: flour, an oven, early mornings. The name comes with nothing.', '職業會帶出畫面：麵粉、烤箱、很早起床。名字什麼都沒有帶來。'], ['So the next time you meet someone, give the name a picture. Say it out loud once, and tie it to one thing you noticed.', '所以下次認識新的人，給名字配一個畫面。大聲說一次，再把它和你注意到的一件事綁在一起。']];

export function samples({ create, day }) {
  const rain = mdToBlocks(RAIN).blocks, mark = (id, text, color, note = '') => ({ id, from: 0, to: 0, text, color, type: 'highlight', note, at: day(-1) + 'T21:10:00+08:00' });
  const clip = create('webclip', { title: '一場雨怎麼變成山泉', url: 'https://example.com/mountain/spring-water', site: '山邊讀物', byline: '林小滿', published: day(-20), lang: 'zh-Hant', excerpt: '山上的雨下來之後，不會馬上流走。大約三成滲進土裡，慢慢往下走。', blocks: rain, state: 'reading', progress: 0.24, tags: ['自然'], marks: [mark('m_s1', '大約三成滲進土裡，慢慢往下走。', 'cheese', '其他七成去哪裡了？蒸發和地表流走？'), mark('m_s2', '水走得愈慢，就愈乾淨。', 'matcha'), mark('m_s3', '同一座山的幾個泉口，常常排在差不多的高度', 'sea', '下次爬山可以找找看')], via: 'bookmarklet' });
  const cited = store.all('source').find((o) => o.sample && o.title === clip.title && !o.from); if (cited) store.update(cited.id, { from: clip.id }, { undo: false });   // 研究室的範例引用這一篇，誰先建都接得起來
  const en = NAMES.map(([t], i) => ({ id: 'b_name0' + i, type: i === 2 ? 'heading' : 'paragraph', ...(i === 2 ? { level: 2 } : null), content: t, indent: 0 }));
  create('webclip', { title: 'Why names slip away', url: 'https://example.com/mind/why-names-slip-away', site: 'Small Notes', byline: 'Ada Lin', published: day(-6), lang: 'en', excerpt: 'We forget names faster than faces, and there is a simple reason for it.', blocks: en, state: 'new', tags: ['記憶'], trans: { from: 'en', to: 'zh-Hant', items: Object.fromEntries(NAMES.map(([, t], i) => ['b_name0' + i, t])) }, via: 'bookmarklet' });
  create('webclip', { title: '泉水 - 維基百科', url: 'https://zh.wikipedia.org/wiki/%E6%B3%89', site: 'zh.wikipedia.org', excerpt: '', state: 'new', via: 'link' });
  create('tabset', { title: '秋天去京都', urls: [{ title: '京都市 - 維基百科', url: 'https://zh.wikipedia.org/wiki/%E4%BA%AC%E9%83%BD%E5%B8%82' }, { title: '嵐山 - 維基百科', url: 'https://zh.wikipedia.org/wiki/%E5%B5%90%E5%B1%B1' }, { title: '清水寺 - 維基百科', url: 'https://zh.wikipedia.org/wiki/%E6%B8%85%E6%B0%B4%E5%AF%BA' }, { title: 'JR 西日本', url: 'https://www.westjr.co.jp/global/tc/' }] });
}
