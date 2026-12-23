/* chizu
{
  "id": "text-tools", "name": "文字小幫手", "version": "1.0.0", "author": "芝芝", "icon": "text-cursor-input", "chizu": ">=1.0.0",
  "desc": "自動化裡多三個節點：挑出網址和電話、整理文字、算字數。",
  "nodes": [
    { "id": "extract", "name": "挑出網址、Email、電話", "desc": "從一段文字裡找出這些東西", "icon": "text-search", "group": "data", "fields": [{ "id": "text", "label": "文字", "type": "textarea", "required": true }, { "id": "what", "label": "要找什麼", "type": "select", "default": "url", "options": [{ "v": "url", "label": "網址" }, { "v": "email", "label": "Email" }, { "v": "phone", "label": "電話" }, { "v": "tag", "label": "#標籤" }, { "v": "number", "label": "數字" }] }], "outputs": [{ "id": "list", "name": "找到的", "type": "list" }, { "id": "first", "name": "第一個", "type": "text" }, { "id": "count", "name": "幾個", "type": "number" }] },
    { "id": "tidy", "name": "整理文字", "desc": "全形半形、空白、重複的行", "icon": "text-wrap", "group": "data", "fields": [{ "id": "text", "label": "文字", "type": "textarea", "required": true }, { "id": "how", "label": "怎麼整理", "type": "select", "default": "space", "options": [{ "v": "space", "label": "去掉多餘的空白" }, { "v": "half", "label": "英數改成半形" }, { "v": "unique", "label": "拿掉重複的行" }, { "v": "sort", "label": "每一行排序" }] }], "outputs": [{ "id": "text", "name": "整理好的文字", "type": "text" }] },
    { "id": "count", "name": "算字數", "desc": "中文算字，英文算單字", "icon": "hash", "group": "data", "fields": [{ "id": "text", "label": "文字", "type": "textarea", "required": true }], "outputs": [{ "id": "words", "name": "字數", "type": "number" }, { "id": "lines", "name": "行數", "type": "number" }] }
  ],
  "tools": [{ "id": "count", "name": "算字數", "desc": "算一段文字有幾個字，中文算字、英文算單字", "perm": "read", "params": { "type": "object", "required": ["text"], "properties": { "text": { "type": "string", "title": "文字" } } } }]
}
*/
const RULE = { url: /https?:\/\/[^\s<>"'（）「」，。]+/g, email: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, phone: /(?:\+\d{1,3}[ -]?)?(?:0\d{1,3}|\(0\d{1,3}\))[ -]?\d{3,4}[ -]?\d{3,4}/g, tag: /#[\p{L}\p{N}_-]+/gu, number: /-?\d[\d,]*(?:\.\d+)?/g };
const HOW = { space: (t) => t.replace(/[ \t\u3000]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim(), half: (t) => t.replace(/[！-～]/g, (c) => (/[，。！？：；（）]/.test(c) ? c : String.fromCharCode(c.charCodeAt(0) - 0xfee0))).replace(/\u3000/g, ' '), unique: (t) => [...new Set(t.split('\n'))].join('\n'), sort: (t) => t.split('\n').sort((a, b) => a.localeCompare(b, 'zh-Hant')).join('\n') };
const count = (t) => { const s = String(t ?? ''), han = (s.match(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) || []).length, words = (s.replace(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g, ' ').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length; return { words: han + words, lines: s ? s.split('\n').length : 0 }; };
chizu.node('extract', ({ text, what }) => { const list = [...new Set(String(text ?? '').match(RULE[what] || RULE.url) || [])]; return { list, first: list[0] || '', count: list.length }; });
chizu.node('tidy', ({ text, how }) => ({ text: (HOW[how] || HOW.space)(String(text ?? '')) }));
chizu.node('count', ({ text }) => count(text));
chizu.tool('count', ({ text }) => { const r = count(text); return { message: `${r.words} 個字，${r.lines} 行`, data: r }; });
