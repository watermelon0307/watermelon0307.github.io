// 模組頁面會自動載樣式；嵌在別的模組裡時要自己載一次。
let once = null;
export const needStyle = () => (once ||= new Promise((ok) => { const href = new URL('./style.css', import.meta.url).href; if ([...document.styleSheets].some((s) => s.href?.split('?')[0] === href) || document.querySelector(`link[href^="${href}"]`)) return ok(); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = l.onerror = () => ok(); document.head.append(l); }));
