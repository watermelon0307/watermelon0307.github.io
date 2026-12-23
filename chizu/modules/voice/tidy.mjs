// 把聽到的話整理成像樣的文字：唸出來的標點、該斷的地方、分段、贅字、誰說的。
// 辨識只會給一串字，沒有標點；這裡靠「停了多久」和「話是怎麼說的」補上。純函式，不連網。

const HAN = /[\u3400-\u9fff\u3040-\u30ff]/, AZ = /[A-Za-z0-9]/, END = /[。！？!?…]$/, ANY = /[，、；：。！？,;:.!?…「」『』（）()\n]$/;

// ---------- 唸出來的標點 ----------
const SPOKEN = { 逗號: '，', 逗点: '，', 逗點: '，', 句號: '。', 句点: '。', 句點: '。', 問號: '？', 驚嘆號: '！', 頓號: '、', 分號: '；', 冒號: '：', 刪節號: '……', 換行: '\n', 下一行: '\n', 新段落: '\n\n', 另起一段: '\n\n', 上引號: '「', 下引號: '」' };
const SAID = new RegExp(`(.?)\\s*(${Object.keys(SPOKEN).join('|')})\\s*(?=(.?))`, 'g');
/** 「買牛奶 逗號 還有蛋」→「買牛奶，還有蛋」。前面是「用、加、個」這些字，就是真的在講標點，不換 */
export function spoken(text) { return text.replace(SAID, (all, before, word, after) => (/[個用加的打按叫寫是把]/.test(before) || (after && /[的是要很]/.test(after)) ? all : before.trim() + SPOKEN[word])).replace(/([，。？！、；：\n])\s+/g, (m, p) => (p === '\n' ? m : p)); }

// ---------- 贅字 ----------
const DOUBLE = ['然後', '就是', '所以', '因為', '但是', '那個', '這個', '我們', '他們', '可以', '應該', '可能', '如果', '其實', '我', '你', '他', '那', '就', '在', '是', '要'];
const FILLER = /(^|[，。？！、；\s])(?:嗯+|呃+|欸+|痾+|那個那個|就是說|怎麼說呢?|you know|um+|uh+)(?=$|[，。？！、；\s\u3400-\u9fff])[，、\s]*/gi;
/** 拿掉「嗯、呃」和口吃重複的字。「看看」「試試」是正常說法，不動 */
export function trimFillers(text) { let t = text.replace(FILLER, '$1').replace(/([\u3400-\u9fff])[嗯呃痾]+(?=[\u3400-\u9fff])(?!逆)/g, '$1'); for (const w of DOUBLE) t = t.replace(new RegExp(`(?:${w}[，、\\s]*){2,}(?=${w})`, 'g'), '').replace(new RegExp(`${w}[，、\\s]+${w}`, 'g'), w).replace(new RegExp(`${w}${w}(?=[\\u3400-\\u9fff])`, 'g'), w); return t; }

