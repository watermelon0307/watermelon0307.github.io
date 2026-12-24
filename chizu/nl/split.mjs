// 一句話裡有幾件事：先切成「時間、文字、附加條件、停頓」的序列，再由左到右組成一件一件的事。
import { rx, Y, G, R, at, matchFrom } from './fold.mjs';
import { cover, mergeWhen, HIDE } from './when.mjs';
import { startsAction, EVENT_WORD, TASK_WORD } from './lexicon.mjs';
import { findPeople, findPlace, isPlaceOnly, hideConj } from './who.mjs';
import { piece, cleanTitle, isFiller } from './title.mjs';

// ---- 條列與標籤 ----
const BULLET = /^[ \t]*(?:[-*•‧·▪◦●○□☐☑✓✔➤→][ \t]*(?=\S)|\[[ x]?\][ \t]*|\(?(?:\d{1,2}|[一二三四五六七八九十]{1,3})[.)、](?!\d)[ \t]*|\d{1,2}[ \t]+(?=[^\d\s:/.-]))/;
const LABELS = [
  ['title', R`^\s*(?:主題|標題|名稱|事由|事項|活動(?:名稱)?|會議(?:名稱|主題)?|title|subject|event)\s?:\s*`], ['when', R`^\s*(?:時間|日期|日期時間|when|date|time)\s?:\s*`], ['place', R`^\s*(?=(?:集合)?(?:地點|位置|場地|地址|會場)\s?:)`], ['where', R`^\s*(?:where|location|venue)\s?:\s*`],
  ['who', R`^\s*(?:參加者|與會者|參與者|參加人員|與會人員|出席(?:者|人員)?|人員|成員|who|attendees)\s?:\s*`], ['bring', R`^\s*(?:準備(?:事項|物品)?|攜帶(?:物品)?|要帶|記得帶|必帶|bring)\s?:\s*`], ['note', R`^\s*(?:備註|內容|議程|說明|附註|note|notes|agenda)\s?:\s*`]
];
/** 每一行開頭的條列符號（位置），以及「主題：／時間：」這種欄位標籤。 */
export function readLines(key) {
  const lines = [];
  let from = 0;
  for (const text of key.split('\n')) {
    const bullet = BULLET.exec(text), label = LABELS.map(([name, re]) => [name, re.exec(text)]).find(([, m]) => m);
    lines.push({ from, to: from + text.length, bullet: bullet ? [from, from + bullet[0].length] : null, label: label ? { name: label[0], from, to: from + label[1][0].length } : null });
    from += text.length + 1;
  }
  const form = lines.filter((l) => l.label).length >= 2;
  return lines.map((l) => (form ? { ...l, bullet: l.label ? null : l.bullet } : { ...l, label: null }));
}
const INLINE_NO = /(^|[\s,;。\ue001])\(?(\d{1,2})[.)、](?=\s*[^\d\s])/g;
/** 「1.開會 2.買菜 3.寫報告」寫在同一行。 */
export function inlineNumbers(key) {
  const hits = [...key.matchAll(INLINE_NO)].filter((m, k) => +m[2] === k + 1);
  return hits.length >= 2 ? hits.map((m) => [m.index + m[1].length, m.index + m[0].length]) : [];
}

