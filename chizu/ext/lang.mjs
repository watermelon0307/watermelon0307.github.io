// 語言包：把介面上的字換成字典裡的。只換「整段一模一樣」的文字（數字用 {n} 代表），輸入框、編輯器和標了 data-no-hans 的內容不碰；關掉時全部換回來。
const SKIP = 'input,textarea,select,pre,code,script,style,[contenteditable],[data-no-hans],.ed,.cz-md,.xv,.no-lang', ATTRS = ['placeholder', 'aria-label', 'title'], NUM = /\d+(?:[.,]\d+)*/g;
/** 查一段字：先找一模一樣的，再把數字換成 {n} 找一次；前後的空白照舊 */
export function lookUp(words, text) {
  const t = text.trim(); if (!t || t.length > 120) return null; const hit = Object.prototype.hasOwnProperty.call(words, t) ? words[t] : null; if (hit) return text.replace(t, () => hit);
  const nums = t.match(NUM); if (!nums) return null; const k = t.replace(NUM, '{n}'); if (!Object.prototype.hasOwnProperty.call(words, k)) return null; let i = 0; return text.replace(t, () => words[k].replace(/\{n\}/g, () => nums[i++] ?? ''));
}
export function startLang(raw, lang = 'en') {
  const words = Object.fromEntries(Object.entries(raw).filter(([k, v]) => typeof v === 'string' && k.length <= 120 && v.length <= 300)), was = new Map(), html = document.documentElement, before = html.lang;
  const swap = (n) => { const p = n.parentElement; if (!p || p.closest(SKIP)) return; const v = lookUp(words, n.data); if (v !== null && v !== n.data) { was.set(n, [n.data, v]); n.data = v; } };
  const attrs = (el) => { for (const a of ATTRS) { const t = el.getAttribute(a); if (!t) continue; const v = lookUp(words, t); if (v !== null && v !== t) { const m = was.get(el) || {}; m[a] = [t, v]; was.set(el, m); el.setAttribute(a, v); } } };
  const walk = (root) => { if (root.nodeType === 3) return swap(root); if (root.nodeType !== 1 || root.closest(SKIP.replace('input,textarea,select,', ''))) return; attrs(root); for (const el of root.querySelectorAll('[placeholder],[aria-label],[title]')) attrs(el); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const list = []; while (w.nextNode()) list.push(w.currentNode); list.forEach(swap); };
  const see = new MutationObserver((l) => { for (const m of l) { if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') swap(m.target); else attrs(m.target); } if (was.size > 6000) for (const n of was.keys()) if (!n.isConnected) was.delete(n); });
  walk(document.body); see.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS }); if (/^[a-z]{2}(-\w+)?$/i.test(lang)) html.lang = lang;
  return () => { see.disconnect(); html.lang = before; for (const [n, v] of was) { if (n.nodeType === 3) { if (n.data === v[1]) n.data = v[0]; } else for (const [a, [from, to]] of Object.entries(v)) if (n.getAttribute(a) === to) n.setAttribute(a, from); } };
}
