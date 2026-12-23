// 剪貼簿的工具。歷史是私人的：使用者沒有允許芝芝看，list_clips 就不給。
import { canShareWithAI } from '../../core/registry.mjs';
import { TYPES, typeInfo } from './sense.mjs';

const S = (description, more) => ({ type: 'string', description, ...more }), obj = (properties, required = []) => ({ type: 'object', properties, required }), ai = (ctx) => ctx?.source && ctx.source !== 'user';
export const clipTools = [
  { name: 'clip_text', title: '放進剪貼簿', icon: 'clipboard-plus', perm: 'create', keywords: '複製 剪貼簿 留下', desc: '把一段文字複製到剪貼簿，並留在歷史裡，使用者之後可以直接貼上。', params: obj({ text: S('要複製的文字') }, ['text']),
    match: (t) => { const m = /^(?:請|幫我|芝芝)*(?:複製|把)\s*[「"'“](.+?)[」"'”]\s*(?:複製|放進剪貼簿|到剪貼簿|複製起來)?$/s.exec(t.trim()); return m ? { args: { text: m[1] }, score: 0.85 } : null; },
    run: async ({ text }) => { const [{ keep }, { copyText }, { store }] = await Promise.all([import('./data.mjs'), import('../../core/ui.mjs'), import('../../core/store.mjs')]), r = keep(text, { from: '芝芝', force: true }); if (r.skipped) throw new Error(r.skipped === 'empty' ? '沒有要複製的文字' : '這段太長了，存成檔案比較合適'); const ok = await copyText(text).catch(() => false); return { message: ok ? '複製好了，可以直接貼上' : '留在剪貼簿了，打開剪貼簿按一下就能複製', ids: [r.id], open: '#/clipboard', undo: r.again ? undefined : () => store.remove(r.id) }; } },
  { name: 'list_clips', title: '看剪貼簿歷史', icon: 'clipboard-list', perm: 'read', keywords: '剪貼簿 複製過 之前複製', desc: '列出最近複製過的內容，可以用字或種類找。使用者沒有允許時拿不到。', params: obj({ query: S('內容裡的字'), type: S('種類', { enum: TYPES.map((t) => t.id) }), limit: { type: 'number', description: '最多幾筆，預設 20' } }),
    match: (t) => { const s = t.trim(), m = /(?:找|看|列出|打開)?.{0,6}(?:剛剛|剛才|之前|最近|昨天)?(?:複製過?的|剪貼簿)(?:裡面?)?的?(連結|網址|圖片|電話|地址|顏色|程式碼|信箱)?/.exec(s); if (!m || !/剪貼簿|複製過|之前複製|剛剛複製|剛才複製/.test(s) || /清|刪|設定/.test(s)) return null; const type = { 連結: 'link', 網址: 'link', 圖片: 'image', 電話: 'phone', 地址: 'address', 顏色: 'color', 程式碼: 'code', 信箱: 'email' }[m[1]]; return { args: type ? { type } : {}, score: 0.8 }; },
    run: async ({ query = '', type = '', limit = 20 }, ctx) => { if (ai(ctx) && !canShareWithAI({ kind: 'clip' })) throw new Error('剪貼簿是私人的，使用者沒有允許芝芝看。請使用者自己打開剪貼簿找，或到設定允許。'); const { clips, filter } = await import('./data.mjs'), l = filter(clips(), { q: query, type }).slice(0, limit); return { message: l.length ? `${l.length} 筆` : '沒有符合的', data: l.map((c) => ({ id: c.id, 種類: typeInfo(c.type).name, 內容: c.type === 'image' ? '（圖片）' : c.text.slice(0, 500), 時間: c.usedAt })), ids: l.map((c) => c.id), open: '#/clipboard' }; } }
];