// ---- 切成序列 ----
const SEP = G`[,。;!?\n]|、(?=\s*\ue001)|(?:然後|接著|接下來(?!的|幾|\d)|再來|隨後|緊接著|另外(?!一|的|找)|還有(?!沒|點|些|多|幾|什麼|空|時間)|此外|並且|而且|and then\b|then\b)`, STRONG = /[。;\n]/;
// 只有標點的一段（「週六：」拿掉日期只剩冒號）不是內容
const WORDS = /[^\s\ue001:：~～|·•\-–—/()（）\[\]【】]/;
/** 依位置排好的序列：{ t:'W', w }、{ t:'T', from, to }、{ t:'M', mod }、{ t:'S', line } */
function toParts({ key, body, groups, mods, lines, numbers }) {
  const marks = [
    ...groups.filter((w) => !w.soft).map((w) => ({ from: w.from, to: w.to, part: { t: 'W', w } })), ...mods.filter((m) => !m.soft).map((mod) => ({ from: mod.from, to: mod.to, part: { t: 'M', mod } })),
    ...lines.filter((l) => l.bullet).map((l) => ({ from: l.bullet[0], to: l.bullet[1], part: { t: 'S', line: true, bullet: true } })), ...numbers.map(([from, to]) => ({ from, to, part: { t: 'S', line: true, bullet: true } })),
    ...lines.filter((l) => l.label).map((l) => ({ from: l.label.from, to: l.label.to, part: { t: 'L', name: l.label.name } }))
  ];
  for (const m of body.matchAll(SEP)) marks.push({ from: m.index, to: m.index + m[0].length, part: { t: 'S', line: m[0] === '\n', strong: STRONG.test(m[0]), word: m[0].length > 1 } });
  marks.sort((a, b) => a.from - b.from || a.to - b.to);
  const out = [];
  let i = 0;
  const text = (to) => { if (to > i && WORDS.test(body.slice(i, to))) out.push({ t: 'T', from: i, to }); };
  for (const { from, to, part } of marks) { if (from < i) { if (part.t !== 'W' && part.t !== 'M') continue; } else text(from); out.push(part); i = Math.max(i, to); }
  text(key.length);
  for (const w of groups) if (w.soft) { const k = out.findIndex((p) => p.t === 'T' && p.from <= w.from && p.to >= w.to); if (k >= 0) (out[k].soft ??= []).push(w); }
  return out;
}

// ---- 文字是哪一種 ----
const REMEMBER = '(?:(?:請|並|且|也|還|要|得|千萬|一定|務必)*(?:記得|別忘(?:了|記)?|不要忘(?:了|記)?|不能忘(?:了|記)?)(?:要|得|也)?)', CARRY = '(?:帶|攜帶|準備|自備|備妥|備好|攜|穿)(?:上|著|好|去|齊)?';
// 「記得帶…」「要準備…」「別忘了訂位」：前面已經有事情時，後面是準備事項
const BRING_AT = (flags) => rx(flags)`(?:${REMEMBER}(?!那|當|以前|小時)\s?(?:先|事先|順便|自己)*(?:${CARRY})?|(?:還|也|另外)?(?:需要|要|得|必須|請|記)(?:先|事先|順便|自己|自行)*(?:帶|攜帶|準備|自備|備妥)(?:上|著|好|去|齊)?(?!考|面試))\s?[:]?\s*`, BRING_ALL = BRING_AT('g'), BRING = BRING_AT('y');
const WEAR = G`(?:記得|要|需要|請|得)(?:穿|空腹|戴口罩|提早到|早點到|早到|準時到|注意|小心)[^,，。]*$`, HAS_VERB = R`(?:帶|準備|備|攜|穿)`, NOTE_START = R`^\s*(?:請(?:大家|各位|小朋友|同學|家長|務必|準時|提早|提前|勿|穿|著|注意|配合|留意|在|先|見諒|多|參閱|自行|至)|(?:要|會|來)?(?:討論|檢討|商討|商量|談|聊|議題|主題|內容|目的|目標|關於|有關|說明|因為|由於|為了|順便|備註|附註|順帶|主要|重點|報告一下|需要|(?:需|須|要|請)?(?:空腹|禁食|斷食)|建議|預計|大約|費用|預算|共|記得|穿|注意|如果|但|不過|所以|才|不然|否則|的|是|在|from|about|to discuss|with))`;
const HEADER = R`^(?:的)?(?:要做的|該做的|要處理的|預計)?(?:待辦(?:事項|清單)?|代辦(?:事項|清單)?|行程表?|日程|計[畫劃]|安排|事項|清單|要做的事情?|工作|任務|任務清單|事情|todo(?: ?list)?|to-do(?: ?list)?|schedule|plan|tasks?|day ?\d{1,2}|d\d{1,2}|第[一二三四五六七八九十\d]+[天日])\s*:\s*`, HEADER_TASK = R`待辦|代辦|要做|該做|處理|清單|任務|工作|todo|to-do|task`, HEADER_EVENT = R`行程|日程|schedule`;
// 「購物清單：牛奶、雞蛋」「行李：牙刷、充電器」：冒號前是這件事的名字，後面是可以打勾的項目
const LISTED = R`^\s*([^\s:,。]{0,8}(?:清單|要帶的(?:東西|物品)?|要買的(?:東西)?|待買|必買|必帶|行李|採買|採購|購物|買菜|買東西|補貨|備料|食材|材料|shopping list|packing list|checklist))\s*:\s*`;
const LABEL_KIND = [['task', R`^\s*(?:待辦(?:事項)?|代辦(?:事項)?|任務|todo|to-do|task)\s?[:：]\s*`], ['reminder', R`^\s*(?:提醒|鬧鐘|reminder)\s?[:：]\s*`], ['event', R`^\s*(?:行程|日程|活動|event)\s?[:：]\s*`]];

