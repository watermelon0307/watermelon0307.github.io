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
export function trimFillers(text) { let t = text.replace(FILLER, '$1'); for (const w of DOUBLE) t = t.replace(new RegExp(`(?:${w}[，、\\s]*){2,}(?=${w})`, 'g'), '').replace(new RegExp(`${w}[，、\\s]+${w}`, 'g'), w).replace(new RegExp(`${w}${w}(?=[\\u3400-\\u9fff])`, 'g'), w); return t; }

// ---------- 斷句 ----------
const TURN = ['但是', '可是', '不過', '所以', '因為', '然後', '而且', '如果', '另外', '接著', '最後', '雖然', '或者', '還有', '例如', '比如說', '同時', '否則', '至於', '首先', '其次', '第一', '第二', '第三', '結果', '後來'];
const JOINED = /[，、；：。！？,;:.!?\n「『（(\s]$/;
/** 一口氣說很長時，在轉折的詞前面補逗號。前後都要夠長，才不會切得碎碎的 */
export function commas(text, min = 5) {
  let out = '', since = 0, i = 0;
  while (i < text.length) {
    const w = TURN.find((x) => text.startsWith(x, i)), prev = out.slice(-1), tail = w ? text.slice(i + w.length) : '';
    if (w && since >= min && !JOINED.test(out) && HAN.test(prev) && !/[是的和跟與及或不也就才]/.test(prev) && tail.replace(/[，。？！\s]/g, '').length >= 2 && !(w === '還有' && /^沒有/.test(tail)) && !(w === '第一' && /^[次個天名件家]/.test(tail)) && !(/^第[二三]$/.test(w) && /^[次個天名件家]/.test(tail))) { out += '，'; since = 0; }
    if (w) { out += w; i += w.length; since += w.length; } else { out += text[i]; since = /[，、；：。！？,;:.!?\n]/.test(text[i]) ? 0 : since + 1; i++; }
  } return out;
}
const ASK = /(嗎|呢|吧|沒有|好不好|對不對|行不行|可不可以|是不是|要不要|能不能|會不會|有沒有)$/, ASK_IN = /(什麼|怎麼|為什麼|為何|哪裡|哪個|哪一|誰|多少|幾點|幾個|多久|是不是|要不要|能不能|會不會|有沒有|好不好|可不可以|何時)/, TELL = /(不知道|想知道|看看|不管|無論|記得|告訴|問問|研究|決定|討論|想想|了解|說明|沒什麼|什麼都|怎麼都|誰都)/, ASK_EN = /^(what|why|how|who|when|where|which|do|does|did|is|are|am|can|could|would|will|should|have|has)\b/i;
/** 這句是不是在問 */
export function isAsk(s) { const t = s.trim().replace(/[，。？！\s]+$/, ''); if (!t) return false; if (!HAN.test(t)) return ASK_EN.test(t.replace(/^(?:so|and|but|ok|okay)\s+/i, '')); if (/吧$/.test(t)) return ASK_IN.test(t); if (/沒有$/.test(t)) return /有.+沒有$|了沒有$/.test(t); return ASK.test(t) || (ASK_IN.test(t) && !TELL.test(t) && t.length < 32); }

const lastLine = (t) => t.slice(t.lastIndexOf('\n') + 1), lastBit = (t) => /(?:[^，。？！!?；;\n.]|\.(?=\S))*$/.exec(t)[0], sinceStop = (t) => /[^。？！!?\n]*$/.exec(t)[0];
const upper = (s) => s.replace(/^(\s*)([a-z])/, (_, a, b) => a + b.toUpperCase());
/** 說完一句，整理成可以接上去的樣子。cuts 是句子裡停頓的地方 [[第幾個字, 幾秒]] */
export function clean(seg, { tidy = true } = {}) {
  let s = seg.text; if (!tidy) return s.trim();
  for (const [n, sec] of [...(seg.cuts || [])].reverse()) { const a = s.slice(0, n), b = s.slice(n); if (a.trim() && b.trim() && HAN.test(a.trim().slice(-1)) && !ANY.test(a.trim()) && !/^[，。？！、]/.test(b.trim())) s = a.trimEnd() + (sec > 2.2 ? (isAsk(lastBit(a)) ? '？' : '。') : '，') + b.trimStart(); }
  s = trimFillers(spoken(s)).replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1').replace(/^[，、。；\s]+/, (m) => (/\n/.test(m) ? m : '')); return commas(s).trim() || (/\n/.test(s) ? s : '');
}
/** 把一句接到已經有的文字後面。gap 是跟上一句隔了幾秒；turn 是多人模式，停久一點就換一段 */
export function append(text, seg, gap = Infinity, { tidy = true, turn = false } = {}) {
  const s = clean(seg, { tidy }); if (!s) return text; const base = text.replace(/[ \t]+$/, ''); if (!base || /\n$/.test(base)) return base + (tidy ? upper(s) : s); if (!tidy) return base + (AZ.test(base.slice(-1)) && AZ.test(s[0]) ? ' ' : '') + s;
  const last = base.slice(-1), latin = AZ.test(last) && !HAN.test(lastBit(base)), para = lastLine(base), long = sinceStop(base).length, fresh = (turn && gap > 1.8) || (gap > 4 && para.length > 50) || (gap > 8 && para.length > 12);
  let dot = ''; if (!ANY.test(base) && !/^[，。？！、；：\n]/.test(s)) dot = isAsk(lastBit(base)) ? (latin ? '?' : '？') : fresh || gap > 1.6 || long > 60 ? (latin ? '.' : '。') : latin ? '' : '，';
  if (fresh && dot === '，') dot = '。'; if (fresh) return base + dot + '\n' + upper(s); const glue = latin || (AZ.test(last) && AZ.test(s[0])) ? ' ' : ''; return base + dot + (dot && dot !== '，' && latin ? ' ' + upper(s) : glue + s);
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
