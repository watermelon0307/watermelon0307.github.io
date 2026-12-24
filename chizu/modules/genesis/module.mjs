// 造物：說出想法，做出自己的小軟體。開機就會載入，所以這裡只放說明；真正做事的都在用到時才載入。
import { effect } from '../../core/lib.mjs';
import { defineModule, defineTool, defineCommand } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { APP_KIND } from '../../genesis/kinds.mjs';
import { peekApps } from './apps/list.mjs';

const choose = async () => { const { pickApp } = await import('./home/index.mjs'); return pickApp('打開哪一個'); };
// 設過快捷鍵的應用登記成指令，按下去才叫得動；改名、刪掉都會跟著變
effect(() => { for (const [id, keys] of Object.entries(settings.get('keys.custom', {}))) if (keys && id.startsWith('genesis.app:')) { const app = store.get(id.slice(12)); if (app) defineCommand({ id, title: `打開「${app.title}」`, icon: app.icon, module: 'genesis', when: () => !!store.peek(app.id) && !store.peek(app.id).deletedAt, run: () => go('#/genesis/app/' + app.id) }); } });
export default defineModule({
  id: 'genesis', name: '造物', en: 'Genesis', icon: 'magic-wand', tint: 'cheese', group: 'make', order: 11, base: import.meta.url, desc: '說出想法，做出自己的小軟體', keywords: 'App 產生器 應用生成 無程式碼 我的應用',
  kinds: [APP_KIND], blocks: () => import('./block.mjs'),
  // 限定範圍的助手會收起各功能「讀」的工具；查應用資料自己會檢查範圍，所以不掛在模組底下，專屬助手才用得到
  tools: () => Promise.all([import('./apps/tools.mjs'), import('./apps/note-tools.mjs')]).then(([m, n]) => { defineTool(m.queryTool); return [...m.appTools, ...n.list]; }),
  commands: [
    { id: 'genesis.new', title: '做一個新的應用', icon: 'magic-wand', keywords: 'App 造物 產生 軟體 小工具', run: () => go('#/genesis') },
    { id: 'genesis.open', title: '打開我的應用', icon: 'app-window', keywords: 'App 造物 啟動', when: () => peekApps().length > 0, run: async () => { const id = await choose(); if (id) go('#/genesis/app/' + id); } },
    { id: 'genesis.import', title: '匯入應用', icon: 'import', keywords: 'App 造物 檔案 朋友 分享', run: () => go('#/genesis/import') }
  ],
  widgets: [{ id: 'genesis.app', title: '我的應用', desc: '自己做的應用，點一下就打開', icon: 'app-window', sizes: ['s', 'm', 'l'], load: () => import('./apps/widget.mjs') }],
  slots: { pins: { load: () => import('./apps/nav.mjs'), order: 2 } }
});
