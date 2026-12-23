// 輕量語法上色（純函式）。highlight(程式, 語言) → 每一行一個陣列：[[類別, 文字], …]，沒有類別的是一般文字。
//   類別：k 關鍵字　s 字串　c 註解　n 數字　f 函式　t 型別與標籤　a 屬性與鍵　v 變數與常數　h 標題　i 加入的行　d 刪掉的行　p 提示字
const END = '(?![\\s\\S])', W = (s) => new Set(s.split(' ')), DQ = /"(?:[^"\\\n]|\\[\s\S])*"?/, SQ = /'(?:[^'\\\n]|\\[\s\S])*'?/;
const NUM = /\b(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)[a-zA-Z%]{0,4}\b/, C_NOTE = new RegExp('\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?(?:\\*\\/|' + END + ')'), HASH = /#[^\n]*/, TICK = /`(?:[^`\\]|\\[\s\S])*`?/;

const KEYS = {
  js: 'async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield',
  py: 'and as assert async await break case class continue def del elif else except finally for from global if import in is lambda match nonlocal not or pass raise return self try while with yield',
  java: 'abstract assert boolean break byte case catch char class continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public record return short static super switch synchronized this throw throws transient try var void volatile while yield',
  c: 'auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while bool',
  go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var string int int64 float64 bool byte error rune any',
  rust: 'as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type unsafe use where while i32 i64 u8 u32 u64 usize f32 f64 bool str char',
  cs: 'abstract as async await base bool break byte case catch char class const continue decimal default delegate do double else enum event explicit extern finally fixed float for foreach get goto if implicit in init int interface internal is lock long namespace new object operator out override params partial private protected public readonly record ref return sealed set short sizeof static string struct switch this throw try typeof uint using var virtual void volatile where while yield',
  sql: 'add all alter and any as asc avg begin between by case cast check column commit constraint count create cross database default delete desc distinct drop else end exists foreign from full group having in index inner insert into is join key left like limit max min not null offset on or order outer over partition primary references returning right rollback select set sum table then transaction trigger truncate union unique update values view when where with',
  bash: 'case do done elif else esac export fi for function if in local return select then until while source alias set unset exit',
  swift: 'actor as async await break case catch class continue default defer do else enum extension false for func guard if import in init inout internal is let private protocol public repeat return self static struct super switch throw throws try typealias var where while',
  kt: 'as break by catch class companion continue data do else enum finally for fun if import in init interface internal is lateinit object open override package private protected public return sealed super suspend this throw try typealias val var when where while',
  php: 'abstract array as break case catch class const continue default do echo else elseif extends final finally fn for foreach function if implements include instanceof interface match namespace new private protected public readonly require return static switch throw trait try use var while yield',
  rb: 'alias and begin break case class def do else elsif end ensure for if in module next not or redo require rescue retry return self super then undef unless until when while yield attr_accessor puts'
};
KEYS.ts = KEYS.js + ' abstract any as asserts boolean declare enum implements infer interface is keyof namespace never number object override private protected public readonly satisfies string symbol type unknown';
KEYS.cpp = KEYS.c + ' alignas catch class co_await co_return concept const_cast constexpr decltype delete dynamic_cast explicit export final friend mutable namespace new noexcept operator override private protected public reinterpret_cast requires static_cast template this throw try typename using virtual';
const CONST = W('true false null undefined NaN Infinity None True False nil nullptr NULL iota Some Ok Err');

