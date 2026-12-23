// 翻譯：文字、照片、文件、對話與固定譯名。開機只載入這一支；真的去翻的東西用到才載入。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

// 選過一次字才需要旁邊那顆「翻譯」
const picked = typeof document === 'undefined' ? Promise.resolve() : new Promise((ok) => { const see = () => { if (getSelection()?.isCollapsed !== false) return; document.removeEventListener('selectionchange', see); ok(); }; document.addEventListener('selectionchange', see); });

defineModule({
  id: 'translate', name: '翻譯', en: 'Translate', icon: 'translate', tint: 'taro', group: 'tool', order: 8, base: import.meta.url, desc: '文字、圖片、文件與術語表', keywords: '翻譯 語言',
  kinds: [
    { kind: 'phrase', name: '收藏的翻譯', icon: 'star', color: 'taro', recent: false, route: () => '#/translate/saved', text: (o) => [o.title, o.result].filter(Boolean).join('\n'), sub: (o) => o.result || '', defaults: { title: '', result: '', from: 'en', to: 'zh-Hant', reading: '' } },
    { kind: 'transdoc', name: '文件翻譯', icon: 'file-text', color: 'taro', route: (o) => '#/translate/doc/' + o.id, text: (o) => [o.title, ...(o.out || [])].filter(Boolean).join('\n').replace(/<\/?g\d+>/g, ''), sub: (o) => `${(o.out || []).filter(Boolean).length} / ${o.total || 0} 段` }
  ],
  tools: () => import('./tools.mjs').then((m) => [m.translateText, m.translateFile]),
  commands: [
    { id: 'translate.open', title: '翻譯', icon: 'translate', keywords: '英文 日文 韓文 語言 translate', run: () => go('#/translate') },
    { id: 'translate.selection', title: '翻譯選起來的字', icon: 'translate', keywords: '選字 劃詞 反白', keys: 'alt+y', anywhere: true, run: () => import('./quick.mjs').then((m) => m.translateSelection()) },
    { id: 'translate.doc', title: '翻譯文件', icon: 'file-text', keywords: 'Word 字幕 srt 整份 雙語', run: () => go('#/translate/doc') },
    { id: 'translate.talk', title: '對話翻譯', icon: 'message-circle', keywords: '口譯 出國 問路', run: () => go('#/translate/talk') },
    { id: 'translate.terms', title: '固定譯名', icon: 'book-marked', keywords: '術語表 名詞 glossary', run: () => go('#/translate/terms') }
  ],
  finders: [{ id: 'translate', title: '翻譯', order: 3, run: async (...a) => (await import('./finder.mjs')).findTranslation(...a) }],
  slots: { overlay: { load: () => picked.then(() => import('./pill.mjs')) } },
  settings: [{ id: 'translate', title: '翻譯', icon: 'translate', order: 32, load: () => import('./settings.mjs') }]
});
