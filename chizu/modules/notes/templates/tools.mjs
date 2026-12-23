// 給芝芝與自動化用的：用模板開筆記、生一份新模板。重的東西到執行時才載
import { defineKind } from '../../../core/registry.mjs';
import { kind } from './own.mjs';
defineKind(kind);
export default [{
  name: 'use_template', title: '用模板建立筆記', desc: '用內建或自己的筆記模板開一則新筆記。template 可以是名稱，例如 康乃爾筆記、會議紀錄、SWOT 分析、旅行計畫', perm: 'create',
  params: { type: 'object', properties: { template: { type: 'string', description: '模板的名稱或編號' }, values: { type: 'object', description: '要先填的變數，例如 { topic, date, people }' }, folder: { type: 'string', description: '放進哪個資料夾' } }, required: ['template'] },
  brief: (a) => `用「${a.template}」模板開一則筆記`,
  match: (s) => { const m = /^(?:用|套用)\s*「?(.+?)」?\s*(?:的)?(?:模板|範本|樣板)(?:開|建立|新增|寫|做)?/.exec(s); return m ? { args: { template: m[1] }, score: .86 } : null; },
  async run(a) {
    const [{ makeFrom }, { createNote, nameOf }] = await Promise.all([import('./index.mjs'), import('../data.mjs')]);
    const n = await createNote({ ...(await makeFrom(a.template, a.values || {})), folder: a.folder }, { label: '用模板建立筆記' });
    return { message: `開好了「${nameOf(n)}」`, data: { id: n.id, title: nameOf(n) }, ids: [n.id], open: '#/notes/' + n.id, undo: true };
  }
}, {
  name: 'generate_template', title: '產生筆記模板', desc: '依照說明生一份可以重複使用的筆記模板，存進「我的模板」', perm: 'create',
  params: { type: 'object', properties: { topic: { type: 'string', description: '想要什麼樣的模板，例如 帶狗看醫生的紀錄' } }, required: ['topic'] },
  brief: (a) => `生一份「${a.topic}」的模板`,
  match: (s) => { const m = /(?:生|產生|做|設計)(?:一?[份個])?\s*(.{2,30}?)的?(?:筆記)?(?:模板|範本)$/.exec(s); return m ? { args: { topic: m[1] }, score: .84 } : null; },
  async run(a) {
    const r = await (await import('./make.mjs')).generateTemplate(a.topic);
    return { message: r.message, data: { id: r.id, title: r.title }, ids: r.own ? [r.id] : [], open: '#/notes/templates?id=' + r.id, undo: !!r.own };
  }
}];
