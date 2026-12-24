// 外殼自己的狀態：側欄、芝芝面板、離線與更新。
import { signal, computed } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { modules, regSig } from '../core/registry.mjs';
import { route, split, shown, bare } from '../core/router.mjs';
import { need } from '../core/tiles.mjs';

const mq = (q) => { const s = signal(false); if (typeof matchMedia === 'function') { const m = matchMedia(q); s.value = m.matches; m.addEventListener('change', () => { s.value = m.matches; }); } return s; };
export const wide = mq('(min-width: 1100px)'), mid = mq('(min-width: 700px)');        // 桌面、平板以上
export const phone = computed(() => !mid.value);
export const online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
if (typeof addEventListener === 'function') { addEventListener('online', () => { online.value = true; }); addEventListener('offline', () => { online.value = false; }); }
export const update = signal(null);                                                // 新版本已下載好：呼叫它就換過去
export const booting = signal(true);

// 芝芝面板：桌面停在右邊（會記住開關），其他尺寸是浮層
export const aiOpen = signal(!!settings.peek('ai.open', false) && wide.peek());
export function showAI(on = !aiOpen.peek()) { aiOpen.value = on; if (wide.peek()) settings.set('ai.open', on); }
export const aiHere = computed(() => aiOpen.value && !(route.value.id === 'chat'));   // 已經在芝芝的全頁對話時，不再開一份
// 一句話輸入列：開著芝芝面板時面板裡就有輸入框，不重複放
export const askOn = computed(() => !!modules.get(route.value.id)?.ask && !bare.value && !(wide.value && aiHere.value) && (regSig.value, true));
const across = signal(typeof innerWidth === 'undefined' ? 1200 : innerWidth); if (typeof addEventListener === 'function') addEventListener('resize', () => { across.value = innerWidth; });
// 分割時寬度不夠排，側欄先收成窄條；還是不夠才會收起一格
export const navTight = computed(() => !!split.value && (aiHere.value || across.value - 240 < need(shown.value).w));
export const navFull = computed(() => wide.value && settings.get('nav.full', true) && !navTight.value);
