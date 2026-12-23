// 寫心情、寫文章、貼會議紀錄的時候，不要硬拆成一堆行程：整段留成一件、信心很低，由上層決定放收件箱還是筆記。
import { R, fold } from './fold.mjs';
import { startsAction, EVENT_WORD } from './lexicon.mjs';

// 不管前後是什麼，出現就是在聊天或抒發
const FEELING = R`覺得|[很好超真]累|[很好超真]煩|開心|難過|傷心|想哭|人生|有時候|哈哈|呵呵|嗚嗚|直到有一天|不要這樣|怎麼(?:會|這麼|那麼)|(?:心情|天氣)(?:很|真|好|不|超|變|還)|^(?:真的|其實|雖然|因為|所以|但是|可是|不過|好像|聽說|原來|難怪|看到|看見|聽到|遇[到見]|想到|發現|下次)`;
// 有動作或活動的字時就算了（買很好吃的餅乾、研究為什麼會失眠）
const TALK = R`為什麼|很[好棒讚爽酷忙美香甜]|好[看吃玩聽笑](?:$|[!~])|不錯|^(?:謝謝|感謝(?![狀卡函祭])|你好|您好|哈囉|嗨|晚安|早安|午安|對不起|抱歉|加油|辛苦了)|主角|是什麼|希望|討厭|故事`;
export const isChatter = (key) => FEELING.test(key) || (TALK.test(key) && !startsAction(key) && !EVENT_WORD.test(key));

// 「讀書心得：…」「會議紀錄（換行）…」：開頭就說了這是一篇東西
const NOTE_HEAD = R`^\s*[^\s:,。]{0,8}(?:心得|紀錄|記錄|筆記|日記|食譜|點子|靈感|摘要|大綱|歌詞|名言|書摘|草稿|想法|隨筆|日誌|感想|語錄|劇情|進度)\s*(?::|\n)`, PAUSE = /[,。;、!?\n]\s*(?=\S)/g;
export const hasNoteHeader = (key) => { const m = NOTE_HEAD.exec(key); return !!m && [...key.slice(m[0].length).matchAll(PAUSE)].length >= 1; };
const LONG = 8, FEW = 0.3;
/** 貼進來的長文章：句子很多，卻幾乎沒有時間。 */
export const isArticle = (total, timed, listed) => !listed && total >= LONG && timed / total < FEW;

const THANKS = R`[\s,。!~]+(?:謝謝|感謝|感恩|拜託|麻煩了|thanks|thank you|thx)(?:你們?|大家|囉|喔|啦)?[\s,。!~]*$`;
/** 整段文字的第一句，當作暫時的標題。 */
export function firstClause(whole) {
  const src = whole.slice(0, whole.length - (THANKS.exec(fold(whole))?.[0].length ?? 0)) || whole, line = src.trim().split(/[\n。！？!?；;]/).find((x) => x.trim()) ?? src.trim(), text = line.length > 30 ? line.split(/[，,]/)[0] : line;
  return text.slice(0, 40).replace(/^[\s,，、：:]+|[\s,，、：:]+$/g, '');
}
