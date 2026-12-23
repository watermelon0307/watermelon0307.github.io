import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { at, dateOf, nowISO, toISO } from '../../core/time.mjs';

const HELLO = /^.{0,12}[，,：:！!～~]$/;                            // 「嗨，」「給未來的我：」是稱呼，不拿來當標題
const first = (s) => { const l = String(s || '').split('\n').map((x) => x.trim()).filter(Boolean); return l.find((x) => !HELLO.test(x)) || l[0] || ''; };
const day = (iso) => (iso ? `${+iso.slice(0, 4)}年${+iso.slice(5, 7)}月${+iso.slice(8, 10)}日` : '');
const nameOf = (o) => (o.state === 'draft' ? '寫到一半的信' : o.toName ? `給${o.toName}的信` : `給 ${day(o.openAt)}的信`);
export default defineModule({
  id: 'post', name: '郵局', en: 'Post', icon: 'mailbox', tint: 'caramel', group: 'small', order: 2, base: import.meta.url, desc: '寫給未來的信、時間膠囊', keywords: '未來信 時間膠囊 寄信 信封 郵票',
  // state：draft 還在寫｜sent 封起來了（內容在 sealed，沒有明文）｜open 拆開過。to：self 自己｜friend 做成信檔給朋友
  kinds: [{ kind: 'letter', name: '信', icon: 'mail', color: 'caramel', route: (o) => (o.state === 'draft' ? '#/post/write/' : '#/post/') + o.id, when: (o) => (o.state === 'sent' ? dateOf(o.openAt) : null), text: (o) => (o.state === 'sent' ? nameOf(o) : [first(o.body), o.body].filter(Boolean).join('\n')), sub: (o) => (o.state === 'sent' ? `${day(o.openAt)}才打得開` : o.state === 'open' ? `${day(o.sentAt)}寄出` : ''),
    defaults: { to: 'self', toName: '', fromName: '', state: 'draft', body: '', paper: 'line', face: 'hand', stamp: 'moon', openAt: null, sentAt: null, openedAt: null, sealed: null, photos: [], capsule: null } }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'post.write', title: '寫一封信給未來', icon: 'mail-plus', keywords: '時間膠囊 未來信 寄信', run: () => go('#/post/write') }],
  widgets: [{ id: 'post.box', title: '信箱', desc: '到了的信和下一封', icon: 'mailbox', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.Box) }],
  async samples({ create, day: d }) {
    create('letter', { state: 'open', body: '嗨，\n\n今天把書桌搬到窗邊了。下午有太陽，寫字的時候手會暖暖的。\n\n如果你又覺得什麼都還沒開始，先坐回這張桌子，把杯子洗乾淨，再寫一行就好。\n\n記得去看海。', paper: 'line', stamp: 'sun', openAt: at(d(-6)).toISOString(), sentAt: at(d(-190)).toISOString(), openedAt: nowISO() });
    // 一封今天到、一封還在路上，都真的封起來，拆信的那一刻才會有東西可以拆
    const sent = [{ date: d(0), from: d(-90), stamp: 'cat', paper: 'plain', body: '給三個月後的我：\n\n那件一直拖著的事，後來開始了嗎？\n\n沒有也沒關係，今天先做五分鐘就好。' }, { date: d(158), from: d(-2), stamp: 'moon', paper: 'line', body: '到這一天，應該已經是夏天了。\n\n希望你有好好睡覺，也還喜歡現在在做的事。' }]
      .map((x) => ({ ...x, l: create('letter', { state: 'sent', paper: x.paper, stamp: x.stamp, openAt: toISO(at(x.date)), sentAt: toISO(at(x.from, '21:30')) }) }));
    const { seal } = await import('./seal.mjs');
    for (const { l, body } of sent) store.update(l.id, { sealed: await seal({ body, photos: [], note: null }, { id: l.id, openAt: l.openAt }) }, { undo: false, keepTime: true });
  },
  onBoot() {
    addReminders('post', ({ from, to }) => store.all('letter').filter((l) => l.state === 'sent' && l.to === 'self').map((l) => ({ key: 'post-' + l.id, at: Math.max(+new Date(l.openAt), +at(dateOf(l.openAt), '08:00')), title: '有一封信到了', body: `${day(l.sentAt)}寄出的`, icon: 'mailbox', open: '#/post/' + l.id })).filter((r) => r.at >= from && r.at <= to));
  },
  badge: () => store.all('letter').filter((l) => l.state === 'sent' && l.to === 'self' && Date.parse(l.openAt) <= Date.now()).length || null
});
