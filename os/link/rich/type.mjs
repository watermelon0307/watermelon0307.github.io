// 在輸入框裡改一段字。游標在裡面的時候走瀏覽器自己的「插入文字」，系統的復原（⌘Z、搖一搖、三指往左）就退得回去。
/** 把 from 到 to 換成 text，選取停在 a 到 b。放不下（maxlength）回傳 false */
export function put(ta, text, from, to, a = from + text.length, b = a) {
  if (ta.maxLength > 0 && ta.value.length - (to - from) + text.length > ta.maxLength) return false;
  const here = document.activeElement === ta; let ok = false;
  if (here) { ta.setSelectionRange(from, to); try { ok = document.execCommand(text ? 'insertText' : 'delete', false, text || undefined); } catch { ok = false; } }
  if (!ok) { ta.setRangeText(text, from, to, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
  if (here) ta.setSelectionRange(a, b);   // 沒有焦點的時候不碰選取：iPhone 會因此跳出鍵盤
  return true;
}
