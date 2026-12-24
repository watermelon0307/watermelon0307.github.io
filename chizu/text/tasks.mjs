// 從文章裡抽出「該做的事」：核取方塊、待辦小節、工作分配表，以及句子裡的「記得…」「週五前…」「請某某…」「電費還沒繳」。
// 最怕把日記和說明文當成待辦，所以句子一定要有明確的「要去做」訊號，主詞是別人、條件句、過去的事都不算。
import { fold } from './hans.mjs';
import { tokens, sentenceSpans } from './seg.mjs';
import { parseLines, isListKind, plain } from './lines.mjs';
import { findDates, readClock, addDays, addMonths, endOfMonth, localDate, weekday } from './when.mjs';
import { findPeople, looksLikeName } from './people.mjs';
import { looksLikeTitle } from './keywords.mjs';
import { isJotting } from './jotting.mjs';
import { needsCare } from './care.mjs';

const width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);
// 以下正規表示式都在「折疊後」（簡體、半形、小寫）的文字上比對，所以只寫一種寫法。
const ACTION_HEAD = /待办|代办|待处理|待完成|待确认|要做|该做|得做|行动项目|行动事项|后续行动|后续事项|工作分配|任务分配|分工|下一步|作业|交办|交代的事|跟进|追踪事项|别忘|记得|要买|要带|要准备|需要准备|还没做|to-?dos?\b|action items?|next steps?|follow[- ]?ups?|homework|assignments?|やること|宿题|タスク/;
const OTHER_HEAD = /材料|食材|做法|作法|步骤|流程|食谱|教学|安装|使用方法|说明|出席|与会|讨论|心得|笔记|摘要|背景|做得好|学到|试的事|已完成|完成事项|做完|优点|缺点|ingredients?|instructions?|directions?|\bmethod|\bsteps?\b|how to|作り方|手顺/;
const PLAN_HEAD = /^(?:下|本|这|今|明)(?:周|个?月|天|日|年|季|一?季)?的?(?:工作)?(?:计划|目标|工作)$|^plans? for (?:next|this|the) |^(?:next|this) week(?:'s plan)?$/; // 「下週計畫」
const isActionHead = (label) => PLAN_HEAD.test(label) || ACTION_HEAD.test(label) && !OTHER_HEAD.test(label.replace(/next steps?/, ''));
const INLINE_LABEL = /^(?:to-?do|待办(?:事项)?|待处理|要做的事|下一步|action(?: items?)?|next steps?|作业|要买(?:的(?:东西)?)?|记得买|やること)\s*[:：]\s*/;
const WAITING = /^待(买|确认|缴|回复|回覆|寄|付|追踪|跟进|补|查|完成|联络|整理)\s*[:：]\s*/; // 「待確認：場地租金」→ 確認場地租金
const GOALS = /^(?:(?:今|明)[天日]|[本这下](?:周|个?星期|个?礼拜|个?月)|周末|今晚)?的?(?:目标|计划|三件事|要事|工作|(?:要|该)做(?:的事)?|任务|进度)\s*[:：]\s*(?=\S)/; // 「今日三件事：繳費、洗車」
const LEAD = /^(?:(?:欸|诶|喂|嗯+|喔|哦|噢|唉|哎呀?|嗨|hey|oh|还有|然后|对了|另外|此外|最后|接着|首先|其次|再来|顺便|顺带|顺手|所以|因此|而且|并且|不过|但是|但|并|以及|也|还(?!没)|再|ps|p\.s\.|btw|by the way|also|and|then|plus|so|finally)[，,：:\s]*)+/;
const ME = /^(?:我们|我|咱们|本人|自己|大家|各位|同学们?|we|i)\s*/;
const REMIND = /^(?:(?:一定)?(?:要|得)?(?:先)?(?:记得|别忘(?:了|记)?|不要忘(?:了|记)|不能忘(?:了|记)?|勿忘|千万别忘了?|提醒我|提醒自己)(?:要|得|提醒我)?|remember to|don'?t forget(?: to)?|remind me to|make sure (?:to|you|that you|we)|忘れずに)\s*/;
const MUST = /^(?:(?:还|也|就|都)?(?:需要|务必(?:要)?|必须(?:要)?|必需|一定要|应该要|得|要|该|需)|gotta|(?:need|have|has|must|should|ought|got)(?: to)?)\s*/;
const ASK = /^(?:(?:再|也|还)?(?:请|麻烦|拜托|劳烦|敬请|烦请|有劳|可以请|能不能请|可不可以请)(?:你们?|您|各位|大家|同学们?)?(?:帮忙|帮我|协助)?|please|pls|kindly|(?:could|can|would|will) you(?: please)?)\s*/;
// 「請」「please」開頭但不是交辦
const POLITE = /^请(?:假|问|教|客|款|益|安|示|帖|进|坐|愿|慢用|多|见|参考|参阅|参见|参照|注意|放心|勿|不要|不必|不用|别|稍|查收|知悉|笑纳|继续|随时|随意|自便|放|让|相信|看|听|想)|^please (?:let (?:me|us) know|find|note|see|feel|be |do not|don'?t|contact|reach|ignore|accept|disregard|enjoy|refer|remember that)/;
const NOT_ACTION = /^(?:是|不|说(?![服明])|知道|命|紧|求(?![证职救])|素|点(?![餐菜名外])|好|小心|注意|有|能|让|等到|当|成为|变(?!更)|看你|看情况|看是|多久|多少|怎|什么|去哪|花(?!盆)|被|怪|死|算(?![帐账一钱好清])|归功|感谢|谢谢|的|了|很|更(?![新改换正])|比(?![价较对])|没)/;
const CONDITION = /^(?:如果|要是|假如|假使|若|万一|只要|除非|每当|当|一旦|倘若|即使|就算|虽然|因为|由于|既然|if|when|unless|whenever|because|since|once|although)|(?:的话|时|的时候|之后|以后)$/;
const OTHERS = /^(?:他|她|它|牠|他们|她们|它们|对方|人家|别人|有人|专家|学者|医生|老师|房东|老板|主管|业者|政府|市府|公司|客户|厂商|he|she|they|it|this|that|there)/;
const ORDERED = /^(?:客户|老师|老板|主管|教授|房东|公司|他们?|她们?)(?:要|给|交代|交办|指定|需要|想要|说)的/; // 「客戶要的報價單…寄出」是我要寄
const SAY_TO = /^(?:要|得|再|先|去|记得|别忘了?)*(?:跟|和|向|对)[^，,]{1,6}?(?:说|讲)/; // 「記得跟媽說…」是我要去說，不是轉述
const REPORT = /(?:建议|表示|指出|认为|呼吁|宣布|强调|提到|主张|承诺|同意|希望|规定|说|觉得|said|says|suggested|recommended|announced)[，,：:]?/;
const PAST = /已经|已(?:完成|交|缴|寄|付|订|买|做)|刚刚|刚才|(?:昨天|昨晚|前天|上周|上个?星期|上个月|去年)(?!的)|小时候|^以前(?!要)|[我他她]们?以前|以前(?:[我他她]|的|总|常|每)|当时|后来|曾经|did|already|yesterday|last (?:week|month|year|night)/;
const UNDONE = '转帐|报名|缴费|付款|报帐|报账|处理|确认|准备|申请|报名|预约|联络|联系|打扫|整理|打包|收拾|完成|续约|校对|回复|归还|存档|备份|更新|检查|安装|设定|通知|登记|[缴交买订寄写回付还拿领洗修办填读看做改换签贴剪装收关丢倒晒烫充印存传查问约补退投送擦拖扫喂浇汇]';
const NOT_YET = new RegExp(`^(.{1,12}?)(?:还没有?|尚未|仍未|都还没)(?:去|来得及)?(${UNDONE})(?:完|好|掉|出去|过去)?[。.!！]*$`), YET_TO = new RegExp(`^(?:还没有?|尚未|都还没)(${UNDONE})([^了]{1,12})$`);
const DUE_ONLY = /^(?:(?:最晚|最迟|最慢|截止日?期?(?:是|为|在|到)?|期限(?:是|为|在|到)?|死线(?:是)?|在|于|到|by|due|before|until|deadline(?: is)?)[:：]?\s*)*§\s*(?:到期|截止|以前|之前|前|为止|要?交|要?用|要|due|まで|までに)*[。.!！\s]*$/;
const DONE_TAIL = /(?:[（(]\s*(?:已?完成|done|ok|已?处理|搞定)\s*[)）]|\s(?:done|ok)|已完成|完成了|搞定了?)\s*[。.]?$/;
const STATUS_DONE = /^(?:已?完成|done|ok|✓|✔|✅|x|v|已交|已处理|结案|closed)$/;
const EN_VERB = /^(?:ping|text|grab|tidy|vacuum|mow|iron|charge|upgrade|unsubscribe|donate|sell|compare|summari[sz]e|rewrite|rehearse|apply|return|send|submit|review|update|call|email|e-mail|buy|pay|book|schedule|finish|complete|prepare|write|check|fix|clean|order|return|reply|renew|confirm|print|read|draft|create|set|make|get|pick|bring|follow|share|upload|download|register|sign|file|cancel|test|ask|talk|meet|invite|plan|arrange|organi[sz]e|wash|take|add|remove|move|change|reschedule|respond|deliver|ship|post|publish|collect|contact|research|learn|practice|study|finali[sz]e|approve|install|replace|refill|water|feed|cut|reduce|discuss|find|look|provide|include|remind|translate|merge|deploy|clear|pack|drop|verify|double-check)\b/;
const THING_DONE = /^(.{2,16}?)(交出|缴交|缴清|寄出|送出|上传|完成|做完|写完|改完|填完|填好|回复|付清|还清|归还|弄好|整理好|准备好|搞定|处理好|处理完|定稿|送印)[。.]?$/;
const VERB2 = new Set('设定 设置 安装 取消 保养 催促 采买 采购 送修 送洗 自备 携带 清点 备份 测试 归档 上传 下载 预约 报名 整理 处理 确认 准备 安排 完成 检查 更新 提供 提出 继续 开始 建立 改善 解决 联络 联系 通知 改成 换成 取得 补上 比较 决定 讨论 研究 学 学习 使用'.split(' '));
// 心態和狀態：「我們必須承認自己會犯錯」是道理，不是待辦
const MENTAL = /^(?:承认|面对|接受|学会|懂得|相信|珍惜|保持|努力|加油|忍|等待|了解|理解|明白|记住|适应|勇敢|尊重|体谅|感谢|感恩|享受|陪伴|成长|改变自己|think|understand|know|believe|accept|realize|wait)/;
// 有時段的活動歸日程，不是待辦：「下週要開三個會」「明天要上班」
const EVENTISH = /^(?:先|早点|早一点|赶快|赶紧)?(?:去|跟.{1,8}?|和.{1,8}?)?(?:开.{0,4}会|考(?!虑)|上课|上班|上学|出差|吃饭|吃火锅|聚餐|聚会|约会|面试|旅行|放假|出国|看诊|回诊|开学|结婚|下雨|睡|起床|回家|休息|加班|出门|出发|搬家$|住院|开刀|看(?:电影|展|戏|表演|演唱会|球赛|医生|牙)|逛街|唱歌|打球|健身|跑步|游泳|爬山)/;
const isEvent = (f) => EVENTISH.test(f) && !/(?:诊|院|店|局|所|公司|学校).{0,3}[拿领取买交寄缴还送]/.test(f); // 「去回診拿藥」是待辦
// 「有空再…」「等一下…」說的是還沒做的事；「回家路上」「下班後」也可能是在講已經做過的事，後面要有「順便、記得、要」才算
const SOON = /^(?:等一?下(?!子)|等等(?!.{0,2}级)|待会儿?|等会儿?|晚点|晚一点|稍后|有空(?:的时候|时|的话)?|有时间(?:的话)?|抽空|找(?:个|一?天)?时间|找个?机会|改[天日]|过[几两]天)\s*(?:再|就|来|可以)*\s*/;
const ON_THE_WAY = /^(?:(?:回家|上班|下班|放学|上学|出门|回程)(?:的)?(?:路上|途中|时|的时候|后|之后|以后|前)?|路过.{1,6}?时?)\s*(?=顺便|顺手|顺路|记得|要|得)/;
// 「老師要我們帶美工刀」「媽叫我買吐司」：別人交代給我的
const TOLD = /^(?:我?(?:爸爸?|妈妈?|哥哥?|姐姐?|弟弟?|妹妹?)|老师|老板|主管|客户|教授|助教|店长|组长|经理|班导|导师|房东|医生|医师|护理师|人资|同事|学长|学姐|老爸|老妈|老婆|老公|太太|先生|奶奶|阿嬷|爷爷|阿公|室友|hr)(?:又|刚刚?|还|有|今天)?(?:(?:要|叫|请|拜托|麻烦|提醒|通知|希望)我们?|(?:交代|吩咐|叮咛|提醒)(?:我们?)?)(?:要|得|去|帮忙|记得|先|(?:下班|回家|放学|出门|明天)(?!前|之前|以前))*(?!的|了)/;
// 隨手記裡「護照影本寄給旅行社」「家裡鑰匙多打一副」「筆電送修」：東西在前、動作在後
const THING_ACT = /^([^，,]{2,10}?)(?:先|再|全部|直接|一起|重新)?(?:寄[给到出去回]|交给|送[修洗去到给回]|拿[去给回]|还给|多?[打印买拿备订带]一?[份副张把本个盒包条]|影印|打印|列印|清洗|清理|整理|打扫|预约|报名|转帐|续约|续费|取消|更新|备份|归还|回收|确认|检查|安装|加油|充电|缴费|付款|报帐|申请|登记|补件|重[做印写寄拍排谈谱录]|换[新成]|改成|借[给去回]|贴[上一]|挂[上起]|装[上回]|收[起好进]|搬[到去回走]|移[到走]|(?<twice>[\u4e00-\u9fff])一\k<twice>|请款|退货|换货|退款|下单|刷卡)/;
const DEBT = /^(?:还)?欠(?!缺|佳|债)(.{1,8}?)((?:\d[\d,]*|[一二两三四五六七八九十百千万]+)\s*(?:块|元)钱?)/; // 「還欠小林三百塊」
const A_BIT = /^(?:去)?(?:[\u4e00-\u9fff]{1,2}一下|(?:问问|查查|找找|试试)看?|[问查找试]看看|看看(?=.*(?:有没有|能不能|是不是|怎么|哪|多少|内容|资料|合约|报价|价格)))/; // 「看一下…」「問問看…」是在交代自己
// 「燈泡要換了」「冷氣該洗了」「學費要記得繳」：東西在前、要做的事在後
const NEEDS = /^(.{1,10}?)(?:也|真的|差不多)?(?:(?:该|要|得|需要|必须)(?:记得|再)?|(?:记得|别忘了?|不要忘了?)(?:要|去)?)((?:再)?(?:换|洗|修|保养|缴|付|汇|寄|交|还|买|补|剪|倒|丢|整理|清|清洗|清理|打扫|更新|续约|处理|检查|充电|加油|浇水|喂|晒|收|订|领|退|打蜡|送修|送洗|送去?(?:保养|修|洗|检查)|[喝吃用丢扔处理清]{1,2}[掉完]|重[做写印拍寄排谈录]|签名|签字|盖章|[看改问确]一次|再?确认)(?:一下|一次|一遍)?)()(?:了|啦)?[。.!！]*$/;
const ROLE_NOUN = /(?:老师|导师|教授|主管|老板|客户|助教|柜台|房东|班长|总务|会计|警卫|管理员|店员|店家|厂商|对方|单位|我们?|您|你)$/; // 「回條交給導師」的導師是收件的人

// 有明確終點的「過年前」「回家前」才像待辦；「運動前要暖身」是常識
const BY_THEN = /^(?:过年|出国|搬家|开学|考试|面试|出发|出门|回家|下班|上班|睡觉?|开会|放假|连假|旅行|结婚|婚礼|毕业|退房|退租|周末|生日|圣诞节?|跨年|登机|上线|交件)(?:之|以)?前\s*(?:一定|务必)?(?=[^，,的]{2,})/;
const LATELY = /^(?:(?:这几天|这阵子|这两天|最近|到时候?|下次|下回|当天|平日|早上|上午|中午|下午|傍晚|晚上|今晚|半夜|睡前|年前|年后|午休|(?:下班|上班|放学|下课|回家|出门|开会|饭|会|课)(?:的?时候|时|前|后|之前|之后)?)\s*)+(?=记得|别忘|要|得|千万|一定|必须|请|先?把)/;
const WISH = /^(?:还|也|就)?(?:想|打算|计划|预计|准备|预定)(?:要)?\s*/;
const HOPE = /^\s*(?:(?:我们?|最近|这阵子|接下来|之后|今年|明年)\s*)*(?:还|也|就)?(?:想|打算|计划|预计|准备)(?:要|去|来)?\s*(?=\S{2})/;
const BILL = /([\u4e00-\u9fff]{0,4}(?:费|帐单|账单|税|房租|罚单|贷款))单?/;
const REASON = /快.{0,6}了|过期|到期|坏|用完|没了|不够|生日|没电|满了|脏|掉了|忘了|周年|纪念日|截止/;
const VERB1 = new Set('点比算汇挂列抄画刷铺摆挪搜译编删加调缴交买订寄写回付还拿领洗修办填读看做改印传打约找带送取换装拆清扫拖晒煮切补签退借搬接催追查问谈讲练背算排发贴报存提转关开去到跟向给帮约借请丢倒收拔卖投选挑试测量录拍剪织缝种浇喂遛载申穿戴抢');
// 開頭的字像動詞，其實是東西
const NOUNISH = /^(?:[\u4e00-\u9fff]{1,3}[人者员]|停车场|加油站|洗衣[机店]|印表机|收音机|打火机|填充题|提款[机卡]|约定|约会|收据|收入|收获|剪刀|印章|装潢|装备|讲义|讲座|存折|存款|发票|发现|发生|发烧|选择|测验|问卷|问题|贴图|贴文|提案|报纸|领带|领导|领袖|转角|转眼|写真|开销|开关|列车|调味料|画册|画面|画家|加班|加油|编号|编辑|抄本|跑车|做法|作法|看板|看法|想法|办法|读者|作者|拍子|找零|点心|点子|点数|比赛|比例|比分|比数|算术|算式|算法)$/;
const AHEAD = new Set('把将先去到来跟和向给帮帮忙再重新尽快赶快赶紧一起多早点早提早顺便记得主动自己亲自全部都另外'.match(/帮忙|重新|尽快|赶快|赶紧|一起|早点|提早|顺便|记得|主动|自己|亲自|全部|另外|./g));

// 原文的一小段：可以一塊一塊挖掉（日期、人名、「記得」），剩下的就是待辦名稱，位置還對得回去。
class Piece {
  constructor(src, from, to) { this.src = src; this.at = Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i); }
  get text() { return this.at.map((i) => this.src[i]).join(''); }
  get folded() { return fold(this.text); }
  cut(from, to) { this.at.splice(from, to - from); return this; }
  drop(re) { const m = re.exec(this.folded); if (m && m[0]) this.cut(m.index, m.index + m[0].length); return m && m[0] ? m : null; }
}

// ---------- 期限 ----------
// 「週末」的期限是週日、「週末前」是週五；其他說法直接用找到的日期。
function deadline(hit, before) {
  if (hit.unit === 'weekend') return addDays(hit.date, before ? -1 : 1);
  if (before && hit.unit === 'week') return addDays(hit.date, -7);
  if (before && hit.unit === 'month') { const [y, m] = addMonths(hit.date.slice(0, 8) + '01', -1).split('-').map(Number); return endOfMonth(y, m); }
  return hit.date;
}
const BEFORE = /^\s*[）)]?\s*(?:(?:之|以)?前|以内|之内|内|截止|到期|为止|までに|まで|中)(?!面|往|去|进|端|台|几|天|后|心|午|国|文|间|学)/;
const INTO = /(?:最晚|最迟|最慢|赶在|请于|于|在|到|by|before|on|until|due|at|截止日?[:：]?|期限[:：]?|deadline[:：]?)\s*[（(]?$/;

// 挖掉期限，連同「在…之前」這些字。→ { due, dueTime, dueText, before, at }
function takeDue(p, now) {
  const f = p.folded, hit = findDates(f, now).find((h) => !/^\s*的/.test(f.slice(h.to))); // 「這個月的報帳」是在形容報帳
  if (!hit) return takeWithin(p, f, now);
  const head = INTO.exec(f.slice(0, hit.from)), tail = BEFORE.exec(f.slice(hit.to)), before = !!tail && /前/.test(tail[0]);
  let from = hit.from - (head ? head[0].length : 0), to = hit.to + (tail ? tail[0].length : 0), time = hit.time;
  if (!time) { const c = readClock(f.slice(to)); if (c) { time = c.time; to += c.length; const t = BEFORE.exec(f.slice(to)); if (t) to += t[0].length; } }
  if (/[（(]\s*$/.test(f.slice(0, from)) && /^\s*[）)]/.test(f.slice(to))) { from -= /[（(]\s*$/.exec(f.slice(0, from))[0].length; to += /^\s*[）)]/.exec(f.slice(to))[0].length; }
  const part = /^\s*(?:早上|上午|中午|下午|傍晚|晚上|(?:上课|下课|放学|下班|上班|开会|午休|睡觉|出门|关门)(?:时|的时候|前))(?:之|以)?/.exec(f.slice(to));
  if (part) to += part[0].length;
  const out = { due: deadline(hit, before), dueText: p.text.slice(hit.from, to).trim(), before: before || !!(head && /晚|迟|慢|by|before|截止|期限|deadline|due/.test(head[0])) || !!tail || /前/.test(part?.[0] || '') || /内$/.test(f.slice(hit.from, hit.to)), at: from };
  if (time) out.dueTime = time;
  p.cut(from, to);
  return out;
}
// 「三天內」前面沒有「後」字也算；只有時刻的「五點前」是今天。
function takeWithin(p, f, now) {
  const part = /(?:最晚|最迟|在|于|今天)?\s*(?:中午|下午|傍晚|晚上|今晚|下班|放学|午休|打烊|关门|睡觉?|天黑)(?:之|以)?前(?!面|台|阵)\s*/.exec(f);
  if (part) { const text = p.text.slice(part.index, part.index + part[0].length).trim(); p.cut(part.index, part.index + part[0].length); return { due: localDate(now), dueText: text, before: true, at: part.index }; } // 「下班前」沒說哪一天，就是今天
  const m = /(?:最晚|在|于)?\s*(?:下午|晚上|早上|上午|中午)?\s*(?:\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?:点半?|:\d{2})\s*(?:之|以)?前/.exec(f);
  if (!m) return null;
  const clock = readClock(f.slice(m.index).replace(/^(?:最晚|在|于)\s*/, ''));
  if (!clock) return null;
  const text = p.text.slice(m.index, m.index + m[0].length);
  p.cut(m.index, m.index + m[0].length);
  return { due: localDate(now), dueTime: clock.time, dueText: text.trim(), before: true, at: m.index };
}

// ---------- 是不是動作 ----------
const isVerb = (t) => t.type === 'word' && (t.cls === 'v' || VERB1.has(t.text) || VERB2.has(t.text) || (VERB1.has(t.text[0]) && t.text.length <= 3 && t.cls !== 'person' && !NOUNISH.test(t.text))); // 最後一種是詞庫沒有的「交件」「訂位」「洗車」
function isAction(folded) {
  const f = folded.trim();
  if (!f || NOT_ACTION.test(f) || MENTAL.test(f)) return false;
  if (/^[a-z]/.test(f)) return EN_VERB.test(f);
  if (/^(?:先|再|去)?(?:跟|和|向|对|找)[^，,]{1,8}?(?:要(?!好|求)|借|拿|说|讲|谈|聊|问|讨|请假|道歉|道谢|确认|约)/.test(f)) return true; // 「先跟設計師要原始檔」
  if (/^回(?:一下|(?:.{1,6}?的?)?(?:信|电话|讯息|消息|邮件|留言|简讯))/.test(f)) return true;
  if (/^给(?!我|人)[^的]{2,}$/.test(f)) return true; // 「給老闆企劃書」；「給自己的一封信」是標題
  const list = tokens(f).filter((t) => t.type !== 'punct');
  for (let i = 0; i < list.length; i++) {
    const w = list[i].text;
    if (list[i].type !== 'word') return false;
    if (/^[跟和向给与替对去到回]$/.test(w)) return list.slice(i + 1, i + 5).some(isVerb); // 「跟客戶確認尺寸」「去樓下拿包裹」：動作在後面
    if (AHEAD.has(w)) { if (/^[把将帮]/.test(w)) return true; continue; }
    return isVerb(list[i]);
  }
  return false;
}

// ---------- 交給誰 ----------
const EVERYONE = /^(?:所有人|大家|全体|各位|全员|全班|[各每](?:组|班|人|位|部门|小组|单位)|everyone|all|channel|here|team)$/, NOT_ASSIGNED = /(?:寄给|传给|交给|拿给|还给|发给|跟|和|问|找|通知|告诉|请教|约|陪|with|to|ask|tell)\s*$/; // 「寄給 @小安 看一下」的小安是對象，不是負責的人
const SELF = /^(?:我|自己|本人|me|i|myself)$/i;
const NOT_EN_NAME = /^(?:remember|need|want|have|try|plan|how|what|when|where|who|time|ready|going|able|used|due|back|next|up|it|we|you|they|this|that|everyone|someone|please|also|nothing|something)$/;
// 文字裡明說「某某負責」「@某某」時 sure＝true，不必再看有沒有「要」「記得」
function takeAssignee(p, people, how) {
  const f = p.folded, sure = /@[\p{L}\p{N}_]/u.test(f) || /负责|交给|^\s*由/.test(f), before = p.at.length, name = findAssignee(p, people, how);
  return { name, sure: sure && p.at.length < before };
}
function findAssignee(p, people, { listed = false, asked = false, dated = false } = {}) {
  let m = /@[\p{L}\p{N}_]{1,20}/u.exec(p.folded), name = null;
  if (m && NOT_ASSIGNED.test(p.folded.slice(0, m.index))) { p.cut(m.index, m.index + 1); m = null; }
  if (m) {
    // 「@阿哲把圖壓縮完」：只拿走名字，黏在後面的是要做的事
    const tag = p.text.slice(m.index + 1, m.index + m[0].length), raw = [...people.keys()].filter((n) => fold(tag).startsWith(fold(n))).sort((a, b) => b.length - a.length)[0] || tag;
    p.cut(m.index, m.index + 1 + raw.length);
    return EVERYONE.test(fold(raw)) ? null : raw;
  }
  const f = p.folded, orig = p.text;
  if ((m = /^\s*([^\s：:，,、]{1,12}|[a-z]+ [a-z]+)\s*[：:]\s*(?=\S)/.exec(f)) && (listed || dated) && !REMIND.test(m[1])) {
    const who = orig.slice(m[0].indexOf(m[1]), m[0].indexOf(m[1]) + m[1].length);
    if (SELF.test(fold(who)) || people.has(who) || looksLikeName(who) || /(?:部|组|处|室|科|team)$/.test(m[1])) { p.cut(0, m[0].length); return SELF.test(fold(who)) ? null : who; }
  }
  if ((m = /(?:由|交给|派)\s*(\S{1,4}?)\s*(?:来|去)?(?:负责|处理|跟进|追踪)?[。.]?$/.exec(f)) && !(/^交给/.test(m[0]) && ROLE_NOUN.test(m[1])) && known(orig.slice(m.index + m[0].indexOf(m[1]), m.index + m[0].indexOf(m[1]) + m[1].length), people)) {
    name = orig.slice(m.index + m[0].indexOf(m[1]), m.index + m[0].indexOf(m[1]) + m[1].length); p.cut(m.index, f.length); return name;
  }
  if ((m = /^\s*(\S{1,4}?)\s*(?:会|要|来)?负责\s*/.exec(f)) && known(orig.slice(m[0].indexOf(m[1]), m[0].indexOf(m[1]) + m[1].length), people, true)) { name = orig.slice(m[0].indexOf(m[1]), m[0].indexOf(m[1]) + m[1].length); p.cut(0, m[0].length); return SELF.test(fold(name)) ? null : name; }
  if ((m = /^\s*([a-z]+)\s+(?:to|will|should|needs to|has to|must)\s+(?=[a-z])/.exec(f)) && /^[A-Z]/.test(orig.trim()) && (listed || dated) && !NOT_EN_NAME.test(m[1]) && !EN_VERB.test(m[1])) { name = orig.trim().slice(0, m[1].length); if (looksLikeName(name)) { p.cut(0, m[0].length); return name; } }
  // 「佩君 12/30 前交線稿」「請小美訂餐廳」：名字在最前面，後面接著動作
  for (const n of [...people.keys()].sort((a, b) => b.length - a.length)) {
    if (!f.trimStart().startsWith(fold(n))) continue;
    const lead = f.length - f.trimStart().length, rest = f.slice(lead + n.length).replace(/^\s*(?:记得|要|会|来|去|帮忙|负责|先)*\s*/, '');
    if (isAction(rest)) { p.cut(0, lead + n.length); p.drop(/^\s*(?:记得|要|会|来|帮忙|负责)+\s*/); return SELF.test(fold(n)) ? null : orig.slice(lead, lead + n.length); }
  }
  if (asked) {
    m = /^\s*(\p{Script=Han}{2,5}?(?:部门?|组|处|室|科|中心))(?=\S)/u.exec(f);
    if (m && isAction(f.slice(m[0].length))) { name = orig.slice(m[0].length - m[1].length, m[0].length); p.cut(0, m[0].length); return EVERYONE.test(m[1]) ? null : name; }
  }
  if (asked || (listed && dated)) {
    const list = tokens(orig.trimStart()).filter((t) => t.type !== 'punct'), t = list[0], lead = orig.length - orig.trimStart().length;
    if (t && t.type !== 'num' && t.cls !== 'v' && !VERB1.has(fold(t.text)) && !AHEAD.has(fold(t.text)) && t.text.length > 1 && (looksLikeName(t.text) || /[部组处室科]$/.test(fold(t.text))) && isAction(f.slice(lead + t.to))) { p.cut(0, lead + t.to); return EVERYONE.test(fold(t.text)) ? null : t.text; }
  }
  return null;
}
const known = (who, people, short) => people.has(who) || SELF.test(fold(who)) || (looksLikeName(who) && (short ? who.length <= 3 : true));

// ---------- 名稱 ----------
function nameOf(p) {
  let s = plain(p.text).replace(/^[\s，,。.；;：:、\-–—~!！]+/, '');
  s = s.replace(/^(?:[（(]\s*[)）])/, '').replace(/[（(]\s*[)）]/g, '').replace(/\s+(?=[，、。；])/g, '');
  s = s.replace(/^(?:要|得|去|[請请](?![假問问教客款])|麻煩|麻烦)(?=[\p{Script=Han}]{2,})/u, (m) => (/^[去]/.test(m) ? m : ''));
  return s.replace(/[\s，,。.；;：:、!！]+$/, '').replace(/\s{2,}/g, ' ').trim();
}
const firstSentence = (s) => { const m = /^[^。！!？?；;\n]{2,}[。！!？?；;]/.exec(s); return m && width(m[0]) >= 4 ? m[0].slice(0, -1) : s; };
const acceptable = (title) => width(title) >= 1.5 && width(title) <= 60 && /[\p{L}\p{N}]/u.test(title);

export function extractTasks(text, ctx = {}) {
  const src = String(text ?? ''), now = ctx.now, lines = parseLines(src), people = findPeople(src, lines), out = [];
  if (now) for (const w of ['我', '自己']) people.set(w, 'self');
  const add = (title, span, info = {}) => {
    const name = title.trim();
    if (!acceptable(name) || out.some((t) => fold(t.title) === fold(name) && (t.assignee || '') === (info.assignee || ''))) return null;
    const task = { title: name, span, confidence: info.confidence ?? 0.7 };
    for (const k of ['due', 'dueTime', 'dueText', 'assignee', 'priority']) if (info[k]) task[k] = info[k];
    out.push(task);
    return task;
  };
  // 作業公告、通知單：「1/11 上課時繳交紙本」沒有「請」「記得」也是要做的事
  const top = lines.findIndex((l) => l.kind !== 'blank' && l.kind !== 'meta'), titleLine = looksLikeTitle(lines[top], lines, top) ? top : -1;
  const env = { src, now, people, add, titleLine, sentences: sentenceSpans(src, lines), brief: isJotting(fold(src), lines), recipe: (fold(src).match(/[煮炒炸蒸煎烤腌燙焖]|切[片块丁丝]|大匙|小匙|[大小中]火|微波|\d\s*(?:g|克|杯|ml)\b/g) || []).length > 3, notice: /作业|公告|通知|须知|注意事项|行前/.test(fold(lines.find((l) => l.kind !== 'blank')?.content || '').slice(0, 24)) };
  const listedLines = readSections(lines, env);
  fromTables(lines, env);
  for (const s of env.sentences) {
    if (listedLines.has(s.line) || ['heading', 'table', 'code', 'meta', 'quote'].includes(s.kind) || needsCare(s.text)) continue;   // 「不想活了」不是要做的事
    fromSentence(s, lines[s.line], env, listedLines);
  }
  return out.sort((a, b) => a.span[0] - b.span[0]);
}

// ---------- 核取方塊、待辦小節 ----------
// 回傳已經處理過的行號，句子規則就不用再看一次。
function readSections(lines, env) {
  const seen = new Set(), closing = closingLines(lines, env, seen);
  let head = null; // { action, due, loose, label, listed }
  lines.forEach((l, i) => {
    if (closing.has(i)) { seen.add(i); if (!DONE_TAIL.test(fold(l.content)) && !l.checked) fromListed(l, env, closing.get(i), 0.85); return; }
    if (l.kind === 'blank') { if (head && head.loose) head = null; return; }
    const label = fold(plain(l.content)).replace(/[：:\s]+$/, ''), isHead = l.kind === 'heading' || (l.kind === 'text' && width(label) <= 14 && (/[：:]\s*$/.test(l.content) || (isActionHead(label) && looksLikeLabel(label, lines[i + 1])) || (OTHER_HEAD.test(label) && width(label) <= 6)));
    if (isHead) {
      const p = new Piece(env.src, l.start, l.to), due = env.now ? takeDue(p, env.now) : null, bare = fold(p.text);
      const action = isActionHead(label) || (!!due && due.before && !/笔记|会议|记录/.test(label));
      // 標題本身是「出發前要做的事」：不分大小標，直到下一個小標為止；文字小標遇到空行就結束
      head = { action, due: action && due && /前|以内|截止|完成|交|要/.test(bare + label) && !past(due, env.now) ? due : null, loose: l.kind === 'text' && !isListKind(lines[i + 1]?.kind), label: l.kind === 'text' };
      if (l.kind !== 'heading' && /[：:]\s*$/.test(l.content)) seen.add(i);
      return;
    }
    if (l.kind === 'todo') { seen.add(i); if (head) head.listed = true; if (!l.checked) fromListed(l, env, head, 1); return; }
    if (!head || !head.action) return;
    if (isListKind(l.kind)) head.listed = true;
    else if (head.listed) { if (head.label) head = null; return; } // 清單結束後的「Best, Rachel」不是待辦
    if (isListKind(l.kind) || (l.kind === 'text' && width(l.content) <= 40 && !/[。！？!?].+/.test(l.content))) { seen.add(i); fromListed(l, env, head, isListKind(l.kind) ? 0.9 : 0.75); }
  });
  return seen;
}
// 「1. 換機油 2. 檢查胎壓 以上週末前弄好」：交代寫在清單後面 → Map(行號 → { due })
function closingLines(lines, env, seen) {
  const out = new Map();
  lines.forEach((l, i) => {
    const f = l.kind === 'text' ? fold(l.content) : '';
    if (!/^(?:以上|上面|上述|这(?:几|些|[两三四五]))/.test(f) || !/完成|弄好|处理|做完|办好|办完|搞定|交$|缴|准备好/.test(f) || /已经|都?完成了|[？?]/.test(f)) return;
    const due = env.now ? takeDue(new Piece(env.src, l.start, l.to), env.now) : null;
    if (!due && !ASK.test(f.replace(/^\S{2,6}?(?=请|麻烦)/, ''))) return;
    let k = i - 1;
    while (k >= 0 && lines[k].kind === 'blank') k--;
    if (!isListKind(lines[k]?.kind)) return;
    seen.add(i);
    for (; k >= 0 && isListKind(lines[k].kind); k--) out.set(k, { action: true, due: due && !past(due, env.now) ? due : null });
  });
  return out;
}
// 「作業」單獨一行、下面接著清單才是小標；「作業好多」是敘述
const looksLikeLabel = (label, next) => !!next && next.kind !== 'blank' && !/[，,。！!？?]/.test(label) && width(label) <= 10 && (PLAN_HEAD.test(label) || !isAction(label.replace(ACTION_HEAD, '')));

function fromListed(l, env, head, confidence) {
  const f = fold(l.content);
  if (DONE_TAIL.test(f) || /先不做|暂不|不做了/.test(f) || (confidence < 1 && (/[？?]$/.test(f) || /^(?:无|没有|none|n\/a|暂无)[。.]?$/.test(f)))) return;
  const p = new Piece(env.src, l.start, l.start + firstSentence(l.content).length), info = { confidence };
  readOne(p, env, info, { listed: true });
  if (!info.due && head?.due) Object.assign(info, pickDue(head.due));
  let title = nameOf(p);
  if (!acceptable(title)) title = nameOf(new Piece(env.src, l.start, l.to));
  env.add(title, [l.start, l.to], info);
}
const pickDue = (d) => ({ due: d.due, dueText: d.dueText, ...(d.dueTime ? { dueTime: d.dueTime } : {}) });
const past = (due, now) => !!due && !!now && due.due < localDate(now);

// 一件事裡的期限、對象、急不急；順手把「記得」「請」拿掉
function readOne(p, env, info, { listed, asked } = {}) {
  p.drop(/^[\s]*(?:!{1,3}|‼️?|❗️?|【?(?:急件?|紧急|重要|优先|urgent|asap)】?[:：!！]?)\s*/) && (info.priority = 'high');
  const due = env.now ? takeDue(p, env.now) : null;
  if (due) Object.assign(info, pickDue(due));
  const who = takeAssignee(p, env.people, { listed, asked, dated: !!due }).name;
  if (who) info.assignee = who;
  p.drop(LEAD);
  p.drop(/^\s*(?:帮我|帮忙)/);
  if (p.drop(REMIND) || p.drop(MUST) || (!POLITE.test(p.folded.trim()) && p.drop(ASK))) { if (!who) { const again = takeAssignee(p, env.people, { listed: false, asked: true }).name; if (again) info.assignee = again; } }
  if (/^(?:to )/.test(p.folded)) p.cut(0, 3);
  return due;
}

// ---------- 工作分配表 ----------
const COLUMN = { task: /事项|任务|工作|项目|内容|待办|task|item|what|action|to-?do/, owner: /负责|谁|owner|assignee|who|担当/, due: /期限|截止|到期|日期|时间|完成日|due|deadline|when|date/, status: /状态|进度|完成|status|done/ };
function fromTables(lines, env) {
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].kind !== 'table') continue;
    let end = i;
    while (end < lines.length && ['table', 'tablerule'].includes(lines[end].kind)) end++;
    const rows = lines.slice(i, end).filter((l) => l.kind === 'table'), head = rows[0].cells.map(fold), col = {};
    for (const [k, re] of Object.entries(COLUMN)) { const at = head.findIndex((h, n) => re.test(h) && !Object.values(col).includes(n)); if (at >= 0) col[k] = at; }
    i = end - 1;
    if (col.task === undefined || (col.owner === undefined && col.status === undefined) || rows.length < 2) continue;
    for (const r of rows.slice(1)) {
      if (col.status !== undefined && STATUS_DONE.test(fold(r.cells[col.status] || '').trim())) continue;
      const info = { confidence: 0.9 }, who = plain(r.cells[col.owner] || '').replace(/^@/, ''), when = env.now && col.due !== undefined ? findDates(r.cells[col.due] || '', env.now)[0] : null;
      if (who && !SELF.test(fold(who))) info.assignee = who;
      if (when) Object.assign(info, { due: deadline(when), dueText: when.text, ...(when.time ? { dueTime: when.time } : {}) });
      env.add(plain(r.cells[col.task] || ''), [r.from, r.to], info);
    }
  }
}

