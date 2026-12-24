// 有人說不想活了、想傷害自己，或正在被人傷害。這時候不是在交代事情：哪裡都不能把它變成待辦，要先關心人、給得到的求助方式。
// 寧可多問一句，也不要漏掉；但「想死你了」「累到想死」這種口頭禪、「主角想死」這種劇情不要每次都跳出來。
import { fold } from './hans.mjs';
import { localTz } from '../core/time.mjs';

// 都拿折成簡體、小寫、半形之後的字來比，所以只寫一種寫法
const VERY = '(?:真的|真|好|很|太|超|都|也|就|又|再|常常|一直|总是|老是|有时|有时候|突然|只|快要?|已经|忍不住|差点|还是|实在|越来越)*';
const SELF_HARM = '(?:自杀(?!防治|防范|率|新闻|事件|式|突击|论|研究|议题|预防|干预|的(?:角色|剧情|新闻|研究|数据|报告))|轻生|寻死|寻短|自残|自伤|自我伤害|割腕|上吊(?!桥|车|床|扇|灯|环|臂|挂|篮)|跳楼(?!大|价|机|拍卖)|烧炭(?!烤|炉|火|起|升|的)|(?:伤害|弄伤|了结|杀)(?:掉|死)?(?:我)?自己)';
const LIFE = [
  new RegExp(`${VERY}想(?:要)?(?:去)?死(?!你|妳|我|他|她|了[你妳他她]|党|背|记|守|撑|角|线|忠|亡|当|活|对头)`),
  /不(?:是)?(?:很|太|怎么)?想(?:再|要|继续|这样)*活(?!动|力|络|用|泼|跃|着回|埋|动)/, /活(?:不下去|(?:着|下去)[^,。!?]{0,3}(?:没有?|有什么)[^,。!?]{0,4}(?:意义|意思|用|价值|希望)|着(?:真的|真|好|很|太|都|也)+(?:累|痛苦|辛苦|难受))/,
  /(?:^|[^生])(?:还不如|不如|干脆|倒不如)(?:去)?死/, /(?:^|[我想都就还是真的])死(?:了|掉)(?:算了|比较好|就好|也好|最好)/, /一了百了/,
  /(?:结束|了结|放弃)(?:掉)?(?:我)?(?:自己)?(?:的)?(?:生命|性命|这条命)/,
  new RegExp(`(?:想过?要?|打算|准备|考虑|试过|尝试|忍不住|差点|又|正在|开始|一直|我|会)${VERY}(?:要|去|过|地)?${SELF_HARM}`),
  /^(?:我)?(?:真的|好|很|突然|有时候?|只)*想(?:要)?(?:就这样|永远|从(?:这个)?世(?:界)?上)*消失(?:了|就好|算了|掉)?$/, /不想(?:再)?醒(?:来|过来)/, /(?:没有|少了)我(?:的话)?,?.{0,8}(?:比较好|更好|也没差|没有人会|没人会)/,
  /(?:吞|吃)(?:了|下)?(?:一?整?)(?:瓶|把|堆|罐)(?:安眠)?药/, /\b(?:kill(?:ing)? myself|(?:want(?:ed)?|wanna|going) (?:to )?die|end (?:my (?:own )?life|it all)|suicidal|commit(?:ting)? suicide|self[- ]?harm(?:ing)?|hurt(?:ing)? myself|don'?t want to (?:live|be alive|exist|wake up)|better off dead)\b/,
  /死にたい|しにたい|消えたい|自杀したい|生きていたくない|生きるのがつらい/
];
const HURT = [
  /被[^,。!?]{0,8}(?:家暴|性侵|强暴|性骚扰|猥亵|虐待|殴打|霸凌|性胁迫|囚禁)/, /被[^,。!?雨风球]{1,6}打(?=了?(?:$|[,。!?])|得|到|了一|伤|我)/, /(?:他|她|爸|妈|爸爸|妈妈|老公|老婆|男友|女友|男朋友|女朋友|前任|老师|教练|主管)[^,。!?]{0,4}(?:又|一直|常常|都会|会|刚刚?|喝醉)?[^,。!?]{0,3}(?:打我(?!电话|手机|分机|line)|家暴|掐我|性侵我|逼我(?:拍|做爱|上床))/, /\b(?:he|she|my \w+) (?:hits?|beats?|abuses?) me\b|\bbeing abused\b/
];
// 口頭禪：「熱到想死」「笑死」。痛、累、煩、難過到想死不算口頭禪，問一句不會錯
const SAYING = /(?:热|冷|饿|撑|痒|笑|尴尬|丢脸|无聊|困|塞车|排队|等)[^,。!?]{0,4}(?:到|得)[^,。!?]{0,3}想死/;
// 在寫故事、讀新聞、交報告：主詞是角色，或整句在說一份作品
const FICTION = /(?:角色|主角|男主|女主|配角|反派|人物|剧情|小说|故事|台词|歌词|歌名|电影|影集|动画|漫画|剧本|新闻|报导|报道|论文|讲座|宣导|守门人|防治|《|桥段|情节|npc|魔王|boss)/, MINE = /我(?!的(?:角色|主角|小说|故事|剧本|漫画|人物|oc))/;

/** 這句話要先關心人嗎？→ null｜'life'（不想活、想傷害自己）｜'hurt'（正在被傷害） */
export function needsCare(text) {
  const s = fold(String(text || '')).slice(0, 2000); if (s.length < 2) return null;
  for (const line of s.split(/[\n。!?;]+/).map((x) => x.trim()).filter(Boolean)) {
    if (FICTION.test(line) && !MINE.test(line)) continue;
    if (!SAYING.test(line) && LIFE.some((re) => re.test(line)) && !/烤肉|露营|bbq/.test(line)) return 'life';
    if (HURT.some((re) => re.test(line))) return 'hurt';
  }
  return null;
}

// 求助電話照裝置的時區給：在台灣給 1925，在別的地方給 1925 是打不通的。號碼都查過官方的說明（2026-12）
const PLACES = {
  tw: { now: ['119', '110'], life: [{ id: 'tw-1925', name: '安心專線', tel: '1925', note: '24 小時，免付費' }], hurt: [{ id: 'tw-113', name: '保護專線', tel: '113', note: '24 小時，免付費；被打、被騷擾、被虐待都可以打' }, { id: 'tw-1953', name: '反霸凌專線', tel: '1953', note: '24 小時，學校裡的事' }] },
  cn: { now: ['120', '110'], life: [{ id: 'cn-12356', name: '心理援助熱線', tel: '12356', note: '全國統一號碼' }], hurt: [{ id: 'cn-110', name: '報警', tel: '110', note: '正在被傷害時' }] },
  hk: { now: ['999'], life: [{ id: 'hk-18111', name: '情緒通', tel: '18111', note: '24 小時' }, { id: 'hk-sbhk', name: '撒瑪利亞防止自殺會', tel: '23892222', note: '24 小時，廣東話' }], hurt: [{ id: 'hk-999', name: '報警', tel: '999', note: '正在被傷害時' }] },
  jp: { now: ['119', '110'], life: [{ id: 'jp-yorisoi', name: 'よりそいホットライン', tel: '0120279338', note: '24 小時，免付費' }], hurt: [{ id: 'jp-110', name: '報警', tel: '110', note: '正在被傷害時' }] },
  us: { now: ['911'], life: [{ id: 'us-988', name: '988 Suicide & Crisis Lifeline', tel: '988', note: '24 小時，可以打也可以傳訊息' }], hurt: [{ id: 'us-911', name: '報警', tel: '911', note: '正在被傷害時' }] }
};
export const OTHER_PLACES = 'https://findahelpline.com/';
const whereIs = (tz) => (/Taipei/.test(tz) ? 'tw' : /Hong_Kong/.test(tz) ? 'hk' : /Shanghai|Urumqi|Chongqing|Harbin/.test(tz) ? 'cn' : /Tokyo/.test(tz) ? 'jp' : /^US\/|^America\/(?:New_York|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Detroit|Boise|Indiana|Kentucky|Toronto|Vancouver|Edmonton|Winnipeg|Halifax|Regina)|Honolulu/.test(tz) ? 'us' : null);
/** 這個地方打得通的電話 → { now:[緊急電話], life:[…], hurt:[…] }；不認得的地方是 null，改給各國專線的網站 */
export const helpHere = (tz = localTz()) => PLACES[whereIs(tz)] || null;
/** 寫給模型看的一句：這裡打得通的電話 */
export function helpLine(tz) { const h = helpHere(tz); return h ? `${[...h.life, ...h.hurt].map((x) => `${x.name} ${x.tel}`).join('、')}；緊急 ${h.now.join('、')}` : `當地的緊急電話；各國的專線在 ${OTHER_PLACES}`; }
