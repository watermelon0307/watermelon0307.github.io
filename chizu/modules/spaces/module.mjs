import { defineModule } from '../../core/registry.mjs';
import { SPACES, CONTEXTS } from './presets.mjs';
import { boot } from './boot.mjs';

const obj = (properties, required = []) => ({ type: 'object', properties, required }), run = (name) => (a) => import('./tools.mjs').then((m) => m.run[name](a));
const switcher = () => import('./switcher.mjs'), Q = '[「『\\s]*', E = '[」』\\s]*', TITLES = CONTEXTS.map((c) => c.title).join('|');
const say = (re, make) => (text) => { const m = re.exec(text.trim()); return m ? { args: make(m), score: 0.95 } : null; };
export default defineModule({
  id: 'spaces', name: '空間與情境', en: 'Spaces', icon: 'door-open', tint: 'taro', group: 'core', order: 11, base: import.meta.url, desc: '學習、創作、生活各有一間房，一鍵回到當時的樣子', keywords: '工作區 情境模式 上課 會議',
  tools: [
    { name: 'switch_space', title: '切換空間', perm: 'update', brief: (a) => `到「${a.name || '平常'}」空間`, preview: () => '分頁、側欄、配色、今日頁和助手會換成那個空間的樣子。現在的樣子會記住，隨時可以回來。', icon: 'door-open', desc: '換到另一個空間（學習、創作、開發、生活、辦公、私人，或使用者自己新增的；「平常」是回到沒有分空間的樣子）。會換分頁、側欄、配色和助手，不會改到內容。上鎖的空間會請使用者自己輸入密碼。', params: obj({ name: { type: 'string', title: '空間', description: '空間的名稱，例如 學習、平常' } }, ['name']), run: run('switch_space'), keywords: '工作區 換到 房間', match: say(new RegExp(`^(?:幫我)?(?:切換?到?|換到|去|進入?|打開|回到)${Q}(.+?)${E}的?空間$`), (m) => ({ name: m[1] })) },
    { name: 'save_space', title: '存下空間的樣子', perm: 'create', icon: 'bookmark-plus', desc: '把現在的分頁、側欄、配色、今日頁存成一個空間的樣子。name 沒給就存到現在的空間；名稱不存在會新增一個空間。', params: obj({ name: { type: 'string', title: '空間', description: '空間的名稱' } }), run: run('save_space'), match: say(new RegExp(`^(?:幫我)?把?(?:現在的)?(?:樣子|畫面|版面|配置)存成${Q}(.+?)${E}(?:的?空間)?$`), (m) => ({ name: m[1] })) },
    { name: 'set_context', title: '切換情境', perm: 'update', brief: (a) => (a.off ? '結束現在的情境' : `開始「${a.name || ''}」情境`), preview: (a) => import('./tools.mjs').then((m) => m.sayContext(a)), icon: 'sliders-horizontal', desc: `開始或結束一個情境。情境會一起調整通知、日夜、今日頁、背景聲音，結束後恢復原樣。有：${CONTEXTS.map((c) => c.title).join('、')}，和使用者自己新增的。只在使用者明確要求時才切換。`, params: obj({ name: { type: 'string', title: '情境', description: '情境名稱' }, off: { type: 'boolean', title: '結束目前的情境' }, until: { type: 'string', title: '到幾點', description: '時間 HH:mm，可以不給' } }), run: run('set_context'), keywords: '模式 勿擾 上課 考試 會議 睡前',
      match: (text) => { const t = text.trim(), stop = /^(?:結束|關掉|關閉|離開|停止)(?:現在的)?(?:.{0,8}?)(?:情境|模式)$/.test(t); if (stop) return { args: { off: true }, score: 0.95 }; const m = new RegExp(`^(?:我要|幫我)?(?:開始|開啟|打開|切換?到?|換成|進入)?${Q}(${TITLES})${E}(?:情境|模式)$`).exec(t); return m ? { args: { name: m[1] }, score: 0.95 } : null; } }
  ],
  commands: [
    { id: 'spaces.usual', title: '回到平常', icon: 'house', keywords: '空間 切換 離開空間', run: () => switcher().then((m) => m.enter(null)) }, ...SPACES.map((s) => ({ id: 'spaces.' + s.id.slice(6), title: `去「${s.title}」空間`, icon: s.icon, keywords: '空間 切換 工作區', run: () => switcher().then((m) => m.enter(s.id)) })),
    { id: 'spaces.keep', title: '把現在的樣子存成這個空間', icon: 'bookmark-plus', keywords: '空間 儲存 版面', run: () => switcher().then((m) => m.keep()) }, { id: 'spaces.restore', title: '還原上次存的樣子', icon: 'history', keywords: '空間 還原 版面', run: () => switcher().then((m) => m.goBackTo()) },
    ...CONTEXTS.map((c) => ({ id: 'context.' + c.id, title: `開始「${c.title}」情境`, icon: c.icon, keywords: '情境 模式 通知', run: () => import('./context.mjs').then((m) => m.start(c.id)) })), { id: 'context.end', title: '結束情境', icon: 'circle-stop', keywords: '情境 模式 恢復', run: () => import('./context.mjs').then((m) => m.end()) }, { id: 'context.offline', title: '檢查離線能不能用', icon: 'wifi-off', keywords: '離線 出門 飛機', run: () => import('./context-page.mjs').then((m) => m.checkOffline()) }
  ],
  finders: [{ id: 'spaces', title: '空間與情境', order: 8, run: async (q) => { const t = q.trim(); if (!t) return []; const [{ spaces }, { contexts, start }, { has }] = await Promise.all([import('./space.mjs'), import('./context.mjs'), import('../../core/find.mjs')]), own = spaces().filter((s) => !s.first && has(s.title, t)).map((s) => ({ id: s.id, icon: s.icon, title: `去「${s.title}」空間`, run: () => switcher().then((m) => m.enter(s.id)) })); return [...own, ...contexts().filter((c) => c.custom && has(c.title, t)).map((c) => ({ id: c.id, icon: c.icon, title: `開始「${c.title}」情境`, run: () => start(c.id) }))].slice(0, 5); } }],
  slots: { nav: { load: switcher, order: 1 }, overlay: { load: () => import('./strip.mjs'), order: 4 }, status: { load: () => import('./strip.mjs').then((m) => ({ default: m.Status })), order: 6 }, pins: { load: () => import('./strip.mjs').then((m) => ({ default: m.Side })), order: 0.5 } },
  onBoot: boot
});
