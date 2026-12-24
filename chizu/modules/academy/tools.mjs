// 學院的工具：芝芝、自動化、指令列呼叫的都是這裡。畫面上能做的事，用一句話也要做得到。
import { noteArg } from '../notes/which.mjs';
import { store } from '../../core/store.mjs';
import { addDays, atISO, dateOf, diffMinutes, fmtDate, fmtDuration, fmtRelDay, mins, minsToTime, nowISO, timeOf, today, weekday } from '../../core/time.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { QTY, num } from '../../nl/number.mjs';
import { LANGS, SKILLS, TESTABLE } from './bank/index.mjs';
import { addAssignment, addClass, addCourse, addExam, addGrade, assignments, cancelClass, cardsDue, classesOn, courseOf, courses, daysTo, examDate, exams, findCourse, goals, gradeOf, isOff, mistakes, moveClass, nextUp, previewPlan, savePlan, weekReport } from './data.mjs';
import { checkExplain, explainPrompt, language, makeLookup, offline, wordList } from './explain.mjs';
import { fromBank, fromText, textOf } from './paper-new.mjs';
import { periodTime, weekLabel } from './terms.mjs';
import { readLine } from './timetable-read.mjs';
import { reportParts } from './report.mjs';

const WEEK = '一二三四五六日', link = (...p) => '#/academy/' + p.map(encodeURIComponent).join('/');
/** 日期可以是 2026-01-05，也可以是「下週三」 */
function when(text) {
  const s = String(text || '').trim(); if (!s) return { date: null, time: null }; const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(s); if (m) return { date: m[1], time: m[2] || null };
  const w = parseWhen(s, nlContext()); if (!w?.date) throw new Error(`看不懂「${s}」是哪一天，用「12/30」或「下週三」這樣說`); return { date: w.date, time: w.time || null };
}
const mustCourse = (name) => { const c = findCourse(name); if (c) return c; const l = courses(); throw new Error(l.length ? `找不到「${name}」這門課。現在的科目有：${l.map((x) => x.title).join('、')}` : '還沒有任何科目，先新增一門課'); };
const findExam = (name) => { const s = String(name || '').trim(), l = exams(); const e = l.find((x) => x.id === s || x.title === s) || (s && l.find((x) => x.title.includes(s) || s.includes(x.title))) || (!s && l.length === 1 ? l[0] : null); if (e) return e; throw new Error(l.length ? `找不到「${s}」。接下來的考試有：${l.slice(0, 6).map((x) => x.title).join('、')}` : '還沒有記下任何考試，先新增一場'); };
function slotOf(c) { if (c.from && c.to) return { parity: 'every', ...c }; const [a, b] = String(c.periods || '').split(/[-~–—到至]/).map((x) => x.trim()).filter(Boolean), t = a && periodTime(a, b || a); if (!t) throw new Error(`「${c.periods || '這堂課'}」不知道是幾點，給開始和結束時間`); return { parity: 'every', ...c, ...t }; }
const sayClass = (o) => `${timeOf(o.startAt)} ${o.event.title}${o.event.location ? `（${o.event.location}）` : ''}${isOff(o) ? '停課' : ''}`;
const levelOf = (lang, v) => { const s = String(v ?? '').toUpperCase().replace(/^JLPT|^TOPIK|級$/g, '').trim(), l = LANGS[lang].levels; return l.find((x) => x === s) || l.find((x) => x.replace(/^N/, '') === s) || goals().find((g) => g.lang === lang)?.level || l[0]; };
const planText = (p) => `一共 ${p.blocks.length} 段，${fmtDuration(p.minutes)}\n` + p.blocks.slice(0, 12).map((b) => `${fmtDate(b.startAt)} ${timeOf(b.startAt)}–${timeOf(b.endAt)}　${b.title}`).join('\n') + (p.blocks.length > 12 ? `\n…還有 ${p.blocks.length - 12} 段` : '') + (p.missed ? `\n有 ${p.missed} 段時間太滿，沒有排進去` : '');
// 沒有這場考試，但說得出科目：從今天起排幾天。只看「幾天」時，考試也只排到那一天
const bySubject = (a) => { const name = String(a.exam || '').trim(), c = findCourse(name), late = timeOf(nowISO()) > '18:00' ? 1 : 0; return { title: c?.title || name, courseId: c?.id || null, startAt: atISO(addDays(today(), Math.min(60, Math.max(1, a.span || 7)) + late), '00:00'), subject: true }; };
const planFor = (a) => { const l = exams(), said = String(a.exam || '').trim(), hit = l.find((x) => x.id === said || x.title === said || (said && (x.title.includes(said) || said.includes(x.title)))), e0 = hit || (said ? bySubject(a) : findExam(said)), until = a.span && addDays(today(), a.span), e = hit && until && until < examDate(hit) ? { ...hit, startAt: atISO(until, '00:00') } : e0; return { e, plan: previewPlan(e, { perDay: Math.min(240, Math.max(15, a.minutesPerDay || 45)), days: a.days?.length ? a.days : [1, 2, 3, 4, 5, 6, 7], part: a.part || 'any', scope: a.scope }) }; };
function classOn(a) { const c = mustCourse(a.course), { date } = when(a.date), l = classesOn(date).filter((o) => o.event.courseId === c.id); if (!l.length) throw new Error(`${fmtDate(date)}沒有「${c.title}」`); return l.find((o) => a.from && !a.newDate && timeOf(o.startAt) === a.from) || l[0]; }
function moved(o, a) { const len = diffMinutes(o.startAt, o.endAt), from = a.from || timeOf(o.startAt); return { date: a.newDate ? when(a.newDate).date : dateOf(o.startAt), from, to: a.to || minsToTime(Math.min(1439, mins(from) + len)), room: a.room }; }

