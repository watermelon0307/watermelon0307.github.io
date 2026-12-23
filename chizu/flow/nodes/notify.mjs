// 通知：芝芝裡的提醒卡、系統通知、用說的、桌寵。系統通知沒開或桌寵不在時，一定會改用提醒卡，不會默默不見。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { routeOf } from '../../core/registry.mjs';
import { hm, mins } from '../../core/time.mjs';
import { addReminders, alerts, dismiss, inQuiet } from '../../core/remind.mjs';
import { permission, show as system, whyNot } from '../../core/notify.mjs';
import { defineNode } from '../registry.mjs';
import { atISO, addDays, clip, fail, inputText, joinParts, nowISO, plainText, show, today, toText } from './util.mjs';

const CHANNELS = [{ v: 'app', label: '芝芝裡面' }, { v: 'system', label: '系統通知' }, { v: 'voice', label: '念出來' }, { v: 'pet', label: '桌寵說' }];
// 要打開哪裡：芝芝的頁面（#/today）、一個物件（編號或整筆）、或網址
function openOf(v) {
  const x = Array.isArray(v) ? v[0] : v, id = typeof x === 'object' && x ? x.id : toText(x).trim(), o = id && store.peek(id); if (o) return { route: routeOf(o) || '#/today' };
  if (/^#\//.test(id || '')) return { route: id }; if (/^https?:\/\//i.test(id || '')) return { url: id }; return {};
}
// ---------- 安靜時段 ----------
// 設定成「照常執行、通知留到時段結束」時，先記下來，交給芝芝的提醒在時段結束那一刻說（重新打開也算數）
const HELD = 'flow.notices', quiet = () => !!settings.peek('flow.quiet', {}).on && inQuiet();
const quietEnd = () => { const { to = '07:30' } = settings.peek('remind.quiet', {}); return atISO(mins(to) > mins(hm()) ? today() : addDays(today(), 1), to); };
const hold = (n) => settings.set(HELD, (l = []) => [...l.filter((x) => x.key !== n.key), n].slice(-50));
addReminders('flow.notice', ({ from, to }) => settings.peek(HELD, []).filter((n) => Date.parse(n.at) >= from && Date.parse(n.at) <= to).map((n) => ({ ...n, icon: 'workflow', tone: 'cheese' })));
const tidyHeld = () => { const old = addDays(today(), -3), l = settings.peek(HELD, []), left = l.filter((n) => n.at.slice(0, 10) >= old); if (left.length !== l.length) settings.set(HELD, left); };

// ---------- 送出 ----------
// 卡片會把換行收成空白，條列的內容要自己隔開才看得懂
const flat = (s) => s.split('\n').map((l) => l.replace(/^\s*・\s*/, '').trim()).filter(Boolean).reduce((a, l) => (a ? a + (/[。！？；，：:,.!?]$/.test(a) ? '' : '；') + l : l), '');
// 有人在用（動了滑鼠、按了鍵、碰了螢幕）才開始倒數，停在卡片上就等一下；沒有人在就一直留著
const STAY = 9000, SIGNS = ['pointermove', 'pointerdown', 'keydown', 'wheel'];
function fade(key, t) {
  const end = () => { if (!alerts.peek().some((a) => a.key === key && a.t === t)) return; if (document.querySelector('.sh-al:hover, .sh-al:focus-within')) setTimeout(end, 2000); else dismiss(key); };
  const begin = () => { SIGNS.forEach((e) => removeEventListener(e, begin, true)); setTimeout(end, STAY); };
  SIGNS.forEach((e) => addEventListener(e, begin, { capture: true, passive: true }));
}
const card = ({ key, title, body, open }) => { const t = Date.now(); fade(key, t); alerts.value = [...alerts.peek().filter((a) => a.key !== key), { key, t, title, body: flat(body), icon: 'workflow', tone: 'cheese', open: open.route || null, actions: open.url ? [{ id: 'web', label: '打開網頁', run: () => { window.open(open.url, '_blank', 'noopener'); } }] : [] }].slice(-6); };
// 桌寵在的話會接走這個事件（preventDefault），沒有人接就回 false
const petSays = (n) => !window.dispatchEvent(new CustomEvent('chizu:say', { cancelable: true, detail: { text: joinParts([n.title, n.body], '\n'), title: n.title, body: n.body, open: n.open.route || n.open.url || null, from: 'flow' } }));
const SEND = {
  app: async (n) => { card(n); return 'app'; },
  system: async (n, ctx) => { const ok = permission.peek() === 'granted' && (await system({ title: n.title, body: n.body, tag: n.key, url: n.open.route || '#/today' }).catch(() => false)); if (ok) return 'system'; ctx.log?.(`系統通知沒有送出，改在芝芝裡顯示。${whyNot() || '到設定的「通知」打開就可以了。'}`, 'warn'); card(n); return 'app'; },
  voice: async (n, ctx) => { card(n); const { canSpeak, speak } = await import('../../core/speech.mjs'); if (!canSpeak()) { ctx.log?.('這個瀏覽器不會念，改在芝芝裡顯示', 'warn'); return 'app'; } Promise.resolve(speak(joinParts([n.title, n.body], '。'), { id: n.key })).catch(() => {}); return 'voice'; },
  pet: async (n, ctx) => { if (petSays(n)) return 'pet'; ctx.log?.('桌寵沒有打開，改在芝芝裡顯示', 'warn'); card(n); return 'app'; }
};
const keyOf = (ctx) => ['flow', ctx.flow?.id || 'try', ctx.node?.id || 'notice', ctx.index ?? ''].join('-').replace(/[^\w-]/g, '_').slice(0, 56);
function noticeOf(ctx) {
  const p = ctx.params, own = toText(p.title).trim(), raw = plainText(inputText(ctx, p.body)).trim(), many = /^【[^】\n]+】[ \t]*$/m.test(raw), text = raw.replace(/^【([^】\n]+)】[ \t]*$/gm, '$1：'), lines = text.split('\n').filter((l) => l.trim());
  // 沒寫標題就用內容第一行；第一行太長、或內容是好幾步合起來的，就用流程的名稱
  const first = !own && !many && lines[0]?.length <= 30 && lines.length > 1 ? lines[0].replace(/^-\s*/, '') : '', title = own || first || clip(ctx.flow?.title || '自動化', 40); if (!own && !text) throw fail('沒有內容可以通知。寫一句話，或接在有結果的步驟後面。');
  return { key: keyOf(ctx), title: clip(title, 80), body: clip(first ? lines.slice(1).join('\n') : text, 600), open: openOf(p.open) };
}
defineNode({
  type: 'notification.send', name: '發通知', desc: '在芝芝裡、系統通知，或直接念給你聽', icon: 'bell', group: 'action', keywords: '通知 提醒 推播 語音 念 桌寵 notify',
  fields: [
    { id: 'title', label: '標題', type: 'text', vars: true, placeholder: '早安簡報好了', hint: '不填就用流程的名稱。' }, { id: 'body', label: '內容', type: 'longtext', vars: true, hint: '不填就用前一步的結果。' },
    { id: 'channel', label: '怎麼通知', type: 'select', default: 'app', options: CHANNELS }, { id: 'open', label: '按下去打開', type: 'text', vars: true, advanced: true, placeholder: '#/today', hint: '芝芝的頁面、前面建立的筆記或待辦，或一個網址。' }
  ],
  outputs: [{ id: 'sent', name: '有沒有通知到', type: 'toggle', sample: true }, { id: 'channel', name: '用什麼通知的', type: 'text', sample: 'app' }],
  perm: 'notification.send', level: 'create', summary: (p) => joinParts([CHANNELS.find((c) => c.v === (p.channel || 'app'))?.label, show(p.title) || show(p.body)], '・'),
  preview: async (ctx) => { const n = noticeOf(ctx); return joinParts([`會用「${CHANNELS.find((c) => c.v === (ctx.params.channel || 'app'))?.label}」通知你：`, n.title, n.body], '\n'); },
  run: async (ctx) => {
    const n = noticeOf(ctx), way = SEND[ctx.params.channel] ? ctx.params.channel : 'app';
    if (quiet()) { tidyHeld(); const at = quietEnd(); hold({ key: n.key, at, title: n.title, body: flat(n.body), open: n.open.route || '#/today' }); ctx.log?.(`現在是安靜時段，${at.slice(11, 16)} 再通知你`); return { sent: false, channel: 'later', key: n.key, at }; }
    const channel = await SEND[way](n, ctx); return { sent: true, channel, key: n.key, at: nowISO() };
  },
  undo: async (out) => { if (!out?.key) return 0; dismiss(out.key); settings.set(HELD, (l = []) => l.filter((x) => x.key !== out.key)); return 1; }
});
