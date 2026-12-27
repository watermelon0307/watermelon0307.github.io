// 訂閱的資料：種類、使用紀錄、試用、取消。
import { store } from '../../core/store.mjs';
import { today, addDays, diffDays } from '../../core/time.mjs';
import {trying} from './recurring.mjs';
import * as L from './data.mjs';

export const GRPS = [
  { id: 'ai', name: 'AI 工具', icon: 'sparkles', tint: 'taro', words: /chatgpt|claude|gemini|copilot|midjourney|perplexity|cursor|suno|\bAI\b/i },
  { id: 'media', name: '影音會員', icon: 'tv', tint: 'strawberry', words: /netflix|spotify|youtube|disney|kkbox|apple music|apple tv|hbo|max\b|愛奇藝|friday|myvideo|巴哈|動畫瘋|串流|音樂|影音|有聲書|podcast/i },
  { id: 'game', name: '遊戲', icon: 'gamepad-2', tint: 'matcha', words: /月卡|遊戲|steam|switch|nintendo|playstation|ps plus|xbox|game pass|原神|星穹/i },
  { id: 'cloud', name: '雲端服務', icon: 'cloud', tint: 'sea', words: /icloud|google one|dropbox|onedrive|雲端|空間|vpn|網域|主機|github/i },
  { id: 'soft', name: '軟體', icon: 'app-window', tint: 'caramel', words: /adobe|office|microsoft 365|notion|canva|figma|1password|軟體/i },
  { id: 'life', name: '生活', icon: 'home', tint: 'cocoa', words: /健身房|costco|好市多|uber one|foodpanda|報紙|雜誌/i },
  { id: 'other', name: '其他', icon: 'shapes', tint: 'gray', words: null }
];
export const grpOf = (s) => GRPS.find((g) => g.id === s.grp) || GRPS.at(-1), grpIn = (t) => GRPS.find((g) => g.words?.test(t))?.id || null;
export const all = () => L.subs().filter((s) => L.asOf(s) === 'sub');
/** 還放在「一般固定」、但名稱看起來是訂閱的（以前沒有分） */
export const maybe = () => L.subs().filter((s) => L.asOf(s) === 'fixed' && s.type === 'out' && L.live(s) && !s.notSub && (grpIn(s.title) || /訂閱|會員|月費/.test(s.title || '')));
export const turn = (l) => store.tx('算成訂閱', () => l.forEach((s) => store.update(s.id, { as: 'sub', grp: grpIn(s.title) || 'other' })));
export const onTrial = (s) => trying(s,today());
export const lastUse = (s) => s.uses?.at(-1) || null;
/** 很久沒用：只看你自己記的使用紀錄。沒記過就不猜 */
export const idle = (s) => { const d = lastUse(s); return d && L.live(s) && diffDays(d, today()) >= 30 ? diffDays(d, today()) : 0; };
export const used = (id) => { const s = store.peek(id), T = today(); if (s.uses?.at(-1) === T) return s; return store.update(id, { uses: [...(s.uses || []), T].slice(-60) }, { label: `用了「${L.nameOf(s)}」` }); };
/** 取消：之後不再記，紀錄和以前的帳都留著。until 是還能用到哪天 */
export const cancel = (id, { why = '', until = null } = {}) => { const s = store.peek(id); return store.update(id, { paused: true, ended: { at: today(), why, until } }, { label: `取消「${L.nameOf(s)}」` }); };
export const back = (id) => { const s = store.peek(id); return store.update(id, { paused: false, ended: null, past: [...(s.past || []), s.ended].filter(Boolean).slice(-12), next: s.next && s.next >= today() ? s.next : L.after(s, addDays(today(), -1)) }, { label: `重新訂閱「${L.nameOf(s)}」` }); };
