// 打公式：上面方格紙是排好的樣子，下面是原始碼（LaTeX）和一塊符號鍵盤。不會 LaTeX 的人只按鍵盤也打得出來。
import { h, icon, btn, iconBtn, copy } from '../../social/kit.mjs';
import { cache } from '../../social/net.mjs';
import { ready, parse } from './view.mjs';
import { check, math } from './math.mjs';
import { PAGES } from './palette.mjs';
import { put } from './type.mjs';

const HOLE = '□', has = (k) => k.some((x) => typeof x === 'object' && (x.t === 'm' || x.t === 'math' || (x.k && has(x.k))));
/** 畫一條公式，要填的地方淡一點 */
function draw(src, display) { const { tree } = check(src); if (!tree) return null; const m = math(tree, { display, src }); for (const x of m.querySelectorAll('mi,mo')) if (x.textContent === HOLE) x.classList.add('ri-hole'); return m; }
/** 放在句子裡的寫法：$…$ 太像錢或太短的時候換成 \(…\) */
const inline = (s) => ['$' + s + '$', '\\(' + s + '\\)'].find((t) => has(parse('中 ' + t + ' 文').k)) || '\\(' + s + '\\)';

/** o：{ room, src, insert(字) 放進輸入框, send(字) } */
export async function openFormula(stage, o) {
  await ready(); const mem = cache('ri.math.' + o.room); let src = o.src ?? mem.get() ?? '', page = src ? 1 : 0, ta, pos = [src.length, src.length];
  return stage.push((v) => {
    v.el.classList.add('ri-fx'); v.title('公式');
    v.right(iconBtn('copy', '複製 LaTeX', async () => stage.toast(!src.trim() ? '還沒有公式' : (await copy(src.trim())) ? '複製好了' : '這個瀏覽器不讓複製')));
    let last = null, paper, why, feet = null; const here = () => document.activeElement === ta;
    const at = () => (here() ? [ta.selectionStart, ta.selectionEnd] : pos);
    const show = () => {
      const s = src.trim(), full = s.replace(/\{\s*\}/g, '{' + HOLE + '}').replace(/\[\s*\](?=\{)/g, '[' + HOLE + ']'), node = s ? draw(full, true) : null, error = s && !node ? check(full).error : '';
      if (node || !s) last = node; paper.classList.toggle('stale', !node && !!s); paper.replaceChildren(last || h('p', '在下面打，或從鍵盤挑一條來改')); why.textContent = error || '';
      const ok = !!node && !/\{\s*\}/.test(s); if (ok !== feet) { feet = ok; v.foot(btn('放進輸入框', () => { done(); o.insert(inline(s1())); }, { disabled: !ok }), btn('傳到聊天室', () => { done(); o.send('$$' + s1() + '$$'); }, { kind: 'main', icon: 'send', disabled: !ok })); }
    };
    const s1 = () => src.trim().replace(/\s*\n\s*/g, ' '), done = () => mem.set(null);
    const input = () => { src = ta.value; pos = [ta.selectionStart, ta.selectionEnd]; if (o.src == null) mem.set(src || null); show(); };
    /** 按一個鍵：有選起來的字就放進第一格，游標停在下一個要填的地方 */
    const press = ([, t]) => {
      if (page === 0 && src.trim() && !here()) { const was = src; ta.value = t; pos = [t.length, t.length]; input(); pos = [t.length, t.length]; stage.toast('換成這一條了', { action: { label: '復原', run: () => { ta.value = was; input(); pos = [was.length, was.length]; } } }); return; }
      const [a, b] = at(), pick = ta.value.slice(a, b), k = t.indexOf('‸'), s = k < 0 ? t : t.slice(0, k) + pick + t.slice(k + 1), next = k < 0 ? -1 : pick ? s.indexOf('{}', k + pick.length) + 1 || s.length : k;
      if (!put(ta, s, a, b, a + (next < 0 ? s.length : next))) return stage.toast('太長了，一條公式放得下 500 個字'); pos = [a + (next < 0 ? s.length : next), a + (next < 0 ? s.length : next)]; if (k < 0 && here()) return; src = ta.value;
    };
    const go = (n) => { pos = [n, n]; if (here()) ta.setSelectionRange(n, n); };
    /** 往左刪：一個指令算一個字，空的 {} 整組拿掉 */
    const back = () => { const [a, b] = at(), t = ta.value; if (a !== b) { put(ta, '', a, b); return go(a); } const m = /(\\[A-Za-z]+(?:[_^]?\{\}|\[\])*\{?| ?\\[A-Za-z]+ ?|\\[^A-Za-z]|[_^]\{|[\s\S])$/.exec(t.slice(0, a)); if (!m) return; const open = m[0].endsWith('{') && t[a] === '}', from = a - m[0].length; let to = a + (open ? 1 : 0); if (open) while (t.startsWith('{}', to)) to += 2; put(ta, '', from, to); go(from); };
    const hop = () => { const [, b] = at(), t = ta.value, e = t.slice(b).search(/\{\}|\[\]/), z = t.slice(b).search(/[}\]]/); go(e >= 0 ? b + e + 1 : z >= 0 ? b + z + 1 : t.length); };
    const step = (d) => { const [a, b] = at(), t = ta.value; if (d < 0) { const m = /(\\[A-Za-z]+ ?|[\s\S])$/.exec(t.slice(0, a)); go(m ? a - m[0].length : 0); } else { const m = /^(\\[A-Za-z]+ ?|[\s\S])/.exec(t.slice(b)); go(m ? b + m[0].length : t.length); } };
    const still = (e) => e.preventDefault();   // 按鍵盤不搶輸入框的游標，也不會讓手機鍵盤跳出來又收掉
    v.draw(() => [
      h('div.ri-paper', { key: 'paper' }, h('div.ri-form', { ref: (el) => { paper = el; }, keep: true, tabindex: '0', role: 'group', 'aria-label': '排好的樣子' })),
      h('p.ri-why', { key: 'why', role: 'status', keep: true, ref: (el) => { why = el; } }),
      h('textarea.ri-src', { key: 'src', rows: 2, value: src, maxlength: 500, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', placeholder: '\\frac{1}{2}', 'aria-label': '公式的原始碼', ref: (el) => { ta = el; if (feet === null) queueMicrotask(() => v.alive && show()); }, oninput: input, onblur: () => { pos = [ta.selectionStart, ta.selectionEnd]; } }),
      h('div.ri-tabs', { key: 'tabs', role: 'tablist', 'aria-label': '符號的分類', onpointerdown: still }, PAGES.map(([n], i) => h('button', { key: n, role: 'tab', 'aria-selected': i === page, onclick: () => { page = i; v.redraw.now(); v.el.querySelector('.ri-keys').scrollTop = 0; } }, n))),
      h('div.ri-keys', { key: 'keys', class: ['full', 'pad', '', 'flat', 'flat', 'flat'][page], onpointerdown: still }, PAGES[page][1].map((k) => h('button.ri-key', { key: page + k[0], 'aria-label': k[2], onclick: () => press(k) }, page === 0 ? [draw(k[0]), h('small', k[2])] : h('span', draw(k[0]))))),
      h('div.ri-move', { key: 'move', role: 'group', 'aria-label': '移動游標', onpointerdown: still }, [['chevron-left', '往左', () => step(-1)], ['chevron-right', '往右', () => step(1)], [null, '下一格', hop], ['delete', '往左刪', back]].map(([ic, n, fn]) => h('button', { key: n, 'aria-label': ic && n, onclick: fn }, ic ? icon(ic) : n)))
    ]);
  });
}
