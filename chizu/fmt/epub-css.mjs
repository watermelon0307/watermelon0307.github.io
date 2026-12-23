// 書的樣式表：轉檔軟體常用 class 表示粗體、置中（.calibre3 { font-weight: bold }），拿掉樣式表就全不見了。
// 只看「單一 class」的規則，只留有意思的幾種寫回 style；字級、顏色、行距交給閱讀頁決定。

export const KEEP = ['font-weight', 'font-style', 'text-align', 'text-decoration', 'vertical-align', 'font-variant', 'text-emphasis', 'white-space'];
const DULL = /^(?:normal|400|justify|left|start|none|baseline|inherit|initial|auto|inter-word)$/i;
const clean = (k) => k.trim().toLowerCase().replace(/^-(?:epub|webkit)-/, '').replace(/^text-emphasis-style$/, 'text-emphasis').replace(/^text-decoration-line$/, 'text-decoration');

export function cssRules(css) {
  const map = new Map(), src = css.replace(/\/\*[\s\S]*?\*\//g, ''), vertical = /(?:^|[{;\s])(?:-(?:epub|webkit)-)?writing-mode\s*:\s*(?:vertical-rl|tb-rl)/i.test(src);
  for (const m of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props = {};
    for (const p of m[2].split(';')) { const i = p.indexOf(':'), k = clean(p.slice(0, i)), v = p.slice(i + 1).replace(/!\s*important/i, '').trim(); if (i > 0 && KEEP.includes(k) && v && !DULL.test(v)) props[k] = v; }
    if (!Object.keys(props).length) continue;
    for (const sel of m[1].split(',')) { const s = /^\s*([a-z][a-z0-9]*)?\.([\w-]+)\s*$/i.exec(sel); if (s) { const k = (s[1] || '').toLowerCase() + '.' + s[2]; map.set(k, { ...map.get(k), ...props }); } }
  }
  return { map, vertical };
}
export function inlineClasses(root, { map }) {
  if (!map.size) return;
  const run = (n) => {
    if (!n.tag) return;
    const add = {};
    for (const c of (n.attrs.class || '').split(/\s+/)) if (c) Object.assign(add, map.get('.' + c), map.get(n.tag + '.' + c));
    const css = Object.entries(add).map(([k, v]) => k + ':' + v).join(';');
    if (css) n.attrs.style = css + (n.attrs.style ? ';' + n.attrs.style : '');
    n.children.forEach(run);
  };
  run(root);
}
