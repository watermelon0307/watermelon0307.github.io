import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { bootPlugins, useCatalog, needBuilt, install, uninstall } from '../../core/plugins.mjs';

// 商店可先於背景工具打開。註冊時只提供載入方法，真正進入商店才讀取目錄。
useCatalog(() => import('./catalog.mjs').then(m => m.default));
const named = async (s) => { const l = await needBuilt(), t = String(s || '').replace(/^「|」$/g, '').replace(/外掛$/, '').trim(); return l.find((p) => p.name === t || p.id === t) || l.find((p) => t && (p.name.includes(t) || t.includes(p.name))); }, mine = (s) => { const t = String(s || '').replace(/^「|」$/g, '').replace(/外掛$/, '').trim(); return store.all('plugin').find((o) => o.id === t || o.title === t) || store.all('plugin').find((o) => t && o.title.includes(t)); };
export default defineModule({
  id: 'store', name: '擴充商店', en: 'Extensions', icon: 'storefront', tint: 'caramel', group: 'system', order: 7, base: import.meta.url, desc: '外掛、小工具與主題', keywords: '外掛 插件 商店 天氣 匯率 擴充 模板',
  kinds: [{ kind: 'plugin', name: '外掛', icon: 'puzzle-piece', color: 'caramel', linkable: false, private: true, route: (o) => '#/store/' + o.id, text: (o) => o.title, defaults: { ref: null, spec: null, on: true, opts: {} } }],
  tools: [
    { name: 'list_plugins', title: '看有哪些外掛', perm: 'read', keywords: '擴充 插件', desc: '列出裝好的外掛和商店裡可以加的。', match: (t) => (/^(有|裝了|我有)?(哪些|什麼)(外掛|擴充)/.test(t.trim()) ? { args: {}, score: 0.94 } : null), async run() { const l = store.all('plugin'), has = new Set(l.map((o) => o.ref)), rest = (await needBuilt()).filter((p) => !has.has(p.id)); return { message: [l.length ? '裝好的：\n' + l.map((o) => `- ${o.title}${o.on ? '' : '（關著）'}`).join('\n') : '還沒有裝外掛。', rest.length && '可以加的：\n' + rest.map((p) => `- ${p.name}：${p.desc}`).join('\n')].filter(Boolean).join('\n\n'), data: { 裝好的: l.map((o) => o.title), 可以加的: rest.map((p) => p.name) }, open: '#/store' }; } },
    { name: 'add_plugin', title: '加入外掛', perm: 'external', always: true, keywords: '安裝 擴充 插件', desc: '從商店加入一個附的外掛。要使用者答應它的權限。', params: { type: 'object', required: ['name'], properties: { name: { type: 'string', title: '哪一個' } } }, brief: (a) => a.name, async preview({ name }) { const p = await named(name); return p ? `加入「${p.name}」：${p.desc}${p.perms.includes('read') ? '\n會看你的內容' : ''}${p.perms.includes('write') ? '\n會新增和修改內容' : ''}${p.hosts?.length ? `\n會連到 ${p.hosts.join('、')}` : ''}` : ''; },
      match(t) { const m = /^(?:幫我)?(?:安裝|加入|裝)「?(.{1,12}?)」?(?:這個)?(?:外掛|擴充)[。.]?$/.exec(t.trim()); return m ? { args: { name: m[1] }, score: 0.95 } : null; }, async run({ name }) { const p = await named(name); if (!p) throw new Error(`商店裡沒有「${name}」`); const id = await install({ ref: p.id }); return { message: `「${p.name}」裝好了`, ids: [id], open: '#/store/' + id }; } },
    { name: 'remove_plugin', title: '拿掉外掛', perm: 'delete', keywords: '移除 解除安裝', desc: '拿掉一個裝好的外掛，會進垃圾桶。', params: { type: 'object', required: ['name'], properties: { name: { type: 'string', title: '哪一個' } } }, brief: (a) => a.name, match(t) { const m = /^(?:幫我)?(?:移除|拿掉|解除安裝)「?(.{1,12}?)」?外掛[。.]?$/.exec(t.trim()); return m && mine(m[1]) ? { args: { name: m[1] }, score: 0.95 } : null; }, async run({ name }) { const o = mine(name); if (!o) throw new Error(`沒有裝「${name}」`); await uninstall(o); return { message: `「${o.title}」拿掉了` }; } }
  ],
  commands: [{ id: 'store.open', title: '加外掛', icon: 'puzzle-piece', keywords: '擴充 商店 安裝', run: () => go('#/store') }, { id: 'store.file', title: '從檔案加入外掛、主題或模板', icon: 'file-plus', keywords: '匯入 安裝 json', run: () => import('./view.mjs').then((m) => m.fromFile()) }],
  onBoot() { bootPlugins(); }
});
