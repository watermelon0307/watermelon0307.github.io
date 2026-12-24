// 匯出的網頁怎麼寫。每一頁自己帶著樣式和小圖：iPhone 的「檔案」只打開單獨一頁，讀不到旁邊的圖片。
// 內容一律當純文字寫進去（w`…` 會轉義），沒有指令碼，也不會自己去連任何網站。
const HTML = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => HTML[c]);
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const put = (v) => (v == null || v === false ? '' : Array.isArray(v) ? v.map(put).join('') : v instanceof Safe ? v.s : esc(v));
/** w`<p>${朋友寫的字}</p>`：放進去的值都會轉義，另一個 w`…` 的結果照原樣放 */
export const w = (bits, ...v) => new Safe(bits.map((b, i) => b + (i < v.length ? put(v[i]) : '')).join(''));
/** 一段話：網址可以點，換行由樣式留住。網址後面接著的標點（。，！）不算在網址裡 */
export function say(text) {
  const s = String(text ?? ''); let out = '', i = 0;
  for (const m of s.matchAll(/https?:\/\/[^\s<>"'\u2010-\u2027\u3000-\u303f\uff00-\uffef]+/g)) {
    const url = (m[0].includes('(') ? m[0] : m[0].replace(/\).*$/, '')).replace(/[.,;:!?\]]+$/, '');
    out += esc(s.slice(i, m.index)) + `<a href="${esc(url)}" rel="noreferrer">${esc(url)}</a>`; i = m.index + url.length;
  }
  return new Safe(out + esc(s.slice(i)));
}
/** 從這一頁連到壓縮檔裡的另一個檔案 */
export const path = (from, to) => '../'.repeat(from.split('/').length - 1) + to.split('/').map(encodeURIComponent).join('/');

