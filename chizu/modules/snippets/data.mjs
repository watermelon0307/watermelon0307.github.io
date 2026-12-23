// 片段的資料與搜尋。一份是一段程式（type: 'code'），或一組指令（type: 'set'）。
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO } from '../../core/time.mjs';
import { has } from '../../core/find.mjs';
import { langOf, langName, langExt, guessLang } from '../../editor/blocks/tokens.mjs';
import { isSecret } from './vars.mjs';

export const isSet = (s) => s?.type === 'set';
export const cmdsOf = (s) => (Array.isArray(s?.cmds) ? s.cmds : []).filter((c) => c && typeof c.cmd === 'string');
export const codeOf = (s) => String(s?.code || '');
export const bodyOf = (s) => (isSet(s) ? cmdsOf(s).map((c) => (c.say ? `# ${c.say}\n` : '') + c.cmd).join('\n\n') : codeOf(s));
/** 清單左邊那個短標籤：js、sql、sh…；指令集是 $ */
export const markOf = (s) => (isSet(s) ? '$' : langExt(s?.lang));
export const kindName = (s) => (isSet(s) ? '指令集' : langName(s?.lang));

const NOTE = /^(?:\/\/|#(?!include|define|!|\w+[\s,{.:])|--|\/\*|\*|<!--)/;
export function lineOf(s, q = '') {
  const lines = bodyOf(s).split('\n').map((l) => l.trim()).filter(Boolean), word = q.trim().split(/\s+/)[0], hit = word && lines.find((l) => has(l, word)); if (hit) return hit.slice(0, 140);
  return isSet(s) ? `${cmdsOf(s).length} 個指令` : (lines.find((l) => !NOTE.test(l)) || lines[0] || '').slice(0, 140);
}
const lastOf = (s) => [s.usedAt, s.updatedAt, s.createdAt].filter((x) => typeof x === 'string').sort().pop() || '';
export const recent = (a, b) => !!b.pinned - !!a.pinned || (lastOf(b) > lastOf(a) ? 1 : -1);
export const all = () => store.all('snippet').slice().sort(recent);

const WEIGHT = { title: 8, tags: 5, lang: 3, note: 3, body: 1 };
/** 每個字都要找得到；名字對得上的排前面 */
export function search(list, q) {
  const words = String(q || '').trim().split(/\s+/).filter(Boolean); if (!words.length) return list;
  return list.map((s) => {
    const f = { title: s.title || '', tags: (s.tags || []).join(' '), lang: isSet(s) ? '指令 終端機 terminal' : `${langName(s.lang)} ${langExt(s.lang)}`, note: s.note || '', body: bodyOf(s) }; let score = 0;
    for (const w of words) { const best = Math.max(0, ...Object.keys(WEIGHT).map((k) => (has(f[k], w) ? WEIGHT[k] : 0))); if (!best) return null; score += best; }
    return { s, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score || recent(a.s, b.s)).map((x) => x.s);
}
export async function quick(q) {
  const t = q.trim(); if (t.length < 2) return []; const hits = search(all(), t).filter((s) => has(s.title || '', t.split(/\s+/)[0])).slice(0, 4), copy = (s) => import('./parts.mjs').then((m) => m.quickCopy(null, s));
  return hits.map((s) => ({ id: 'copy-' + s.id, icon: isSet(s) ? 'square-terminal' : 'copy', title: isSet(s) ? s.title : `複製「${s.title}」`, sub: lineOf(s), run: () => (isSet(s) ? import('../../core/router.mjs').then((m) => m.go('#/snippets/' + s.id)) : copy(s)) }));
}

export const createSnippet = (d) => store.create('snippet', { title: '沒有名稱的片段', ...d, title: String(d.title || '').trim() || guessTitle(d) || '沒有名稱的片段', lang: langOf(d.lang) }, { label: '新增片段' });
/** 複製過一次：記時間和這次填的值，下次先帶出來。密碼和金鑰不記 */
export const markUsed = (id, vals = {}) => { const keep = Object.fromEntries(Object.entries(vals).filter(([k, v]) => v && !isSecret(k))); store.update(id, (s) => ({ used: (s.used || 0) + 1, usedAt: nowISO(), vals: { ...s.vals, ...keep } }), { undo: false, keepTime: true }); };
export const newCmd = (cmd = '', say = '') => ({ id: shortId(6), cmd, say });

/** 沒給名字時：開頭的註解、函式或類別的名稱、資料表的名稱 */
export function guessTitle({ code = '', cmds, type }) {
  if (type === 'set') return cmds?.[0]?.say || ''; const first = code.split('\n').map((l) => l.trim()).find(Boolean) || '', note = /^(?:\/\/|#(?!!|include)|--|\/\*+|<!--)\s*(.+?)\s*(?:\*\/|-->)?$/.exec(first); if (note && [...note[1]].length <= 40) return note[1];
  const m = /(?:function\s*\*?|\bdef|\bfunc|\bfn|\bclass|\binterface|\bstruct)\s+([A-Za-z_$][\w$]*)/.exec(code) || /\b(?:FROM|INTO|UPDATE|TABLE)\s+([\w.]+)/i.exec(code) || /^(?:const|let|var|export const)\s+([\w$]+)/m.exec(code); return m ? m[1] : [...first].slice(0, 32).join('');
}
export const langFor = (code, name = '') => langOf(/\.([\w+#]+)$/.exec(name)?.[1] || '') || guessLang(code) || '';

const PROMPT = /^(?:[\w.-]+@[\w.-]+[^\n$#%]*)?(?:\$|%|❯|➜|PS [^\n>]*>|>)\s+/;
/** 貼上一整段終端機文字：# 開頭是下一行的說明，$ 拿掉，行尾的反斜線接下一行 */
export function parseCmds(text) {
  const out = []; let say = [], open = null;
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    const l = raw.trim(); if (open) { open.cmd += '\n' + raw.trimEnd(); if (!/\\$/.test(l)) open = null; continue; }
    if (!l) { say = []; continue; } const note = /^(?:#+|\/\/|::|REM\b)\s*(.+)$/i.exec(l); if (note) { say.push(note[1]); continue; }
    let cmd = l.replace(PROMPT, ''); const tail = /\s+#\s+(.+)$/.exec(cmd); if (tail && !((cmd.slice(0, tail.index).match(/["']/g) || []).length % 2)) { say.push(tail[1]); cmd = cmd.slice(0, tail.index).trim(); }
    const row = newCmd(cmd, say.join(' ')); out.push(row); say = []; if (/\\$/.test(l)) open = row;
  }
  return out;
}