// 一個單字是什麼：關鍵字、常數、後面接括號的是函式、大寫開頭的是型別
const word = (keys, { lower, types = true } = {}) => (w, code, a, b) => {
  const after = code.slice(b, b + 12), dot = code[a - 1] === '.';
  if (!dot && keys.has(lower ? w.toLowerCase() : w)) return 'k';
  if (!dot && CONST.has(lower ? w.toLowerCase() : w)) return 'v';
  if (/^\s*\(/.test(after) || /^!\s*[([{]/.test(after)) return 'f';
  return types && /^[A-Z][A-Za-z0-9]*[a-z]/.test(w) ? 't' : '';
};
const ID = /[A-Za-z_$][\w$]*/;
// 反引號字串裡的 ${…} 不算字串
const template = (t) => t.split(/(\$\{[^}]*\})/).filter(Boolean).map((x) => [x.startsWith('${') ? '' : 's', x]);
// 斜線是除號還是正規表達式：看前面接的是不是一個值
const slash = (t, code, a) => { const m = /([\w$)\]}]+)\s*$/.exec(code.slice(Math.max(0, a - 24), a)); return m && !/^(?:return|case|typeof|in|of|else|do|void|delete)$/.test(m[1]) ? { take: 1 } : 's'; };
const RX = /\/(?![*/\n ])(?:[^\\/\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/;

const code = (k, more = [], o) => [...more, ['c', C_NOTE], ['s', DQ], ['s', SQ], ['n', NUM], [word(W(KEYS[k]), o), ID]];
const script = (k) => code(k, [['c', C_NOTE], [template, TICK], [slash, RX], ['a', /@[\w.]+/]]);
const RULES = {
  js: () => script('js'), ts: () => script('ts'),
  py: () => [['c', HASH], ['s', new RegExp(`[rRbBfFuU]{0,2}(?:"""[\\s\\S]*?(?:"""|${END})|'''[\\s\\S]*?(?:'''|${END}))`)], ['s', /[rRbBfFuU]{0,2}"(?:[^"\\\n]|\\[\s\S])*"?/], ['s', /[rRbBfFuU]{0,2}'(?:[^'\\\n]|\\[\s\S])*'?/], ['a', /@[\w.]+/], ['n', NUM], [word(W(KEYS.py)), ID]],
  java: () => code('java', [['a', /@\w+/], ['s', new RegExp(`"""[\\s\\S]*?(?:"""|${END})`)]]), kt: () => code('kt', [['a', /@\w+/], ['s', new RegExp(`"""[\\s\\S]*?(?:"""|${END})`)]]), swift: () => code('swift', [['a', /@\w+/]]),
  c: () => code('c', [['a', /^[ \t]*#[ \t]*\w+[^\n]*/]]), cpp: () => code('cpp', [['a', /^[ \t]*#[ \t]*\w+[^\n]*/], ['s', /\bR"\((?:[\s\S]*?)\)"/]]),
  cs: () => code('cs', [['a', /^[ \t]*#\w+[^\n]*/], ['s', /[@$]{1,2}"(?:[^"]|"")*"?/]]),
  go: () => code('go', [['s', /`[^`]*`?/]]),
  rust: () => [['c', C_NOTE], ['a', /#!?\[[^\]\n]*\]/], ['s', /\bb?r#"[\s\S]*?"#/], ['s', DQ], ['s', /'(?:[^'\\\n]|\\[^'\n]+)'/], ['v', /'[a-z_]\w*/], ['n', NUM], [word(W(KEYS.rust)), ID]],
  php: () => code('php', [['c', /#(?!\[)[^\n]*/], ['a', /<\?php|<\?=|\?>/], ['v', /\$\w+/]]), rb: () => code('rb', [['c', HASH], ['v', /@{1,2}\w+|:\w+/]]),
  css: () => [['c', new RegExp('\\/\\*[\\s\\S]*?(?:\\*\\/|' + END + ')')], ['s', DQ], ['s', SQ], ['k', /@[\w-]+|!important/], ['v', /--[\w-]+/], ['n', /#[\da-fA-F]{3,8}\b/], ['a', /[\w-]+(?=\s*:[^{}]*[;}])/], ['n', /-?\d*\.?\d+(?:%|[a-z]{1,5}\b)?/], ['f', /[\w-]+(?=\()/], ['t', /[.#]?[A-Za-z_][\w-]*/]],
  json: () => [['a', /"(?:[^"\\\n]|\\.)*"(?=\s*:)/], ['s', DQ], ['n', /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/], ['v', /\b(?:true|false|null)\b/], ['c', C_NOTE]],
  yaml: () => [['c', /(?:^|[ \t])#[^\n]*/], ['a', /^[ \t]*(?:- +)*[\w."'/-][^:#\n]*(?=:(?:[ \t]|$))/], ['k', /^---$|^\.\.\.$/], ['s', DQ], ['s', SQ], ['v', /[&*][\w-]+|\b(?:true|false|null|yes|no)\b/], ['n', /\b\d[\d.:-]*\b/]],
  toml: () => [['c', /[#;][^\n]*/], ['t', /^[ \t]*\[[^\n]*\]/], ['a', /^[ \t]*[\w."-]+(?=[ \t]*=)/], ['s', DQ], ['s', SQ], ['v', /\b(?:true|false)\b/], ['n', NUM]],
  sql: () => [['c', new RegExp('--[^\\n]*|\\/\\*[\\s\\S]*?(?:\\*\\/|' + END + ')')], ['s', /'(?:[^']|'')*'?/], ['a', /"[^"\n]*"|`[^`\n]*`/], ['v', /[@:$]\w+/], ['n', NUM], [word(W(KEYS.sql), { lower: true, types: false }), ID]],
  bash: () => [['c', /(?:^|[ \t;])#[^\n]*/], ['s', /"(?:[^"\\]|\\[\s\S])*"?/], ['s', /'[^']*'?/], ['v', /\$(?:\w+|\{[^}\n]*\}|[#?@*!$])/], ['a', /(?:^|[ \t])--?[A-Za-z][\w-]*/], ['f', /^[ \t]*[A-Za-z_./~][\w./~-]*(?=[ \t]|$)/], ['n', /\b\d+\b/], [word(W(KEYS.bash), { types: false }), ID]],
  diff: () => [['a', /^(?:diff|index|---|\+\+\+)[^\n]*/], ['t', /^@@[^\n]*/], ['i', /^\+[^\n]*/], ['d', /^-[^\n]*/]],
  term: () => [['p', /^(?:[\w.-]+@[\w.-]+[^\n$#%]*)?(?:\$|#|%|>|PS [^\n>]*>|❯|➜)(?=[ \t]|$)/], ['c', /(?:^|[ \t])#[^\n]*/]]
};
const made = new Map();
function grammar(lang) {
  if (!made.has(lang)) { const rules = RULES[lang](); made.set(lang, { re: new RegExp(rules.map(([, r]) => `(${r.source})`).join('|'), 'gm'), cls: rules.map(([c]) => c) }); }
  return made.get(lang);
}
const put = (out, cls, text) => { if (!text) return; const last = out[out.length - 1]; if (last && last[0] === cls) last[1] += text; else out.push([cls, text]); };
function scan(src, lang, out = []) {
  const g = grammar(lang), re = new RegExp(g.re.source, 'gm');
  let at = 0, m;
  while ((m = re.exec(src))) {
    if (!m[0]) { re.lastIndex++; continue; }
    put(out, '', src.slice(at, m.index));
    const c = g.cls[m.findIndex((x, i) => i && x !== undefined) - 1], got = typeof c === 'function' ? c(m[0], src, m.index, m.index + m[0].length) : c;
    if (Array.isArray(got)) got.forEach(([k, t]) => put(out, k, t));
    else if (got?.take) { put(out, '', m[0].slice(0, got.take)); re.lastIndex = m.index + got.take; } else put(out, got, m[0]);
    at = re.lastIndex;
  }
  put(out, '', src.slice(at));
  return out;
}
function scanHtml(src, out = []) {
  const re = new RegExp(`(<!--[\\s\\S]*?(?:-->|${END})|<!doctype[^>]*>?)|(<\\/?[A-Za-z][\\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)(\\/?>?)|(&#?\\w+;)`, 'gi');
  let at = 0, m;
  while ((m = re.exec(src))) {
    put(out, '', src.slice(at, m.index));
    if (m[1]) put(out, 'c', m[1]); else if (m[5]) put(out, 'v', m[5]);
    else {
      put(out, 't', m[2]);
      for (const x of m[3].matchAll(/("[^"]*"?|'[^']*'?)|([\w:@.#*-]+)|([^\w:@.#*"'-]+)/g)) put(out, x[1] ? 's' : x[2] ? 'a' : '', x[0]);
      put(out, 't', m[4]);
      const own = /^<(script|style)$/i.exec(m[2]);                              // 裡面的程式與樣式照它們自己的規則上色
      if (own && !m[4].startsWith('/')) { const rest = src.slice(re.lastIndex), end = rest.search(new RegExp('<\\/' + own[1], 'i')), body = end < 0 ? rest : rest.slice(0, end); scan(body, own[1].toLowerCase() === 'style' ? 'css' : 'js', out); re.lastIndex += body.length; }
    }
    at = re.lastIndex;
  }
  put(out, '', src.slice(at));
  return out;
}
function scanMd(src, out = []) {
  let fence = null, body = '';
  const flush = () => { if (body) { if (langOf(fence.lang)) tokens(body, langOf(fence.lang)).forEach(([c, t]) => put(out, c, t)); else put(out, 's', body); } body = ''; };
  for (const line of src.match(/[^\n]*\n|[^\n]+$/g) || []) {
    const f = /^\s*(`{3,}|~{3,})\s*([\w+#-]*)/.exec(line);
    if (fence) { if (f && f[1].startsWith(fence.mark) && !f[2]) { flush(); fence = null; put(out, 'c', line); } else body += line; continue; }
    if (f) { fence = { mark: f[1], lang: f[2] }; put(out, 'c', line); continue; }
    if (/^#{1,6}\s/.test(line)) { put(out, 'h', line); continue; }
    if (/^\s*(?:[-*_]\s*){3,}$/.test(line)) { put(out, 'c', line); continue; }
    let rest = line;
    const lead = /^\s*(?:>+\s?)*(?:(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s)?)?/.exec(rest)[0];
    put(out, lead.trim() ? 'a' : '', lead); rest = rest.slice(lead.length);
    const re = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*|__[^_\n]+__)|(!?\[\[[^\]\n]+\]\]|!?\[[^\]\n]*\]\([^)\n]*\)|https?:\/\/[^\s)]+)|(<\/?[a-z][^>\n]*>)/gi;
    let at = 0, m;
    while ((m = re.exec(rest))) { put(out, '', rest.slice(at, m.index)); put(out, m[1] ? 's' : m[2] ? 'k' : m[3] ? 'f' : 't', m[0]); at = re.lastIndex; }
    put(out, '', rest.slice(at));
  }
  flush();
  return out;
}

export const LANGS = [['', '純文字'], ['js', 'JavaScript'], ['ts', 'TypeScript'], ['py', 'Python'], ['java', 'Java'], ['c', 'C'], ['cpp', 'C++'], ['cs', 'C#'], ['go', 'Go'], ['rust', 'Rust'], ['html', 'HTML'], ['css', 'CSS'], ['json', 'JSON'], ['yaml', 'YAML'], ['sql', 'SQL'], ['bash', 'Bash'], ['md', 'Markdown'], ['swift', 'Swift'], ['kt', 'Kotlin'], ['php', 'PHP'], ['rb', 'Ruby'], ['toml', 'TOML／INI'], ['diff', 'Diff']];
const ALIAS = { javascript: 'js', jsx: 'js', mjs: 'js', cjs: 'js', node: 'js', typescript: 'ts', tsx: 'ts', python: 'py', python3: 'py', 'c++': 'cpp', cc: 'cpp', hpp: 'cpp', h: 'c', csharp: 'cs', 'c#': 'cs', golang: 'go', rs: 'rust', xml: 'html', svg: 'html', vue: 'html', svelte: 'html', htm: 'html', scss: 'css', less: 'css', jsonc: 'json', json5: 'json', yml: 'yaml', mysql: 'sql', postgres: 'sql', postgresql: 'sql', sqlite: 'sql', sh: 'bash', shell: 'bash', zsh: 'bash', markdown: 'md', mdx: 'md', kotlin: 'kt', ruby: 'rb', ini: 'toml', conf: 'toml', patch: 'diff', console: 'term', terminal: 'term' };
export const langOf = (id) => { const k = String(id || '').trim().toLowerCase(), v = ALIAS[k] || k; return RULES[v] || v === 'html' || v === 'md' ? v : ''; };
export const langName = (id) => LANGS.find(([v]) => v && v === langOf(id))?.[1] || (id && !langOf(id) ? String(id) : LANGS[0][1]);
export const langExt = (id) => ({ '': 'txt', bash: 'sh', rust: 'rs', html: 'html' }[langOf(id)] ?? langOf(id));

const tokens = (src, lang) => (lang === 'html' ? scanHtml(src) : lang === 'md' ? scanMd(src) : scan(src, lang));
/** 太長的不上色，打字才不會卡 */
export function highlight(src, id) {
  const lang = langOf(id), text = String(src ?? '');
  if (!lang || text.length > 120000) return text.split('\n').map((l) => (l ? [['', l]] : []));
  const lines = [[]];
  for (const [c, t] of tokens(text, lang)) t.split('\n').forEach((part, i) => { if (i) lines.push([]); if (part) lines[lines.length - 1].push([c, part]); });
  return lines;
}
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const linesHtml = (lines) => lines.map((l) => `<div class="eb-l">${l.map(([c, t]) => (c ? `<i class="tk-${c}">${esc(t)}</i>` : esc(t))).join('') || '\u200b'}</div>`).join('');

/** 貼上一段程式時猜是哪種語言；猜不到回空字串 */
export function guessLang(src) {
  const t = String(src || '').trim().slice(0, 20000);
  if (!t) return '';
  if (/^[[{]/.test(t)) { try { JSON.parse(t); return 'json'; } catch { /* 不是 JSON，往下猜 */ } }
  const hits = [
    ['html', /^<(?:!doctype|\?xml|html|head|body|div|svg|template|script|[a-z][\w-]*[ >])/i], ['diff', /^(?:diff --git |@@ -\d)/m], ['bash', /^#!.*sh\b|^\s*(?:\$ )?(?:sudo|apt|npm|npx|git|cd|curl|pip3?|brew|docker|chmod|mkdir) \S/m],
    ['py', /^\s*(?:def \w+\(.*\).*:|class \w+.*:|from [\w.]+ import |import \w+(?: as \w+)?$|if __name__)/m], ['php', /<\?php/], ['cpp', /#include\s*<(?:iostream|vector|string|map|algorithm|bits)|\bstd::/], ['c', /#include\s*[<"]/],
    ['cs', /\busing System\b|\bConsole\.Write|\bnamespace [\w.]+\s*[;{]/], ['java', /\bpublic (?:static )?(?:final )?(?:class|void|interface)\b|System\.out/], ['go', /^package \w+$|\bfunc (?:\(\w+ \*?\w+\) )?\w+\(/m], ['rust', /\bfn \w+\s*(?:<[^>]*>)?\(|\blet mut\b|\bprintln!/],
    ['swift', /\bimport (?:SwiftUI|UIKit|Foundation)\b|\bguard let\b/], ['kt', /\bfun \w+\(|\bval \w+\s*[:=]/], ['sql', /^\s*(?:select\b[\s\S]+\bfrom|insert into|update \w+ set|create (?:table|view|index)|delete from)\b/im],
    ['ts', /\binterface \w+\s*\{|\btype \w+\s*=|:\s*(?:string|number|boolean|void)\b[\s,;)=|]/], ['js', /\b(?:const|let|var) [\w{[]|\bfunction\b|=>|\bconsole\.|\bdocument\./], ['css', /^[^\n{}]*\{\s*(?:[\w-]+\s*:[^;{}]+;?\s*)+\}/m], ['yaml', /^[\w-]+:(?: \S.*)?\n(?:(?: {2,}|- ).*\n?)+/m]
  ];
  return hits.find(([, re]) => re.test(t))?.[0] || '';
}
export const NOTE_MARK = { py: '#', yaml: '#', bash: '#', rb: '#', toml: '#', sql: '--' };
