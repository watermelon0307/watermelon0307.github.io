// 擴充商店：逛、裝、管外掛。開機時只看有沒有裝過外掛，有才把它們接上。
import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';

const HIDDEN = { private: true, linkable: false, recent: false, text: () => '' };
export default defineModule({
  id: 'store', name: '擴充商店', en: 'Extensions', icon: 'storefront', tint: 'caramel', group: 'system', order: 7, base: import.meta.url, desc: '主題、小工具、模板與外掛', keywords: '外掛 插件 商店 擴充 安裝 小工具 主題',
  kinds: [
    { kind: 'ext', name: '外掛', icon: 'puzzle', color: 'caramel', ...HIDDEN, route: (o) => '#/store/ext/' + o.extId, sub: (o) => `${o.version}${o.on ? '' : '・關著'}`, defaults: { on: true, grants: {}, config: {}, old: [], kinds: [] } },
    { kind: 'extdata', name: '外掛的資料', icon: 'database', ...HIDDEN, route: (o) => '#/store/ext/' + o.extId, defaults: { data: {} } }
  ],
  tools: () => import('./tools.mjs').then((m) => m.list),
  commands: [
    { id: 'store.browse', title: '逛商店', icon: 'storefront', keywords: '外掛 安裝 擴充', run: () => go('#/store') },
    { id: 'store.mine', title: '管理外掛', icon: 'puzzle', keywords: '停用 移除 更新 外掛', run: () => go('#/store/mine') }
  ],
  onBoot: () => { if (store.all('ext').length) return start(); const off = store.on((e) => { if (e.changes?.some((c) => c.after?.kind === 'ext') || e.type === 'remote' || e.type === 'import') { if (store.all('ext').length) { off(); start(); } } }); },
  load: () => import('./view.mjs')
});
const start = () => import('../../ext/wire.mjs').then((m) => m.startExts()).catch((e) => console.warn('外掛接不上', e));