// 「另外電費也要繳」：東西放前面、動作在最後
const OBJECT_FIRST = R`^[\u4e00-\u9fff]{1,8}?(?:也|還)?(?:要|得|需要|該)(?:去)?(?:繳|買|交|還|寄|拿|訂|修|換|洗|查|約|回|領|辦|倒|丟|餵|補|付|印|改)$`;
// 時間後面只接一小段：帶健保卡、空腹、張老師
const CARRY_ONLY = R`^(?:要|記得)?(?:帶|攜帶|自備)(?!小孩|孩子|狗|貓|媽|爸|他|她|我|你|團|隊|位|看|去|領|大家|朋友)[^\s]{1,10}$`, WEAR_ONLY = R`^(?:空腹|制服|便服|體育服|運動服|正式服裝|正裝|西裝|禮服|線上簽到)$`, PERSON_ONLY = R`^[\u4e00-\u9fff]{1,3}(?:老師|醫師|醫生|教練|教授|主任|經理|先生|小姐|女士|同學)$`;

class Splitter {
  constructor({ text, key, plain, body, mods = [] }) { Object.assign(this, { text, key, plain, body, stages: mods.filter((m) => m.kind === 'remind').length, items: [], cur: null, gap: null, loose: [], context: {} }); }

  // 去掉客套話、地點、一起的人之後還剩什麼
  core(from, to) {
    let s = this.plain.slice(from, to);
    const place = findPlace(this.plain, from, to), people = findPeople(this.plain, from, to, this.text);
    for (const [a, b] of place?.cut ?? []) s = cover(s, Math.max(0, a - from), Math.min(to, b) - from);
    if (people.length) { const a = people[0].lead - from, b = people[people.length - 1].to - from; s = cover(s, Math.max(0, a), b); }
    const left = cleanTitle([{ ...piece(s, s, 0, s.length) }], { timed: true }).key.replace(/[\s\ue001]/g, '');
    return isFiller(left) ? '' : left;
  }
  hasCore(item) { return !!item && item.parts.some((p) => this.core(p.from, p.to)); }
  open(more = {}) { this.inList = false; this.cur = { w: null, parts: [], soft: [], mods: [], notes: [], bring: [], excepts: [], aside: [], line: !!this.gap?.line, context: { ...this.context }, ...more }; this.items.push(this.cur); for (const m of this.loose.splice(0)) this.cur.mods.push(m); return this.cur; }

  run(parts) {
    parts.forEach((p, k) => {
      if (p.t === 'X') return;
      if (p.t === 'S') { this.onGap(p); return; }
      if (p.t === 'L') { this.onLabel(p.name); return; }
      if (p.t === 'M') this.onMod(p.mod, parts, k); else if (p.t === 'W') this.onWhen(p.w, parts, k); else this.onText(p, parts, k);
      this.gap = null;
    });
    return this.items;
  }
  onGap(p) {
    if (p.line) { this.inList = p.bullet || !this.gap?.line ? this.inList : false; if (!p.bullet) this.label = null; }
    const g = this.gap;
    this.gap = { line: p.line || g?.line, strong: p.strong || p.line || g?.strong, bullet: p.bullet || g?.bullet, word: p.word || g?.word };
  }
  onLabel(name) {
    // 又出現「主題：」就是另一件事
    if (name === 'title' && this.cur?.titled) this.open({ form: true });
    if (!this.cur) this.open({ form: true });
    this.cur.form = true; this.cur.titled ||= name === 'title'; this.label = name;
  }
  onMod(mod) {
    if (mod.kind === 'remindMe') { this.onRemindMe(mod); return; }
    if (!this.cur) { this.loose.push(mod); return; }
    this.cur.mods.push(mod); this.cur.last = mod.kind === 'remind' ? 'remind' : 'mod';
  }
  onRemindMe(mod) {
    const cur = this.cur;
    if (cur && this.gap && this.hasCore(cur) && cur.w) { this.asked = { mod, from: cur }; return; }
    if (cur) { cur.mods.push(mod); cur.last = 'remindMe'; } else this.loose.push(mod);
  }