// ---------- 斷句 ----------
const TURN = ['但是', '可是', '不過', '所以', '因為', '然後', '而且', '如果', '另外', '接著', '最後', '雖然', '或者', '還有', '例如', '比如說', '像是', '同時', '否則', '至於', '首先', '其次', '第一', '第二', '第三', '結果', '後來', '記得', '不需要', '不然'];
const JOINED = /[，、；：。！？,;:.!?\n「『（(\s]$/, HAN2 = '[\\u3400-\\u9fff]{2}';
// 換人做事，通常就是另一小句：「小安負責場地我來處理報名表」
const PERSON = /^(?:(?:我|你|他|她)們?|大家)(?:來|會|想|要|去|再|覺得|負責|打算|可以)/;
// 前面是這些字，話還沒說完：「讓我來」「因為我想」「下午兩點我們再開」
const OPENING = /[是的和跟與及或不也就才為以果且後說問訴讓給叫請幫對等換由把被當要還都會沒在點分天午上月日號時候前]$/;
const AFTER_ASK = new RegExp(`^(?!啡)${HAN2}`), AFTER_NE = new RegExp(`^(?![喃絨])${HAN2}`), YES = /^(?:好|可以|沒問題|對啊)$/;
// 事情說完才補期限：「我來處理報名表週五以前弄好」
const DUE = /^(?:(?:這|下)?(?:週|星期|禮拜)[一二三四五六日天]|明天|後天|月底)(?:以|之)前/;
/** 這幾個詞後面接這些字時不是轉折：「還有沒有」「第一次」「第二個月」 */
const notTurn = (w, tail) => (w === '還有' && /^沒有/.test(tail)) || (/^第[一二三]$/.test(w) && /^(?:[次天名件家]|個(?![是就]))/.test(tail));
/** 說到這裡要不要先斷一下 → 要補的標點，不用就是空的。bit 是上一個標點之後說的，word 是接下來的轉折詞 */
function breakAt(bit, rest, word, min) {
  if (!HAN.test(bit.slice(-1))) return '';
  if (/嗎$/.test(bit) && AFTER_ASK.test(rest)) return '？';
  if (/[^呢]呢$/.test(bit) && AFTER_NE.test(rest)) return '，';
  if ((YES.test(bit) && /^[我那]/.test(rest)) || (/[好完到過成對懂]了$/.test(bit) && /^(?:[我你他她]|大家)/.test(rest) && bit.length > 3)) return '，';
  if (bit.length < min || OPENING.test(bit)) return '';
  if (PERSON.test(rest) || ((bit.length > 6 || /[做弄寫畫買找查訂]$/.test(bit)) && DUE.test(rest) && !/^[把將]/.test(bit))) return '，';
  const tail = word ? rest.slice(word.length) : ''; return word && !notTurn(word, tail) && tail.replace(/[，。？！\s]/g, '').length >= 2 ? '，' : '';
}
/** 一口氣說很長時，在換了一小句的地方補逗號。前後都要夠長，才不會切得碎碎的 */
export function commas(text, min = 5) {
  let out = '', bit = '', i = 0;
  while (i < text.length) {
    const rest = text.slice(i), word = TURN.find((x) => rest.startsWith(x)), dot = JOINED.test(out) ? '' : breakAt(bit, rest, word, min), take = word || text[i];
    if (dot) { out += dot; bit = ''; } out += take; i += take.length; bit = /[，、；：。！？,;:.!?\n]$/.test(take) ? '' : bit + take;
  }
  return out;
}
const ASK = /(嗎|呢|吧|沒有|好不好|對不對|行不行|可不可以|是不是|要不要|能不能|會不會|有沒有)$/, ASK_IN = /(什麼|怎麼|為什麼|為何|哪裡|哪個|哪一|誰|多少|幾點|幾個|多久|是不是|要不要|能不能|會不會|有沒有|好不好|可不可以|何時)/, TELL = /(不知道|想知道|看看|不管|無論|記得|告訴|問問|研究|決定|討論|想想|了解|說明|沒什麼|什麼都|怎麼都|誰都|(?:問|確認)(?!題)[^，。？]{1,8}(?:有沒有|要不要|能不能|會不會|是不是|可不可以|什麼|幾|誰|哪|多少))/, ASK_EN = /^(what|why|how|who|when|where|which|do|does|did|is|are|am|can|could|would|will|should|have|has)\b/i;
/** 這句是不是在問 */
export function isAsk(s) { const t = s.trim().replace(/[，。？！\s]+$/, ''); if (!t) return false; if (!HAN.test(t)) return ASK_EN.test(t.replace(/^(?:so|and|but|ok|okay)\s+/i, '')); if (/吧$/.test(t)) return ASK_IN.test(t); if (/沒有$/.test(t)) return /有.+沒有$|了沒有$/.test(t); return (ASK.test(t) && !/(?:問|確認)(?!題)[^，。？]{1,8}(?:有沒有|要不要|能不能|會不會|是不是)$/.test(t)) || (ASK_IN.test(t) && !TELL.test(t) && t.length < 32); }

const lastLine = (t) => t.slice(t.lastIndexOf('\n') + 1), lastBit = (t) => /(?:[^，。？！!?；;\n.]|\.(?=\S))*$/.exec(t)[0], sinceStop = (t) => /[^。？！!?\n]*$/.exec(t)[0];
const upper = (s) => s.replace(/^(\s*)([a-z])/, (_, a, b) => a + b.toUpperCase());
/** 說完一句，整理成可以接上去的樣子。cuts 是句子裡停頓的地方 [[第幾個字, 幾秒]] */
export function clean(seg, { tidy = true } = {}) {
  let s = seg.text; if (!tidy) return s.trim();
  for (const [n, sec] of [...(seg.cuts || [])].reverse()) { const a = s.slice(0, n), b = s.slice(n); if (a.trim() && b.trim() && HAN.test(a.trim().slice(-1)) && !ANY.test(a.trim()) && !/^[，。？！、]/.test(b.trim())) s = a.trimEnd() + (sec > 2.2 ? (isAsk(lastBit(a)) ? '？' : '。') : '，') + b.trimStart(); }
  s = trimFillers(spoken(s)).replace(/([\u3400-\u9fff])[^\S\n]+(?=[\u3400-\u9fff])/g, '$1').replace(/^[，、。；\s]+/, (m) => (/\n/.test(m) ? m : '')); return commas(s).trim() || (/\n/.test(s) ? s : '');
}
/** 把一句接到已經有的文字後面。gap 是跟上一句隔了幾秒；turn 是多人模式，停久一點就換一段 */
export function append(text, seg, gap = Infinity, { tidy = true, turn = false } = {}) {
  const s = clean(seg, { tidy }); if (!s) return text; const base = text.replace(/[ \t]+$/, ''); if (!base || /\n$/.test(base)) return base + (tidy ? upper(s) : s); if (!tidy) return base + (AZ.test(base.slice(-1)) && AZ.test(s[0]) ? ' ' : '') + s;
  const para = lastLine(base), fresh = (turn && gap > 1.8) || (gap > 4 && para.length > 50) || (gap > 8 && para.length > 12), dot = /^[，。？！、；：\n]/.test(s) ? '' : dotAfter(base, gap, fresh);
  if (fresh) return base + dot + '\n' + upper(s);
  const last = base.slice(-1), latin = isLatin(base), glue = latin || (AZ.test(last) && AZ.test(s[0])) ? ' ' : ''; return base + dot + (dot && dot !== '，' && latin ? ' ' + upper(s) : glue + s);
}
const isLatin = (t) => AZ.test(t.slice(-1)) && !HAN.test(lastBit(t));
/** 這一句後面該補什麼標點：看是不是在問、停了多久、已經說了多長 */
function dotAfter(base, gap, fresh) {
  if (ANY.test(base)) return ''; const latin = isLatin(base); if (isAsk(lastBit(base))) return latin ? '?' : '？';
  return fresh || gap > 1.6 || sinceStop(base).length > 60 ? (latin ? '.' : '。') : latin ? '' : '，';
}
/** 錄音的逐字稿：每一句補上標點，時間不動。lines 是 [{ t, end, text }] */
export function punctuate(lines) {
  let said = ''; return lines.map((l, i) => {
    const text = l.text.trim(), next = lines[i + 1]; if (!text) return l; said = sinceStop(said + text);
    const dot = next ? dotAfter(said, next.t - (l.end ?? l.t), false) : finish((i ? '。' : '') + said).slice(said.length + (i ? 1 : 0)); said += dot; return { ...l, text: text + dot };
  });
}
/** 停下來時補最後的標點；只有幾個字的（買牛奶）不補 */
export function finish(text, { tidy = true } = {}) { const t = text.replace(/\s+$/, ''); if (!tidy || !t || ANY.test(t)) return t; const bit = lastBit(t), latin = !HAN.test(bit); if (isAsk(bit)) return t + (latin ? '?' : '？'); return t.length > 14 || /[。？！]/.test(t) ? t + (latin ? '.' : '。') : t.replace(/，$/, ''); }
/** 一次整理好幾句（錄音的逐字稿、測試用） */
export function compose(segs, opts) { let t = '', end = null; for (const s of segs) { t = append(t, s, end === null ? Infinity : s.t - end, opts); end = s.end; } return finish(t, opts); }
export const ended = (t) => END.test(t.trim());

// ---------- 誰說的：段落開頭的「小安：」 ----------
const WHO = /^([^\s：:，。、！？\d][^\s：:，。、！？]{0,11})[：:]\s*/;
export const splitWho = (line) => { const m = WHO.exec(line); return m ? { who: m[1], text: line.slice(m[0].length) } : { who: '', text: line }; };
/** 文字 → [{ i 第幾行, who, text }]，空行不算 */
export const paras = (text) => String(text || '').split('\n').map((l, i) => ({ i, ...splitWho(l) })).filter((p) => p.text.trim() || p.who);
/** 這一段是誰說的。空的名字就是拿掉 */
export function setWho(text, i, who) { const l = text.split('\n'), p = splitWho(l[i] ?? ''); l[i] = who ? `${who}：${p.text}` : p.text; return l.join('\n'); }
export const people = (text) => [...new Set(paras(text).map((p) => p.who).filter(Boolean))];