const RUN = {
  add_course(a) {
    return store.tx(`新增科目「${a.title}」`, () => {
      const old = courses().find((c) => c.title === a.title.trim()), c = old || addCourse({ title: a.title, teacher: a.teacher || '', room: a.room || '', goal: a.goal || '', materials: a.materials || '' }), slots = (a.classes || []).map(slotOf); slots.forEach((s) => addClass(c, s));
      return { message: `${old ? `「${c.title}」已經有了` : `新增了「${c.title}」`}${slots.length ? `，排進課表：${slots.map((s) => `週${WEEK[s.day - 1]} ${s.from}–${s.to}`).join('、')}` : ''}`, ids: [c.id], data: { id: c.id }, open: link('course', c.id) };
    });
  },
  add_assignment(a) { const w = when(a.due), c = a.course ? findCourse(a.course) : null, t = addAssignment({ title: a.title, courseId: c?.id || null, due: w.date, dueTime: a.dueTime || w.time, note: a.note || '', steps: (a.steps || []).map((title) => ({ title })) }); return { message: `記下作業「${t.title}」${w.date ? `，${fmtRelDay(w.date)}要交` : ''}${a.course && !c ? `。找不到「${a.course}」這門課，先不分科` : ''}`, ids: [t.id], data: { id: t.id, due: t.due }, open: link('work', t.id) }; },
  add_exam(a) { const w = when(a.date); if (!w.date) throw new Error('考試是哪一天？'); const c = a.course ? findCourse(a.course) : null, e = addExam({ title: a.title, courseId: c?.id || null, date: w.date, time: a.time || w.time, place: a.place || '', scope: a.scope || [] }), n = daysTo(e); return { message: `記下「${e.title}」，${fmtDate(w.date)}${n > 0 ? `，還有 ${n} 天` : ''}。要不要從前一天往回排讀書時間？`, ids: [e.id], data: { id: e.id, date: w.date }, open: link('exam', e.id) }; },
  study_plan(a) { const { e, plan } = planFor(a), l = savePlan(e, plan.blocks); return { message: `排好「${e.title}」的讀書計畫。${planText(plan)}`, ids: l.map((t) => t.id), data: { blocks: plan.blocks, missed: plan.missed }, open: e.subject ? '#/tasks?as=week' : link('exam', e.id) }; },
  'study_plan:preview': (a) => planText(planFor(a).plan),
  async make_quiz(a, ctx) {
    const count = Math.min(30, Math.max(3, a.count || 10)); let p;
    if (a.lang && !a.text && !a.from) p = await fromBank({ lang: a.lang, level: levelOf(a.lang, a.level), skills: a.skill ? [a.skill] : TESTABLE, count, stay: true });
    else { const s = String(a.from || '').trim(), pool = [...store.all('note'), ...store.all('textbook')], o = s && (store.peek(s) || pool.find((x) => x.title === s) || pool.find((x) => x.title?.includes(s))); if (s && !o) throw new Error(`找不到「${s}」這份筆記或教材`); const text = a.text || (o && (await textOf(o))); if (!text) throw new Error('要從哪裡出題？給我一則筆記、一段文字，或說要哪一種語言'); p = await fromText({ text, title: o?.title, courseId: o?.courseId, count, signal: ctx?.signal, stay: true }); }
    return { message: `出好 ${p.questions.length} 題：「${p.title}」`, ids: [p.id], data: { id: p.id, count: p.questions.length }, open: link('paper', p.id) };
  },
  async start_exam(a) { const count = Math.min(40, Math.max(5, a.count || 20)), minutes = a.minutes === 0 ? null : a.minutes || count, p = await fromBank({ lang: a.lang, level: levelOf(a.lang, a.level), count, minutes, stay: true }); return { message: `${p.title}準備好了，${p.questions.length} 題${minutes ? `，${minutes} 分鐘` : ''}。打開就開始計時`, ids: [p.id], data: { id: p.id }, open: link('paper', p.id) }; },
  async explain_text(a, ctx) {
    const text = String(a.text || '').trim(), lang = language(text); if (!text) throw new Error('把要講解的文字一起給我'); if (lang === 'zh') throw new Error('這段是中文。講解課文目前是給日文、韓文、英文用的');
    let dict = []; try { dict = await (await import('./bank/yuwen.mjs')).words(lang); } catch { /* 沒網路就只列句型 */ } const look = makeLookup(dict, lang), off = offline(text, lang, look), known = wordList([text], lang, look).known.map((x) => x.e || x).slice(0, 12), lines = (t, l) => (l.length ? `\n\n${t}\n${l.join('\n')}` : '');
    if (aiReady('write')) { const d = checkExplain(await complete({ use: 'write', json: true, prompt: explainPrompt(text, lang, off.level?.level) + '\n\n' + wrapData('課文', text), signal: ctx?.signal }), text); return { message: d.meaning + lines('句型', d.points.map((p) => `- ${p.form}：${p.note}`)) + lines('單字', d.words.map((w) => `- ${w.w}${w.r ? `（${w.r}）` : ''}：${w.m}`)), data: d }; }
    const none = !off.patterns.length && !known.length; return { message: (none ? '還沒接上模型，句型和單字表裡也查不到這段的內容。' : '還沒接上模型，先列出查得到的：') + lines('句型', off.patterns.map((p) => `- ${p.form}：${p.note}`)) + lines('單字', known.map((w) => `- ${w.w}${w.r ? `（${w.r}）` : ''}：${w.m}`)), data: { patterns: off.patterns, words: known } };
  },
  change_class(a) { const o = classOn(a), at = `${fmtDate(o.startAt)} ${timeOf(o.startAt)} 的「${o.event.title}」`; if (a.cancel) { cancelClass(o); return { message: `${at}停課，其他週照常`, ids: [o.event.id], open: '#/academy/timetable' }; } const m = moved(o, a); moveClass(o, m); return { message: `${at}改到 ${fmtDate(m.date)} ${m.from}–${m.to}${m.room ? `，${m.room}` : ''}，只改這一堂`, ids: [o.event.id], open: '#/academy/timetable' }; },
  'change_class:preview': (a) => { const o = classOn(a), m = moved(o, a), was = `${fmtDate(o.startAt)} ${timeOf(o.startAt)}–${timeOf(o.endAt)} ${o.event.location || ''}`; return [{ title: `${o.event.title}（只有這一堂）`, before: was.trim(), after: a.cancel ? '停課' : `${fmtDate(m.date)} ${m.from}–${m.to} ${m.room ?? o.event.location ?? ''}`.trim() }]; },
  log_grade(a) { const c = mustCourse(a.course), max = a.max || 100; if (!Number.isFinite(+a.score)) throw new Error('分數要是數字'); addGrade(c.id, { title: a.title || '成績', score: +a.score, max, weight: a.weight ?? null }); return { message: `記下「${c.title}」${a.title || ''} ${a.score} 分，平均 ${gradeOf(store.peek(c.id))}`, ids: [c.id], open: link('course', c.id) }; },
  today_study(a = {}) {
    const date = a.date ? when(a.date).date : today(), T = date === today(), cls = classesOn(date), work = assignments().filter((t) => t.due && t.due <= addDays(date, 7)), e = exams()[0], due = mistakes({ due: true }).length, cards = cardsDue(), next = T ? nextUp()[0] : null, day = fmtRelDay(date);
    return { message: [weekLabel(date), cls.length ? `${day}有 ${cls.length} 堂課：${cls.map(sayClass).join('、')}` : `${day}沒有課`, work.length ? `要交的作業：${work.slice(0, 5).map((t) => `${t.title}（${fmtRelDay(t.due)}）`).join('、')}` : '七天內沒有要交的作業', e && `最近的考試：${e.title}，${daysTo(e) ? `還有 ${daysTo(e)} 天` : '就是今天'}`, T && (cards || due) && `今天要複習：${[cards && `${cards} 張卡片`, due && `${due} 題錯題`].filter(Boolean).join('、')}`, next && `接著讀：${next.title}（${next.sub}）`].filter(Boolean).join('\n'), data: { date, classes: cls.map((o) => ({ title: o.event.title, startAt: o.startAt, endAt: o.endAt, room: o.event.location, cancelled: isOff(o) })), assignments: work.map((t) => ({ id: t.id, title: t.title, due: t.due, course: courseOf(t)?.title || null })), exam: e ? { id: e.id, title: e.title, date: examDate(e), days: daysTo(e) } : null, mistakes: due, cards, next: next ? { title: next.title, sub: next.sub } : null }, open: '#/academy' };
  },
  study_report(a = {}) { const r = weekReport(a.date ? when(a.date).date : today()), l = reportParts(r); return { message: l.length ? `${fmtDate(r.from, { week: false })} – ${fmtDate(r.to, { week: false })}\n` + l.map((p) => `\n${p.title}\n${p.lines.map((x) => '- ' + x).join('\n')}`).join('\n') : '這一週還沒有讀書紀錄。', data: { from: r.from, to: r.to, minutes: r.time.total, courses: r.time.list.map((x) => ({ name: x.name, minutes: x.minutes })), assignments: r.work.length, papers: r.papers.length }, open: '#/academy/report?d=' + r.from }; }
};
export async function run(name, args = {}, ctx = {}) { return RUN[name](args || {}, ctx); }

