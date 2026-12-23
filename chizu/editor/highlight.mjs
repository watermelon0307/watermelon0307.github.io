// 程式碼上色：一個掃描器配各語言的關鍵字，夠看清楚結構就好，不追求完整語法。純函式。
//   highlight(code, lang) → [{ c: 種類或 '', t: 文字 }]　種類：k 關鍵字 s 字串 n 數字 c 註解 f 函式 t 型別與標籤 p 屬性 v 變數 o 符號
const W = (s) => new Set(s.split(' '));
const JS = W('async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield true false null undefined');
const TS = W([...JS].join(' ') + ' abstract as declare enum implements interface keyof namespace private protected public readonly type satisfies never unknown any string number boolean');
const PY = W('and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield match case self');
const C = W('auto bool break case catch char class const constexpr continue default delete do double else enum explicit extern false float for friend if inline int long namespace new nullptr operator private protected public return short signed sizeof static struct switch template this throw true try typedef typename union unsigned using virtual void volatile while include define ifdef endif pragma');
const JAVA = W('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new null package private protected public return short static super switch synchronized this throw throws true false try var void volatile while record sealed');
const CS = W([...JAVA].join(' ') + ' using namespace string object decimal var async await get set readonly struct event delegate override virtual foreach in out ref is as where select from yield');
const GO = W('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false string int int64 float64 bool byte error');
const RS = W('as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while i32 i64 u8 u32 u64 usize f32 f64 bool str String Vec Option Result');
const SH = W('if then else elif fi for while do done case esac function in return exit export local echo cd ls cp mv rm mkdir cat grep sed awk git npm node npx python pip sudo curl');
const SQL = W('select from where and or not in is null as join left right inner outer on group by order having limit offset insert into values update set delete create table drop alter primary key foreign references unique index view distinct count sum avg min max case when then else end union all exists between like asc desc with');
const GD = W('extends class_name var const func return if elif else for while in match break continue pass signal enum static self true false null and or not is as await onready export tool int float String bool Vector2 Vector3 Node Node2D');
const LUA = W('and break do else elseif end false for function goto if in local nil not or repeat return then true until while');
const RB = W('begin break case class def do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield require attr_accessor puts');
const PHP = W([...JS].join(' ') + ' echo foreach endif endforeach namespace use public private protected array isset empty unset require include');
const SW = W('let var func class struct enum protocol extension if else for while in return guard switch case default break continue import init self super true false nil static private public internal open lazy weak async await throws try catch');
const KT = W('val var fun class object interface if else for while when return import package is in as true false null this super private public internal override open data sealed companion suspend');
const LANG = {
  js: { kw: JS, line: '//', block: true, tick: true, re: true }, ts: { kw: TS, line: '//', block: true, tick: true, re: true }, python: { kw: PY, line: '#', triple: true }, c: { kw: C, line: '//', block: true, pre: '#' }, java: { kw: JAVA, line: '//', block: true }, csharp: { kw: CS, line: '//', block: true }, go: { kw: GO, line: '//', block: true, tick: true }, rust: { kw: RS, line: '//', block: true },
  bash: { kw: SH, line: '#', vars: true }, sql: { kw: SQL, line: '--', block: true, ci: true }, gdscript: { kw: GD, line: '#', triple: true }, lua: { kw: LUA, line: '--' }, ruby: { kw: RB, line: '#' }, php: { kw: PHP, line: '//', block: true, vars: true }, swift: { kw: SW, line: '//', block: true }, kotlin: { kw: KT, line: '//', block: true }, glsl: { kw: W([...C].join(' ') + ' vec2 vec3 vec4 mat3 mat4 uniform varying attribute in out sampler2D gl_Position gl_FragColor precision highp mediump lowp'), line: '//', block: true, pre: '#' },
  yaml: { kw: W('true false null yes no'), line: '#', keys: true }, toml: { kw: W('true false'), line: '#', keys: true }, ini: { kw: W('true false'), line: ';', keys: true }, json: { kw: W('true false null'), keys: 'json' }, css: { css: true, block: true, kw: W('') }, html: { html: true }, markdown: { md: true }, text: null
};
const ALIAS = { javascript: 'js', jsx: 'js', mjs: 'js', node: 'js', typescript: 'ts', tsx: 'ts', py: 'python', cpp: 'c', 'c++': 'c', h: 'c', hpp: 'c', cs: 'csharp', 'c#': 'csharp', rs: 'rust', sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash', xml: 'html', svg: 'html', vue: 'html', yml: 'yaml', scss: 'css', less: 'css', md: 'markdown', rb: 'ruby', kt: 'kotlin', gd: 'gdscript', jsonc: 'json', plaintext: 'text', txt: 'text', '': 'text' };
export const LANGS = [['text', '純文字'], ['js', 'JavaScript'], ['ts', 'TypeScript'], ['html', 'HTML'], ['css', 'CSS'], ['python', 'Python'], ['json', 'JSON'], ['bash', 'Shell'], ['sql', 'SQL'], ['java', 'Java'], ['c', 'C／C++'], ['csharp', 'C#'], ['go', 'Go'], ['rust', 'Rust'], ['swift', 'Swift'], ['kotlin', 'Kotlin'], ['php', 'PHP'], ['ruby', 'Ruby'], ['lua', 'Lua'], ['gdscript', 'GDScript'], ['glsl', 'GLSL'], ['yaml', 'YAML'], ['toml', 'TOML'], ['markdown', 'Markdown']];
export const langOf = (l) => { const k = String(l || '').toLowerCase(); return ALIAS[k] || (k in LANG ? k : 'text'); };
export const langName = (l) => LANGS.find((x) => x[0] === langOf(l))?.[1] || l || '純文字';

export function highlight(code, lang) {
  const g = LANG[langOf(lang)], s = String(code ?? ''); if (!g || s.length > 80000) return [{ c: '', t: s }];
  const out = [], add = (c, t) => { if (!t) return; const p = out[out.length - 1]; if (p && p.c === c) p.t += t; else out.push({ c, t }); };
  if (g.html) return markup(s, add, out);
  if (g.md) { for (const l of (s.match(/[^\n]*\n|[^\n]+/g) || [])) mdLine(l, add); return out; }
  let i = 0, prev = '';
  const eat = (re) => { re.lastIndex = i; const m = re.exec(s); return m && m.index === i ? m[0] : ''; };
  while (i < s.length) {
    const c = s[i]; let m;
    if (g.block && c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2), z = e < 0 ? s.length : e + 2; add('c', s.slice(i, z)); i = z; continue; }
    if (g.line && s.startsWith(g.line, i)) { const e = s.indexOf('\n', i), z = e < 0 ? s.length : e; add('c', s.slice(i, z)); i = z; continue; }
    if (g.pre && c === g.pre && /(^|\n)\s*$/.test(s.slice(Math.max(0, i - 20), i))) { m = eat(/[^\n]*/y); add('p', m); i += m.length; continue; }
    if (g.triple && (s.startsWith('"""', i) || s.startsWith("'''", i))) { const q = s.slice(i, i + 3), e = s.indexOf(q, i + 3), z = e < 0 ? s.length : e + 3; add('s', s.slice(i, z)); i = z; continue; }
    if (c === '"' || c === "'" || (g.tick && c === '`')) { m = c === '`' ? eat(/`(?:\\[\s\S]|[^\\`])*`?/y) : c === '"' ? eat(/"(?:\\.|[^\\"\n])*"?/y) : eat(/'(?:\\.|[^\\'\n])*'?/y); const key = g.keys && /^\s*:/.test(s.slice(i + m.length, i + m.length + 6)); add(key ? 'p' : 's', m); i += m.length; prev = 's'; continue; }
    if (g.re && c === '/' && !/[\w)\]]/.test(prev) && (m = eat(/\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y))) { add('s', m); i += m.length; prev = 's'; continue; }
    if (g.css && (m = eat(/#[0-9a-fA-F]{3,8}\b|@[\w-]+|--[\w-]+|[.#]?-?[A-Za-z_][\w-]*/y))) { const after = s.slice(i + m.length).match(/^\s*(.)/)?.[1], inside = s.lastIndexOf('{', i) > s.lastIndexOf('}', i); add(m[0] === '@' ? 'k' : m[0] === '#' && inside ? 'n' : inside && after === ':' ? 'p' : inside ? (after === '(' ? 'f' : '') : 't', m); i += m.length; continue; }
    if (/\d/.test(c) && !/[\w$]/.test(prev)) { m = eat(/0[xXbBoO][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?[a-zA-Z%]*/y); add('n', m); i += m.length; prev = '0'; continue; }
    if (g.vars && c === '$' && (m = eat(/\$\{?[\w@#?!*-]+\}?/y))) { add('v', m); i += m.length; prev = 'v'; continue; }
    if ((m = eat(/[A-Za-z_$\u00a1-\uffff][\w$\u00a1-\uffff]*/y))) {
      const w = g.ci ? m.toLowerCase() : m, next = s[i + m.length];
      if (g.keys === true && /^\s*[:=]/.test(s.slice(i + m.length, i + m.length + 6)) && /(^|\n)[\s-]*$/.test(s.slice(0, i))) add('p', m); else if (g.kw.has(w) && prev !== '.') add('k', m); else if (next === '(') add('f', m); else if (/^[A-Z][a-z]/.test(m)) add('t', m); else add('', m);
      i += m.length; prev = 'a'; continue;
    }
    add(/[{}()[\];,.:?=+\-*/%&|^!~<>@]/.test(c) ? 'o' : '', c); if (!/\s/.test(c)) prev = c; i++;
  }
  return out;
}
function markup(s, add, out) {
  const re = /<!--[\s\S]*?(?:-->|$)|<\/?[A-Za-z][\w:-]*|\/?>|"[^"]*"|'[^']*'|[\w:@.-]+(?==)/g; let at = 0, tag = false, m;
  while ((m = re.exec(s))) {
    if (m.index > at) add('', s.slice(at, m.index)); const t = m[0]; at = m.index + t.length;
    if (t.startsWith('<!--')) add('c', t); else if (t[0] === '<') { tag = true; add('t', t); } else if (/^\/?>$/.test(t)) { add(tag ? 't' : '', t); tag = false; } else if (!tag) add('', t); else add(/^["']/.test(t) ? 's' : 'p', t);
  }
  add('', s.slice(at)); return out;
}
function mdLine(l, add) { if (/^\s*#{1,6}\s/.test(l)) return add('k', l); if (/^\s*>/.test(l)) return add('c', l); const m = /^(\s*(?:[-*+]|\d+[.)])\s)([\s\S]*)$/.exec(l); if (m) add('o', m[1]); (m ? m[2] : l).split(/(`[^`\n]*`|\*\*[^*\n]+\*\*|\[[^\]\n]*\]\([^)\n]*\))/).forEach((x) => add(x[0] === '`' ? 's' : x.startsWith('**') ? 't' : x[0] === '[' && x.includes('](') ? 'f' : '', x)); }
