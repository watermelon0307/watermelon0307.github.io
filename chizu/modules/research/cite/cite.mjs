// 引用格式：APA 7、MLA 9、Chicago 17（作者─年份）、IEEE，中文文獻照台灣常用的寫法。全部是純函式。
//   const c = makeCiter(sources, { style:'apa', zhEmph:'bold' })
//   c.cite(id, { at:'45', narrative })、c.citeMany([{ id, at }])、c.reference(id)、c.list() → [{ id, n, parts }]、c.skipped
//   結果是一段一段的文字：字串，或 { e:'要強調的字' }（西文斜體；中文粗體或斜體，各校不同，所以可以選）。用 asText、asMd、asHtml 轉出來。
// 來源：{ id, type, title, authors, editors, date, container, publisher, place, volume, issue, pages, edition, number, degree, doi, arxiv, url, accessed, lang }
import { isHan, initials, familyOf, fullName } from './names.mjs';

export const STYLES = { apa: 'APA 7', mla: 'MLA 9', chicago: 'Chicago', ieee: 'IEEE' };
export const TYPES = { article: ['期刊文章', 'file-text'], book: ['書', 'book'], chapter: ['書裡的一章', 'book-open-text'], conf: ['研討會論文', 'presentation'], thesis: ['學位論文', 'graduation-cap'], preprint: ['預印本', 'file-clock'], report: ['報告', 'clipboard-list'], news: ['新聞報導', 'newspaper'], web: ['網頁', 'globe'], video: ['影片', 'video'], interview: ['訪談', 'mic'], file: ['其他檔案', 'file'] };
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], MLA_MON = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
export const isZh = (s) => (s?.lang ? /^(?:zh|ja|ko)/i.test(s.lang) : isHan(s?.title));

