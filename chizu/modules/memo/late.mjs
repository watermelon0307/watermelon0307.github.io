// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { store } from '../../core/store.mjs';

export const tools = [{ name: 'jot', title: '記在便簽', icon: 'notepad-text', perm: 'create', keywords: '便簽 便條 速記 記一下', desc: '在便簽上記一句話。只有使用者提到便簽、便條，或只是要暫時記一下的短句時用；要長期保存的內容用筆記。',
  params: { type: 'object', required: ['content'], properties: { content: { type: 'string', description: '要記的話，原樣保留' } } }, brief: (a) => `便簽：${a.content.slice(0, 30)}`,
  match: (t) => { const m = /^(?:請|幫我|麻煩)*(?:在|用|寫|記|加|新增)?(?:一張|一則|張|在|到|進)*(?:便簽|便條|便利貼)(?:上|裡)?(?:寫|記|貼|加)?(?:一下|下)?[：:，,\s]*(.+)$/s.exec(t.trim()); return m && !/(有什麼|找|搜尋|看看|打開)/.test(t.slice(0, 8)) ? { args: { content: m[1].trim() }, score: 0.9 } : null; },
  run: ({ content }) => { const text = String(content || '').trim(); if (!text) throw new Error('要記什麼呢'); const o = store.create('memo', { content: text.slice(0, 2000) }, { label: '記便簽' }); return { message: '記在便簽上了', ids: [o.id], open: '#/memo' }; } }];
