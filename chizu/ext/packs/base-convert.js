/* chizu
{
  "id": "base-convert", "name": "進位換算", "version": "1.0.0", "author": "芝芝", "icon": "binary", "chizu": ">=1.0.0",
  "desc": "在筆記裡換算二、八、十、十六進位，改哪一格都可以。",
  "blocks": [{ "id": "number", "name": "進位換算", "icon": "binary", "group": "code", "keywords": "二進位 十六進位 hex binary 八進位", "data": { "value": "42" } }]
}
*/
const BASES = [[10, '十進位', /^-?\d+$/], [2, '二進位', /^-?[01]+$/], [8, '八進位', /^-?[0-7]+$/], [16, '十六進位', /^-?[0-9a-f]+$/i]];
// 用 BigInt 算，很大的數字也不會失準
function read(text, base) { const s = String(text).replace(/[\s_,]/g, '').replace(/^(-?)0[xbo]/i, '$1'); if (!s) return null; const rule = BASES.find((b) => b[0] === base)[2]; if (!rule.test(s)) throw new Error(base === 2 ? '二進位只有 0 和 1' : base === 8 ? '八進位只有 0 到 7' : base === 16 ? '十六進位是 0 到 9 和 A 到 F' : '這裡只能打整數'); const neg = s[0] === '-', body = neg ? s.slice(1) : s, n = BigInt(base === 10 ? body : { 2: '0b', 8: '0o', 16: '0x' }[base] + body); return neg ? -n : n; }
const write = (n, base) => { const s = n.toString(base).toUpperCase(), neg = s[0] === '-' ? '-' : '', b = neg ? s.slice(1) : s; return neg + (base === 2 ? b.replace(/\B(?=(\d{4})+$)/g, ' ') : base === 10 ? b : b.replace(/\B(?=(\w{4})+$)/g, ' ')); };
chizu.block('number', {
  state: { typing: null, text: '', bad: '' },
  view(me) {
    let n = 0n; try { n = BigInt(me.block.value || 0); } catch { n = 0n; } const bits = n === 0n ? 1 : (n < 0n ? -n : n).toString(2).length;
    return ui.col([ui.grid(BASES.map(([b, name]) => ui.input('b' + b, { key: 'b' + b, label: name, mono: true, value: me.state.typing === b ? me.state.text : write(n, b), disabled: me.readOnly })), { min: 180 }), me.state.bad ? ui.text(me.state.bad, { size: 's', tone: 'red' }) : ui.text(`需要 ${bits} 位元${n >= 32n && n <= 0x10ffffn && !(n >= 0xd800n && n <= 0xdfffn) ? `，當成文字是「${String.fromCodePoint(Number(n))}」` : ''}`, { size: 's', dim: true })]);
  },
  on: Object.fromEntries(BASES.map(([b]) => ['b' + b, async (me, text) => { me.state.typing = b; me.state.text = text; me.state.bad = ''; try { const n = read(text, b); if (n !== null) await me.update({ value: String(n) }, { text: `${n} = 0x${n.toString(16).toUpperCase()} = 0b${n.toString(2)}` }); } catch (e) { me.state.bad = e.message; } }]))
});
