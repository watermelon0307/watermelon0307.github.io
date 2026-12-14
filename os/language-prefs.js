// 本機偏好。auto 保留舊版角色和翻譯規則。
(function (root) {
  'use strict';
  const key = 'warmth.lang.preferences';
  const roles = ['input', 'reply', 'voice', 'target'];
  const locales = new Map([['zh-Hant','zh-TW'], ['zh-Hans','zh-CN'], ['ja','ja-JP'], ['ko','ko-KR'], ['en','en-US']]);
  let cache, raw;
  function get(role) {
    if (!roles.includes(role)) return '';
    try {
      const text = localStorage.getItem(key);
      if (text !== raw) { cache = JSON.parse(text); raw = text; }
      return locales.has(cache?.[role]) ? cache[role] : '';
    } catch { return ''; }
  }
  function save(values) {
    if (!roles.every(role => values[role] === '' || locales.has(values[role]))) return false;
    try {
      localStorage.setItem(key, JSON.stringify(Object.fromEntries(roles.map(role => [role, values[role]]))));
      return true;
    } catch { return false; }
  }
  root.WarmthLanguages = {get, save, locale: role => locales.get(get(role))};
  root.addEventListener('focusin', event => {
    const field = event.target;
    if (!field.matches?.('textarea#draft,textarea#gdraft,.composer textarea')) return;
    const lang = get('input');
    if (lang) field.lang = lang;
    else field.removeAttribute('lang');
  });
})(window);
