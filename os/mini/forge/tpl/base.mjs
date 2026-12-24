// 現成小程式共用的開頭：一點點樣式和幾個小函式。拼進每一份 HTML 裡，所以每一份都能自己跑、自己改。
export const html = (title, css, body, js) => String.raw`<!doctype html>
<html lang="zh-Hant">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0 }
html { -webkit-text-size-adjust: 100% }
body { max-width: 640px; margin: 0 auto; padding: 4px 20px 56px; font: 16px/1.6 var(--sans); font-variant-numeric: lining-nums; color: var(--ink); -webkit-tap-highlight-color: transparent }
button, input, select { font: inherit; color: inherit; border: 0; border-radius: 0; background: none; outline-offset: 2px }
button { min-height: 44px; cursor: pointer }
input { width: 100%; min-width: 0; min-height: 48px; padding: 0 14px; font-size: 16px; background: var(--well); border-radius: 12px }
ul { list-style: none }
.go { width: 100%; min-height: 50px; padding: 0 20px; font-weight: 600; color: var(--on-accent); background: var(--accent); border-radius: 14px }
.go:disabled { opacity: .45 }
.txt { padding: 0 8px; font-size: 15px; font-weight: 500; color: var(--ink2) }
h2 { font-size: 13px; font-weight: 500; color: var(--ink2) }
[hidden] { display: none !important }
${css.trim()}
</style>
${body.trim()}
<script>
const $ = s => document.querySelector(s);
// el('button', { textContent: '好', onclick: f }, 子元素…)
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) k in e ? e[k] = props[k] : e.setAttribute(k, props[k]); e.append(...kids.flat().filter(x => x != null && x !== false)); return e; };
// 畫圖用，寫法一樣：svg('circle', { cx: 10, cy: 10, r: 4, fill: 'red' })
const svg = (tag, props = {}, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in props) e.setAttribute(k, props[k]); e.append(...kids.flat(2)); return e; };
const who = id => (mini.people.find(p => p.id === id) || { name: '離開的人' }).name;
const save = (data, id) => mini.save(data, id).catch(e => mini.toast(e.message));
const drop = id => mini.drop(id).catch(e => mini.toast(e.message));
${js.trim()}
</script>
</html>
`;
