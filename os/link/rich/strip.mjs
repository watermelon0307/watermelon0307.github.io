// 格式列：輸入框上面的一條。選起一段字就會出來，也可以從 ＋ 面板的「排版」一直開著。只幫忙加標記，送出去的還是字。
import { h, icon, paint } from '../../social/kit.mjs';
import { rich, parse } from './view.mjs';
import { put } from './type.mjs';

const EDGE = /^[\s\u3000]+|[\s\u3000]+$/g;
// 斜體用 _…_：*…* 在聊天裡是動作（*笑*）。引用、清單是整行的，沒有收尾
const MARKS = [['bold', '粗體', '**'], ['italic', '斜體', '_'], ['strikethrough', '刪除線', '~~'], ['code', '程式碼', '`'], ['text-quote', '引用', '> ', true], ['list', '清單', '- ', true], ['eye-off', '隱藏文字，點一下才看得到', '||']];
const LINE = /^(?:> |- \[[ x]\] |[-*•] |\d{1,3}[.)] )/;

export function strip(X) {
  let C = null, bar = null, pin = false, shut = false, wait = 0;
  const ta = () => C?.dom?.inp, stick = () => { if (C?.atBottom) C.dom.list.scrollTop = C.dom.list.scrollHeight; };
  /** 選到的是哪幾行（整行）；一般的標記一行一行包，因為標記不能跨行 */
  const span = (t) => { const v = t.value, a = t.selectionStart, b = t.selectionEnd, from = v.lastIndexOf('\n', a - 1) + 1, end = v.indexOf('\n', b > a && v[b - 1] === '\n' ? b - 1 : b); return { v, a, b, from, to: end < 0 ? v.length : end }; };
  const has = (t, m, line) => { const { v, a, b, from, to } = span(t); if (line) { const l = v.slice(from, to).split('\n').filter((x) => x.trim()); return !!l.length && l.every((x) => x.startsWith(m)); } const s = v.slice(a, b); return (v.slice(a - m.length, a) === m && v.slice(b, b + m.length) === m && (m !== '_' || a !== b)) || (s.length > m.length * 2 && s.startsWith(m) && s.endsWith(m) && !s.includes('\n')); };
  function mark(m, line) {
    const t = ta(); if (!t) return; if (document.activeElement !== t) t.focus({ preventScroll: true }); const { v, a, b, from, to } = span(t), on = has(t, m, line); let ok;
    if (line) {
      const rows = v.slice(from, to).split('\n'), next = rows.map((l) => (on ? l.replace(m, '') : !l.trim() && rows.length > 1 ? l : m === '> ' ? m + l : m + l.replace(LINE, ''))).join('\n'), end = from + next.length; ok = put(t, next, from, to, a === b ? Math.max(from, end - (to - b)) : from, end);
    } else if (on) { const out = v.slice(a - m.length, a) === m && v.slice(b, b + m.length) === m, s = out ? v.slice(a, b) : v.slice(a + m.length, b - m.length); ok = put(t, s, out ? a - m.length : a, out ? b + m.length : b, (out ? a - m.length : a), (out ? a - m.length : a) + s.length); } else {
      const s = v.slice(a, b), many = s.includes('\n'); if (a === b) ok = put(t, m + m, a, b, a + m.length);
      else if (m === '`' && many) { const t2 = (a && v[a - 1] !== '\n' ? '\n' : '') + '```\n' + s.replace(/^\n+|\n+$/g, '') + '\n```' + (b < v.length && v[b] !== '\n' ? '\n' : ''); ok = put(t, t2, a, b, a, a + t2.length); } else {
        const next = s.split('\n').map((l) => { const x = l.replace(EDGE, ''); return x ? l.slice(0, l.indexOf(x)) + m + x + m + l.slice(l.indexOf(x) + x.length) : l; }).join('\n'), lead = many ? 0 : s.length - s.trimStart().length, tail = many ? 0 : s.length - s.trimEnd().length;
        ok = put(t, next, a, b, a + lead + (many ? 0 : m.length), a + next.length - tail - (many ? 0 : m.length));
      }
    }
    if (ok === false) X.toast('字數滿了，一則最多 2,000 個字'); draw();
  }
  /** 開著格式列的時候，清單換行會自己接下一項；空的那一項再換行就結束 */
  const carry = (e) => {
    if (e.inputType !== 'insertLineBreak' || !bar) return; const t = ta(), a = t.selectionStart, v = t.value, from = v.lastIndexOf('\n', a - 2) + 1, m = /^(\s*)([-*•] (?:\[[ x]\] )?|(\d{1,3})([.)]) |> )(.*)$/.exec(v.slice(from, a - 1)); if (!m) return;
    if (!m[5].trim()) put(t, '', from, a); else put(t, m[1] + (m[3] ? +m[3] + 1 + m[4] + ' ' : m[2].replace('[x]', '[ ]')), a, a);
  };
  const buttons = () => [
    ...MARKS.map(([ic, label, m, line]) => h('button', { key: ic, 'aria-label': label, title: label.split('，')[0], 'aria-pressed': has(ta(), m, line), onclick: () => mark(m, line) }, icon(ic))),
    h('button.see', { key: 'see', onclick: look, 'aria-label': '預覽排版好的樣子', disabled: !ta().value.trim() }, '預覽'), h('button', { key: 'x', 'aria-label': '收起格式列', onclick: () => { shut = !pin; pin = false; hide(); } }, icon('x'))
  ];
  const draw = () => { if (bar) paint(bar, buttons()); };
  function show() {
    if (bar?.isConnected || !C?.dom?.comp.isConnected) return draw();
    bar = h('div.ri-strip', { role: 'toolbar', 'aria-label': '文字格式', onpointerdown: (e) => { if (document.activeElement === ta()) e.preventDefault(); } }); draw(); C.dom.comp.before(bar); stick();   // 按格式不能搶走輸入框的游標和選取
  }
  function hide() { bar?.remove(); bar = null; stick(); }
  function look() {
    const t = ta().value.trim(); if (!t) return; ta().blur();
    X.openSheet('預覽', [h('div.ri-see', h('div.lk-msg.me.ri-wide', h('div.lk-col', h('div.lk-bub', rich(t, { px: 300, open: X.over.open }))))), X.el('div.lk-acts.one', null, X.el('button.wk-btn', { text: '送出', onclick: () => { X.closeSheet(); C.dom.comp.querySelector('[data-a="send"]').click(); } }))], { cls: 'ri-sheet-see' });
  }
  /** 選起一段字就出來；沒有選了、也不是自己打開的就收掉 */
  const chosen = () => { clearTimeout(wait); if (!C?.dom || document.activeElement !== ta()) return; wait = setTimeout(() => { const t = ta(); if (!t) return; if (t.selectionStart !== t.selectionEnd && t.value.slice(t.selectionStart, t.selectionEnd).trim()) show(); else if (bar && !pin && !long()) hide(); else draw(); }, 160); };
  /** 很長、又有排版的（多半是貼進來的）：先看一眼再送 */
  const long = () => { const v = ta()?.value || ''; if (v.length < 24) return false; const a = parse(v); return !a.plain && (a.wide || v.length > 160); };
  document.addEventListener('selectionchange', chosen);
  X.on('composer', (c) => { C = c; bar = null; shut = false; const t = ta(); t.addEventListener('select', chosen); t.addEventListener('input', carry); if (pin || long()) show(); });
  X.on('input', (c, v) => { if (c !== C) return; if (!v) { shut = false; if (!pin) hide(); else draw(); } else if (!bar && !shut && long()) show(); else draw(); });
  X.before(() => { setTimeout(() => { if (ta() && !ta().value) { shut = false; if (pin) draw(); else hide(); } }); });   // 送出之後
  X.on('close', () => { clearTimeout(wait); C = null; bar = null; pin = false; });
  return { toggle() { if (bar && pin) { pin = false; hide(); return; } pin = true; shut = false; show(); X.setPanel(''); ta()?.focus({ preventScroll: true }); } };
}
