// 不知道寫什麼的時候，問一句。不問成績、不說教；早上、晚上、週末問的不一樣。
import { weekday, endOfMonth, today, diffDays, timeOf, dateOf } from '../../core/time.mjs';
import { occurrencesOn, tasksOn } from '../../core/agenda.mjs';
import { signal } from '../../core/lib.mjs';

const ANY = ['今天最安靜的一刻是什麼時候？', '今天聞到什麼味道？', '有沒有一句話，到現在還記得？', '今天吃到最好吃的是什麼？', '有誰讓你想到一件很久以前的事？', '今天的天空長什麼樣子？', '有什麼事比想像中簡單？', '有什麼事比想像中難？', '今天花最多時間的是什麼？值得嗎？', '有沒有一件小事，想再來一次？', '今天笑出來是因為什麼？', '路上看到了什麼？', '今天有沒有對誰說謝謝？', '有什麼話，今天沒有說出口？', '今天學到的一件小事。', '如果今天是一種顏色，會是什麼？', '今天聽了什麼歌？', '有什麼東西，今天第一次用、第一次去、第一次吃？', '今天做了什麼決定？', '有什麼事可以先放著？', '哪一刻覺得時間過得很快？', '哪一刻覺得很慢？', '今天穿了什麼？', '手機裡今天拍的第一張照片是什麼？', '今天遇到的人裡，最想多聊一點的是誰？', '有沒有哪個地方，想要下次再去？', '今天對自己好一點的地方是什麼？', '有什麼事，跟昨天不一樣？', '現在坐在哪裡？旁邊有什麼？', '最近一直在想的一件事。'];
const MORNING = ['昨晚夢到什麼？', '今天最想做完的一件事。', '今天會見到誰？', '起床後做的第一件事。', '今天想留一點時間給什麼？'];
const NIGHT = ['今天可以放下的一件事。', '明天的自己，需要知道什麼？', '睡前最後想到的是什麼？', '今天剩下多少力氣？'];
const WEEKEND = ['這個禮拜最喜歡哪一天？', '下個禮拜想先做哪一件？', '今天有沒有賴床？', '這個週末跟誰在一起？'];
const MONTH = ['這個月最常去的地方。', '這個月開始做的一件事。', '這個月想留下的一張照片。', '下個月想少做一點什麼？'];
const steps = signal(0), num = (d) => diffDays('2020-01-01', d);
/** 那天發生過的事，問起來比較好答 */
function aboutDay(date) {
  const ev = occurrencesOn(date).filter((o) => !o.event.secret && (date < today() || o.event.allDay || dateOf(o.startAt) < today() || timeOf(o.startAt) <= timeOf(new Date().toISOString()))).map((o) => `「${o.event.title}」怎麼樣？`), done = tasksOn(date).done.filter((t) => !t.secret).map((t) => `做完「${t.title}」的時候，在想什麼？`);
  return [...ev, ...done].filter((s) => s.length < 34).slice(0, 4);
}
export function promptList(date = today(), hour = new Date().getHours()) {
  const k = num(date), pick = (a) => a.map((_, i) => a[(i + k) % a.length]), own = aboutDay(date), now = date === today() ? (hour < 11 ? MORNING : hour > 19 ? NIGHT : []) : [], end = endOfMonth(date) === date ? MONTH : [], we = weekday(date) > 5 ? WEEKEND : [];
  return [...new Set([...own.slice(0, 1), ...pick(end).slice(0, 2), ...pick(now).slice(0, 2), ...pick(we).slice(0, 1), ...own.slice(1), ...pick(ANY)])];
}
/** 今天的題目；按「換一題」就往下一個 */
export const promptFor = (date) => { const l = promptList(date); return l[steps.value % l.length]; };
export const nextPrompt = () => { steps.value++; };
