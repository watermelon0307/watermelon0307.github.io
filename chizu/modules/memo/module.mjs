import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';

const first = (s) => String(s || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
export default defineModule({
  id: 'memo', name: '便簽', en: 'Memo', icon: 'notepad-text', tint: 'cheese', group: 'small', order: 3, base: import.meta.url, desc: '極簡速記，寫完就走', keywords: '速記 便條 便利貼',
  // tornAt：撕掉的時間，有值就不在本子上，30 天內可以拿回來
  kinds: [{ kind: 'memo', name: '便簽', icon: 'notepad-text', color: 'cheese', route: (o) => '#/memo/' + o.id, text: (o) => [first(o.content), o.content].filter(Boolean).join('\n'), sub: (o) => (o.tornAt ? '撕掉了' : ''), defaults: { content: '', color: 'cheese', tornAt: null } }],
  tools: [{ name: 'jot', title: '記在便簽', icon: 'notepad-text', perm: 'create', keywords: '便簽 便條 速記 記一下', desc: '在便簽上記一句話。只有使用者提到便簽、便條，或只是要暫時記一下的短句時用；要長期保存的內容用筆記。',
    params: { type: 'object', required: ['content'], properties: { content: { type: 'string', description: '要記的話，原樣保留' } } }, brief: (a) => `便簽：${a.content.slice(0, 30)}`,
    match: (t) => { const m = /^(?:請|幫我|麻煩)*(?:在|用|寫|記|加|新增)?(?:一張|一則|張|在|到|進)*(?:便簽|便條|便利貼)(?:上|裡)?(?:寫|記|貼|加)?(?:一下|下)?[：:，,\s]*(.+)$/s.exec(t.trim()); return m && !/(有什麼|找|搜尋|看看|打開)/.test(t.slice(0, 8)) ? { args: { content: m[1].trim() }, score: 0.9 } : null; },
    run: ({ content }) => { const text = String(content || '').trim(); if (!text) throw new Error('要記什麼呢'); const o = store.create('memo', { content: text.slice(0, 2000) }, { label: '記便簽' }); return { message: '記在便簽上了', ids: [o.id], open: '#/memo' }; } }],
  commands: [{ id: 'memo.new', title: '寫一張便簽', icon: 'notepad-text', keywords: '速記 便條', run: () => go('#/memo') }],
  widgets: [{ id: 'memo.pad', title: '便簽', desc: '在今日頁直接寫', icon: 'notepad-text', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.Pad) }],
  samples({ create }) { create('memo', { content: '影印店三點關門' }); create('memo', { content: '牛奶\n蛋\n垃圾袋（大）', color: 'sea' }); create('memo', { content: '小安說的那本書：《夜晚的潛水艇》', color: 'strawberry' }); }
});