  // 這段時間後面、停頓以前，還有沒有新的內容
  contentAfter(parts, k) {
    for (let j = k + 1; j < parts.length && parts[j].t !== 'S' && parts[j].t !== 'W'; j++) if (parts[j].t === 'T' && this.core(parts[j].from, parts[j].to) && !isPlaceOnly(this.plain, parts[j].from, parts[j].to)) return true;
    return false;
  }
  onWhen(w, parts, k) {
    const cur = this.cur, next = parts[k + 1];
    if (w.except) { (cur ?? this.open()).excepts.push(w); return; }
    if (!cur) { this.open({ w }); this.askedTo(this.cur); return; }
    const full = this.hasCore(cur), fresh = this.contentAfter(parts, k);
    // 「…開會，兩點半提醒我」：只有時間加「提醒我」，是前一件事的提醒
    if (full && cur.w && next?.t === 'M' && next.mod.kind === 'remindMe' && !fresh && !this.isBare(cur)) { cur.mods.push({ kind: 'remindAt', from: w.from, to: next.mod.to, w }); next.mod = { ...next.mod, kind: 'used' }; return; }
    if (full && fresh && this.joinMeeting(cur, w, parts, k)) return;
    // 「四點家教 兩小時 數學」：中間只補了多久，還是同一件
    if (full && fresh && !this.gap && w.length && w.toks.length === 1 && cur.w?.clock && !cur.w.length && !cur.w.endClock) { cur.w = mergeWhen(cur.w, w, this.key) ?? cur.w; cur.last = 'when'; return; }
    if (full && fresh && (this.gap || cur.w) && !(w.only === 'end' && !w.endDateTok)) { this.open({ w }); this.askedTo(this.cur); return; }
    if (!cur.w) { cur.w = w; cur.last = 'when'; return; }
    const joined = mergeWhen(cur.w, w, this.key);
    if (joined) { cur.w = joined; cur.last = 'when'; return; }
    this.open({ w }); this.askedTo(this.cur);
  }
  // 「明天去看展，兩點在門口集合」：補的是同一件事的時刻，不是另一件
  joinMeeting(cur, w, parts, k) {
    // 「三天兩夜台南行 1/15 出發」補的是哪一天
    const p = parts[k + 1], has = cur.w, adds = has && !has.clock && !w.repeat && (w.date ? !has.date && !has.span && !has.repeat : !!w.clock);
    if (!adds || p?.t !== 'T') return false;
    const core = this.core(p.from, p.to), meets = MEETING.test(core);
    // 「12/30 尾牙 18:30 晶華」：日期、名稱、時間、地方排成一行。後面又接時間的（數學九點英文十點）是另一件
    const line = !meets && !this.gap && !this.label && parts[k + 2]?.t !== 'W', bring = line && CARRY_ONLY.test(core), wear = line && !bring && WEAR_ONLY.test(core), who = line && PERSON_ONLY.test(core) && !startsAction(core);
    const place = line && !bring && !wear && !who && core.length <= 6 && !startsAction(core) && !EVENT_WORD.test(core) && !TASK_WORD.test(core);
    if (!meets && !place && !bring && !wear && !who) return false;
    const joined = mergeWhen(cur.w, w, this.key);
    if (!joined) return false;
    if (!meets) {
      Object.assign(cur, { w: joined, last: 'when' }); p.t = 'X';
      if (bring) cur.bring.push({ from: p.from, to: p.to }); else if (wear) cur.notes.push([p.from, p.to]); else if (who) cur.who ??= [p.from, p.to]; else cur.where ??= [p.from, p.to];
      return true;
    }
    Object.assign(cur, { w: joined, last: 'when' }); cur.aside.push({ from: p.from, to: p.to }); cur.notes.push([w.from, p.to]); p.t = 'X';
    return true;
  }
  isBare(item) { return !item.w.clock && !item.w.date && !item.w.repeat && !item.w.span && !item.w.moment; }
  askedTo(item) { if (this.asked) { item.mods.push(this.asked.mod); this.asked = null; } }