// ---------- 句子 ----------
const URGENT = /^(?:【?(?:急件?|紧急|urgent|asap)】?\s*[:：!！]|【(?:急件?|紧急|重要)】)\s*/;
function fromSentence(s, line, env) {
  const f = fold(s.text), bare = f.replace(/^[#*_`\s]+/, ''), waiting = WAITING.exec(bare), goals = GOALS.exec(bare), label = URGENT.test(f) ? [''] : INLINE_LABEL.exec(bare) || waiting || goals;
  if (label) return fromLabel(s, f.indexOf(label[0]) + label[0].length, env, { verb: waiting ? s.text.slice(f.indexOf(label[0]) + 1, f.indexOf(label[0]) + 1 + waiting[1].length) : '', actions: !!goals });
  if (/^[「『“"]/.test(s.text) || PAST.test(f.slice(0, 4))) return;
  const asked = ASK.test(f.replace(LEAD, '').replace(ME, '')) && !POLITE.test(f.replace(LEAD, ''));
  if (/(?:[？?]|[吗呢])\s*[？?。.]?$/.test(f) && !asked) return;
  const state = { task: null, blocked: false, subject: '', title: s.line === env.titleLine };
  clausesOf(s).forEach((c, i) => readClause(c, i, state, env));
}

// 「待辦：買牛奶、繳電費、回信給老師」一次多件；中間有逗號的長句就當成一件。
function fromLabel(s, skip, env, { verb = '', actions = false } = {}) {
  const body = s.text.slice(skip), base = s.from + skip, seps = /[；;]/.test(body) ? /[；;]/ : /、/.test(body) ? /[、]/ : /[，,]/;
  const parts = body.split(seps), many = parts.length > 1 && parts.every((x) => width(x.trim()) <= 24);
  let at = 0;
  let last = null;
  for (const part of many ? parts : [body]) {
    if (last && env.now && isDueOnly(fold(part), env.now, last)) { at += part.length + 1; continue; }
    const from = base + at, p = new Piece(env.src, from, from + part.length), info = { confidence: 0.9 };
    at += part.length + 1;
    readOne(p, env, info, { listed: true });
    if (actions && !isAction(p.folded)) continue; // 「今日目標：保持微笑」
    last = env.add((verb && !isAction(p.folded) ? verb : '') + nameOf(p), trimSpan(env.src, from, from + part.length), info);
  }
}
const trimSpan = (src, from, to) => { while (from < to && /[\s，,。；;、]/.test(src[from])) from++; while (to > from && /[\s，,。；;、]/.test(src[to - 1])) to--; return [from, to]; };

function clausesOf(s) {
  const out = [];
  for (const m of s.text.matchAll(/[^，,；;]+/g)) out.push({ from: s.from + m.index, to: s.from + m.index + m[0].length, text: m[0] });
  return out;
}

// 一個分句：依序判斷「只是期限」「條件／轉述／過去」「有動作訊號」。state 記著同一句前面看過什麼。
function readClause(c, i, state, env) {
  const span = trimSpan(env.src, c.from, c.to), p = new Piece(env.src, span[0], span[1]), whole = p.folded, info = {};
  const first = p.drop(LEAD), soon = p.drop(SOON), way = p.drop(ON_THE_WAY), told = p.drop(TOLD), lead = p.drop(LEAD) || first;
  p.drop(LATELY);
  const f = p.folded;
  if (!f.trim()) return; // 「有空的話，…」：這一段只是客氣話
  if (told || /^(?:我们?|咱们)(?!国)/.test(f)) state.subject = '', state.blocked = false; // 換成自己當主詞，前面說的別人就不算數了
  const strong = REMIND.test(f.replace(ME, '').replace(/^(?:明天|今天|后天)/, ''));
  if (state.task && !state.task.due && env.now && isDueOnly(f, env.now, state.task)) return;
  if (!strong && (CONDITION.test(f) || /^(?:每|不要|不用|不必|不能|不可)/.test(f))) { state.blocked = true; return; }
  if ((OTHERS.test(f) && !ORDERED.test(f)) || (REPORT.test(f) && !SAY_TO.test(f.replace(ME, '')))) { state.subject = 'others'; if (!/^(?:老师|老板|主管|客户).{0,4}(?:要我|叫我|请我)/.test(f)) return; }
  if (!strong && PAST.test(f)) { state.task = null; state.subject = 'past'; return; }
  const due = env.now ? takeDue(p, env.now) : null;
  if (due && past(due, env.now)) return;
  // 「濾心還沒換，週末處理一下」：後半句是在補前一件事的時間
  if (due && state.task && !state.task.due && /^\s*(?:再|要|得|来|去)?(?:处理|弄|搞定|解决|完成|做|办)(?:一下|好|掉|完)?\s*$/.test(p.folded)) { Object.assign(state.task, pickDue(due)); return; }
  if (due && !(/^(?:这个?月|本月)$/.test(fold(due.dueText)) && /负责/.test(f))) Object.assign(info, pickDue(due)); // 「這個月負責陪診」是期間，不是期限
  p.drop(/^[\s，,]+/);
  const { name: who, sure } = takeAssignee(p, env.people, { dated: !!due });
  if (who) info.assignee = who;
  const got = strength(p, { due, who, sure, lead, soon, way, told, state, env, info });
  const bill = !got && !state.task && due && state.before && /^\s*(?:到期|截止|要交|要缴)?\s*$/.test(p.folded) && BILL.exec(fold(state.before)); // 「水費單在桌上，1/5 到期」
  if (bill) { state.task = env.add('繳' + state.before.slice(bill.index, bill.index + bill[1].length), span, { ...info, confidence: 0.65 }); return; }
  if (got && state.title && got.confidence <= 0.6) return; // 「週末採買」是清單的標題，不是其中一件事
  const hope = !got && !state.task && !state.blocked && state.subject !== 'others' && HOPE.exec(p.folded), rest = hope ? p.folded.slice(hope[0].length) : '';
  if (hope && isAction(rest) && !isEvent(rest) && !/[了过]/.test(rest)) { p.cut(0, hope[0].length); state.hope = { title: nameOf(p), span }; state.before = ''; return; }
  if (!got) { state.before = plain(p.text).trim(); state.subject ||= subjectOf(f); state.reason ||= REASON.test(f) || !!due; return; }
  if (!info.due && state.task && got.follow) Object.assign(info, state.task.due && state.dueFirst ? { due: state.task.due, dueText: state.task.dueText, dueTime: state.task.dueTime } : {});
  let title = got.title || nameOf(p);
  if (width(title) <= 3 && !/[a-z]/i.test(title) && state.before && width(state.before) <= 16) title = `${state.before}，${title}`; // 只剩「填好」就看不懂，補上前一個分句
  if (/[吗呢]$/.test(fold(title)) || /的(?:地方|事|事情|是|点|东西|人|问题|部分|时候)[：:]?$/.test(fold(whole).split(/[：:]/)[0])) return;
  if (state.hope && lead && /还|另外|也|此外/.test(lead[0])) for (const h of severalOf(state.hope.title)) env.add(h, state.hope.span, { confidence: 0.6 }); // 「最近想學畫畫，還要整理房間」：接著說「還要」，前面那件就不只是想想
  state.hope = null;
  const tasks = severalOf(title).map((t) => env.add(t, span, { ...info, confidence: got.confidence })).filter(Boolean), task = tasks.at(-1);
  if (task) Object.assign(state, { task, dueFirst: !!info.due, before: '' });
}

// 「整理角色資料、設計新介面」：每一段自己就是一件事才拆；「帶健保卡、雨傘」「檢查、更新文件」是一件
function severalOf(title) {
  const parts = title.split('、').map((s) => s.trim());
  return parts.length > 1 && parts.length <= 8 && !/[（(「『【]/.test(title) && parts.every((s) => width(s) >= 2 && !VERB2.has(fold(s)) && isAction(fold(s))) ? parts : [title];
}
// 只有日期和「到期、截止、要交」的分句，是前一件事的期限。
function isDueOnly(f, now, task) {
  const p = { hit: findDates(f, now)[0] };
  if (!p.hit) return false;
  const tail = BEFORE.exec(f.slice(p.hit.to)), rest = f.slice(0, p.hit.from) + '§' + f.slice(p.hit.to);
  if (!DUE_ONLY.test(rest)) return false;
  Object.assign(task, { due: deadline(p.hit, !!tail && /前/.test(tail[0])), dueText: p.hit.text, ...(p.hit.time ? { dueTime: p.hit.time } : {}) });
  return true;
}
// 「記得健保卡」只說了東西也算；「不要忘記自己是誰」不算
const isThing = (f) => width(f.trim()) <= 10 && !/[是有谁怎吗呢]|为什么|什么|自己|时候/.test(f);
const subjectOf = (f) => { const t = tokens(f).find((x) => x.type !== 'punct'); return t && !/^(?:s|t|w|v)$/.test(t.cls || '') && !ME.test(f) ? 'thing' : ''; };

// 動作訊號有多明確 → { confidence, title?, follow? } | null。p 會順手去掉訊號字。
function strength(p, { due, who, sure, lead, soon, way, told, state, env, info }) {
  p.drop(/^\s+/);
  const mine = !!p.drop(ME), then = !due && p.drop(BY_THEN), first = p.folded.trim(), live = !/[了过]/.test(first); // live：沒有「了、過」，不是在講做過的事
  if (then) info.dueText = then[0].trim();
  const later = () => { const n = takeAssignee(p, env.people, { asked: true }).name; if (n) info.assignee = n; };
  if (p.drop(REMIND)) { if (/^(?:的|这|那|他|她|当时|小时候|是|有)/.test(p.folded)) return null; if (!info.due && env.now) Object.assign(info, pickDue(takeDue(p, env.now) || {})); later(); p.drop(MUST); return isAction(p.folded) || isThing(p.folded) ? { confidence: 0.9 } : null; }
  if (state.blocked || state.subject === 'others') return null;
  if (sure) { p.drop(/^\s*(?:(?:请|麻烦|再)?(?:你|您)?(?:帮我|帮忙)|请|麻烦|please|(?:can|could) you(?: please)?)\s*/); p.drop(REMIND); return /^\s*(?:千万)?(?:不要|别|不用|勿|谢谢|感谢)/.test(p.folded) ? null : { confidence: 0.85 }; }
  if (!POLITE.test(first) && ASK.test(first)) {
    p.drop(ASK); p.drop(SOON);
    if (!info.due && env.now) { const d = takeDue(p, env.now); if (d && !past(d, env.now)) Object.assign(info, pickDue(d)); }
    later();
    if (!isAction(p.folded) && !info.assignee) return null;
    state.asked = true;
    return { confidence: 0.8 };
  }
  if (/^(?:再|也)?(?:帮我|帮忙|替我)(?!们|[爸妈哥姐弟妹])/.test(first) && live) { p.drop(/^\s*(?:再|也)?(?:帮我|帮忙|替我)/); return isAction(p.folded) ? { confidence: 0.75 } : null; }
  if (told && live && !isEvent(first) && (isAction(first) || /^[多少][\u4e00-\u9fff]{1,4}$/.test(first))) return { confidence: 0.75 };
  const needs = NEEDS.exec(first);
  if (needs && !OTHERS.test(needs[1]) && !/[他她你我们人的]$/.test(needs[1]) && !MUST.test(first)) { const t = p.text.trim(), at = first.indexOf(needs[2], needs[1].length); const verb = t.slice(at, at + needs[2].length), noun = t.slice(0, needs[1].length); return { confidence: 0.7, title: /^(?:签名|签字|盖章|送|加油|充电|打蜡|浇水)/.test(needs[2]) ? noun + verb : verb + noun }; }
  const thing = env.brief && THING_ACT.exec(first);
  if (thing && !OTHERS.test(thing[1]) && !/^(?:想|打算|计划|把|将)/.test(thing[1]) && !/[他她你我们人]|[要得能会]$|^(?:线上|电话|网路|网络|现场|免费|团体|自动|手动|一键|如何|快速|定期|年度|两步骤|资料)$/.test(thing[1]) && !isAction(first)) return { confidence: 0.5 };
  const debt = DEBT.exec(first);
  if (debt) { const t = p.text.trim(), at = first.indexOf(debt[1], debt[0].indexOf('欠') + 1); return { confidence: 0.65, title: '還' + t.slice(at, debt[0].length) }; }
  if (A_BIT.test(first) && live && isAction(first) && !isEvent(first)) return { confidence: 0.6 };
  const undone = YET_TO.exec(first);
  if (undone) return { confidence: 0.7, title: p.text.trim().slice(first.length - undone[1].length - undone[2].length) };
  const notYet = NOT_YET.exec(first);
  if (notYet) { const f = p.text.trim(), at = first.lastIndexOf(notYet[2]), thing = f.slice(0, notYet[1].length).replace(/[都也]$/, ''); return /^(?:我|他|她|你|天|人|时间|雨|饭)$/.test(notYet[1]) ? null : { confidence: 0.75, title: f.slice(at, at + notYet[2].length).replace(/完$/, '') + thing }; }
  const must = MUST.exec(first), subject = state.subject === 'thing' && !mine && !due;
  if (must && !NOT_ACTION.test(first.slice(must[0].length)) && !/^(?:要不|要求|要素|要点|需求|得到|得知|该校|该公司|该国)/.test(first)) {
    if (subject && !lead && !state.reason) return null;
    if (/了$/.test(first) && !/^该/.test(first)) return null;
    p.drop(/^\s+/); p.drop(MUST);
    if (!isAction(p.folded) || isEvent(p.folded)) return null;
    if (/了$/.test(p.folded)) p.cut(p.at.length - 1, p.at.length);
    p.drop(/^(?:先|去(?=[^\s]{2,}))/);
    return { confidence: due || mine ? 0.8 : 0.65, follow: !!lead };
  }
  const polite = (due || state.task) && /^(.{2,14}?)[也都]?(请(?!假|问|教|客)|须|需(?!要|求))/.exec(first); // 「題目請在 12/28 前寄到老師信箱」「冰箱的食物也請帶走」
  if (polite && isAction(first.slice(polite[0].length))) { const t = p.text.trim(), verb = t.slice(polite[0].length), thing = t.slice(0, polite[1].length); return { confidence: 0.75, title: width(verb) <= 3 ? verb + thing : thing + verb }; }
  if (mine && due && /^(?:会|去|来|'ll|will)/.test(first)) { p.drop(/^(?:会|'ll|will)\s*/); return isAction(p.folded) ? { confidence: 0.65 } : null; }
  const wish = WISH.exec(first), after = wish ? first.slice(wish[0].length) : '';
  if (wish && live && (due ? !/^(?:再|多)?去/.test(after) : /^[把将]/.test(after)) && isAction(after) && !isEvent(after)) { p.drop(/^\s+/); p.cut(0, wish[0].length); return { confidence: 0.6 }; } // 「週末想把陽台整理一下」
  const take = due && live && /^(?:[\u4e00-\u9fff]{0,6}?先)?(?=[把将])/.exec(first);
  if (take) { p.drop(/^\s+/); p.cut(0, take[0].length); return { confidence: 0.65 }; } // 「明天上班先把紀錄寄出去」
  const later2 = due && (mine || due.due > localDate(env.now)) && !state.subject; // 說的是以後要做的事；「今天寫作業到很晚」是在記錄
  if ((later2 || soon || then) && live && !env.recipe && isAction(first) && !isEvent(first) && !/^[去到来回]/.test(first)) return { confidence: 0.6 };
  if (/^(?:'ll|will) /.test(first) && mine && due) { p.drop(/^(?:'ll|will)\s*/); return { confidence: 0.65 }; }
  if (who && (due || state.task)) return { confidence: 0.8 };
  const before = /^(?:前一天|当天|出发前|睡前|考试前|面试前|上课前|下班前|出门前)(?:晚上|早上|下午)?(?!的)/.exec(first);
  if (before && isAction(first.slice(before[0].length)) && !/了/.test(first)) { p.drop(/^\s+/); p.cut(0, before[0].length); info.dueText ||= before[0]; return { confidence: 0.6 }; }
  if (due && (due.before || (env.notice && !isEvent(first))) && isAction(first)) return { confidence: due.before ? 0.8 : 0.6 };
  if (due) { const n = /^(.{2,20}?)\s*(?:要)?(交|缴|截止|要交|要缴)[。.]?$/.exec(first); if (n && !OTHERS.test(n[1])) return { confidence: 0.7, title: (n[2] === '截止' ? '' : p.text.trim().slice(first.indexOf(n[2], n[1].length), first.indexOf(n[2], n[1].length) + n[2].length).replace(/^要/, '')) + p.text.trim().slice(0, n[1].length) }; }
  const done = due && due.before && THING_DONE.exec(first); // 「報價單下班前寄出」
  if (done && !OTHERS.test(done[1].replace(ORDERED, '')) && !/[了过]/.test(first)) { const t = p.text.trim(), v = t.slice(done[1].length, done[1].length + done[2].length); return { confidence: 0.7, title: v + t.slice(0, done[1].length).trim() }; }
  if (env.brief && !state.subject && width(first) >= 3 && !isEvent(first) && (isAction(first) || /を[^、。]{1,8}[うくぐすつぬぶむる]$/.test(first))) return { confidence: 0.5 };
  if (state.task && state.asked && live && isAction(first) && !isEvent(first)) return { confidence: 0.65, follow: true }; // 「請穿運動服，自備便當」
  if (state.task) {
    const n = /^(.{1,8}?)(?:也|还)?(?:要|得)(.{1,4})$/.exec(first); // 「蛋糕也要訂」
    if (n && isAction(n[2])) { const t = p.text.trim(), v = t.slice(first.length - n[2].length); return { confidence: 0.65, title: v + t.slice(0, n[1].length), follow: true }; }
    if (lead && /^(?:并|并且|然后|再|顺便|顺手|还有|另外|也)/.test(lead[0]) && isAction(first) && !/[了过]/.test(first)) return { confidence: 0.65, follow: true };
  }
  if (lead && /顺[便手]/.test(lead[0]) && isAction(first) && (due || soon || way) && !/[了过]/.test(first)) return { confidence: 0.65 };
  if (/^[a-z]/.test(first) && due && EN_VERB.test(first)) return { confidence: 0.75 };
  if (/(?:てください|て下さい|なければ|ないと|なきゃ|なくちゃ|必要がある|忘れない|忘れずに)/.test(p.text)) return { confidence: 0.7 };
  return null;
}
