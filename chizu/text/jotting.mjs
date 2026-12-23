// 收件箱裡常常只有一句「買牛奶」「去郵局寄包裹」「Call mom」：沒有「記得」也多半是要做的事。
// 這裡只判斷「整篇像不像隨手記的一句話」；是不是動作由 tasks.mjs 看。像標題（買房攻略）、講道理（開車要小心）、
// 講經過（找到舊照片）、食譜步驟（把水煮滾）的都不算，抓錯比漏抓更惹人厭。
const width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);

// 以下都在折疊後（簡體、半形、小寫）的文字上比對。
const CHOICE = /(.)不\1|有没有|可不可以|是否/g; // 「問房東能不能養貓」的「不」不是否定
const TELLING = /[是很最真比就都才不没了过着让使令]|看见|好(?:累|难|烦|开|想|麻烦|贵|冷|热|痛|久|多|远|忙)|的时候|因为|所以|觉得|太|(.{2}).{0,2}\1.{0,2}到|到(?:半夜|深夜|很晚|天亮|凌晨|手|腿)|makes|\b(?:is|are|was|were)\b/;
const MORAL = /^(?!.{0,8}?[讲说问聊跟约和向])[^，,]{2,8}(?:要(?!点|素|闻|件)|得(?!奖|分)|会(?![员议计场长费馆话考])|能(?![力源量])|可以|应该|需要)/; // 「吃藥要配溫開水」
const REACHED = /[收看遇听想碰等梦找买拿学吃抽捡抢借考]到|^(?![写做读看改填背练补印])[^，,]?完/; // 「找到舊照片」；「讀完第三章」是目標，不算
const COOKING = /煮|炒|炸|蒸|滚|拌匀|切[成片块丁丝]|[大小中]火|腌|汆|焯|揉|烤|分钟/;
const HEADLINE = /(?:攻略|心得|笔记|纪录|记录|步骤|技巧|流程|教学|指南|大全|说明|感想|原理|历史|推荐|介绍|总结)$/;
const ABSTRACT = /^.{2,4}[术论史]$|的(?:自己|人|日子|样子|方式|感觉|乐趣|好处|坏处|习惯|意义|理由|重要性?|过程|故事|方法|时光|心情|步骤|技巧|秘诀|力量)$/;
const DOCUMENT = /^(?:去|再|先)?(?:写|整理|更新|列|交|看|印|改|找|准备|补|寄|传|存|备份|归档|填|查|下载|上传|分享|翻译|校对|检查|确认|完成|影印)/; // 「整理會議記錄」的記錄是受詞
const MANUAL = /^(?:设定|更新|申请|操作|使用|安装)(?:说明|记录|纪录|流程|步骤|方法)$|^[\u4e00-\u9fff]{1,4}[人者员](?:资料|资讯|信息|名单|名册|电话|签名|签章|姓名)$/; // 「訂購人資料」是表格的欄位
const OTHER = /^请(?:问|教|假|客)|做自己|放下|(?:call|tell|give|show) me\b/;

export function isJotting(folded, lines) {
  const f = folded.trim();
  if (!f || width(f) > 60 || lines.filter((l) => l.kind !== 'blank').length > 2 || /[。.!！？?]\s*\S/.test(f)) return false;
  const plainly = f.replace(CHOICE, '');
  if (OTHER.test(f) || ABSTRACT.test(f) || TELLING.test(plainly) || MORAL.test(plainly) || REACHED.test(f) || COOKING.test(f) || MANUAL.test(f)) return false;
  return !HEADLINE.test(f) || DOCUMENT.test(f);
}
