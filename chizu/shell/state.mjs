// 外殼自己的狀態：側欄、芝芝面板、離線與更新。
import { signal, computed } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { modules, regSig } from '../core/registry.mjs';
import { route, split, bare } from '../core/router.mjs';

const mq = (q) => { const s = signal(false); if (typeof matchMedia === 'function') { const m = matchMedia(q); s.value = m.matches; m.addEventListener('change', () => { s.value = m.matches; }); } return s; };
export const wide = mq('(min-width: 1100px)'), mid = mq('(min-width: 700px)');        // 桌面、平板以上
export const phone = computed(() => !mid.value);
export const online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
if (typeof addEventListener === 'function') { addEventListener('online', () => { online.value = true; }); addEventListener('offline', () => { online.value = false; }); }
export const update = signal(null);                                                // 新版本已下載好：呼叫它就換過去
export const syncNote = signal(null);                                              // 同步的狀態一句話：{ text, bad }，由同步與備份更新
export const booting = signal(true);
export const solo = typeof document === 'undefined' ? '' : document.documentElement.dataset.solo || '';   // 單獨加到主畫面的小 App（日曆、健康）只留自己的畫面

// 芝芝面板：桌面停在右邊（會記住開關），其他尺寸是浮層
export const aiOpen = signal(!!settings.peek('ai.open', false) && wide.peek());
export function showAI(on = !aiOpen.peek()) { aiOpen.value = on; if (wide.peek()) settings.set('ai.open', on); }
export const aiHere = computed(() => aiOpen.value && !(route.value.id === 'chat'));   // 已經在芝芝的全頁對話時，不再開一份
// 一句話輸入列：開著芝芝面板時面板裡就有輸入框，不重複放
export const askOn = computed(() => !!modules.get(route.value.id)?.ask && !bare.value && !(wide.value && aiHere.value) && (regSig.value, true));
// 小視窗：很窄、很矮，或從「小視窗打開」開出來的那一種，只留內容。打字時鍵盤會把畫面壓矮，等打完字再換，不然游標會跑掉
export const mini = typeof location !== 'undefined' && new URLSearchParams(location.search).has('mini');
export const tiny = signal(mini);
if (!mini && typeof matchMedia === 'function') {
  const m = matchMedia('(max-width: 339px), (max-height: 479px)'), set = () => { if (!document.activeElement?.matches('input, textarea, [contenteditable]')) tiny.value = m.matches; };
  tiny.value = m.matches; m.addEventListener('change', set); addEventListener('focusout', () => setTimeout(set, 300));
}
// 側邊欄三種樣子，桌面和平板分開記。full 完整；slim 精簡，只有圖示；hide 沉浸，平常收起來，按標題左邊那顆才拉出來
export const NAV_MODES = [{ v: 'full', label: '完整', icon: 'panel-left' }, { v: 'slim', label: '精簡', icon: 'panel-left-dashed' }, { v: 'hide', label: '沉浸', icon: 'maximize' }];
const modeKey = () => (wide.value ? 'nav.mode' : 'nav.mode.mid'), usual = () => (wide.value && settings.get('nav.full', true) ? 'full' : 'slim');
export const navKept = computed(() => settings.get(modeKey()) || usual());
export const navMode = computed(() => (phone.value || tiny.value ? 'hide' : navKept.value === 'full' && split.value && aiHere.value ? 'slim' : navKept.value));
export const navFull = computed(() => navMode.value === 'full');
export const setNav = (v) => { navOver.value = ''; settings.set(modeKey(), v === usual() ? undefined : v); };
export const navOver = signal('');                                                 // 拉出來的側邊欄：'drawer' 蓋著暗色、'peek' 滑鼠靠到左邊時浮出來
export const flipNav = () => { if (navOver.peek()) navOver.value = ''; else if (navMode.peek() === 'hide' || !wide.peek()) navOver.value = 'drawer'; else setNav(navMode.peek() === 'full' ? 'slim' : 'full'); };
