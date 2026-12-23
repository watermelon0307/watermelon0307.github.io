// 建議標題：4–20 個字，像人取的。第一行本來就是標題就用它；沒有的話，信件、會議、清單、書影心得、名詞解釋各有取法，
// 都不是就挑最能代表全文的一個短句。英文字母以半個字計。
import { fold } from './hans.mjs';
import { tokens, sentenceSpans, language } from './seg.mjs';
import { parseLines, isListKind, plain } from './lines.mjs';
import { isStop, wordClass } from './lexicon.mjs';
import { looksLikeTitle, isPlainList, keywords, termWeights, DOC_TYPE } from './keywords.mjs';
import { matchTopics } from './topics.mjs';
import { extractFacts } from './facts.mjs';
import { findPeople } from './people.mjs';

const MAX = 20, MIN = 4;
const width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);

export function suggestTitle(text) {
  const src = String(text ?? '').slice(0, 20000), lines = parseLines(src).filter((l) => !['blank', 'meta', 'rule', 'tablerule'].includes(l.kind));
  if (!lines.length) return '';
  if (lines.every((l) => l.kind === 'code')) return '程式碼片段';
  const only = lines.length === 1 ? tidy(lines[0].content) : '';
  if (only && width(only) <= MAX) return only;
  const ways = [fromSubject, fromFirstLine, fromLetter, fromRecap, fromMeeting, fromWork, fromList, fromDefinition, fromBestClause];
  for (const way of ways) { const t = fit(way(src, lines) || ''); if (width(t) >= 2) return width(t) >= MIN ? t : enrich(t, src); }
  const link = /https?:\/\/(?:www\.)?([^/\s?#]+)/.exec(src);
  return fit(plain(lines[0].content)) || (link ? `${link[1]} 的連結` : '沒有文字的筆記');
}

// ---------- 整理 ----------
const tidy = (s) => plain(s).replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').replace(/^[\s，。、；：:,.;!?！？~～\-–—|]+|[\s，。、；：:,.;~～\-–—|]+$/g, '').trim();

// 太長就先拿掉括號補充，再取冒號、逗號前後最完整的一段，最後才在詞的邊界截斷。
function fit(raw) {
  let s = tidy(raw);
  if (width(s) <= MAX) return s;
  s = tidy(s.replace(/[（(][^）)]*[)）]/g, ''));
  if (width(s) <= MAX) return s;
  const parts = s.split(/\s*[：:，,；;。｜|]\s*|\s+[-–—]\s+/).map(tidy).filter((p) => width(p) >= MIN);
  let best = '';
  for (const p of parts) if (width(p) <= MAX && width(p) > width(best) * 1.3) best = p;
  if (best) return best;
  s = parts[0] || s;
  let out = '';
  for (const t of tokens(s, { spaces: true })) { if (width(out + t.text) > MAX) break; out += t.text; }
  return tidy(out.replace(/(?:的|和|與|跟|在|把|被|是|了|to|the|a|of|and|for|in)\s*$/i, ''));
}
// 「日記」「夢」這種太短的標題，補上這篇的重點詞才分得出來是哪一篇。
function enrich(title, src) {
  const extra = keywords(src, { top: 4 }).map((k) => k.word).find((w) => !fold(w).includes(fold(title)) && !fold(title).includes(fold(w)) && width(w) <= 10);
  return extra ? `${title}：${extra}` : title;
}

// ---------- 各種取法 ----------
function fromSubject(src, lines) {
  for (const l of lines.slice(0, 4)) { const m = /^(?:subject|re|title|主旨|標題|標\s*題|題目|主題)\s*[:：]\s*(.{2,})$/i.exec(plain(l.content)); if (m) return m[1]; }
  return '';
}

const GREETING = /^(?:hi|hello|dear|hey|good (?:morning|afternoon))\b.{0,30}[,，!！:：]?$|^(?:親愛的|敬愛的|尊敬的|亲爱的|敬爱的|尊敬的|嗨|哈囉|您好|你好|大家好|各位).{0,12}[,，!！:：]?$/i;

function fromFirstLine(src, lines) {
  const all = parseLines(src), i = all.findIndex((l) => l.from === lines[0].from), first = lines[0];
  if (GREETING.test(first.content.trim()) || (first.kind === 'heading' && !plain(first.content))) return '';
  if (first.kind === 'heading') return first.content;
  if (isLabel(first.content) || (lines[1] && continuesLine(first, lines[1])) || isPlainList(all)) return '';
  const long = lines.length > 1 && first.kind === 'text' && width(first.content) > 26 && width(first.content) < 60 && !/[，,。！？!?；;]/.test(first.content); // 長但沒有標點，多半還是標題
  return looksLikeTitle(first, all, i) || long ? first.content : '';
}
const isLabel = (s) => /^(?:會議|会议|活動|活动|聚會|聚会)?(?:時間|日期|地點|出席|时间|地点|time|date|location|attendees)\s*[:：]/i.test(plain(s));
// 英文段落在固定寬度硬換行：第一行只是半句話
const continuesLine = (a, b) => a.kind === 'text' && b.kind === 'text' && /[a-z,]$/.test(a.raw) && /^[a-z]/.test(b.content);

const KIN = /^(?:親愛的|亲爱的)?((?:爸爸?|媽媽?|妈妈?|老公|老婆|爺爺|奶奶|阿公|阿嬤|哥哥?|姊姊?|姐姐?|弟弟?|妹妹?|寶貝|宝贝|[\p{Script=Han}]{1,3}(?:老師|老师|先生|小姐|學長|學姊|同學|阿姨|叔叔))|[小阿][\p{Script=Han}])\s*[：:，,！!]?$/u;
function fromLetter(src, lines) {
  const m = KIN.exec(lines[0].content.trim());
  return m && lines.length > 1 ? `給${m[1]}的信` : '';
}

// 英文信開頭是問候，重點在「recap、update、reminder」後面
function fromRecap(src, lines) {
  if (!GREETING.test(lines[0].content.trim()) || language(src) !== 'en') return '';
  const what = /\b(recap|update|reminder|summary|follow[- ]?up|invitation|introduction|question|feedback|proposal|thank you)\b/i.exec(src.slice(0, 400)), topic = topTopic(src);
  return what && topic ? `${what[1][0].toUpperCase()}${what[1].slice(1).toLowerCase()}: ${topic}` : '';
}

const MEETING_LABEL = /^(?:時間|日期|地點|出席者?|與會者?|列席|主席|主持人?|記錄人?|紀錄人?|議程|討論事項|討論|決議|結論|待辦|行動項目|时间|地点|与会者?|主持人?|记录人?|议程|讨论事项|决议|结论|attendees|agenda|decisions?|action items?)\s*(?:[:：]|$)/i;
function fromMeeting(src, lines) {
  const labels = lines.filter((l) => MEETING_LABEL.test(plain(l.content))).length, f = fold(src);
  const about = /开会|会议|例会|周会|讨论|议程|决议|meeting|agenda/.test(f); // 只有日期、地點的是活動，不是會議
  if (!(about && labels > 1) && !(labels && /开会|会议|meeting/.test(f)) && !/^(?:今天|刚刚|刚才|下午|早上|上午)?(?:跟|和|与)?.{0,8}(?:开会|开了.{0,6}会|会议)/.test(f)) return '';
  const m = /(?:討論|讨论|開會(?:談|講)|關於|关于|針對|针对)(?:事項|事项|了)?\s*[：:]?\s*([^\s，。、；：:,.()（）]{2,12})/.exec(src);
  const named = /([\p{L}\p{N}]{2,10}?)(?:會議|会议|例會|例会|週會|周会)/u.exec(src), topic = m ? subjectOf(m[1]) : named && !/^(?:下次|這次|上次|這場|本次|訂下次|今天)/.test(named[1]) ? named[1] : topTopic(src);
  const day = /(\d{1,2})\s*[/月]\s*(\d{1,2})\s*日?/.exec(src), date = day && +day[1] <= 12 && +day[2] <= 31 ? ` ${+day[1]}/${+day[2]}` : '';
  return topic ? `${topic}${/[會会]$|會議|会议|meeting/i.test(topic) ? '' : language(src) === 'en' ? ' meeting' : '會議'}${date}` : `會議記錄${date}`;
}
// 「下一季的行銷預算」→ 行銷預算；「新合約的付款條件和交期」→ 新合約
function subjectOf(s) {
  const parts = s.replace(/^(?:一下|了)/, '').split(/的|和|與|跟|及|与/).map(tidy).filter(Boolean);
  return parts.find((p) => width(p) >= 2 && tokens(p).some((t) => t.type === 'latin' || (t.type === 'word' && !isStop(t.text) && !['w', 't', '1'].includes(t.cls)))) || '';
}
function topTopic(src) {
  const people = findPeople(src);
  return keywords(src, { top: 5 }).map((k) => k.word).find((w) => width(w) >= 2 && width(w) <= 10 && !DOC_TYPE.has(fold(w)) && !people.has(w)) || '';
}

// 《書名》「片名」加上看完、讀到、心得，就是讀後感、觀後感
function fromWork(src) {
  const m = /《([^》\n]{1,24})》/.exec(src);
  if (!m || m.index > 160) return '';
  const f = fold(src.slice(0, 600)), name = `《${m[1]}》`;
  if (width(name) > MAX - 2) return name;
  if (/电影|导演|片长|演员|观影|看完|剧情|影集/.test(f)) return `${name}觀後感`;
  if (/作者|读完|这本书|章|书里|书中|读到|阅读/.test(f)) return `${name}讀書筆記`;
  return `${name}筆記`;
}

const LIST_NAME = { 购物: '採買清單', 搬家: '搬家清單', 旅行: '旅行準備清單', 居家: '家務清單', 工作: '工作待辦', 学习: '讀書待辦', 面试: '面試準備清單', 活动: '活動準備清單', 食谱: '食材清單', 健身: '訓練紀錄', 电影: '片單', 阅读: '書單', 音乐: '歌單' };
function fromList(src, lines) {
  const head = lines[0], items = lines.filter((l) => !GREETING.test(l.content.trim())).filter((l) => isListKind(l.kind) || (l.kind === 'text' && width(l.content) <= 14 && !/[。！？!?]$/.test(l.content.trim())));
  if (items.length < 3 || items.length < lines.length * 0.7) return '';
  if (!isListKind(head.kind) && /[：:]$/.test(head.content.trim())) return head.content;
  const counts = new Map();
  for (const t of tokens(src)) { const k = fold(t.text); counts.set(k, (counts.get(k) || 0) + 1); }
  const topic = matchTopics((c) => counts.get(c) || 0).find((t) => t.cues.length > 1 && LIST_NAME[fold(t.tag)]);
  if (topic) return LIST_NAME[fold(topic.tag)];
  const first = fit(items[0].content.replace(/[（(].*$/, ''));
  return width(first) <= 13 ? `${first}等 ${items.length} 項` : first;
}

function fromDefinition(src, lines) {
  const facts = extractFacts(src).filter((x) => x.kind !== 'alias' && x.kind !== 'colon');
  if (!facts.length || facts[0].span[0] > 120) return '';
  const terms = [...new Set(facts.map((x) => tidy(x.term)))].filter((t) => width(t) <= 9);
  if (!terms.length) return '';
  if (terms.length > 1 && width(terms[0] + terms[1]) <= 14) return language(src) === 'en' ? `${terms[0]} and ${terms[1]}` : `${terms[0]}與${terms[1]}`;
  return width(terms[0]) >= MIN ? terms[0] : `${terms[0]}是什麼`;
}

// 開頭的「今天、然後、我覺得」拿掉以後更像標題；結尾的語氣詞也是。
const LEAD = /^(?:(?:今天|今日|昨天|剛剛|剛才|後來|然後|所以|但是|不過|其實|另外|對了|還有|而且|因為|如果|雖然|就是|總之|其中|例如|我覺得|我想|我認為|覺得|想說|好像|刚刚|刚才|后来|然后|但是|不过|其实|对了|还有|因为|虽然|总之|我觉得|我认为|觉得)[，,\s]*)+/;
const TAIL = /[吧嗎呢啊喔哦啦耶呀嘛囉了吗]+$/;
function fromBestClause(src, lines) {
  const weights = termWeights(src), max = Math.max(1e-9, ...[...weights.values()].map((w) => w.score)), out = [], ja = language(src) === 'ja';
  sentenceSpans(src).slice(0, 14).forEach((s, i) => {
    if (GREETING.test(s.text)) return;
    const clauses = plain(s.text).split(/[，,；;。！？!?、]|：(?=.{6})/).map(tidy).filter(Boolean);
    clauses.forEach((c, j) => {
      const t = ja ? c : tidy(c.replace(LEAD, '').replace(TAIL, '')), w = width(t);
      if (w < MIN || w > MAX) return;
      const words = tokens(t).filter((x) => x.type !== 'punct');
      let value = 0;
      for (const k of new Set(words.map((x) => fold(x.text)))) value += (weights.get(k)?.score || 0) / max;
      const vague = words.filter((x) => isStop(x.text) || wordClass(x.text) === 'w').length / Math.max(1, words.length);
      out.push({ t, score: value * (1.15 - 0.6 * vague) + (i === 0 ? 0.55 : i < 3 ? 0.2 : 0) + (j === 0 ? 0.12 : 0) - (/^[他她它這那這]/.test(t) ? 0.3 : 0) - Math.max(0, w - 14) * 0.05 });
    });
  });
  if (out.length) return out.sort((a, b) => b.score - a.score)[0].t;
  if (ja) return sentenceSpans(src)[0]?.text || '';
  const list = keywords(src, { top: 3 }).map((k) => k.word);
  return list.length > 1 && width(list[0] + list[1]) < MAX - 1 ? `${list[0]}與${list[1]}` : list[0] || fit(plain(lines[0].content));
}