// ---------- 拼句子的小工具 ----------
const E = (s) => (s ? { e: String(s) } : null), flat = (...x) => x.flat(9).filter((p) => p && (typeof p === 'string' || p.e)), tail = (ps) => { const p = ps.at(-1); return (typeof p === 'string' ? p : p?.e || '').slice(-2); };
const DONE = /[.?!。？！]”?$/, stop = (ps, mark) => (!ps.length || DONE.test(tail(ps)) ? ps : [...ps, mark]);
const say = (list, mark = '.', gap = ' ') => list.map((x) => stop(flat(x), mark)).filter((x) => x.length).flatMap((x, i) => (i ? [gap, ...x] : x));
const glue = (list, sep = ', ') => list.map((x) => flat(x)).filter((x) => x.length).flatMap((x, i) => (i ? [sep, ...x] : x));
/** 引號裡的題名。本來就有問號或驚嘆號的不再加標點 */
const quote = (t, mark = '.') => (t ? `“${t}${DONE.test(t) ? '' : mark}”` : '');
export const asText = (ps) => flat(ps).map((p) => p.e || p).join('');
const mdEsc = (s) => s.replace(/([\\*_[\]`])/g, '\\$1'), htmlEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const asMd = (ps, { bold = false } = {}) => flat(ps).map((p) => (p.e ? (bold ? `**${mdEsc(p.e)}**` : `*${mdEsc(p.e)}*`) : /^https?:\/\/\S+$/.test(p) ? p : mdEsc(p))).join('');
export const asHtml = (ps, { bold = false } = {}) => flat(ps).map((p) => (p.e ? (bold ? `<b>${htmlEsc(p.e)}</b>` : `<i>${htmlEsc(p.e)}</i>`) : htmlEsc(p))).join('');

// ---------- 欄位 ----------
const ymd = (d) => { const m = String(d || '').match(/^(\d{1,4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/); return m ? { y: String(+m[1]), m: +m[2] || 0, d: +m[3] || 0 } : null; };
export const yearOf = (s) => ymd(s?.date)?.y || '';
const range = (p, zh) => String(p || '').trim().replace(/\s*(?:--|[-–—~～])\s*/g, zh ? '-' : '–'), pp = (p) => (/[–,]/.test(range(p)) ? 'pp. ' : 'p. ') + range(p);
export const doiUrl = (d) => { const s = String(d || '').trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, ''); return s ? 'https://doi.org/' + s : ''; };
const linkOf = (s) => doiUrl(s.doi) || (s.arxiv ? doiUrl('10.48550/arXiv.' + s.arxiv) : '') || s.url || '';
const ordinal = (n) => { const x = n % 100, y = n % 10; return n + (x > 10 && x < 14 ? 'th' : y === 1 ? 'st' : y === 2 ? 'nd' : y === 3 ? 'rd' : 'th'); }, ZHN = '零一二三四五六七八九十';
const edEn = (e) => { const s = String(e || '').trim(); if (!s || s === '1') return ''; return /^\d+$/.test(s) ? `${ordinal(+s)} ed.` : /ed\b|edition/i.test(s) ? s.replace(/edition/i, 'ed.').replace(/\.\.$/, '.') : s + ' ed.'; }, edZh = (e) => { const s = String(e || '').trim(); if (!s || s === '1') return ''; return /^\d+$/.test(s) ? `第${+s <= 10 ? ZHN[+s] : s}版` : s; };
const dateEn = (s) => { const d = ymd(s.date); return !d ? '' : d.m ? `${MON[d.m - 1]}${d.d ? ' ' + d.d : ''}` : ''; }, dayEn = (v) => { const d = ymd(v); return d ? (d.m ? `${MON[d.m - 1]}${d.d ? ` ${d.d},` : ''} ${d.y}` : d.y) : ''; }, dayMla = (v) => { const d = ymd(v); return d ? [d.d || '', d.m ? MLA_MON[d.m - 1] : '', d.y].filter(Boolean).join(' ') : ''; }, dayZh = (v) => { const d = ymd(v); return d ? `${d.y}年${d.m ? d.m + '月' : ''}${d.d ? d.d + '日' : ''}` : ''; }, dayIeee = (v) => { const d = ymd(v); return d ? `${d.m ? MLA_MON[d.m - 1] + ' ' : ''}${d.d ? d.d + ', ' : ''}${d.y}` : ''; };
const DATED = new Set(['web', 'news', 'video', 'interview']), whole = (t) => ['book', 'thesis', 'report', 'web', 'video', 'preprint', 'file'].includes(t);
const who = (s) => (s.authors?.length ? s.authors : s.type !== 'chapter' && s.editors?.length ? s.editors : []), byEd = (s) => !s.authors?.length && s.type !== 'chapter' && !!s.editors?.length;
const sameName = (s, x) => !!x && who(s).length === 1 && familyOf(who(s)[0]) === x, etal = (s) => !!s.more;
const DEG = { phd: ['Doctoral dissertation', 'PhD diss.', 'Ph.D. dissertation', '博士論文'], master: ['Master’s thesis', 'Master’s thesis', 'M.S. thesis', '碩士論文'] }, deg = (s) => DEG[s.degree === 'master' ? 'master' : 'phd'];

// ---------- 作者 ----------
const inv = (a, short) => (a.literal ? a.literal : [a.family, short ? initials(a.given) : a.given, a.suffix].filter(Boolean).join(', ')), fwd = (a, short) => (a.literal ? a.literal : [short ? initials(a.given) : a.given, a.family].filter(Boolean).join(' ') + (a.suffix ? ', ' + a.suffix : ''));
const and = (l, word, oxford = true) => (l.length < 2 ? l.join('') : l.length === 2 ? l.join(` ${word} `) : `${l.slice(0, -1).join(', ')}${oxford ? ',' : ''} ${word} ${l.at(-1)}`);
function apaNames(l, more) { const n = l.map((a) => inv(a, true)); if (more && n.length < 20) return n.join(', ') + ', et al.'; if (n.length === 1) return n[0]; if (n.length <= 20) return `${n.slice(0, -1).join(', ')}, & ${n.at(-1)}`; return `${n.slice(0, 19).join(', ')}, . . . ${n.at(-1)}`; }
const mlaNames = (l, more) => (l.length === 1 && !more ? inv(l[0]) : l.length === 2 && !more ? `${inv(l[0])}, and ${fwd(l[1])}` : `${inv(l[0])}, et al.`);
function chiNames(l, more) { const n = l.map((a, i) => (i ? fwd(a) : inv(a))); if (more || n.length > 10) return `${n.slice(0, 7).join(', ')}, et al.`; return n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')}, and ${n.at(-1)}`; }
const ieeeNames = (l, more) => { const n = l.map((a) => fwd(a, true)); return more || n.length > 6 ? `${n[0]} et al.` : and(n, 'and'); };
const zhNames = (l, more) => l.map(fullName).join('、') + (more ? '等人' : '');

// ---------- 書目：西文 ----------
const EN = {
  apa(s, year) {
    const names = who(s), t = s.title, d = DATED.has(s.type) && dateEn(s) ? `${year}, ${dateEn(s)}` : year, date = `(${d})`, lead = names.length ? [apaNames(names, etal(s)) + (byEd(s) ? ` (${names.length > 1 ? 'Eds.' : 'Ed.'})` : '')] : null, link = linkOf(s), end = (x) => flat(x, link ? [' ', link] : ''), v = [E(s.container), s.volume && [', ', E(s.volume), s.issue && `(${s.issue})`], !s.volume && s.issue && `, (${s.issue})`, s.pages && `, ${range(s.pages)}`, !s.pages && s.number && `, Article ${s.number}`];
    const head = (title) => (lead ? [lead, date, title] : [title, date]), pub = sameName(s, s.publisher) ? '' : s.publisher, site = sameName(s, s.container) ? '' : s.container;
    if (s.type === 'article' || s.type === 'news') return end(say([...head(t), v]));
    if (s.type === 'chapter' || s.type === 'conf') { const eds = s.editors?.length ? `${and(s.editors.map((a) => fwd(a, true)), '&')} (${s.editors.length > 1 ? 'Eds.' : 'Ed.'}), ` : '', br = glue([edEn(s.edition), s.pages && pp(s.pages)]); return end(say([...head(t), s.container && ['In ', eds, E(s.container), br.length && [' (', br, ')']], s.publisher])); }
    if (s.type === 'thesis') return end(say([...head([E(t), ` [${[deg(s)[0], s.publisher].filter(Boolean).join(', ')}]`]), s.container]));
    if (s.type === 'preprint') return end(say([...head([E(t), s.arxiv && ` (arXiv:${s.arxiv})`]), s.arxiv ? 'arXiv' : s.container || s.publisher]));
    if (s.type === 'video') return end(say([...head([E(t), ' [Video]']), s.container || s.publisher]));
    if (s.type === 'web') return end(say([...head(E(t)), site || pub]));
    const br = glue([edEn(s.edition), s.type === 'report' && s.number && `Report No. ${s.number}`, s.volume && `Vol. ${s.volume}`]); return end(say([...head([E(t), br.length && [' (', br, ')']]), pub]));
  },
  mla(s) {
    const names = who(s), bare = (u) => u.replace(/^https?:\/\/(?!doi\.org)/, ''), link = bare(linkOf(s)), lead = names.length ? mlaNames(names, etal(s)) + (byEd(s) ? `, ${names.length > 1 ? 'editors' : 'editor'}` : '') : '', day = dayMla(s.date), seen = !linkOf(s) || !s.accessed || (s.date && !['web', 'video'].includes(s.type)) ? '' : `Accessed ${dayMla(s.accessed)}`, eds = s.editors?.length && !byEd(s) ? `edited by ${and(s.editors.map((a) => fwd(a)), 'and')}` : '';
    if (s.type === 'interview') return say([lead || s.title, 'Interview', ['Conducted by the author', day && `, ${day}`]]);
    if (s.type === 'thesis') return say([lead, E(s.title), yearOf(s), glue([s.publisher, deg(s)[1].replace('diss.', 'dissertation')]), glue([E(s.container), link])]);
    if (['book', 'report', 'file'].includes(s.type)) return say([lead, E(s.title), glue([edEn(s.edition), s.volume && `vol. ${s.volume}`, sameName(s, s.publisher) ? '' : s.publisher, yearOf(s), link]), seen]);
    return say([lead, quote(s.title), glue([E(s.type === 'preprint' && s.arxiv ? 'arXiv' : s.container || (s.type === 'web' ? s.publisher : '')), eds, edEn(s.edition), s.volume && `vol. ${s.volume}`, s.issue && `no. ${s.issue}`, ['chapter', 'conf'].includes(s.type) && s.publisher, day, s.pages && pp(s.pages), link]), seen]);
  },
  chicago(s, year) {
    const names = who(s), link = linkOf(s), lead = names.length ? chiNames(names, etal(s)) + (byEd(s) ? `, ${names.length > 1 ? 'eds.' : 'ed.'}` : '') : '', house = s.publisher && !sameName(s, s.publisher) ? (s.place ? `${s.place}: ${s.publisher}` : s.publisher) : '', head = (t) => (lead ? [lead, year, t] : [t, year]), day = dayEn(s.date), seen = s.accessed && !s.date ? `Accessed ${dayEn(s.accessed)}` : '';
    if (s.type === 'article') return say([...head(quote(s.title)), [E(s.container), s.volume && ` ${s.volume}`, s.issue && (s.volume ? ` (${s.issue})` : `, no. ${s.issue}`), s.pages && `: ${range(s.pages)}`], link]);
    if (s.type === 'news') return say([...head(quote(s.title)), glue([E(s.container), dateEn(s)]), link]);
    if (s.type === 'chapter' || s.type === 'conf') return say([...head(quote(s.title)), s.container && ['In ', E(s.container), s.editors?.length && `, edited by ${and(s.editors.map((a) => fwd(a)), 'and')}`, s.pages && `, ${range(s.pages)}`], edEn(s.edition), house, link]);
    if (s.type === 'thesis') return say([...head(quote(s.title)), glue([deg(s)[1], s.publisher]), link]);
    if (s.type === 'web') return say([...head(quote(s.title)), sameName(s, s.container) ? '' : s.container || house, dateEn(s) && day, seen, link]);
    if (s.type === 'video') return say([...head(quote(s.title)), glue([`${s.container ? s.container + ' v' : 'V'}ideo`, dateEn(s) && day]), link]);
    if (s.type === 'interview') return say([...head(['Interview by the author', dateEn(s) && `, ${dateEn(s)}`])]);
    if (s.type === 'preprint') return say([...head(quote(s.title)), s.arxiv ? `Preprint, arXiv:${s.arxiv}` : ['Preprint', s.container && `, ${s.container}`], link]);
    return say([...head([E(s.title), s.volume && `, vol. ${s.volume}`]), edEn(s.edition), house, link]);
  },
  ieee(s) {
    const names = who(s), lead = names.length ? ieeeNames(names, etal(s)) + (byEd(s) ? `, ${names.length > 1 ? 'Eds.' : 'Ed.'}` : '') : '', doi = doiUrl(s.doi).replace('https://doi.org/', ''), d = ymd(s.date), when = d ? `${d.m ? MLA_MON[d.m - 1] + ' ' : ''}${d.y}` : '', house = [s.place, s.publisher].filter(Boolean).join(': '), net = doi ? `doi: ${doi}` : '', online = !doi && s.url ? [s.accessed && `Accessed: ${dayIeee(s.accessed)}. `, s.type === 'video' ? '[Online Video]' : '[Online]', `. Available: ${s.url}`] : '', fin = (x) => { const a = stop(flat(x), '.'); return online ? [...a, ' ', ...flat(online)] : a; }, t = (mark = ',') => quote(s.title, mark);
    const after = (list) => flat(lead && [lead, ', '], t(), ' ', glue(list));
    if (s.type === 'article' || s.type === 'news') return fin(after([E(s.container), s.volume && `vol. ${s.volume}`, s.issue && `no. ${s.issue}`, s.pages && pp(s.pages), !s.pages && s.number && `Art. no. ${s.number}`, s.type === 'news' && d ? dayIeee(s.date) : when, net]));
    if (s.type === 'conf') return fin(after([s.container && ['in ', E(s.container)], s.place, when, s.pages && pp(s.pages), net]));
    if (s.type === 'chapter') return fin([lead && [lead, ', '], t(), ' in ', glue([E(s.container), edEn(s.edition), s.editors?.length && `${and(s.editors.map((a) => fwd(a, true)), 'and')}, ${s.editors.length > 1 ? 'Eds.' : 'Ed.'}`]), house && [/\.$/.test(edEn(s.edition)) && !s.editors?.length ? ' ' : '. '.slice(s.editors?.length ? 1 : 0), house], ', ', glue([yearOf(s), s.pages && pp(s.pages), net])]);
    if (s.type === 'thesis') return fin(after([deg(s)[2], s.publisher, s.place, yearOf(s), net]));
    if (s.type === 'preprint') return fin(after([yearOf(s), s.arxiv ? `arXiv:${s.arxiv}` : s.container, net]));
    if (s.type === 'web') return flat(say([lead, quote(s.title), s.container || s.publisher]), online && [' ', online]);
    if (s.type === 'video') return flat(say([lead, E(s.title)]), d && [' (', dayIeee(s.date), ').'], online && [' ', online]);
    if (s.type === 'interview') return fin([lead || s.title, ', private communication', when && `, ${when}`]);
    if (s.type === 'report') return fin(after([sameName(s, s.publisher) ? '' : house, s.number && `Rep. ${s.number}`, when, net]));
    return fin([lead && [lead, ', '], glue([E(s.title), edEn(s.edition)]), house && [edEn(s.edition) ? ' ' : '. ', house], [', ', glue([yearOf(s), net])]]);
  }
};

// ---------- 書目：中文 ----------
const cn = (list) => say(list, '。', ''), wrap = (a, x, b) => (x ? `${a}${x}${b}` : '');
const ZH = {
  apa(s, year) {
    const names = who(s), lead = names.length ? zhNames(names, etal(s)) + (byEd(s) ? '（主編）' : '') : '', d = ymd(s.date), date = `（${DATED.has(s.type) && d?.m ? dayZh(s.date).replace(d.y, year) : year}）`, link = linkOf(s), end = (x) => flat(x, link), head = (t) => (lead ? [[lead, date], t] : [[t, date]]), pub = sameName(s, s.publisher) ? '' : s.publisher, br = (...x) => { const l = x.filter(Boolean); return l.length ? `（${l.join('，')}）` : ''; }, pg = s.pages && `頁 ${range(s.pages, true)}`;
    if (s.type === 'article' || s.type === 'news') return end(cn([...head(s.title), glue([E(s.container), s.volume || s.issue ? [E(s.volume), s.issue && `（${s.issue}）`] : '', s.pages && range(s.pages, true)], '，')]));
    if (s.type === 'chapter' || s.type === 'conf') return end(cn([...head(s.title), s.container && ['載於', s.editors?.length && `${zhNames(s.editors)}（主編），`, E(s.container), br(edZh(s.edition), pg)], s.publisher]));
    if (s.type === 'thesis') return end(cn([...head([E(s.title), `〔${[deg(s)[3], s.publisher].filter(Boolean).join('，')}〕`]), s.container]));
    if (s.type === 'video') return end(cn([...head([E(s.title), '〔影片〕']), s.container || s.publisher])); if (s.type === 'web') return end(cn([...head(E(s.title)), sameName(s, s.container) ? '' : s.container || pub]));
    if (s.type === 'preprint') return end(cn([...head([E(s.title), s.arxiv && `（arXiv:${s.arxiv}）`]), s.arxiv ? 'arXiv' : s.container]));
    return end(cn([...head([E(s.title), br(edZh(s.edition), s.type === 'report' && s.number && `報告編號 ${s.number}`)]), pub]));
  },
  mla(s) {
    const names = who(s), lead = names.length ? (names.length > 2 || etal(s) ? fullName(names[0]) + '等' : zhNames(names)) + (byEd(s) ? '編' : '') : '', y = DATED.has(s.type) ? dayZh(s.date) : yearOf(s), link = linkOf(s), pg = s.pages && `頁 ${range(s.pages, true)}`;
    if (s.type === 'interview') return cn([lead || s.title, '訪談', glue(['作者訪問', dayZh(s.date)], '，')]); if (s.type === 'thesis') return cn([lead, `《${s.title}》`, glue([s.publisher, deg(s)[3], y, link], '，')]);
    if (['book', 'report', 'file'].includes(s.type)) return cn([lead, `《${s.title}》`, glue([edZh(s.edition), sameName(s, s.publisher) ? '' : s.publisher, y, link], '，')]);
    return cn([lead, `〈${s.title}〉`, glue([wrap('《', s.arxiv && s.type === 'preprint' ? 'arXiv' : s.container, '》'), s.editors?.length && s.type === 'chapter' && `${zhNames(s.editors)}編`, s.volume && `第 ${s.volume} 卷`, s.issue && `第 ${s.issue} 期`, ['chapter', 'conf'].includes(s.type) && s.publisher, y, pg, link], '，')]);
  },
  chicago(s, year) {
    const names = who(s), lead = names.length ? zhNames(names, etal(s)) + (byEd(s) ? '編' : '') : '', head = (t) => (lead ? [lead, year, t] : [t, year]), link = linkOf(s), house = s.publisher && !sameName(s, s.publisher) ? (s.place ? `${s.place}：${s.publisher}` : s.publisher) : '', pg = s.pages && `頁 ${range(s.pages, true)}`, d = ymd(s.date);
    if (s.type === 'article') return cn([...head(`〈${s.title}〉`), [wrap('《', s.container, '》'), s.volume, s.issue && `（${s.issue}）`, s.pages && `：${range(s.pages, true)}`], link]);
    if (s.type === 'chapter' || s.type === 'conf') return cn([...head(`〈${s.title}〉`), glue([s.container && ['收入', s.editors?.length && `${zhNames(s.editors)}編，`, `《${s.container}》`], pg], '，'), edZh(s.edition), house, link]);
    if (s.type === 'thesis') return cn([...head(`〈${s.title}〉`), glue([s.publisher, deg(s)[3]], '，'), link]); if (s.type === 'interview') return cn([...head(glue(['作者訪談', d?.m && dayZh(s.date)], '，'))]);
    if (DATED.has(s.type) || s.type === 'preprint') return cn([...head(`〈${s.title}〉`), s.type === 'news' ? wrap('《', s.container, '》') : sameName(s, s.container) ? '' : s.container || (s.arxiv ? `arXiv:${s.arxiv}` : ''), d?.m && dayZh(s.date), !s.date && s.accessed && `${dayZh(s.accessed)}查閱`, link]);
    return cn([...head(`《${s.title}》`), edZh(s.edition), house, link]);
  },
  ieee(s) {
    const names = who(s), lead = names.length ? (names.length > 6 || etal(s) ? fullName(names[0]) + '等' : zhNames(names)) + (byEd(s) ? '編' : '') : '', link = linkOf(s), pg = s.pages && `頁 ${range(s.pages, true)}`, y = DATED.has(s.type) ? dayZh(s.date) : yearOf(s), v = [s.volume && `第 ${s.volume} 卷`, s.issue && `第 ${s.issue} 期`];
    if (s.type === 'interview') return cn([glue([lead || s.title, '私人訪談', dayZh(s.date)], '，')]); const big = ['book', 'report', 'file'].includes(s.type), t = big ? E(s.title) : `「${s.title}」`;
    return cn([glue([lead, t, ...(big ? [edZh(s.edition), s.place && s.publisher ? `${s.place}：${s.publisher}` : s.publisher] : s.type === 'thesis' ? [deg(s)[3], s.publisher] : [E(s.container), ...v, ['chapter', 'conf'].includes(s.type) && s.publisher, s.arxiv && `arXiv:${s.arxiv}`]), pg, y, link], '，')]);
  }
};

// ---------- 整份：編號、同作者同年加 a b c、排序 ----------
const strokes = (() => { try { return new Intl.Collator('zh-Hant-u-co-stroke', { numeric: true }); } catch { return new Intl.Collator('zh-Hant'); } })(), abc = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const keyOf = (s) => who(s).map((a) => (a.literal ? a.literal.replace(/^(?:the|a|an) /i, '') : [a.family, a.given].join(' '))).join(' ') || String(s.title || '').replace(/^(?:the|a|an) /i, '');
function order(a, b) { const x = isHan(keyOf(a)), y = isHan(keyOf(b)); if (x !== y) return x ? -1 : 1; const c = x ? strokes : abc; return c.compare(keyOf(a), keyOf(b)) || (yearOf(a) || '9999').localeCompare(yearOf(b) || '9999') || c.compare(a.title || '', b.title || ''); }
const short = (t) => { const s = String(t || ''); if (isHan(s)) return s.split(/[：:—？?]/)[0].slice(0, 16); const w = s.split(/[:?]\s*/)[0].split(' '); return w.length > 5 ? w.slice(0, 4).join(' ') : w.join(' '); };

export function makeCiter(list, { style = 'apa', zhEmph = 'bold' } = {}) {
  const by = new Map(list.filter(Boolean).map((s) => [s.id, s])), all = [...by.values()], num = new Map(all.map((s, i) => [s.id, i + 1])), letters = new Map(), extra = new Map(), sorted = all.slice().sort(order);
  // APA、Chicago：作者與年份都一樣的加 a、b、c；作者不同卻縮成一樣的，多寫幾位到分得出來
  if (style === 'apa' || style === 'chicago') { const group = (fn) => { const m = new Map(); for (const s of sorted) { const k = fn(s); (m.get(k) || m.set(k, []).get(k)).push(s); } return [...m.values()].filter((g) => g.length > 1); }, full = (s) => who(s).map((a) => familyOf(a) + '|' + initials(a.given)).join('&') || s.title, cap = style === 'apa' ? 3 : 4;
    for (const g of group((s) => full(s) + '#' + (yearOf(s) || 'nd'))) g.forEach((s, i) => letters.set(s.id, 'abcdefghijklmnopqrstuvwxyz'[i] || String(i)));
    for (const g of group((s) => (who(s).length >= cap ? familyOf(who(s)[0]) + '#' + yearOf(s) : s.id))) { if (new Set(g.map(full)).size < 2) continue; for (const s of g) { const mine = who(s).map(familyOf), rest = g.filter((o) => full(o) !== full(s)).map((o) => who(o).map(familyOf)); let n = 1; while (n < mine.length && rest.some((r) => r.slice(0, n).join() === mine.slice(0, n).join())) n++; if (n > 1) extra.set(s.id, n); } } }
  // 同姓不同人：文中也要寫名字的縮寫（APA）；同一位作者好幾份：MLA 要加短題名
  const clash = new Set(); { const m = new Map(); for (const s of all) { const a = who(s)[0]; if (a?.family) { const k = a.family; m.set(k, (m.get(k) || new Set()).add(initials(a.given))); } } for (const [k, v] of m) if (v.size > 1) clash.add(k); }
  const works = new Map(); for (const s of all) { const k = who(s).map(familyOf).join('&'); if (k) works.set(k, (works.get(k) || 0) + 1); }
  const yr = (s) => (yearOf(s) ? yearOf(s) + (letters.get(s.id) || '') : (isZh(s) ? '無日期' : 'n.d.') + (letters.has(s.id) ? '-' + letters.get(s.id) : ''));

  function label(s, narrative) {                                                   // 文中引用裡的作者
    const l = who(s), zh = isZh(s), name = (a) => (style === 'apa' && a.family && clash.has(a.family) && a === l[0] ? `${initials(a.given)} ${a.family}` : familyOf(a)); if (!l.length) { const t = short(s.title); return zh ? (style === 'apa' ? (whole(s.type) ? E(t) : `「${t}」`) : whole(s.type) ? `《${t}》` : `〈${t}〉`) : whole(s.type) && !(s.type === 'web' && style !== 'apa') ? E(t) : `“${t}${narrative || style !== 'apa' ? '' : ','}”`; }
    if (zh || isHan(familyOf(l[0]))) { const many = style === 'chicago' ? 4 : 3; if (l.length >= many || etal(s)) { const n = extra.get(s.id) || 1; return l.slice(0, n).map(name).join('、') + (style === 'apa' ? '等人' : '等'); } return l.map(name).join('、'); }
    const many = style === 'chicago' ? 4 : 3, word = style === 'apa' && !narrative ? '&' : 'and'; if (l.length >= many || etal(s)) { const n = extra.get(s.id) || 1; return n >= l.length ? and(l.map(name), word) : n > 1 ? `${l.slice(0, n).map(name).join(', ')}, et al.` : `${name(l[0])} et al.`; } return and(l.map(name), word);
  }
  const place = (at, zh) => { const s = String(at || '').trim(); if (!s) return ''; if (!/^[\d\s,–—-]+$/.test(s)) return s; if (style === 'mla' || style === 'chicago') return range(s, zh); return zh ? `頁 ${range(s, true)}` : pp(s); };
  function inner(s, { at } = {}) {
    const zh = isZh(s), p = place(at, zh), l = flat(label(s)); if (style === 'ieee') return [`[${num.get(s.id)}${p ? `${zh ? '，' : ', '}${p}` : ''}]`];
    if (s.type === 'interview' && style === 'apa') return zh ? [`${zhNames(who(s)) || s.title}，個人訪談${s.date ? '，' + dayZh(s.date) : ''}`] : [`${who(s).length ? and(who(s).map((a) => fwd(a, true)), '&') : s.title}, personal communication${s.date ? ', ' + dayEn(s.date) : ''}`];
    if (style === 'mla') { const many = works.get(who(s).map(familyOf).join('&')) > 1, t = many && who(s).length ? [zh ? '，' : ', ', zh ? (whole(s.type) ? `《${short(s.title)}》` : `〈${short(s.title)}〉`) : whole(s.type) && s.type !== 'web' ? E(short(s.title)) : `“${short(s.title)}”`] : ''; return flat(l, t, p && ' ' + p); }
    if (style === 'chicago') return flat(l, yearOf(s) ? ' ' : zh ? '，' : ', ', yr(s), p && (zh ? '，' : ', ') + p); return flat(l, /[,”]$/.test(tail(l)) && !zh && !who(s).length && !l[0].e ? ' ' : zh ? '，' : ', ', yr(s), p && (zh ? '，' : ', ') + p);
  }
  const shell = (ps, zh) => (style === 'ieee' ? ps : [zh ? '（' : '(', ...ps, zh ? '）' : ')']);
  function cite(id, { at, narrative } = {}) {
    const s = by.get(id); if (!s) return []; const zh = isZh(s); if (!narrative) return shell(inner(s, { at }), zh); const l = flat(label(s, true)), p = place(at, zh); if (style === 'ieee') return [...l, ' ', ...inner(s, { at })]; if (style === 'mla') return p ? [...l, ' ', ...shell([p], zh)] : l;
    return flat(l, zh ? '' : ' ', ...shell(flat(yr(s), p && (zh ? '，' : ', ') + p), zh));
  }
  function citeMany(items) { const l = items.map((x) => (typeof x === 'string' ? { id: x } : x)).filter((x) => by.has(x.id)); if (l.length < 2) return l.length ? cite(l[0].id, l[0]) : []; if (style === 'ieee') return l.sort((a, b) => num.get(a.id) - num.get(b.id)).flatMap((x, i) => (i ? [', ', ...inner(by.get(x.id), x)] : inner(by.get(x.id), x))); const o = l.sort((a, b) => sorted.indexOf(by.get(a.id)) - sorted.indexOf(by.get(b.id))), zh = isZh(by.get(o[0].id)); return shell(o.flatMap((x, i) => (i ? [zh ? '；' : '; ', ...inner(by.get(x.id), x)] : inner(by.get(x.id), x))), zh); }
  // APA 不把訪談列進書目，只在文中交代
  const listed = (s) => !(style === 'apa' && s.type === 'interview'), reference = (id) => { const s = by.get(id); if (!s || !s.title) return []; return flat((isZh(s) ? ZH : EN)[style](s, yr(s))); };
  return {
    style, cite, citeMany, reference, number: (id) => num.get(id), bold: (id) => zhEmph === 'bold' && isZh(by.get(id)),
    list: () => (style === 'ieee' ? all : sorted).filter(listed).map((s) => ({ id: s.id, n: num.get(s.id), parts: style === 'ieee' ? [`[${num.get(s.id)}] `, ...reference(s.id)] : reference(s.id), bold: zhEmph === 'bold' && isZh(s) })), skipped: all.filter((s) => !listed(s)).map((s) => s.id)
  };
}
/** 書目還缺哪些重要的欄位 → ['作者', …]，給人看的提醒 */
export function lacks(s) { const need = { article: ['container', 'pages'], book: ['publisher'], chapter: ['container', 'publisher'], conf: ['container'], thesis: ['publisher'], news: ['container'], web: ['url'], video: ['url'], preprint: [], report: ['publisher'], interview: [], file: [] }[s.type] || [], NAME = { container: { article: '期刊名稱', chapter: '書名', conf: '會議名稱', news: '報紙名稱' }[s.type] || '出處', pages: '頁碼', publisher: s.type === 'thesis' ? '學校' : '出版者', url: '網址' }; return [!who(s).length && '作者', !yearOf(s) && '年份', ...need.filter((k) => !s[k] && !(k === 'pages' && (s.number || s.doi))).map((k) => NAME[k])].filter(Boolean); }