// ---------- 不用模型也聽得懂的說法 ----------
const langIn = (t) => (/日文|日語|日檢|JLPT|\bN[1-5]\b/i.test(t) ? 'ja' : /韓文|韓語|韓檢|TOPIK/i.test(t) ? 'ko' : /英文|英語|多益|托福|雅思|TOEIC|TOEFL|IELTS/i.test(t) ? 'en' : null), levelIn = (t) => t.match(/N[1-5]/i)?.[0].toUpperCase() || t.match(/([1-6])\s*級/)?.[1] || (t.match(/([一二三四五六])\s*級/) && String(num(t.match(/([一二三四五六])\s*級/)[1]))) || t.match(/TOPIK\s*([1-6])/i)?.[1] || t.match(/\b(A2|B1|B2|C1)\b/i)?.[1].toUpperCase();
/** 「十題」「5 題」「五道英文文法題」→ 幾題；「第三題」不是數量 */
const countIn = (t) => { const m = new RegExp(`(?:^|[^第\\d一二兩三四五六七八九十])(${QTY})\\s*(?:[道個]?\\s*題|[道個]\\s*[^，,。\\d]{0,12}題)`).exec(t); return m ? num(m[1]) : 0; };
const SKILL_WORDS = { vocab: /單字|詞彙|字彙|生字|語彙/, grammar: /文法|語法|句型/, reading: /閱讀|讀解/, listening: /聽力|聽解/ };
const skillIn = (t) => TESTABLE.find((k) => SKILL_WORDS[k]?.test(t) || t.includes(SKILLS[k].name)), courseIn = (t) => courses().find((c) => t.includes(c.title)) || courses().find((c) => c.title.length > 2 && t.includes(c.title.slice(0, 2))) || null;
// 說到考試，但要記的是準備、報名、考完之後的事，不是考試那一天
const AROUND_EXAM = /準備|複習|讀書|[讀念唸看]完|範圍|考完|考後|之後|衝刺|講義|筆記|報名|繳費|放榜|成績|查榜|退選|倒推|[回逆反]推|往回|倒著/;
// 「用這則筆記出題考我」「拿遺忘曲線出五題」
const FROM_NOTE = new RegExp(`^(?:請|麻煩|幫我)*(?:用|拿|從|根據|依照|照|把)(.{1,40}?)(?:裡面?|的內容)?(?:來)?(?:出|做成|變成|考)\\s*(?:(?:\\d+|${QTY})\\s*)?(?:[題道](?:題目)?|題目|考題|練習題|測驗題?)(?:來)?(?:考考?我|給我(?:做|寫|練習)?)?$`);
const DATE = /(?:(?:下下個|下個|這個|本)月\s*(?:底|\d{1,2}\s*[日號]?)|\d{1,2}\s*號|\d{4}\s*[-/.年]\s*\d{1,2}\s*[-/.月]\s*\d{1,2}\s*[日號]?|(?:下下|下|這|本)?(?:個)?(?:週|星期|禮拜)[一二三四五六日天]|\d{1,2}\s*[/月]\s*\d{1,2}\s*[日號]?|大後天|今天|明天|後天|(?:上午|下午|早上|晚上|中午)?\s*(?:\d{1,2}|[一二兩三四五六七八九十]{1,3})\s*(?:點半?|:\d{2})(?:\d{1,2}分)?)(?:\s*[之以]?前(?![面後言]))?/g, bare = (t, more) => t.replace(DATE, '').replace(more, '').replace(/^[的要有，,、：:\s]+|[的，,、。：:\s]+$/g, '').trim();
/** 「統計學這週的課」沒說星期幾：那一週只有一堂的話就是那一堂 */
const onlyClass = (c, t) => { const r = parseWhen(t, nlContext())?.range; if (!r?.from) return null; const l = []; for (let d = r.from; d <= r.to; d = addDays(d, 1)) if (d >= today()) l.push(...classesOn(d).filter((o) => o.event.courseId === c.id && !isOff(o)).map(() => d)); return l.length === 1 ? { date: l[0] } : null; };
const found = (t) => { const w = parseWhen(t, nlContext()); return w?.date && !w.recurrence ? w : null; }, asks = (t) => /[嗎呢？?]$|什麼|幾天|幾點|哪|怎麼|為什麼/.test(t);

