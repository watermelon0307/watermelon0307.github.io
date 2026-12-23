// 桌寵的設定與資料：桌面上的芝芝、房間、設定頁、工具都讀寫這一份。
// 設定存在 settings（mascot.*）；存下來的搭配、自訂動作、自己的角色是 kind 'mascot' 的物件，所以能復原、備份。
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { cheer } from '../../mascot/doing.mjs';

export const SIZES = { s: 84, m: 112, l: 148 };
export const SIZE_LIST = [{ v: 's', label: '小' }, { v: 'm', label: '中' }, { v: 'l', label: '大' }];
export const NATURES = [{ v: 'walk', label: '愛散步', icon: 'footprints' }, { v: 'sleepy', label: '愛睡', icon: 'moon-star' }, { v: 'quiet', label: '安靜', icon: 'sofa' }];
export const WHEN = [['always', '平常就在'], ['focus', '專注的時候'], ['music', '播放聲音的時候'], ['think', '芝芝在想的時候'], ['flow', '自動化在跑的時候'], ['remind', '有提醒的時候'], ['done', '完成待辦的時候']];
export const TOUCH = [['tap', '點一下打招呼、開小選單'], ['drag', '拖著牠走'], ['walk', '自己散步'], ['look', '眼睛跟著游標'], ['talk', '冒出一句話'], ['fx', '完成時撒星星'], ['tuck', '手機上縮在邊邊']];
const allOn = (list) => Object.fromEntries(list.map(([k]) => [k, true])), key = (k) => 'mascot.' + k;

export const isOn = () => !!settings.get('mascot.on', false);
export const whenNow = () => ({ ...allOn(WHEN), ...settings.get('mascot.when', {}) });
export const touchNow = () => ({ ...allOn(TOUCH), ...settings.get('mascot.touch', {}) });
export const natureNow = () => { const n = settings.get('mascot.nature', 'walk'); return NATURES.some((x) => x.v === n) ? n : 'walk'; };
export const sizeNow = () => { const s = settings.get('mascot.size', 'm'); return SIZES[s] ? s : 'm'; };
export const put = (k, v) => settings.set(key(k), v);
export const setWhen = (k, on) => put('when', { ...whenNow(), [k]: on });
export const setTouch = (k, on) => put('touch', { ...touchNow(), [k]: on });
export const allTouch = (on) => put('touch', Object.fromEntries(TOUCH.map(([k]) => [k, on])));

export function showPet(say = '我來了') { put('on', true); cheer('wave', { say, ms: 3000 }); }
export const hidePet = () => put('on', false);

// ---------- 搭配、動作、角色 ----------
const list = (type) => store.all('mascot').filter((o) => o.type === type).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
export const sets = () => list('set'), acts = () => list('act'), bodies = () => list('body');
// 現在用的角色；null＝芝芝自己。角色被刪掉就回到芝芝
export const bodyNow = () => { const id = settings.get('mascot.body', null), o = id && store.get(id); return o && !o.deletedAt && o.type === 'body' ? o : null; };
export const outfitNow = () => ({ look: settings.get('mascot.look', {}), size: sizeNow(), nature: natureNow(), body: bodyNow()?.id || null });
export const saveSet = (title) => store.create('mascot', { type: 'set', title, ...outfitNow() }, { label: `存下搭配「${title}」` });
export function wear(set) { put('look', { ...set.look }); if (SIZES[set.size]) put('size', set.size); if (set.nature) put('nature', set.nature); put('body', set.body && store.peek(set.body) && !store.peek(set.body).deletedAt ? set.body : null); }
export const wearing = (set, now = outfitNow()) => ['hat', 'outfit', 'coat'].every((k) => (set.look?.[k] || '') === (now.look?.[k] || '')) && (set.body || null) === now.body;

// 改之前記一份，之後可以整個還原
const KEYS = ['on', 'look', 'holiday', 'skip', 'size', 'nature', 'when', 'touch', 'body'];
export const remember = () => Object.fromEntries(KEYS.map((k) => [k, settings.peek(key(k))]));
export const putBack = (old) => KEYS.forEach((k) => put(k, old[k]));