  onText(p, parts, k) {
    let { from, to } = p;
    const cur = this.cur, raw = this.plain.slice(from, to);
    if (this.label && this.label !== 'title' && this.label !== 'when') { this.onField(this.label, from, to); return; }
    // 「明天行程」「TODO」自己一行，下面才是一件一件的事
    const alone = this.endsLine(parts, k + 1);
    const kind = LABEL_KIND.find(([, re]) => re.test(raw)), head = !kind && HEADER.exec(alone ? `${raw.trim()}:` : raw.trimStart());
    if (kind) { from += kind[1].exec(raw)[0].length; if (!cur || this.gap) this.open(); this.cur.context.kind = kind[0]; if (from >= to) { this.context.kind = kind[0]; return; } p = { ...p, from, to }; }
    else if (head && (!cur || !this.hasCore(cur))) { from += raw.length - raw.trimStart().length + head[0].length; this.startSection(head[0]); if (from >= to) return; p = { ...p, from: Math.min(from, to), to }; }
    const listed = !kind && !head && (!cur || !this.hasCore(cur) || this.gap?.line) && LISTED.exec(alone && !this.gap?.bullet ? `${raw.trimEnd()}:` : raw); // 條列裡的「2.買菜」是一件事，不是清單的標題
    if (listed) { this.startList(p, listed); return; }
    const below = !kind && !head && !this.gap?.bullet && !this.form(cur) && !at(BRING, raw, raw.length - raw.trimStart().length) && this.bulletsBelow(parts, k + 1); // 「要帶：」自己會接下面的清單
    if (below && this.isTopic(below, parts, from, to)) { this.context.topic = raw.trim(); this.context.kind = undefined; return; }
    if (below && !below.timed) { this.startChecklist(p); return; }
    if (this.inList === 'all' && this.gap) { if (this.core(from, to)) this.cur.bring.push({ from, to, list: true }); return; }
    if (this.asked) { const target = this.asked; this.asked = null; this.afterAsk(target, p); return; }
    if (this.inList && this.gap?.bullet) { this.cur.bring.push({ from, to, list: true }); return; }
    if (!this.cur) this.open();
    if ((this.cur.last === 'remindMe' || this.cur.last === 'remind') && !this.gap && this.cur.w && this.hasCore(this.cur)) { this.afterRemind(this.cur, p); return; }
    if (this.gap && this.hasCore(this.cur) && !kind) { this.afterGap(p, parts, k); return; }
    // 「借的書要在 1/3 前還」：單獨一個「還」是要做的事
    if (this.cur.w?.deadline && GIVE_BACK.test(this.plain.slice(p.from, p.to))) { this.addText(this.cur, p); return; }
    if (this.hasCore(this.cur) && !this.core(p.from, p.to)) { this.cur.aside.push({ from: p.from, to: p.to }); return; }
    this.addText(this.cur, p);
  }
  // 這一行到這裡就沒有別的內容了（後面頂多再一個日期），而且下面還有東西
  endsLine(parts, j) {
    while (parts[j]?.t === 'W' && !parts[j].w.clock && !parts[j].w.repeat) j++;
    return parts[j]?.t === 'S' && !!parts[j].line && parts.slice(j + 1).some((x) => x.t === 'T');
  }
  form(item) { return !!item?.form; }
  // 這一行後面接著幾個條列，它們有沒有自己的時間
  bulletsBelow(parts, j) {
    while (parts[j]?.t === 'W') j++;
    if (!(parts[j]?.t === 'S' && parts[j].line)) return null;
    const list = [];
    let inside = false, timed = false;
    for (; j < parts.length; j++) {
      const x = parts[j];
      if (x.t === 'S') { if (x.line) inside = !!x.bullet; continue; }
      if (!inside) break;
      if (x.t === 'T') list.push(x); else if (x.t === 'W' && !x.w.except) timed = true;
    }
    return list.length > 1 || (list.length && this.cur?.w) ? { list, timed } : null;
  }
  // 「功課／家裡」底下各做各的：第一行只是標題，記在每一件的備註；「準備婚禮／訂場地／選婚紗」則是同一件事的清單
  isTopic({ list, timed }, parts, from, to) {
    const cur = this.cur, own = cur && !this.gap?.line ? cur.w : null, core = this.core(from, to);
    if (own || !core || /[\ue001]/.test(this.plain.slice(from, to))) return false;
    return timed ? !startsAction(core) : !startsAction(core) && !EVENT_WORD.test(core) && list.every((x) => startsAction(this.core(x.from, x.to)));
  }
  startChecklist(p) {
    if (!this.cur || (this.gap?.line && this.hasCore(this.cur)) || (this.gap && this.hasCore(this.cur))) this.open();
    this.addText(this.cur, p); this.cur.last = 'bring'; this.inList = 'all';
  }
  // 「明天待辦：」「購物清單：」是下面幾行的標題，不是一件事
  startSection(head) {
    this.context.kind = HEADER_TASK.test(head) ? 'task' : HEADER_EVENT.test(head) ? 'event' : undefined;
    if (this.cur) { this.cur.context.kind = this.context.kind; this.context.header = !!this.cur.w; }
  }
  startList({ from, to }, m) {
    if (!this.cur || this.hasCore(this.cur)) this.open();
    const name = from + m[0].indexOf(m[1]);
    this.cur.parts.push({ from: name, to: name + m[1].length }); this.cur.last = 'bring'; this.inList = 'all'; this.cur.context.kind = 'task';
    if (from + m[0].length < to) this.cur.bring.push({ from: from + m[0].length, to, list: true });
  }
  // 「（前一晚十點提醒我）整理行李」：提醒後面緊接著的動作，是到時候要做的準備
  afterRemind(cur, p) {
    const last = cur.mods.length - 1, bring = at(BRING, this.plain.slice(0, p.to), p.from);
    if (cur.mods[last].kind === 'remindMe') cur.mods[last] = { ...cur.mods[last], kind: 'used' };
    // 「提前一天提醒我準備資料，提前一小時提醒我檢查文件」：分了好幾段的，這句話是那一次提醒要說的
    if (cur.mods[last].kind === 'remind' && this.stages > 1) { cur.mods[last] = { ...cur.mods[last], say: [p.from, p.to] }; return; }
    if (bring) this.addBring(cur, p.from, p.to, bring[0].length); else cur.bring.push({ from: p.from, to: p.to });
    cur.last = 'bring';
  }
  // 提醒我＋內容：前面已經有一件事，就當成那件事要準備的東西；自己帶時間的才是新的提醒
  afterAsk({ mod, from }, p) { from.mods.push({ ...mod, kind: 'used' }); from.bring.push({ from: p.from, to: p.to }); }
  onField(name, from, to) {
    const cur = this.cur;
    if (name === 'note') cur.notes.push([from, to]); else if (name === 'bring') cur.bring.push({ from, to, list: true }); else if (name === 'who') cur.who = [from, to]; else if (name === 'where') cur.where = [from, to]; else cur.parts.push({ from, to });
  }

