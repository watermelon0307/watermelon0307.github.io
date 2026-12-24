// 程式碼的上色：只分註解、字串、數字、關鍵字、函式名，用粗細和濃淡表示（顏色跟著氣泡走，六種色調都看得清楚）。
//   tint('let a = 1', 'js') → ['字' 或 [類別, 字], …]；不認得的語言照原樣
const C = 'if else for while do switch case break continue return new class struct enum static const void null true false this try catch finally throw public private protected interface extends import package default';
const WORDS = {
  js: C + ' let var function of in typeof instanceof async await yield export from as delete undefined super get set type implements readonly',
  py: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield match case self',
  sh: 'if then else elif fi for in do done while case esac function return export local echo cd sudo set unset source exit',
  sql: 'select from where and or not null insert into values update set delete create table view index drop alter add primary key references on join left right inner outer group by order having limit offset as distinct union all case when then else end returns function begin commit in is like between exists default unique',
  c: C + ' int long short char float double bool boolean unsigned signed sizeof typedef namespace using template typename virtual override auto include define string var func fn let mut pub impl trait use mod match package go defer chan map range type nil self Self where in out ref async await final abstract synchronized val when object data fun guard extension protocol init deinit foreach echo use end def module require unless elsif then',
  css: '', html: '', json: 'true false null'
};
const SAME = { javascript: 'js', jsx: 'js', ts: 'js', tsx: 'js', typescript: 'js', mjs: 'js', python: 'py', python3: 'py', bash: 'sh', shell: 'sh', zsh: 'sh', console: 'sh', postgres: 'sql', plpgsql: 'sql', mysql: 'sql', java: 'c', cpp: 'c', 'c++': 'c', cs: 'c', csharp: 'c', 'c#': 'c', go: 'c', golang: 'c', rust: 'c', rs: 'c', swift: 'c', kotlin: 'c', kt: 'c', php: 'c', ruby: 'c', rb: 'c', dart: 'c', scala: 'c', xml: 'html', svg: 'html', vue: 'html', scss: 'css', less: 'css', json5: 'json', yaml: 'sh', yml: 'sh', toml: 'sh' };
const HASH = new Set(['py', 'sh']), sets = {};
/** 上面那條顯示的名字 */
export const langName = (l) => ({ js: 'JavaScript', jsx: 'JSX', ts: 'TypeScript', tsx: 'TSX', py: 'Python', sh: 'Shell', bash: 'Shell', sql: 'SQL', html: 'HTML', css: 'CSS', json: 'JSON', cpp: 'C++', cs: 'C#', csharp: 'C#', rb: 'Ruby', rs: 'Rust', md: 'Markdown', yml: 'YAML', yaml: 'YAML', xml: 'XML', php: 'PHP', java: 'Java', go: 'Go' }[l] || (l ? l[0].toUpperCase() + l.slice(1) : ''));
export function tint(text, lang) {
  const l = WORDS[lang] != null ? lang : SAME[lang]; if (!l || text.length > 12000) return [text]; const words = (sets[l] ||= new Set(WORDS[l].split(' ')));
  // 沒收尾的字串只到行尾、沒收尾的註解到最後：每個字只看一次，長的程式也不會卡
  const re = new RegExp([l === 'html' ? '(<!--[\\s\\S]*?(?:-->|$))' : l === 'sql' ? '(--[^\\n]*|/\\*[\\s\\S]*?(?:\\*/|$))' : HASH.has(l) ? '(#[^\\n]*)' : l === 'css' ? '(/\\*[\\s\\S]*?(?:\\*/|$))' : '(//[^\\n]*|/\\*[\\s\\S]*?(?:\\*/|$))', '("(?:\\\\.|[^"\\\\\\n])*"?|\'(?:\\\\.|[^\'\\\\\\n])*\'?' + (l === 'js' || l === 'sh' ? '|`(?:\\\\.|[^`\\\\])*`?' : '') + ')', l === 'css' ? '(#[0-9a-fA-F]{3,8}\\b|\\b\\d[\\w.%]*)' : '(\\b\\d[\\w.]*)', '([A-Za-z_$@][\\w$-]*)'].join('|'), 'g');
  const out = []; let at = 0, m; const put = (c, t) => { if (!c && typeof out[out.length - 1] === 'string') out[out.length - 1] += t; else out.push(c ? [c, t] : t); };
  while ((m = re.exec(text))) {
    if (!m[0]) { re.lastIndex++; continue; } if (m.index > at) put('', text.slice(at, m.index)); at = m.index + m[0].length;
    if (m[4]) { const w = m[4], next = text[at], tag = l === 'html' && /[</]/.test(text[m.index - 1] || ''); put(words.has(l === 'sql' ? w.toLowerCase() : w) || tag || (l === 'css' && next === ':') ? 'k' : next === '(' ? 'f' : '', w); } else put(m[1] ? 'c' : m[2] ? 's' : 'n', m[0]);
  }
  if (at < text.length) put('', text.slice(at)); return out;
}
