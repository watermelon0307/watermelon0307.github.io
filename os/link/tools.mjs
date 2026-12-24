// ＋面板：第一頁是最常用的十二個（照使用者畫的順序），其他的往左滑。
// 別的擴充要加工具：X.tool({ id, label, icon, page, order, show(info, C), run(按鈕, C) })
import { h, icon } from '../social/kit.mjs';
import { shoot } from './shoot.mjs';

export default function (X) {
  const more = []; X.tool = (t) => { more.push(t); if (X.S.chat?.panel === 'plus') X.setPanel('plus', true); };
  const friend = (i) => !!i.peer?.friend, calls = (i) => friend(i) && !X.L.protectedMode();
  // [名字, 圖示, data-a, 什麼時候出現, data-type]；沒有 show 就一直都在
  const FIRST = [
    ['相簿', 'image', 'pick-img'], ['拍攝', 'camera', 'shoot'], ['視訊通話', 'video', 'call-video', calls], ['語音通話', 'phone', 'call-voice', calls],
    ['一起玩', 'gamepad', 'play-menu'], ['檔案', 'folder', 'files'], ['名片', 'id-card', 'card-pick'], ['AI 助手', 'sparkles', 'ai-menu'],
    ['共同日程', 'calendar', 'mini-calendar'], ['一起聽', 'headphones', 'mini-music'], ['共同畫板', 'brush', 'mini-draw'], ['虛擬禮物', 'gift', 'gift-new']
  ];
  const ICON = { 'record': 'mic', 'guest-new': 'user-plus', 'group-plans': 'calendar-check', 'group-fm': 'radio', 'group-isles': 'map', 'group-coast': 'map-pin', 'play-hub': 'swords', 'studio-hub': 'feather', 'case-hub': 'search', 'voice-new': 'volume', 'packet-new': 'wallet', 'transfer-new': 'coins' }, TYPE = { grid: 'grid', draw: 'pencil', study: 'timer', music: 'music', video: 'film' };
  // 以前的一起畫畫、一起聽歌、一起看片、一起學習，現在各有一個完整的小程式：只放新的。發出去過的邀請卡片照樣打得開
  const TOGETHER = [['一起看', 'clapperboard', 'mini-cinema'], ['一起學習', 'graduation', 'mini-study']], OLD = new Set(['draw', 'music', 'video', 'study']);
  // 資料庫還沒更新（hello 沒有給 uid）時新的小程式和禮物用不了：不放出來，原本的四個照舊
  const fresh = () => X.S.me?.uid !== undefined, NEED = (act) => /^mini(-|$)|^gift-new$/.test(act);
  X.act('shoot', () => shoot(X));
  X.ext.panel = (C, box, builtin) => {
    const now = fresh(), shown = FIRST.filter((t) => !t[3] || t[3](C.info)), used = new Set(FIRST.map((t) => t[2]));
    const all = [...shown.map(([label, ic, act]) => ({ label, icon: ic, act })), { label: '小程式', icon: 'grid', act: 'mini' }, ...TOGETHER.map(([label, ic, act]) => ({ label, icon: ic, act })),
      ...builtin.filter((t) => !used.has(t[2]) && (t[2] || !now || !OLD.has(t[3] || t[0]))).map((t) => ({ label: t[1], icon: ICON[t[2]] || TYPE[t[3] || t[0]] || 'circle', act: t[2] || 'create-activity', type: t[3] || t[0] })),
      ...more.filter((t) => !t.show || t.show(C.info, C)).map((t) => ({ label: t.label, icon: t.icon, act: 'tool', type: t.id }))].filter((t) => now || !NEED(t.act));
    const pages = []; for (let i = 0; i < all.length; i += 12) pages.push(all.slice(i, i + 12));
    const dots = h('div.lk-dots', { 'aria-hidden': 'true' }, pages.map((_, i) => h('i', { class: i === 0 && 'on' })));
    const strip = h('div.lk-pages', { tabindex: '-1', onscroll: () => { const i = Math.round(strip.scrollLeft / strip.clientWidth); C.toolPage = i; [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i)); } },
      pages.map((p, i) => h('div.lk-grid', { role: 'group', 'aria-label': '第 ' + (i + 1) + ' 頁' }, p.map((t) => h('button.lk-tool', { 'data-a': t.act, 'data-type': t.type }, h('span', { 'aria-hidden': 'true' }, icon(t.icon)), h('b', t.label))))));
    box.append(strip, pages.length > 1 ? dots : '');
    if (C.toolPage) strip.scrollLeft = C.toolPage * strip.clientWidth;
    return true;
  };
  X.act('tool', (b) => more.find((t) => t.id === b.dataset.type)?.run(b, X.S.chat));
}
