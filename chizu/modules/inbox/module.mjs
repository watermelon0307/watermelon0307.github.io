import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { addReminders } from '../../core/remind.mjs';
import { ymd, addDays, atISO } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';

const fresh = () => store.where('inbox', (o) => o.state === 'new' && !(o.remindAt && Date.parse(o.remindAt) > Date.now()), { archived: false });

// 選過一次字，才需要手機上那顆「收進收件箱」
const picked = () => new Promise((ok) => { const see = () => { if (getSelection()?.isCollapsed !== false) return; document.removeEventListener('selectionchange', see); ok(); }; document.addEventListener('selectionchange', see); });

export default defineModule({
  id: 'inbox', name: '收件箱', en: 'Inbox', icon: 'tray', tint: 'caramel', group: 'core', order: 2, base: import.meta.url, desc: '想到什麼先丟進來，晚一點再整理', keywords: '收集 腦袋清空 靈感',
  badge: () => fresh().length || null,
  commands: [
    { id: 'inbox.dump', title: '腦袋清空', icon: 'brain', keywords: '倒出來 整理思緒 brain dump', run: () => go('#/inbox/dump') },
    { id: 'inbox.all', title: '一次整理收件箱', icon: 'magic-wand', when: () => fresh().length > 0, run: () => go('#/inbox/all') },
    { id: 'inbox.grab', title: '收藏選取的文字', icon: 'text-cursor', keys: 'alt+s', keywords: '採集 選取', async run() { const { toast } = await import('../../core/ui.mjs'), t = String(getSelection?.() || '').trim(); if (!t) return toast('先選一段文字，再按 Alt+S'); return (await import('./grab.mjs')).grab(t); } }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  slots: { overlay: { load: () => picked().then(() => import('./grab.mjs')) } },
  settings: [{ id: 'inbox', title: '收件箱', icon: 'tray', order: 14, load: () => import('./settings.mjs') }],
  samples({ create }) {
    create('inbox', { type: 'text', content: '週五前把素材整理好寄給小安', from: 'manual' }); create('inbox', { type: 'text', content: '紫色光從腳底往上亮，像水面的反光。可以用在主城晚上的傳送點。', from: 'voice', title: '' });
    create('inbox', { type: 'text', content: '買牛奶\n繳電話費\n預約牙醫', from: 'capture' }); create('inbox', { type: 'link', url: 'https://zh.wikipedia.org/wiki/乳酪', title: '乳酪 - 維基百科', from: 'web' });
  },
  onBoot() {
    // 晚點再看的，時間到了拿回來時說一聲；每天整理的提醒預設關閉，使用者自己開
    addReminders('inbox', async ({ from, to }) => {
      const out = store.where('inbox', (o) => o.state === 'new' && o.remindAt).map((o) => ({ key: `inbox:${o.id}:${o.remindAt}`, at: Date.parse(o.remindAt), title: '拿出來看看', body: (o.title || o.content || o.url || '').slice(0, 80), icon: 'tray', open: '#/inbox/' + o.id })), r = settings.peek('inbox.remind');
      if (r?.on) for (let d = ymd(new Date(from)); Date.parse(atISO(d, '00:00')) < to; d = addDays(d, 1)) { const n = fresh().length; if (n) out.push({ key: 'inbox:day:' + d, at: Date.parse(atISO(d, r.at || '21:00')), title: '整理一下收件箱', body: `還有 ${n} 則`, icon: 'tray', open: '#/inbox/all' }); }
      return out;
    });
  }
});