  /** 停頓之後又有一段文字，而目前這件事已經有內容：是新的一件、準備事項、補充地點，還是備註？ */
  afterGap(p, parts, k) {
    const cur = this.cur, s = this.plain.slice(p.from, p.to), lead = s.length - s.trimStart().length, bring = at(BRING, s, lead);
    if (cur.form && !this.gap.bullet) { cur.notes.push([p.from, p.to]); return; }
    // 「…，記得問阿哲星期六有沒有空」「…，記得跟老闆說會晚到」：去問人、跟人說是另一個動作，自己成一件；小步驟只放要帶、要準備的
    if (bring && bring.index === lead && this.tellsAt(p.from + lead, p.to, bring[0])) { this.tell(cur, p.from + lead + bring[0].length, p.to); return; }
    if (bring && bring.index === lead) { this.addBring(cur, p.from + lead, p.to, bring[0].length); return; }
    const carried = cur.w && !this.gap.line ? this.carryAt(p.from + lead, p.to) : 0;
    if (carried) { this.addBring(cur, p.from + lead, p.to, carried); return; }
    const core = this.core(p.from, p.to);
    // 只補了地點、一起的人或客套話：不放進標題
    if (!core) { cur.aside.push({ from: p.from, to: p.to }); return; }
    // 「12/27 下午兩點，世貿一館，國際書展」：前一段只說了在哪裡
    if (cur.w && !this.gap.line && cur.parts.every((x) => isPlaceOnly(this.plain, x.from, x.to)) && !isPlaceOnly(this.plain, p.from, p.to)) { this.addText(cur, p); return; }
    const timed = parts[k + 1]?.t === 'W' && !parts[k + 1].w.except, nudge = cur.mods.find((m) => m.kind === 'remindMe');
    // 「八點提醒我收衣服還有餵貓」「八點提醒我收衣服，餵貓」：後面的事也是同一個時間
    if (nudge && cur.w && !timed && !this.gap.line && !this.gap.strong && startsAction(core)) {
      if (this.gap.word) { cur.parts[cur.parts.length - 1].to = p.to; return; }
      this.open({ w: cur.w }); this.cur.mods.push(nudge); this.addText(this.cur, p);
      return;
    }
    if (this.gap.bullet || this.gap.line || timed) { this.open(); this.addText(this.cur, p); return; }
    if (cur.last === 'bring' && !startsAction(core)) { cur.bring.push({ from: p.from, to: p.to, list: true }); return; }
    const text = s.trim();
    if (isShopping(this.plain.slice(cur.parts[0].from, cur.parts[0].to)) && !cur.w && !startsAction(core) && !EVENT_WORD.test(core)) { cur.parts[cur.parts.length - 1].to = p.to; return; }
    if (!NOTE_START.test(text) && (startsAction(core) || (this.gap.word && OBJECT_FIRST.test(core)) || (EVENT_WORD.test(core) && core.length <= 10) || !cur.w)) { this.open(); this.addText(this.cur, p); return; }
    cur.notes.push([p.from, p.to]);
  }
  // 「記得」後面沒有帶、準備這類動詞，接的是一段要講給別人聽的話（內容已經被 tellings 藏起來）
  tellsAt(from, to, lead) { return !HAS_VERB.test(lead) && this.plain.slice(from + lead.length, to).includes(HIDE); }
  // 那一段話自己成一件，但「目前這件」還是原本那件事：後面再補的地點、提醒、備註、要帶的東西都是它的，不是「跟老闆說」的。
  // 所以只把這一段文字放進新的一件，其餘照「剛補了一個準備事項」往下走（週五看牙，記得問醫生能不能吃冰，帶健保卡）
  // inline：和原本那件事寫在同一段裡（中間沒有停頓），就算那一段是另起一行的，日期也照樣跟著它
  tell(host, from, to, inline) { const item = this.open({ told: true }); item.parts.push({ from, to }); item.last = 'text'; if (inline) item.line = false; this.cur = host; host.last = 'bring'; }
  // 「開會，帶筆電」「開會，準備好合約」是要帶的東西；「帶媽媽看醫生」「帶狗散步」是另一件事
  carryAt(from, to) {
    const m = at(CARRY_HEAD, this.plain.slice(0, to), from), what = m && this.plain.slice(from + m[0].length, to).trim();
    return what && what.length <= 24 && !ESCORT.test(what) && !findPeople(this.plain, from, to, this.text).length ? m[0].length : 0;
  }
  addText(item, p) {
    const s = this.plain.slice(0, p.to);
    if (item.w && this.gap?.line && !this.hasCore(item)) this.context.header = true;
    if (p.soft) item.soft.push(...p.soft);
    // 「上日文課要帶文法書」「聚餐別忘了訂位」：前半是事情，後半是準備事項
    for (const m of matchFrom(BRING_ALL, s, p.from)) {
      if (m.index === p.from && !this.hasCore(item)) continue;
      if (!this.hasCore(item) && !this.core(p.from, m.index)) continue;
      if (m.index > p.from) item.parts.push({ from: p.from, to: m.index });
      // 「開會別忘了跟小安說改地點」：中間沒有停頓也一樣，跟人說的那一段自己成一件
      if (this.tellsAt(m.index, p.to, m[0])) { this.tell(item, m.index + m[0].length, p.to, true); return; }
      this.addBring(item, m.index, p.to, m[0].length);
      return;
    }
    // 「打疫苗 帶寶寶手冊」：空一格之後才說要帶的
    for (const m of matchFrom(NEXT_WORD, s, p.from + 1)) {
      const i = m.index + 1, skip = item.w ? this.carryAt(i, p.to) : 0;
      if (!skip || !(this.hasCore(item) || this.core(p.from, m.index))) continue;
      item.parts.push({ from: p.from, to: m.index }); this.addBring(item, i, p.to, skip);
      return;
    }
    // 「公司尾牙…要穿正式一點」是交代，放備註；「小美生日要買禮物」是要先辦的事
    const area = this.plain.slice(p.from, p.to), wear = [...area.matchAll(WEAR)][0], gift = GIFT.exec(area), cut = wear ? wear.index : gift ? gift[1].length : -1;
    if (cut >= 0 && (this.hasCore(item) || this.core(p.from, p.from + cut))) {
      if (cut) item.parts.push({ from: p.from, to: p.from + cut });
      if (wear) item.notes.push([p.from + cut, p.to]); else item.bring.push({ from: p.from + cut + 1, to: p.to });
      item.last = 'text';
      return;
    }
    item.parts.push({ from: p.from, to: p.to }); item.last = 'text';
  }
  addBring(item, from, to, skip) {
    const listed = HAS_VERB.test(this.plain.slice(from, from + skip)), empty = !/[^\s:]/.test(this.plain.slice(from + skip, to));
    if (empty) { this.inList = true; item.last = 'bring'; return; }
    item.bring.push({ from: from + skip, to, list: listed, mark: from }); item.last = 'bring'; this.inList = false;
  }
}
const NEXT_WORD = /\s(?=\S)/g, CARRY_HEAD = Y`(?:帶|攜帶|自備)(?:上|著|好|齊)?(?![隊班路頭領動給人])|(?:準備|備)(?:好|妥|齊)`, ESCORT = R`(?:去|到|回|給|過來|回來|還)|(?:散步|吃[飯喝]|看醫生|看牙醫?|上[課學班]|玩|運動|剪[頭毛]髮?|洗澡|打疫苗|打針)$`;
const GIVE_BACK = R`^\s*(?:要)?還\s*$`;
const GIFT = R`^(.*(?:生日|紀念日|滿月|婚禮|喜酒|喬遷|入厝|聚餐|派對))[要得](?=買|訂|包|送|預約|預訂|準備)`;
const MEETING = R`^(?:準時)?(?:集合|起跑|開跑|開賽|開打|開播|開唱|鳴槍|見面?|碰面|會合|出發|出門|開始|入場|進場|開場|開演|報到|抵達|到場|上車|搭車)$`;
const SHOPPING = R`^\s*(?:要|請|記得|幫我|順便|順路|下班|(?:去|到)[^,。、]{0,8}?)*(?:買|採買|採購|購買|帶|攜帶|準備|拿|領|訂購|buy\b|get\b|order\b|pick up\b|bring\b)`;
export const isShopping = (s) => SHOPPING.test(s);

