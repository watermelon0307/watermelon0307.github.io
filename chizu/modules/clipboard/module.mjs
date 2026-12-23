// 剪貼簿：在芝芝裡複製過的東西找得回來，常用的句子存成片語。
import { defineModule } from '../../core/registry.mjs';

const go = (h) => import('../../core/router.mjs').then((m) => m.go(h));
export default defineModule({
  id: 'clipboard', name: '剪貼簿', en: 'Clipboard', icon: 'clipboard', tint: 'cocoa', group: 'tool', order: 5, base: import.meta.url, desc: '複製過的東西，找得回來', keywords: '複製 貼上 歷史 片語 常用句 範本 轉大小寫 全形 半形',
  kinds: [
    { kind: 'clip', name: '剪貼', icon: 'clipboard', color: 'cocoa', private: true, noSearch: true, linkable: false, recent: false, route: () => '#/clipboard', text: (o) => o.text || '', defaults: { text: '', type: 'text', blobId: null, from: '', pinned: false, usedAt: '' } },
    { kind: 'phrase', name: '片語', icon: 'message-square-text', color: 'cocoa', linkable: false, recent: false, route: () => '#/clipboard/phrases', text: (o) => o.text || '', defaults: { text: '' } }
  ],
  tools: () => import('./tools.mjs').then((m) => m.clipTools),
  commands: [
    { id: 'clipboard.panel', title: '貼上之前複製的', icon: 'clipboard-list', keywords: '剪貼簿 歷史 片語', keys: 'mod+shift+v', anywhere: true, run: () => import('./catch.mjs').then((m) => m.open()) },
    { id: 'clipboard.read', title: '把剪貼簿的內容留下來', icon: 'clipboard-paste', keywords: '讀取 貼上 保存', run: () => import('./data.mjs').then((m) => m.takeNow('讀取剪貼簿')).then((id) => { if (id) go('#/clipboard'); }) },
    { id: 'clipboard.phrase', title: '新的常用片語', icon: 'message-square-plus', keywords: '範本 罐頭 常用句', run: () => import('./phrase-edit.mjs').then((m) => m.openPhrase()) }
  ],
  captures: [{ id: 'clipboard', title: '剪貼簿', icon: 'clipboard-paste', order: 60, run: ({ text, close } = {}) => { close?.(); return import('./data.mjs').then((m) => (text?.trim() ? m.take({ text }, '快速加入') : m.takeNow('讀取剪貼簿'))); } }],
  widgets: [{ id: 'clipboard.recent', title: '剪貼簿', desc: '最近複製的，按一下再複製一次', icon: 'clipboard', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs') }],
  settings: [{ id: 'clipboard', title: '剪貼簿', icon: 'clipboard', order: 46, load: () => import('./settings.mjs') }],
  onBoot: () => import('./catch.mjs').then((m) => m.start())
});
