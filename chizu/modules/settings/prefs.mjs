// 可以用說的改的設定（白名單）。上鎖、權限、純本機模式、推播和金鑰不在裡面：不能讓芝芝替自己開門，也不能替你按下瀏覽器的同意。
import { settings } from '../../core/settings.mjs';
import { setLook } from '../../core/theme.mjs';
import { LANGS } from '../../core/speech.mjs';
import { isTz, tzLabel } from '../../cal/index.mjs';

const YES = /^(?:true|1|on|yes|開|打開|開啟|要|是|顯示)$/i, NO = /^(?:false|0|off|no|關|關掉|關閉|不要|否|不顯示)$/i, str = (v) => String(v ?? '').trim();
const bool = { hint: 'true 或 false', read: (v) => { if (typeof v === 'boolean') return v; if (YES.test(str(v))) return true; if (NO.test(str(v))) return false; throw new Error('要說開或關'); }, say: (v) => (v ? '開' : '關') };
const choose = (list) => ({ hint: list.map(([v, n]) => `${JSON.stringify(v)}（${n}）`).join('、'), read: (v) => { const hit = list.find(([x, n]) => x === v || String(x) === str(v) || n === str(v)); if (!hit) throw new Error(`只能是：${list.map(([, n]) => n).join('、')}`); return hit[0]; }, say: (v) => list.find(([x]) => x === v)?.[1] ?? str(v) });
const time = (s) => { const m = /^(\d{1,2})[:：](\d{2})$/.exec(str(s)); if (!m || +m[1] > 23 || +m[2] > 59) throw new Error(`「${str(s)}」不是時間，要像 23:00 這樣寫`); return `${m[1].padStart(2, '0')}:${m[2]}`; };
const span = (a, b, keep = {}) => ({
  hint: `兩個時間，例如 "23:00-07:30"${keep.on ? '，或 true／false 開關' : ''}`,
  read: (v, old) => { if (keep.on && (typeof v === 'boolean' || YES.test(str(v)) || NO.test(str(v)))) return { ...old, on: bool.read(v) }; const p = v && typeof v === 'object' ? [v[a], v[b]] : str(v).split(/\s*(?:-|–|~|～|到|至)\s*/); if (p.length !== 2) throw new Error('要有開始和結束兩個時間'); const n = { ...old, ...(keep.on && { on: true }), [a]: time(p[0]), [b]: time(p[1]) }; if (!keep.on && n[a] >= n[b]) throw new Error('結束要比開始晚'); return n; },
  say: (v) => (keep.on && !v.on ? '關' : `${v[a]} 到 ${v[b]}`)
});
const pref = (key, name, at, item, def, type, words = '') => ({ key, name, at, item, def, words, ...type });
export const PREFS = [
  pref('week.first', '一週從哪天開始', 'time', 'week', 1, choose([[1, '週一'], [7, '週日'], [6, '週六']])),
  pref('cal.lunar', '顯示農曆與節氣', 'time', 'lunar', true, bool, '農曆|節氣'),
  pref('cal.tz', '時區', 'time', 'tz', '', { hint: 'IANA 名稱，例如 "Asia/Tokyo"；空字串是跟著裝置', read: (v) => { const s = str(v); if (!s || /跟著/.test(s)) return undefined; if (!isTz(s)) throw new Error(`不認得「${s}」這個時區，要像 Asia/Tokyo 這樣寫`); return s; }, say: (v) => (v ? tzLabel(v) : '跟著這台裝置') }),
  pref('cal.hours', '可以排事情的時間', 'time', 'hours', { start: '08:00', end: '21:00' }, span('start', 'end')),
  pref('cal.buffer', '行程之間留空檔', 'time', 'buffer', 0, { hint: '分鐘，0 到 120', read: (v) => { const n = parseInt(v, 10); if (!(n >= 0 && n <= 120)) throw new Error('要是 0 到 120 分鐘'); return n; }, say: (v) => (v ? `${v} 分鐘` : '不留') }),
  pref('remind.quiet', '安靜時段', 'remind', 'quiet', { on: true, from: '23:00', to: '07:30' }, span('from', 'to', { on: true }), '安靜時段|勿擾|免打擾'),
  pref('remind.pet', '桌寵說提醒', 'remind', 'pet', true, bool, '桌寵(?:說)?提醒'), pref('remind.card', '提醒卡', 'remind', 'card', true, bool, '提醒卡'), pref('remind.system', '系統通知', 'remind', 'system', true, bool, '系統通知'), pref('remind.sound', '提醒的聲音', 'remind', 'sound', true, bool, '提醒(?:的)?(?:聲音|音效)'),
  pref('sound.on', '介面音效', 'look', '', false, bool, '介面音效|按鍵音'), pref('theme.mode', '日夜', 'look', '日夜', 'auto', choose([['auto', '跟著系統'], ['light', '白天'], ['dark', '夜晚']])),
  pref('voice.lang', '說話的語言', 'voice', 'lang', 'zh-TW', choose(LANGS)), pref('voice.rate', '朗讀速度', 'voice', 'rate', 1, { hint: '0.6 到 2 倍', read: (v) => { const n = +parseFloat(v).toFixed(1); if (!(n >= 0.6 && n <= 2)) throw new Error('要在 0.6 到 2 倍之間'); return n; }, say: (v) => `${v} 倍` }),
  pref('trash.days', '垃圾桶放幾天', 'data', '', 30, choose([[7, '7 天'], [14, '14 天'], [30, '30 天'], [90, '90 天'], [0, '一直放著']])), pref('history.daily', '每天自動留一份', 'data', '', true, bool, '每天自動留一份'),
  pref('nav.full', '側欄顯示文字', 'nav', 'full', true, bool), pref('me.name', '稱呼', 'account', 'name', '', { hint: '20 個字以內', read: (v) => str(v).slice(0, 20) || undefined, say: (v) => v || '沒有設定' })
];
export const prefOf = (key) => PREFS.find((p) => p.key === key) || PREFS.find((p) => p.name === key) || null;
export const nowOf = (p) => settings.peek(p.key, p.def);
export function writePref(p, value) { if (p.key === 'theme.mode') setLook({ mode: value }); else settings.set(p.key, value); }
