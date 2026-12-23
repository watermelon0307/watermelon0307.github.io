// 內文排版、翻譯、語音字幕、長圖、禮物以外的「一則訊息長什麼樣」。登記方式見 ext.mjs。
//   format.mjs、rich-body.mjs   哪些字算排版（純文字一個字都不動）、怎麼畫
//   rich-bar.mjs  輸入框上面那一排小工具、預覽、表格／公式／連結的小面板
//   rich-tr.mjs   譯文：放在原文下面、換語言、收起
//   rich-say.mjs  語音字幕：錄音時產生、播放時跟著走、收到後轉成文字
//   rich-shot.mjs 多選之後「做成長圖」（畫面在 os/social/shot.mjs）
// 展開與否只記在這次打開的聊天室（C.full），不存檔。
import { h, css } from '../social/kit.mjs';
import { mdReady } from '../social/markdown.mjs';
import { long } from './format.mjs';
import { body } from './rich-body.mjs';
import bar from './rich-bar.mjs';
import tr from './rich-tr.mjs';
import say from './rich-say.mjs';
import shot from './rich-shot.mjs';

export default async function (X) {
  await Promise.all([css(import.meta.url, './rich.css'), css(import.meta.url, './cards.css'), mdReady]);
  X.format((m) => (m.body ? body(m.body) : null));

  // ---------- 很長的訊息先收起來 ----------
  X.look((node, m, C) => {
    const bub = node.querySelector('.lk-bub'), t = bub?.querySelector('.lkr-t'); if (!t || !['text', 'bot'].includes(m.kind) || !long(m.body)) return;
    const key = m.id || m.cid, set = (on) => { bub.classList.toggle('lkr-cut', !on); b.textContent = on ? '收起' : '展開全文'; b.setAttribute('aria-expanded', String(on)); };
    const b = h('button.lkr-more', { onclick: (e) => { e.stopPropagation(); const on = !C.full?.has(key); (C.full ||= new Set())[on ? 'add' : 'delete'](key); set(on); if (!on) node.scrollIntoView({ block: 'nearest' }); } });
    t.after(b); set(!!C.full?.has(key));
  });
  for (const part of [bar, tr, say, shot]) try { part(X); } catch (e) { console.warn('[link] 排版', e); }
}
