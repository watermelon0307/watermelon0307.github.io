// 直排要靠字型自己帶的「直的字高」。有些裝置上明體最後落到的那套字沒有這份資料（例：只裝了文泉驛正黑的 Linux），
// 直排時每個字的高度都是 0，整行疊在同一格。量一次；疊在一起就改用芝芝自己帶的黑體，它直排是好的。
let stands;
export function serifStands() {
  if (stands !== undefined) return stands;
  if (typeof document === 'undefined' || !document.body) return true;
  const el = document.createElement('span'); el.textContent = '直排';
  el.style.cssText = 'position:absolute;left:-99px;top:0;visibility:hidden;writing-mode:vertical-rl;font:400 20px/1 var(--f-serif);letter-spacing:0;white-space:nowrap';
  document.body.append(el); const tall = el.getBoundingClientRect().height; el.remove();
  return (stands = tall >= 20);                                // 兩個 20px 的字應該有 40 高；連一個字高都不到就是疊住了
}
/** 直排要用的字體：明體站不起來時換成黑體，其他照原樣 */
export const upright = (css) => (serifStands() ? css : css.replace('var(--f-serif)', 'var(--f-ui)'));
