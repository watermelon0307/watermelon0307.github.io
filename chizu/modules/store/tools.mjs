// 芝芝能用的：看有哪些外掛、幫忙安裝。安裝一定先問，問的時候把權限和會連去哪裡列出來。
import { inspect, install, extOf, allExts } from '../../ext/installed.mjs';
import { packOf, packBytes, PACKS } from '../../ext/packs/index.mjs';
import { feeds, download, newerOf } from '../../ext/feeds.mjs';
import { sayPerm } from '../../ext/perms.mjs';
import { kindsIn } from '../../ext/kinds.mjs';
import { note } from '../../ext/log.mjs';
import { has } from '../../core/find.mjs';
import { namesFor, kindNames, fromText } from './install.mjs';

/** 使用者說的名字、代號或網址 → 外掛的內容 */
async function find({ id, url }) {
  if (url) return { ...(await inspect(await download(url))), from: { type: 'url', url } }; const q = String(id || '').trim(), p = packOf(q) || PACKS.find((x) => x.name === q); if (p) return { ...(await inspect(await packBytes(p.id))), from: { type: 'chizu' } };
  for (const f of feeds()) { const i = f.items.find((x) => x.id === q || x.name === q); if (i) return { ...(await inspect(await download(i.url, { sha256: i.sha256 }))), from: { type: 'feed', url: i.url, feed: f.url } }; } throw new Error(`商店裡沒有「${q || '沒有說是哪一個'}」。可以先用 list_extensions 找，或給我外掛檔的網址。`);
}
const say = (l) => { const m = l.pack.manifest, names = namesFor(), more = l.now ? l.added : m.permissions; return { text: `**${m.name}** ${m.version}，${m.author}，${kindNames(kindsIn(m))}。來源：${fromText(l.from)}。\n${l.why || (more.length ? (l.now ? '這一版多要的權限：' : '裝了之後它可以：') : '不需要新的權限。')}`, items: more.map((p) => { const s = sayPerm(p, names); return { icon: s.icon, title: s.title, sub: p.why || s.note }; }) }; };
export const list = [
  { name: 'list_extensions', title: '看外掛', perm: 'read', icon: 'storefront', keywords: '外掛 插件 商店 擴充 小工具 有哪些 安裝了什麼', desc: '列出可以安裝和已經安裝的外掛。q 是關鍵字，installed 為 true 只列已安裝的。', params: { type: 'object', properties: { q: { type: 'string', title: '關鍵字' }, installed: { type: 'boolean', title: '只看裝好的', default: false } } },
    run: ({ q = '', installed = false }) => { const own = new Map(allExts().map((r) => [r.extId, r])), all = [...PACKS, ...feeds().flatMap((f) => f.items), ...[...own.values()].map((r) => ({ id: r.extId, name: r.title, desc: r.desc, kinds: r.kinds, version: r.version }))].filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i), l = all.filter((x) => (!installed || own.has(x.id)) && (!q || has(`${x.name} ${x.desc} ${kindNames(x.kinds || [])}`, q))).slice(0, 60).map((x) => { const r = own.get(x.id); return { id: x.id, name: x.name, desc: x.desc, kinds: kindNames(x.kinds || []), installed: !!r, on: !!r?.on, version: r?.version || x.version, update: r ? newerOf(r, PACKS)?.version || null : null }; }); return { message: l.length ? `${installed ? '裝好的' : '找到'} ${l.length} 個${l.length <= 5 ? '：' + l.map((x) => x.name).join('、') : ''}` : installed ? '還沒有裝外掛' : '沒有找到', data: l, open: installed ? '#/store/mine' : '#/store' }; } },
  { name: 'install_extension', title: '安裝外掛', perm: 'external', always: true, icon: 'download', keywords: '安裝 裝 外掛 插件 小工具 更新', desc: '安裝或更新一個外掛。id 用 list_extensions 查到的代號或名稱；別人給的外掛用 url。一定會先問使用者，並列出權限。', params: { type: 'object', properties: { id: { type: 'string', title: '哪一個', description: '代號或名稱' }, url: { type: 'string', title: '外掛檔的網址' } } },
    preview: async (a) => say(await find(a)), run: async (a) => { const l = await find(a); if (l.why) throw new Error(l.why); const had = extOf(l.pack.manifest.id)?.version, rec = await install(l.pack, { from: l.from }); note({ ext: rec.extId, name: rec.title, op: 'install', what: had ? `從 ${had} 換成 ${rec.version}` : `安裝 ${rec.version}`, ok: true }); return { message: had ? `「${rec.title}」更新到 ${rec.version}` : `「${rec.title}」裝好了`, data: { id: rec.extId, version: rec.version }, open: '#/store/ext/' + rec.extId }; } }
];
