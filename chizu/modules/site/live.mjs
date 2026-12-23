// 網站上會動的部分：目錄、搜尋、展場左右走。預覽直接呼叫它，匯出時把這個函式的原始碼寫進 site.js，兩邊才會一樣。
// 所以裡面只能用參數，不能用到這個檔案外面的東西。
export function live(doc, win, root, load, signal) {
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal, ...more });
  const tree = doc.querySelector('.tr'), wall = doc.querySelector('[data-walk]'), q = doc.getElementById('q'), box = doc.getElementById('hits');
  if (tree && win.innerWidth >= 900) tree.open = true;
  if (wall) {
    on(wall, 'wheel', (e) => { if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; wall.scrollLeft += e.deltaY; e.preventDefault(); }, { passive: false });
    on(doc, 'keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
      wall.scrollBy({ left: d * win.innerWidth * 0.7, behavior: win.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); e.preventDefault();
    });
  }
  if (!q || !box) return;
  const make = (tag, text) => Object.assign(doc.createElement(tag), { textContent: text }), say = (text) => box.replaceChildren(make('p', text)); let data;
  const row = ({ x, at }) => { const a = doc.createElement('a'); a.href = root + x.u; a.append(make('b', x.t), make('small', at >= 0 ? x.x.slice(Math.max(0, at - 14), at + 44) : x.g)); return a; };
  const find = async () => {
    const word = q.value.trim().toLowerCase(); if (!word) return box.replaceChildren();
    try { data = data || await load(); } catch { return say('現在搜尋不了，重新整理看看'); }
    if (word !== q.value.trim().toLowerCase()) return;
    const hits = data.map((x) => { const at = x.x.toLowerCase().indexOf(word); return { x, at, n: (x.t.toLowerCase().includes(word) ? 10 : 0) + (x.g.toLowerCase().includes(word) ? 5 : 0) + (at >= 0 ? 3 : 0) }; }).filter((h) => h.n).sort((a, b) => b.n - a.n).slice(0, 12);
    if (hits.length) box.replaceChildren(...hits.map(row)); else say('沒有找到');
  };
  on(q, 'input', find);
  on(doc, 'keydown', (e) => { if (e.key === 'Escape') { box.replaceChildren(); q.blur(); } });
  on(doc, 'click', (e) => { if (!e.target.closest('.sr')) box.replaceChildren(); });
}
