// 書籤小程式：在別的網頁上按一下，打開芝芝的小視窗，把那一頁的內容交過去。
// 只有自己打開的那個視窗、而且網址是芝芝的，才會把內容給它；圖片也只拿這一頁上看得到的那些。
const page = (home, origin) => {
  const d = document, s = getSelection(), box = d.createElement('div'), pics = [...d.images], ok = new Set(pics.map((i) => i.currentSrc || i.src)); if (s && s.rangeCount && !s.isCollapsed) box.append(s.getRangeAt(0).cloneContents());
  const cut = (n) => { n.querySelectorAll('script,style,noscript,iframe,object,embed,form,input,textarea,select,link[rel=stylesheet],svg').forEach((x) => { if (x.type !== 'application/ld+json') x.remove(); }); return n; };
  const all = d.documentElement.cloneNode(true); [...all.querySelectorAll('img')].forEach((i, k) => { const u = pics[k] && (pics[k].currentSrc || pics[k].src); if (u && !/^data:/.test(u)) { i.src = u; i.removeAttribute('srcset'); } });
  const say = String(s).slice(0, 1200), w = open(home + '#/clipper/catch?url=' + encodeURIComponent(location.href) + '&title=' + encodeURIComponent(d.title) + (say ? '&text=' + encodeURIComponent(say) : ''), 'chizu-clip', 'width=460,height=760');
  if (!w) { location.href = home + '#/clipper/catch?url=' + encodeURIComponent(location.href) + '&title=' + encodeURIComponent(d.title) + (say ? '&text=' + encodeURIComponent(say) : ''); return; }
  addEventListener('message', (e) => {
    if (e.source !== w || e.origin !== origin || !e.data) return;
    if (e.data.chizu === 'ready') w.postMessage({ chizu: 'page', url: location.href, title: d.title, html: cut(all).outerHTML.slice(0, 6e6), selection: box.childNodes.length ? cut(box).innerHTML : '' }, origin);
    if (e.data.chizu === 'image' && ok.has(e.data.url)) fetch(e.data.url).then((r) => r.blob()).then((b) => w.postMessage({ chizu: 'image', url: e.data.url, blob: b }, origin), () => w.postMessage({ chizu: 'image', url: e.data.url, blob: null }, origin));
  });
};
/** 書籤用的那一串。home：芝芝的網址（結尾是 /） */
export function bookmarklet(home) {
  const base = String(home).replace(/#.*$/, ''), body = page.toString().replace(/\s*\n\s*/g, '');
  return 'javascript:' + encodeURI(`(${body})(${JSON.stringify(base)},${JSON.stringify(new URL(base).origin)})`).replace(/#/g, '%23').replace(/'/g, '%27');
}
export const homeUrl = () => new URL('../../', import.meta.url).href;
