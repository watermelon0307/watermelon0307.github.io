import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';

const T = () => import('./tools.mjs'), D = { type: 'string', format: 'date', title: '哪一天', description: 'YYYY-MM-DD，省略＝今天' }, S = (title, more) => ({ type: 'string', title, ...more }), P = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
const brief = (a) => String(a.text || a.query || '').slice(0, 40);
defineModule({
  id: 'journal', name: '手帳', en: 'Journal', icon: 'notebook', tint: 'strawberry', group: 'core', order: 10, base: import.meta.url,
  desc: '紙張、貼紙、拼貼與每日日記', keywords: '日記 手帳 bullet 拼貼 貼紙 紙膠帶 年度報告 journal diary',
  kinds: [
    { kind: 'jbook', name: '手帳本', icon: 'book-heart', color: 'strawberry', linkable: false, recent: false, route: (o) => '#/journal/book/' + o.id, defaults: { title: '', style: 'cream', cover: {}, lock: false, order: 0 } },
    { kind: 'jtemplate', name: '手帳模板', icon: 'layout-template', linkable: false, recent: false, route: () => '#/journal', defaults: { title: '', style: 'cream', paper: 'ivory', use: 'note', elements: [] } }
  ],
  tools: [
    { name: 'write_journal', title: '寫進手帳', icon: 'notebook-pen', perm: 'create', keywords: '寫日記 記進手帳 今天的事 完成事件', desc: '把使用者說的話寫進某一天的手帳。text 保留他自己的話，只整理標點；不要美化、不要加感想、不要補他沒說過的事。with_day＝把那天的行程和做完的事一起放進去（日記草稿）。', params: P({ text: S('要寫的字', { description: '可以分行' }), date: D, title: S('標題'), with_day: { type: 'boolean', title: '帶入那天的行程和做完的事' }, mood: { type: 'integer', minimum: 1, maximum: 5, title: '心情', description: '1 很低落～5 很好，他有說才填' }, sky: { type: 'string', title: '天氣', enum: ['sun', 'partly', 'cloud', 'rain', 'thunder', 'snow', 'wind', 'fog'] }, place: S('地點'), tags: { type: 'array', items: { type: 'string' }, title: '標籤' } }), brief, preview: async (a) => (await T()).writeLines(a).join('\n'), match: async (t) => (await T()).matchWrite(t), run: async (a) => (await T()).write(a) },
    { name: 'add_journal_photo', title: '把照片放進手帳', icon: 'image-plus', perm: 'create', keywords: '日記 貼照片 今天的照片', desc: '把已經在芝芝裡的照片放進某一天的手帳。photos 是照片或它所在物件的編號；省略＝用那天拍的照片。會先填版型上空著的照片位置。', params: P({ photos: { type: 'array', items: { type: 'string' }, title: '照片的編號' }, date: D, caption: S('照片下面的一句話') }), brief: () => '放照片', match: async (t) => (await T()).matchPhoto(t), run: async (a) => (await T()).addPhoto(a) },
    { name: 'journal_prompt', title: '日記的題目', icon: 'message-circle-question-mark', perm: 'read', keywords: '不知道寫什麼 日記要寫什麼 題目', desc: '使用者不知道日記要寫什麼時，拿幾個問題給他選。問一個就好，不要追問。', params: P({ date: D }), match: async (t) => (await T()).matchAsk(t), run: async (a) => (await T()).ask(a) },
    { name: 'find_memories', title: '找以前的日記', icon: 'history', perm: 'read', keywords: '回憶 以前寫過 去年的今天 翻日記', desc: '找以前寫的手帳：用字、心情、標籤、日期範圍，或往年的今天（on_this_day）。鎖著的本子不會出現。引用時照原文，附上日期。', params: P({ query: S('找什麼'), on_this_day: { type: 'boolean', title: '往年的今天' }, date: D, from: S('從哪一天', { format: 'date' }), to: S('到哪一天', { format: 'date' }), mood: { type: 'integer', minimum: 1, maximum: 5, title: '心情' }, tag: S('標籤'), limit: { type: 'integer', minimum: 1, maximum: 30, title: '最多幾頁' } }), brief, match: async (t) => (await T()).matchFind(t), run: async (a) => (await T()).find(a) }
  ],
  commands: [
    { id: 'journal.today', title: '寫今天的手帳', icon: 'notebook-pen', keywords: '日記 手帳 寫 journal', run: () => go('#/journal') },
    { id: 'journal.shelf', title: '手帳書架', icon: 'book-heart', keywords: '手帳本 書架 封面', run: () => go('#/journal/shelf') },
    { id: 'journal.report', title: '年度小冊', icon: 'book-heart', keywords: '年度報告 一年回顧 年終', run: () => go('#/journal/report/' + new Date().getFullYear()) }
  ],
  widgets: [
    { id: 'journal.today', title: '今天的一頁', desc: '今天的手帳，和一句可以寫的', icon: 'notebook', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.TodayPage) },
    { id: 'journal.past', title: '去年的今天', desc: '往年的這一天寫了什麼', icon: 'history', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.LastYear) }
  ],
  settings: [{ id: 'journal', title: '手帳', icon: 'notebook', order: 20, load: () => import('./settings.mjs') }],
  templates: () => import('./templates.mjs').then((m) => m.list),
  samples: { load: () => import('./samples.mjs').then((m) => m.load()) },
  onBoot() { addReminders('journal', async (range) => (settings.peek('journal.remind', {}).on ? (await T()).reminders(range) : [])); }
});
