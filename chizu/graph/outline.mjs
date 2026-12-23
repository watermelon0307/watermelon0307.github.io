// 縮排大綱 ⇄ 樹。心智圖存的就是這份大綱，離開芝芝、用任何記事本打開都看得懂。
//
//   outlineToTree(文字, { title?, prev? }) → 根節點 { id, text, children:[…], color?, icon?, note?, link?, done?, side?, collapsed? }
//     認得：空白或 Tab 縮排、- * + • 項目符號、# 標題、[ ] [x] 勾選；數字編號留在文字裡（順序是內容的一部分）。
//     最上層不只一項時，用 title（預設「中心主題」）當中心把它們收在一起。
//     prev 給上一棵樹：沒變的節點沿用原本的 id，畫面才知道誰是誰。
//   treeToOutline(根節點) → 文字。一行一個節點、兩格縮排：
//       - [ ] 文字 {c=taro i=star side=left fold}
//         > 備註
//     c 色名或 #色碼、i 圖示名稱或表情、side 左右對稱時放哪邊、fold 收起來。整行是 [文字](網址) 或 [[筆記]] 就是連結。
//     文字裡剛好長得像記號的地方會加反斜線，所以怎麼轉都轉得回來。
const LINK = /^\[((?:\\.|[^\]\\])*)\]\((\S+)\)$/, WIKI = /^\[\[((?:\\.|[^\[\]|\\])+)(?:\|((?:\\.|[^\[\]\\])*))?\]\]$/;
const ATTRS = /(?:^|\s)\{((?:\s*(?:c=[#\w-]+|i=[^\s{}=]+|side=(?:left|right)|fold))+)\s*\}$/, COLOR = /^(?:#[0-9a-f]{3,8}|[a-z][\w-]*)$/i;
const BREAK = /(\\*)<br\s*\/?>/gi;

// ---------- 讀 ----------
export function outlineToTree(text, { title = '中心主題', prev = null } = {}) {
  const top = { children: [] }, stack = [{ depth: -Infinity, node: top }];
  let last = null;
  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    if (!raw.trim()) continue;
    const line = raw.trim(), heading = /^(#{1,6})\s+(\S.*)$/.exec(line), note = /^>\s?(.*)$/.exec(line);
    if (note && last) { last.note = last.note === undefined ? note[1] : `${last.note}\n${note[1]}`; continue; }
    // 標題看層級，其他看縮排：標題底下的清單都算它的子節點
    const depth = heading ? heading[1].length - 100 : columns(raw), node = readLine(heading ? heading[2] : line.replace(/^(?:[-*+•‧・]|–)(?:\s+|$)/, ''));
    while (stack[stack.length - 1].depth >= depth) stack.pop();
    stack[stack.length - 1].node.children.push(node); stack.push({ depth, node }); last = node;
  }
  const root = top.children.length === 1 ? top.children[0] : { text: title, children: top.children };
  if (prev) adopt(prev, root);
  number(root, prev);
  return root;
}
const columns = (line) => { let n = 0; for (const ch of line) { if (ch === ' ') n++; else if (ch === '\t') n += 4 - (n % 4); else if (ch === '\u3000') n += 2; else break; } return n; };
// 前面的反斜線是偶數個，才是真的換行記號
const breaks = (s) => s.replace(BREAK, (m, b) => (b.length % 2 ? m : b + '\n'));
const unescape = (s) => breaks(s).replace(/\\([\\[{<])/g, '$1'), unescapeLink = (s) => breaks(s).replace(/\\([\\[\]|<])/g, '$1');

function readLine(line) {
  const node = { text: '', children: [] }; let s = line;
  const check = /^\[([ xX])\](?:\s+|$)/.exec(s);
  if (check) { node.done = check[1] !== ' '; s = s.slice(check[0].length); }
  const attrs = ATTRS.exec(s);
  if (attrs) { s = s.slice(0, attrs.index).trimEnd(); for (const part of attrs[1].trim().split(/\s+/)) readAttr(node, part); }
  const link = LINK.exec(s), wiki = link ? null : WIKI.exec(s);
  if (link) { node.link = link[2]; node.text = unescapeLink(link[1]); } else if (wiki) { node.link = `[[${unescapeLink(wiki[1]).trim()}]]`; node.text = unescapeLink(wiki[2] ?? wiki[1]); } else node.text = unescape(s);
  return node;
}
function readAttr(node, part) {
  const [k, v] = part.split('=');
  if (k === 'c') node.color = v; else if (k === 'i') node.icon = v; else if (k === 'side') node.side = v; else node.collapsed = true;
}

// 沿用舊的 id：先找同一層文字一樣的，剩下的照順序對
function adopt(old, node) {
  if (old.id && node.id === undefined) node.id = old.id;
  const left = [...(old.children || [])], wait = [];
  for (const k of node.children) { const i = left.findIndex((o) => o.text === k.text); if (i >= 0) adopt(left.splice(i, 1)[0], k); else wait.push(k); }
  if (left.length === wait.length) wait.forEach((k, i) => adopt(left[i], k));
}
// 剛刪掉的節點，號碼也先不給別人用：不然選取和動畫會跳到不相干的字上
function number(root, prev) {
  const used = new Set(), each = (n, fn) => { fn(n); for (const k of n.children || []) each(k, fn); }, keep = (n) => { if (n.id !== undefined) used.add(n.id); }; let next = 0;
  each(root, keep); if (prev) each(prev, keep);
  each(root, (n) => { if (n.id !== undefined) return; while (used.has('m' + next)) next++; n.id = 'm' + next++; });
}

// ---------- 寫 ----------
export function treeToOutline(root, { bullet = '- ', indent = '  ' } = {}) {
  const out = [];
  const put = (n, depth) => {
    const pad = indent.repeat(depth); out.push((pad + bullet + writeLine(n)).trimEnd());
    if (n.note) for (const l of oneBreak(n.note).split('\n')) out.push(`${pad + ' '.repeat(bullet.length)}> ${l}`.trimEnd());
    for (const k of n.children || []) put(k, depth + 1);
  };
  if (root) put(root, 0);
  return out.join('\n');
}
const oneBreak = (s) => String(s ?? '').replace(/\r\n?/g, '\n');
const tidy = (s) => oneBreak(s).trim().replace(/[ \t\u00a0]*\n[ \t\u00a0]*/g, '\n'), lines = (s) => s.replace(/<(?=br\s*\/?>)/gi, '\\<').replace(/\n/g, '<br>');
// 反斜線只加在會被誤會的地方；一般文字（包括 C:\資料夾）原樣輸出。連結的方括號裡規則比較嚴，全部都加
const escape = (s) => lines(s.replace(/\\(?=[\\[{<]|\n|$)/g, '\\\\')), escapeLink = (s, bar) => lines(s.replace(bar ? /[\\[\]|]/g : /[\\[\]]/g, '\\$&'));

function writeLine(n) {
  const text = tidy(n.text); let s;
  if (n.link) s = writeLink(n.link, text);
  else {
    s = escape(text);
    if (/^\[(?:[ xX]\](?:\s|$)|\[)/.test(s) || LINK.test(s)) s = '\\' + s;
    if (ATTRS.test(s)) s = s.replace(/\{(?=[^{]*$)/, '\\{');
  }
  const attrs = [n.color && COLOR.test(n.color) && `c=${n.color}`, n.icon && !/[\s{}=]/.test(n.icon) && `i=${n.icon}`, (n.side === 'left' || n.side === 'right') && `side=${n.side}`, n.collapsed && n.children?.length && 'fold'].filter(Boolean);
  return `${n.done === undefined || n.done === null ? '' : n.done ? '[x] ' : '[ ] '}${s}${attrs.length ? ` {${attrs.join(' ')}}` : ''}`;
}
function writeLink(link, text) {
  const wiki = /^\[\[([\s\S]+)\]\]$/.exec(link);
  if (wiki) { const to = escapeLink(wiki[1].trim(), true); return text === wiki[1].trim() ? `[[${to}]]` : `[[${to}|${escapeLink(text, true)}]]`; }
  let depth = 0, level = true; for (const ch of link) { if (ch === '(') depth++; else if (ch === ')' && --depth < 0) level = false; }
  const url = link.trim().replace(/\s/g, (c) => encodeURIComponent(c));
  return `[${escapeLink(text)}](${level && depth === 0 ? url : url.replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))})`;         // 括號不成對，別的軟體會切錯地方
}
