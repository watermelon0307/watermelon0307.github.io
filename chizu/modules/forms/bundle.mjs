// 把填寫頁包成一個 HTML 檔：在瀏覽器裡把用到的模組讀進來、接成一支程式，不用另外裝打包工具。
// 句尾的分號要留著：壓縮過的程式裡，下一句 import 就是靠它認出開頭。
// 只處理這幾支檔案真的用到的寫法（具名匯入匯出、預設匯出、(await import('…')).名稱），不是通用的打包器；測試會真的打開產生的檔案。
const HERE = new URL('./fill/', import.meta.url).href, QR_SRC = new URL('../../../vendor/qrcode-generator/qrcode.js', import.meta.url).href;
const IMPORT = /(^|[;\n}])(\s*)import\s*(?:([\w$]+)\s*(?:,\s*)?)?(?:\{([^}]*)\}|\*\s*as\s+([\w$]+))?\s*(?:from\s*)?(["'])([^"'\n]+)\6/g;
const LAZY = /\(await import\((["'])([^"'\n]+)\1\)\)\.([\w$]+)/g, EXPORT_LIST = /(^|[;\n}])(\s*)export\s*\{([^}]*)\}\s*(?:from\s*(["'])([^"'\n]+)\4)?/g;
const names = (s) => s.split(',').map((x) => x.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').trim()).filter(Boolean).map((x) => { const [a, b] = x.split(/\s+as\s+/); return [a.trim(), (b || a).trim()]; });
const texts = new Map(), text = (url) => { if (!texts.has(url)) texts.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error('少了一支檔案，重新整理再試一次'); return r.text(); }).catch((e) => { texts.delete(url); throw e; })); return texts.get(url); };

async function read(entry, { skip = () => false } = {}) {
  const mods = new Map(), order = [], need = new Map(), want = (url, n) => { if (!need.has(url)) need.set(url, new Set()); need.get(url).add(n); };
  async function visit(url) {
    if (mods.has(url)) return; mods.set(url, null); let src = await text(url); const deps = [], at = (p) => { const u = new URL(p, url).href; if (!deps.includes(u)) deps.push(u); return u; }, alias = new Map();
    src = src.replace(IMPORT, (_, lead, gap, def, list, star, q, p) => { const u = at(p), take = []; if (def) { want(u, 'default'); take.push(`default: ${def}`); } for (const [a, b] of list ? names(list) : []) { want(u, a); take.push(a === b ? a : `${a}: ${b}`); } if (star) throw new Error('不支援 import *：' + p); return `${lead}${gap}${take.length ? `const { ${take.join(', ')} } = $m[${JSON.stringify(u)}];` : ''}`; });
    src = src.replace(EXPORT_LIST, (_, lead, gap, list, q, p) => { if (!p) { for (const [a, b] of names(list)) alias.set(b, a); return lead + gap; } const u = at(p), take = []; for (const [a, b] of names(list)) { want(u, a); alias.set(b, `$x_${b}`); take.push(`${a}: $x_${b}`); } return `${lead}${gap}const { ${take.join(', ')} } = $m[${JSON.stringify(u)}];`; });
    src = src.replace(/(^|[;\n}])(\s*)export\s+default\s+/g, (_, a, b) => { alias.set('default', '$default'); return `${a}${b}const $default = `; }).replace(/(^|[;\n}])(\s*)export\s+(?=(?:async\s+)?(?:const|let|var|function|class)\b)/g, '$1$2');
    src = src.replace(LAZY, (_, q, p, n) => { const u = new URL(p, url).href; if (skip(u)) return 'null'; if (!deps.includes(u)) deps.push(u); want(u, n); return `$m[${JSON.stringify(u)}].${n}`; }).replace(/import\.meta\.url/g, 'document.baseURI');
    for (const d of deps) await visit(d); mods.set(url, { src, alias }); order.push(url);
  }
  await visit(entry);
  const short = new Map(order.map((u, i) => [u, i])), code = order.map((u) => { const { src, alias } = mods.get(u), out = [...(need.get(u) || [])].map((n) => `get ${JSON.stringify(n)}() { return ${alias.get(n) || n}; }`); return `$m[${JSON.stringify(u)}] = (() => {\n${src}\nreturn { ${out.join(', ')} };\n})();`; }).join('\n');
  return `(() => {\n'use strict';\nconst $m = {};\n${code}\n})();`.replace(/\$m\["([^"]+)"\]/g, (_, u) => `$m[${short.get(u)}]`);
}
// 網頁裡的 <script> 遇到 </script 或 <!-- 會提早結束，程式和題目裡的都要拆開
const inScript = (s) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--'), json = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** 要傳出去的那份定義 → 一個可以單獨打開的 HTML 檔（文字） */
export async function singleFile(form) {
  const calc = form.questions.some((q) => q.type === 'calc'), [code, page, css, qr] = await Promise.all([read(HERE + 'start.mjs', { skip: (u) => !calc && u.includes('/calc/') }), text(HERE + 'page.css'), text(HERE + 'player.css'), text(QR_SRC)]);
  return `<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${esc(form.title || '表單')}</title>
<style>${page}\n${css}</style>
</head>
<body>
<div id="fill"></div>
<noscript><p class="ff-lost">這裡只能預覽，不能填。請先把檔案存下來，再用瀏覽器（Chrome、Safari、Edge）打開。</p></noscript>
<script>window.CHIZU_FORM = ${json(form)};</script>
<script>${inScript(qr)}</script>
<script>${inScript(code)}</script>
</body>
</html>`;
}