// 「新增一門課：線性代數，每週二第 3-4 節，教室 A101」：名稱、星期、節次、教室、老師一次讀進來
const NEW_COURSE = /^(?:請|麻煩|幫我|我要)*(?:新增|加入|加|建立|開)(?:上)?(?:一?[門個堂])?(?:新的?)?(?:科目|課程|課)\s*[：:，,\s]\s*/, HAN = '[一二三四五六七八九十]{1,2}', PERIOD = '(?:\\d{1,2}|[A-Z]|' + HAN + ')', DAYS = /((?:週|周|星期|禮拜)[一二三四五六日天])((?:\s*[、,和跟及]?\s*(?:週|周|星期|禮拜)?[一二三四五六日天](?![節\d]))+)/;
/** 換成課表那一套讀得懂的寫法：節次用數字，拿掉「每」「教室」「老師是」這些提示字 */
const plainLine = (s) => s.replace(/每(?=週|周|星期|禮拜)/g, '').replace(/上課(?:時間)?[是在：:]?/g, '')
  .replace(new RegExp(`第?\\s*(${PERIOD})\\s*(?:節)?\\s*(?:[-–—~～至到、,和]\\s*第?\\s*(${PERIOD}))?\\s*節(?:課)?`), (_, a, b) => { const n = (x) => (/^[一二三四五六七八九十]+$/.test(x) ? num(x) : x), two = !b && /^[一二三四五六七八九]{2}$/.test(a); return two ? `第${num(a[0])}-${num(a[1])}節 ` : `第${n(a)}${b ? '-' + n(b) : ''}節 `; })
  .replace(/(?:老師|教授|講師)\s*(?:是|：|:)?\s*([\u4e00-\u9fff]{2,4})(?=$|[\s，,。])/, ' $1老師 ').replace(/(?:在|上課)?(?:教室|地點)\s*(?:是|在|：|:)?\s*(?=[A-Za-z]{0,4}[- ]?\d)/g, ' ').replace(/(\s|，|,)在(?=[A-Za-z]{1,4}[- ]?\d)/g, '$1');