const CSS = `
:root{color-scheme:light dark;--bg:#f5f4f0;--card:#fffefc;--ink:#23272e;--ink2:#646a75;--line:#d9d6cd;--mine:#d9e4ee;--sel:#3a5f86;--serif:"Songti TC","Noto Serif TC","Noto Serif CJK TC","PMingLiU",serif;--num:Baskerville,Palatino,"Palatino Linotype","Times New Roman",serif}
@media(prefers-color-scheme:dark){:root{--bg:#171a1f;--card:#22262d;--ink:#e8e8ea;--ink2:#9ea4af;--line:#363b45;--mine:#2c3c4d;--sel:#a6c4e0}}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--ink);font:16px/1.7 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif;-webkit-text-size-adjust:100%;overflow-wrap:anywhere}
main{max-width:680px;margin:0 auto;padding:clamp(40px,9vw,88px) 22px 120px}
a{color:var(--sel)}ul,ol{list-style:none}img{display:block;max-width:100%;height:auto}i{font-style:normal}
h1{font:700 clamp(30px,8vw,44px)/1.25 var(--serif);letter-spacing:.02em}h1+p{margin:10px 0 32px;color:var(--ink2)}
h2{margin:56px 0 14px;font:700 21px/1.5 var(--serif);letter-spacing:.03em}h1+p+h2{margin-top:0}h3{font-size:17px;font-weight:600;line-height:1.5}
small,.s{color:var(--ink2);font-size:13.5px;line-height:1.65}.t{white-space:pre-line}.none{color:var(--ink2)}
.a{flex:none;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--line) center/cover;font-size:16px;font-weight:600;line-height:1}
.slip{border-top:2px solid var(--ink)}.slip>li{padding:15px 0;border-bottom:1px solid var(--line)}
.l{display:flex;align-items:baseline;gap:10px}.l>a,.l>span{flex:0 1 auto;min-width:0}.l>i{flex:1;min-width:20px;border-bottom:2px dotted var(--line)}.l>b{font:400 25px/1.1 var(--num);font-variant-numeric:lining-nums}
.slip .l>:first-child{font-size:18px;font-weight:600}.in{margin-top:8px}.in .l{padding:3px 0}.in .l>:first-child{font-size:15px;font-weight:400}.in .l>b{font-size:17px}
.mon{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:-12px;font-size:14px}.mon b{font-weight:600;color:var(--ink2)}
.d{position:sticky;top:0;z-index:1;margin:44px 0 16px;padding:10px 0;background:var(--bg);border-bottom:1px solid var(--line);font-size:16px}
.m{position:relative;margin-top:4px;padding-left:46px}.m.n{margin-top:18px}.m>.a{position:absolute;left:0;top:2px;width:34px;height:34px;font-size:13px}.m .w{margin:0 0 3px 2px;font-size:13px;color:var(--ink2)}
.x{display:flex;align-items:flex-end;gap:8px}.x>time{flex:none;font-size:12px;line-height:1.6;color:var(--ink2)}
.b{min-width:0;max-width:78%;padding:8px 14px;border-radius:6px 18px 18px 18px;background:var(--card)}.m.me{padding-left:0}.me .x{flex-direction:row-reverse}.me .b{border-radius:18px 6px 18px 18px;background:var(--mine)}
.b.bare{padding:0;background:none;border-radius:0}.b img{border-radius:14px}.b .q{margin-bottom:6px;padding-left:10px;border-left:2px solid var(--line);font-size:13.5px;line-height:1.6;color:var(--ink2)}.me .b .q{border-color:var(--ink2)}
.b .e{font-size:44px;line-height:1.2}.k{display:block;width:120px;height:120px;background:center/contain no-repeat}.r{margin-top:2px;font-size:13px;color:var(--ink2)}.me .r{text-align:right}.y{margin:16px 0;text-align:center;font-size:13px;color:var(--ink2)}
.who{display:flex;gap:16px;padding:18px 0;border-top:1px solid var(--line)}.who>div{flex:1;min-width:0}.who .t{margin-top:6px}
.post{display:grid;grid-template-columns:76px minmax(0,1fr);gap:0 14px;padding:30px 0;border-top:1px solid var(--line)}.post>.dt b{display:block;font:400 44px/1 var(--num);font-variant-numeric:lining-nums}.post>.dt{font-size:13px;line-height:1.5;color:var(--ink2)}.post>.dt b{color:var(--ink);margin-bottom:6px}.post>div>*+*{margin-top:12px}
.g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.g.one{display:block}.g img{width:100%;aspect-ratio:1;object-fit:cover}.g.one img{width:auto;max-width:min(360px,100%);aspect-ratio:auto}
.c{padding-left:14px;border-left:2px solid var(--line);font-size:14.5px}.c b{font-weight:600}
.o{padding:26px 0;border-top:1px solid var(--line)}.o>*+*{margin-top:12px}.o dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px 20px}.o dt{color:var(--ink2);font-size:14px;line-height:1.9}
.f{display:flex;gap:16px;padding:14px 0;border-top:1px solid var(--line)}.f>img{flex:none;width:52px;height:72px;object-fit:cover}.f>div{flex:1;min-width:0}.f>b{font:400 22px/1.4 var(--num);font-variant-numeric:lining-nums}
.w{line-height:1.6}.h{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:28px 16px}.h img{width:100%;aspect-ratio:1;object-fit:cover;margin-bottom:10px}
.n>.n{margin-left:18px}.p{padding:14px 0;border-top:1px solid var(--line)}.p>*+*{margin-top:6px}.p .p{margin:12px 0 0;padding:0 0 0 16px;border-top:0;border-left:2px solid var(--line)}.p img{max-width:min(320px,100%)}.p .g{max-width:480px}
@media print{body{background:#fff}.d{position:static}}`;
/** 一頁的開頭。lead：標題下面那一句；css：這一頁的頭像和表情 */
export const head = (title, lead, more, css = '') => `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex">
<title>${esc(title)}</title><style>${CSS}${css}</style></head><body><main><h1>${esc(title)}</h1>${lead ? put(w`<p>${lead}</p>`) : ''}${put(more)}
`;
export const TAIL = '\n</main></body></html>\n';
