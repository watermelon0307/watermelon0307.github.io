// 在使用者按下去的那一頁執行：帶走這一頁的內容、選取的部分、有哪些圖。最後一行的值就是交回去的結果。
(() => {
  const d = document, s = getSelection(), box = d.createElement('div'), pics = [...d.images]; if (s?.rangeCount && !s.isCollapsed) box.append(s.getRangeAt(0).cloneContents());
  const cut = (n) => {
    for (const x of n.querySelectorAll('script,style,noscript,iframe,object,embed,form,input,textarea,select,svg,link[rel=stylesheet],[data-chizu-ui]')) if (x.type !== 'application/ld+json') x.remove();
    for (const m of n.querySelectorAll('mark[data-chizu]')) m.replaceWith(...m.childNodes); return n;
  };
  const all = d.documentElement.cloneNode(true); [...all.querySelectorAll('img')].forEach((i, k) => { const u = pics[k] && (pics[k].currentSrc || pics[k].src); if (u && !/^data:/.test(u)) { i.src = u; i.removeAttribute('srcset'); } });
  return { url: location.href, title: d.title, html: cut(all).outerHTML.slice(0, 6e6), selection: box.childNodes.length ? cut(box).innerHTML.slice(0, 2e6) : '', images: [...new Set(pics.map((i) => i.currentSrc || i.src).filter((u) => /^https?:/.test(u)))].slice(0, 400) };
})();