/** 沒有寫節次、寫的是幾點：「每週二下午兩點到四點」 */
function byClock(s) { const w = parseWhen(s, nlContext()), days = w?.recurrence?.byWeekday || (w?.date && [weekday(w.date)]); if (!w?.time || !days?.length || !/週|周|星期|禮拜/.test(s)) return []; const to = w.end || minsToTime(Math.min(1439, mins(w.time) + 60)); return days.map((day) => ({ day, from: w.time, to, parity: 'every' })); }
/** 「我這學期有修經濟學」「加一門日文課」「線性代數在」→ 只留科目的名字 */
const courseName = (s) => s.replace(/^(?:我|(?:這|下)(?:個)?學期|有|要|想)+(?:修|選|上)了?(?:一?[門堂個])?|^(?:多?加|新增|多)一?[門堂個]/, '').replace(/^(.{2,})課$/, '$1').trim() || s;
function courseSaid(t) {
  if (asks(t) || t.length > 90) return null; const lead = NEW_COURSE.exec(t)?.[0] || '', body = plainLine(t.slice(lead.length)), days = DAYS.exec(body);
  const lines = days ? [days[1], ...[...days[2].matchAll(/[一二三四五六日天]/g)].map((x) => '週' + x[0])].map((d) => body.replace(days[0], d)) : [body], read = lines.map((l) => readLine(l)).filter(Boolean), one = read[0];
  if (one?.title && (lead || /節/.test(body))) return { args: { title: (lead ? one.title : courseName(one.title)).replace(/^(.{2,})(?:是)?在$/, '$1'), ...(one.teacher && { teacher: one.teacher.replace(/^(.{2,})老師$/, '$1') }), ...(one.room && { room: one.room }), classes: read.map((s) => ({ day: s.day, from: s.from, to: s.to, parity: s.parity || 'every', room: s.room || '' })) }, score: 0.95 };
  if (!lead) return null; const [name, ...rest] = body.split(/[，,。\n]/).map((x) => x.trim()).filter(Boolean); if (!name || name.length > 30) return null;
  const more = ' ' + rest.join(' ') + ' ', room = /\s([A-Za-z]{1,4}[- ]?\d{2,4}[A-Za-z]?|[\u4e00-\u9fff]{1,6}(?:教室|大樓|樓|館|廳)\s?[A-Z]?\d{0,4})\s/.exec(more)?.[1], teacher = /([\u4e00-\u9fff]{1,4})\s?(?:老師|教授|講師)/.exec(more)?.[1], classes = byClock(rest.join('，'));
  return { args: { title: name, ...(teacher && { teacher }), ...(room && { room }), ...(classes.length && { classes: classes.map((c) => ({ ...c, room: room || '' })) }) }, score: 0.94 };
}
const MATCH = {
  today_study: (t) => (/(?:要|該)(?:讀|念|唸)什麼|(?:今天|明天|後天|(?:下?週|星期|禮拜)[一二三四五六日])(?:有|的)?(?:什麼|哪些|幾堂)?課(?:表)?[嗎？?]?$|接下來(?:要|該)?讀/.test(t) && t.length < 24 ? { args: found(t) ? { date: found(t).date } : {}, score: 0.94 } : null),
  study_report: (t) => (/(?:這|本|上)(?:一?週|個?禮拜|個?星期).{0,8}(?:讀|學|念|唸)了?(?:什麼|多少|多久|幾)|學習(?:週報|檔案|紀錄)/.test(t) ? { args: /上(?:一?週|個?禮拜|個?星期)/.test(t) ? { date: addDays(today(), -7) } : {}, score: 0.94 } : null),
  start_exam(t) { if (!/模擬考|模考/.test(t) || !/^(?:我要|幫我|來|開始|做|考|給我|打開)/.test(t) || found(t)) return null; const lang = langIn(t) || goals()[0]?.lang; return { args: { ...(lang && { lang }), ...(levelIn(t) && { level: levelIn(t) }), ...(countIn(t) && { count: countIn(t) }) }, score: 0.93, ask: lang ? [] : [{ field: 'lang', text: '考哪一種語言？', options: Object.values(LANGS).map((l) => ({ value: l.id, label: l.name })) }] }; },
  async make_quiz(t, ctx) { const book = !langIn(t) && FROM_NOTE.exec(t.trim()), got = book && !/錄音|影片|照片/.test(book[1]) && (await noteArg(book[1], 'from', ctx, '用')); if (got) return { ...got, args: { ...got.args, ...(countIn(t) && { count: countIn(t) }) }, score: 0.93 }; const n = countIn(t), lang = langIn(t), go = /^(?:請|麻煩|我要|我想|幫我|再|來|給我|隨機|出|做|練|考我)/.test(t); if (!go || !(n || /出題|練習題/.test(t))) return null; const o = !lang && [...store.all('note'), ...store.all('textbook')].find((x) => x.title?.length > 1 && t.includes(x.title)); return lang || o ? { args: { ...(lang ? { lang } : { from: o.title }), ...(levelIn(t) && lang && { level: levelIn(t) }), ...(skillIn(t) && lang && { skill: skillIn(t) }), ...(n && { count: n }) }, score: 0.93 } : null; },
  study_plan(t) { if (!/(?:排|安排|規劃|做).{0,16}(?:讀書計畫|讀書計劃|複習計畫|複習計劃|讀書時間|複習時間)/.test(t)) return null; const l = exams(), long = /(\d+|[一兩二三四五六七八九十]+)\s*(天|個?(?:星期|禮拜|週|周))的?/.exec(t.replace(/(?:一天|每天|前)\s*\d+/g, '')), span = long ? num(long[1]) * (long[2] === '天' ? 1 : 7) : 0, said = /(?:排|安排|規劃|做)(?:出|好)?(?:一?[個份])?\s*(.{2,20}?)的?(?:讀書|複習)(?:計畫|計劃|時間)/.exec(t)?.[1] || '', named = /考|檢定|測驗|口試|JLPT|TOPIK|多益|托福|雅思/.test(said) ? said.trim() : '', subject = courses().find((c) => c.title.length > 1 && t.includes(c.title)), e = l.find((x) => t.includes(x.title)) || (named ? l.find((x) => x.title.includes(named)) : null) || (subject && (l.find((x) => x.courseId === subject.id) || subject)), m = t.match(/(?:一天|每天)\s*(\d+)\s*(分鐘|分|小時)/); return { args: { ...(e && { exam: e.title }), ...(m && { minutesPerDay: +m[1] * (m[2] === '小時' ? 60 : 1) }), ...(/晚上/.test(t) && { part: 'eve' }), ...(span && { span }) }, score: 0.94, ask: e ? [] : [{ field: 'exam', text: named && l.length ? `還沒有記下「${named}」，要排哪一場？` : '要讀哪一科，或準備哪一場考試？可以直接打科目的名字。', options: [...l.slice(0, 4).map((x) => ({ value: x.title, label: `${x.title}（${fmtDate(examDate(x), { week: false })}）` })), ...courses().filter((c) => !l.some((x) => x.title.includes(c.title))).slice(0, 4).map((c) => ({ value: c.title, label: c.title }))] }] }; },
  add_exam(t) { if (asks(t) || t.length > 60 || !/考試|期中考|期末考|段考|小考|月考|週考|模擬考|檢定|會考|學測|口試|JLPT|TOPIK|多益|托福|雅思/.test(t) || AROUND_EXAM.test(t)) return null; const w = found(t); if (!w) return null; const title = bare(t, /^(?:幫我|請|我)*\s*(?:新增|記下|加)(?:一?[場個])?(?:考試)?\s*[：:]|^(?:幫我|請|我)\s*|新增|記下|倒數/g).replace(/^考(?!試|古|前|卷)/, '') || '考試', c = courseIn(t); return { args: { title, date: w.date, ...(w.time && { time: w.time }), ...(c && { course: c.title }) }, score: /考試|[中末段小月週擬]考/.test(t) ? 0.96 : 0.935 }; },
  add_assignment(t) { if (asks(t) || t.length > 80 || !/作業|功課|習題/.test(t) || !/交|截止|期限|前|新增|記下|[記紀]錄/.test(t)) return null; const w = found(t), c = courseIn(t), title = bare(t, /^(?:請|幫我)*(?:新增|記下|[記紀]錄|登記|加|記)(?:一?[份個項])?(?:新的?)?(?:作業|功課)?(?=[：:\s])|^(?:請|幫我)*(?:新增|記下|[記紀]錄)(?:作業)?|(?:之?前|以前|要|得)?(?:交|繳)(?:出去)?|截止|期限/g).trim(); if (!title && !w && !c) return { args: {}, score: 0.9, ask: [{ field: 'title', type: 'text', text: '是什麼作業？可以連期限一起說，例如「第五章習題，下週五交」' }] }; return { args: { title: title || '作業', ...(w && { due: w.date, ...(w.time && { dueTime: w.time }) }), ...(c && { course: c.title }) }, score: w || c ? 0.935 : 0.72 }; },
  change_class(t) { const c = courseIn(t); if (!c || asks(t) || !/停課|不用上|調課|改到|移到/.test(t)) return null; const [a, b] = t.replace(/停課|不用上課?/, ' ').split(/改到|移到|調到|調課到?/), w = found(a) || onlyClass(c, a); if (!w) return null; if (/停課|不用上/.test(t)) return { args: { course: c.title, date: w.date, cancel: true }, score: 0.94 }; const n = b && found(b); return n ? { args: { course: c.title, date: w.date, newDate: n.date, ...(n.time && { from: n.time }) }, score: 0.94 } : null; },
  log_grade(t) { const m = t.match(/(?:考|得|拿)了?\s*(\d{1,3}(?:\.\d)?)\s*分/), c = m && courseIn(t); return c ? { args: { course: c.title, title: t.match(/期中考|期末考|段考|小考|作業|報告/)?.[0] || '成績', score: +m[1] }, score: 0.94 } : null; },
  explain_text(t) { const m = t.match(/^(?:講解|解釋|說明)(?:一下)?(?:這段|這句|這篇)?(?:話|課文|文字|文章)?[：:\s]+([\s\S]{4,})$/); return m && language(m[1]) !== 'zh' ? { args: { text: m[1].trim() }, score: 0.94 } : null; },
  add_course: courseSaid
};
export function match(name, text) { const t = String(text || '').trim(); try { return t && MATCH[name] ? MATCH[name](t) : null; } catch { return null; } }
