// 外殼自己的狀態：側欄、芝芝面板、離線與更新。
import { signal, computed, effect } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { modules, regSig, tools } from '../core/registry.mjs';
import { route, split, bare, go } from '../core/router.mjs';

const mq = (q) => { const s = signal(false); if (typeof matchMedia === 'function') { const m = matchMedia(q); s.value = m.matches; m.addEventListener('change', () => { s.value = m.matches; }); } return s; };
export const wide = mq('(min-width: 1100px)'), mid = mq('(min-width: 700px)');        // 桌面、平板以上
export const phone = computed(() => !mid.value);
export const online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
if (typeof addEventListener === 'function') { addEventListener('online', () => { online.value = true; }); addEventListener('offline', () => { online.value = false; }); }
export const update = signal(null);                                                // 新版本已下載好：呼叫它就換過去
export const offline = signal(null);                                               // { state, retry, autoRetry?, check?, done?, total? }
export const offlineNote = computed(() => {
  if (update.value) return '有新版本可套用';
  const {state,done,total,autoRetry}=offline.value||{};
  if (state==='paused' && autoRetry) return online.value?'稍後自動續傳':'連上網路後自動續傳';
  const label=({
    ready:'可離線使用', installing:'準備離線資料中', updating:'可離線使用，正在下載更新',
    interrupted:'更新中斷，仍可離線使用',
    paused:'離線下載中斷', unavailable:'這個環境未啟用離線安裝'
  })[state]||'';
  return total ? label+' · '+Math.floor(100*done/total)+'%' : label;
});
export const syncNote = signal(null);                                              // 同步的狀態一句話：{ text, bad }，由同步與備份更新
export const booting = signal(true);
// 一開始部分工具還沒註冊，同一句話可能會被判成待辦。停止對話或離開輸入列便取消等待。
export function waitForTools(signal, readName) {
  const ready = () => !booting.peek() || !!readName && tools.get(readName)?.perm === 'read';
  if (signal.aborted) return false;
  if (ready()) return true;
  return new Promise(resolve => {
    const done = () => {
      stop();
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve(!signal.aborted && ready());
    };
    const timer = setTimeout(done, 12000);
    signal.addEventListener('abort', done, { once: true });
    const stop = effect(() => {
      booting.value;
      if (readName) regSig.value;
      if (ready()) done();
    });
  });
}
export const solo = typeof document === 'undefined' ? '' : document.documentElement.dataset.solo || '';   // 單獨加到主畫面的小 App（日曆、健康）只留自己的畫面

// 右邊那一欄：芝芝或小工具，一次放一種。桌面停在旁邊（會記住開關）；平板的側邊助手是浮層
export const aiOpen = signal(!!settings.peek('ai.open', false) && wide.peek()), kitOpen = signal(!!settings.peek('side.kit', false));
export function showAI(on = !aiOpen.peek()) { if (on) { helper.value = ''; if (wide.peek()) showKit(false); } aiOpen.value = on; if (wide.peek()) settings.set('ai.open', on || undefined); }
// 換風格或在別的分頁改了：右邊的小工具跟著開關
effect(() => { const on = !!settings.get('side.kit', false); if (on === kitOpen.peek()) return; if (on && aiOpen.peek()) showAI(false); kitOpen.value = on; });
export function showKit(on = !kitOpen.peek()) { if (on && aiOpen.peek()) showAI(false); kitOpen.value = on; settings.set('side.kit', on || undefined); }
export const aiHere = computed(() => aiOpen.value && !(route.value.id === 'chat'));   // 已經在芝芝的全頁對話時，不再開一份
export const kitHere = computed(() => kitOpen.value && wide.value && !aiHere.value && !solo && !tiny.value && route.value.id !== 'today');   // 首頁本來就有這些小工具，不重複放

// 叫芝芝的四種方式。點一下用預設的那一種，長按換別的；手機只有一欄，不列側邊助手
export const WAYS = [
  { v: 'mini', label: '迷你對話', icon: 'picture-in-picture-2', hint: '小浮窗，不離開這一頁' },
  { v: 'side', label: '側邊助手', icon: 'panel-right', hint: '一邊做事，一邊問' },
  { v: 'full', label: '完整對話', icon: 'maximize-2', hint: '長篇討論、文件與任務' },
  { v: 'cmd', label: '快捷指令', icon: 'terminal', hint: '輸入一句，先看再做' }
];
export const waysHere = () => WAYS.filter((w) => w.v !== 'side' || mid.value);
export const aiWay = () => { const v = settings.get('ai.way', 'mini'); return waysHere().some((w) => w.v === v) ? v : 'mini'; };
export const setWay = (v) => settings.set('ai.way', v === 'mini' ? undefined : v);
export const helper = signal('');                                                  // 浮在畫面上的：'mini' 迷你對話、'cmd' 快捷指令
export const helperText = signal('');                                              // 帶進快捷指令的一句話
export const ownCat = signal(0);                                                   // 這一頁自己就有芝芝，而且看得到（首頁的輸入卡）：懸浮的先不出來
export function callAI(way = aiWay()) {
  const full = route.peek().id === 'chat'; if (way === 'cmd') { helper.value = 'cmd'; return; } if (full) return;
  if (way === 'full') { hushAI(); go('#/chat'); } else if (way === 'side') showAI(true); else { if (aiOpen.peek()) showAI(false); helper.value = 'mini'; }
}
export const hushAI = () => { helper.value = ''; if (aiOpen.peek()) showAI(false); };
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
