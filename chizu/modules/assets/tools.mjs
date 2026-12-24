// 給芝芝用的工具：記素材、找出授權不清楚的、列標示名單。
import { L, P, S } from '../home/life/tool.mjs';
import { findWork } from '../story/tools.mjs';
import { KINDS, assets, formatOf, formatsIn, kindOf } from './data.mjs';
import { LICENSES, credits, lacking, licenseOf } from './licenses.mjs';
import { find as askFind } from './say.mjs';

const kindId = (t) => KINDS.find((k) => k.id === t || k.name === t)?.id || 'other', licenseId = (t) => { const k = String(t || '').toLowerCase().replace(/[\s_-]/g, ''); return LICENSES.find((l) => l.id.replace(/-/g, '') === k || l.name.toLowerCase().replace(/[\s_-]/g, '') === k)?.id || null; };
const of = (work) => { const w = work ? findWork(work) : null; if (work && !w) throw new Error(`找不到「${work}」這個作品。`); return { w, list: assets.all().filter((a) => !w || (a.works || []).includes(w.id)) }; };
export const tools = [
  { name: 'add_asset', title: '記一個素材', desc: '把素材的資料記進素材箱：名稱、種類、作者、來源網址、授權、用在哪個作品。檔案要使用者自己放。', perm: 'create', icon: 'shapes', keywords: '素材 授權 來源 作者', params: P({ title: S('名稱'), kind: S('種類', { enum: KINDS.map((k) => k.id) }), author: S('作者'), source: S('來源網址或店名'), license: S('授權', { enum: LICENSES.map((l) => l.id) }), work: S('用在哪個作品'), tags: L('標籤', { type: 'string' }), note: S('筆記') }, ['title']), brief: (a) => `記下素材「${a.title}」`,
    match: (t) => { const m = /(?:記|新增|加)(?:一?[個下])?素材[「：: ]*([^」\n，,]{1,40})/.exec(t); return m && { score: 0.8, args: { title: m[1].trim() } }; },
    run: ({ title, kind, author, source, license, work, tags, note }) => { const { w } = of(work), a = assets.add({ title, kind: kindId(kind), author, source, license: licenseId(license), tags: tags || [], note, works: w ? [w.id] : [] }), bad = lacking(a); return { message: bad.length ? `記好了，還缺：${bad.join('、')}` : '記好了', ids: [a.id], open: '#/assets/' + a.id }; } },
  { name: 'find_assets', title: '找素材', desc: '在素材箱裡找素材：照檔案格式（psd、png、svg、glb⋯）、種類、作品、標籤或名稱。', perm: 'read', icon: 'shapes', keywords: '素材 格式 PSD PNG SVG GLB 找', params: P({ format: S('檔案格式，像 psd、png、svg、glb'), kind: S('種類', { enum: KINDS.map((k) => k.id) }), work: S('作品名稱'), text: S('名稱、作者或標籤裡的字') }), brief: (a) => `找${a.format ? ` ${a.format.toUpperCase()} ` : ''}素材`, match: askFind,
    run: async ({ format = '', kind = '', work, text = '' }) => {
      const { matches } = await import('./shelf.mjs'), { w, list } = of(work), ext = formatOf({ files: [{ name: 'x.' + format.replace(/^\./, '') }] }) || '', k = kind ? kindId(kind) : '', got = list.filter((a) => matches(a, { ext: format ? ext : '', kind: k, q: text })), have = formatsIn(list).map(([e]) => e.toUpperCase());
      const q = Object.entries({ work: w?.id, format: format && ext, kind: k, q: text }).filter(([, v]) => v).map(([a, v]) => `${a}=${encodeURIComponent(v)}`).join('&'), what = `${format ? format.toUpperCase() + ' ' : ''}${k ? kindOf(k).name : '素材'}`;
      return { message: got.length ? `${got.length} 個${what}：${got.slice(0, 6).map((a) => a.title).join('、')}${got.length > 6 ? '⋯' : ''}` : `素材箱裡沒有${what}。${have.length ? `現在有的格式：${have.slice(0, 8).join('、')}` : ''}`, data: got.slice(0, 40).map((a) => ({ id: a.id, title: a.title, kind: kindOf(a.kind).name, format: formatOf(a), author: a.author, license: licenseOf(a.license)?.name || '' })), ids: got.slice(0, 40).map((a) => a.id), open: '#/assets' + (q ? '?' + q : '') };
    } },
  { name: 'list_unlicensed_assets', title: '找授權不清楚的素材', desc: '列出沒寫授權、作者或來源的素材，也列出不能商用的。可以只看一個作品。', perm: 'read', icon: 'scale', keywords: '授權 商用 檢查 素材', params: P({ work: S('作品名稱') }), brief: (a) => `檢查${a.work ? `「${a.work}」的` : ''}素材授權`, match: (t) => (/(?:哪些|檢查).{0,6}素材.{0,8}(?:授權|商用|來源)/.test(t) ? { score: 0.82, args: {} } : null),
    run: ({ work }) => { const { list } = of(work), bad = list.map((a) => ({ id: a.id, title: a.title, kind: kindOf(a.kind).name, lacking: lacking(a), license: licenseOf(a.license)?.name || '' })), need = bad.filter((a) => a.lacking.length), nosell = list.filter((a) => licenseOf(a.license)?.commercial === false || a.commercial === 'no'); return { message: need.length ? `${need.length} 個要補：${need.slice(0, 5).map((a) => `${a.title}（${a.lacking[0]}）`).join('、')}` : '每個素材的授權都寫清楚了', data: { need, notForSale: nosell.map((a) => a.title) }, open: '#/assets?right=lack' }; } },
  { name: 'asset_credits', title: '列標示名單', desc: '把一個作品用到、需要標示作者的素材列成一份名單，可以貼在作品最後。', perm: 'read', icon: 'quote', keywords: '標示 作者 名單 credits', params: P({ work: S('作品名稱') }), brief: (a) => `列「${a.work || '全部'}」的標示名單`, run: ({ work }) => { const { list } = of(work), text = credits(list, KINDS); return { message: text || '沒有需要標示作者的素材', data: { text } }; } }
];