export function splitItems(input) { return new Splitter(input).run(toParts(input)); }

// ---- 列舉 ----
const COMMA = /、|,\s*/, AND_WORD = R`和|跟|與|及|以及|還有|\sand\s|\s&\s`;
/** 把「文法書、筆記本和鉛筆盒」拆成幾段範圍。both＝「和」也算；否則「和」後面要是動作才拆。 */
export function listRanges(s, from, to, { both = true, spaces = false } = {}) {
  const safe = hideConj(s.slice(from, to)), cuts = [];
  const re = new RegExp(`${COMMA.source}|${AND_WORD.source}${spaces ? '|\\s+' : ''}`, 'g');
  for (const m of safe.matchAll(re)) if (m.index > 0 && (COMMA.test(m[0]) || both || /^\s+$/.test(m[0]) || startsAction(safe, m.index + m[0].length))) cuts.push([m.index, m.index + m[0].length]);
  const out = [];
  let a = 0;
  for (const [b, c] of [...cuts, [safe.length, safe.length]]) { if (safe.slice(a, b).trim()) out.push([from + a, from + b]); a = c; }
  return out;
}
const TASKS_BY_SPACE = 2;
/** 「洗衣服、倒垃圾和回信」「洗衣服 倒垃圾 回信」是好幾件；「買牛奶、雞蛋和麵包」是一件。回範圍陣列或 null。 */
export function splitActions(plain, from, to, w) {
  if (w && (w.clock || w.moment)) return null;
  const isAct = (r, spaced) => { const t = cleanTitle([piece(plain, plain, ...r)]).key; return startsAction(t) && !(GO_FIRST.test(t) && (spaced || t.length < 4)); };
  const byMark = listRanges(plain, from, to, { both: false });
  if (byMark.length >= 2 && (COMMA.test(plain.slice(from, to)) || byMark.every((r) => TASK_WORD.test(cleanTitle([piece(plain, plain, ...r)]).key))) && byMark.every((r) => isAct(r))) return byMark;
  const bySpace = plain.slice(from, to).trim().split(/\s+/).length >= TASKS_BY_SPACE && /[\u4e00-\u9fff]/.test(plain.slice(from, to)) ? listRanges(plain, from, to, { both: false, spaces: true }) : [];
  return bySpace.length >= 2 && bySpace.every((r) => isAct(r, true) && r[1] - r[0] <= 10) ? bySpace : null;
}
const GO_FIRST = R`^(?:去|到|搭|坐|開車|回(?:家|公司|學校|老家|娘家|台))`;
