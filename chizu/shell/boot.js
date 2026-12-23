// 第一個畫面出現前先套好主題，避免閃一下白色。其餘在 core/theme.mjs。
(function () {
  var s = {}, d = document.documentElement, q = new URLSearchParams(location.search);
  try { s = JSON.parse(localStorage.getItem('chizu.settings') || '{}') || {}; } catch (e) { /* 讀不到就用預設 */ }
  var mode = s['theme.mode'] || 'auto', dark = mode === 'dark' || (mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  var id = (dark && s['theme.night']) || s['theme.id'] || 'origin', mine = (s['theme.mine'] || []).filter(function (t) { return t.id === id; })[0];
  d.dataset.theme = id; d.dataset.mode = dark ? 'dark' : 'light';
  if (mine) for (var c in mine.k) d.style.setProperty('--k-' + c, mine.k[c]);
  ['icons', 'paper', 'turn', 'live'].forEach(function (k) { if (s['theme.' + k]) d.dataset[k] = s['theme.' + k]; });
  if (s['theme.motion'] === 'off') d.dataset.motion = 'off';
  if (s['theme.glass'] === false) d.dataset.glass = 'off'; if (s['theme.round']) d.dataset.round = s['theme.round']; if (s['theme.dense']) d.dataset.dense = 'on';
  if (s['theme.scale']) d.style.setProperty('--scale', s['theme.scale']);
  var v = s['theme.vars'] || {}; for (var k in v) if (/^--[\w-]+$/.test(k)) d.style.setProperty(k, v[k]);
  var solo = d.dataset.solo || q.get('solo'); if (solo && /^[\w-]+$/.test(solo)) { d.dataset.solo = solo; if (!location.hash) location.hash = '#/' + solo; }
  try { if (window.top !== window) d.dataset.framed = ''; } catch (e) { d.dataset.framed = ''; }
  // 在《餘溫》的視窗裡：底部要讓出外殼的 Home 條（見 tokens.css 的 --safe-b）
  try { for (var w = window; w !== w.parent; w = w.parent) if (w.parent.WarmthOS) { d.dataset.shell = ''; break; } } catch (e) { /* 被別的網站嵌進去 */ }
  // 簡體：先把轉換程式叫進來，畫面一出來就是簡體，不會先閃一下繁體。規則和 core/lang.mjs 一樣
  var lang = s.lang || 'auto', hans = lang === 'hans';
  if (lang === 'auto') { var l = []; try { l.push(localStorage.getItem('warmth.lang') || ''); } catch (e) { /* 讀不到就看裝置 */ } l = l.concat(navigator.languages || [navigator.language]); for (var i = 0; i < l.length; i++) { if (/^zh(?:[-_]?(?:hans|cn|sg)|$)/i.test(l[i])) { hans = true; break; } if (/^(?:zh[-_]?(?:hant|tw|hk|mo)|ja|ko|en)/i.test(l[i])) break; } }
  if (hans) { d.lang = 'zh-Hans'; window.WarmthI18n = { lang: function () { return document.documentElement.lang === 'zh-Hans' ? 'zh-Hans' : 'zh-Hant'; } }; var h = document.createElement('script'); h.src = new URL('../../yw-hans.js', document.currentScript.src).href; document.head.appendChild(h); }
  // 上鎖：第一個畫面出現前就先蓋住（modules/settings/lock.mjs）。離開不到設定的時間就不用再輸入一次
  try { var k = JSON.parse(localStorage.getItem('chizu.lock') || '{}') || {}, away = Date.now() - (+localStorage.getItem('chizu.seen') || 0); if (k.on && !(away >= 0 && away < (k.after || 0) * 60000)) d.dataset.locked = ''; } catch (e) { /* 沒有上鎖 */ }
  // 太舊的瀏覽器：照實說，不要留一片空白
  if (!('noModule' in document.createElement('script')) || !window.indexedDB || !CSS.supports('color', 'color-mix(in srgb, red, blue)') || !CSS.supports('container-type', 'inline-size')) d.dataset.old = '';
})();
