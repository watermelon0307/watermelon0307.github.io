// ＋面板：第一頁是最常用的十二個（照使用者畫的順序），其他的往左滑。
// 雙人聊天的第二頁是兩個人的共享空間（ROOM），點了直接打開那一個小程式，不用先開抽屜。
//   伺服器還沒有小程式引擎的時候（C.mine 拿不到）照舊列原本那五個活動；有了就不列，免得「一起聽」和「一起聽歌」兩個並排。
// 別的擴充要加工具：X.tool({ id, label, icon, page, order, show(info, C), run(按鈕, C) })
import { h, icon } from '../social/kit.mjs';
import { APPS } from '../mini/apps.mjs';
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
  const ROOM = ['cinema', 'study', 'memory', 'diary', 'album', 'todo', 'pet', 'nest', 'tacit', 'cowrite'], OLD = new Set(['grid', 'draw', 'study', 'music', 'video']);
  X.on('mine', (C) => { if (C.panel === 'plus' && !C.roomTools && friend(C.info)) X.setPanel('plus', true); });   // 面板先打開、伺服器才回答：補上第二頁
  X.act('shoot', () => shoot(X));
  X.ext.panel = (C, box, builtin) => {
    const shown = FIRST.filter((t) => !t[3] || t[3](C.info)), used = new Set(FIRST.map((t) => t[2])), now = C.roomTools = !!C.mine && friend(C.info);
    if (now) used.add('record');   // 錄音留在第二頁最前面
    const all = [...shown.map(([label, ic, act]) => ({ label, icon: ic, act })), { label: '小程式', icon: 'grid', act: 'mini' },
      ...(now ? [{ label: '錄音', icon: 'mic', act: 'record' }, ...ROOM.map((k) => ({ label: APPS[k].name, icon: APPS[k].icon, act: 'mini-open', app: k }))] : []),
      ...builtin.filter((t) => !used.has(t[2]) && !(now && !t[2] && OLD.has(t[3] || t[0]))).map((t) => ({ label: t[1], icon: ICON[t[2]] || TYPE[t[3] || t[0]] || 'circle', act: t[2] || 'create-activity', type: t[3] || t[0] })),
      ...more.filter((t) => !t.show || t.show(C.info, C)).map((t) => ({ label: t.label, icon: t.icon, act: 'tool', type: t.id }))];
    const themed = C.dom.panel.classList.contains('cr-sheet');   // 跟著聊天主題：圖示的底、線條照那一款
    const pages = []; for (let i = 0; i < all.length; i += 12) pages.push(all.slice(i, i + 12));
    const dots = h('div.lk-dots', { 'aria-hidden': 'true' }, pages.map((_, i) => h('i', { class: i === 0 && 'on' })));
    const strip = h('div.lk-pages', { tabindex: '-1', onscroll: () => { const i = Math.round(strip.scrollLeft / strip.clientWidth); C.toolPage = i; [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i)); } },
      pages.map((p, i) => h('div.lk-grid', { role: 'group', 'aria-label': '第 ' + (i + 1) + ' 頁' }, p.map((t) => h('button.lk-tool' + (themed ? '.cr-tool' : ''), { 'data-a': t.act, 'data-type': t.type, 'data-app': t.app }, h('span' + (themed ? '.cr-tool-ic' : ''), { 'aria-hidden': 'true', style: themed && { flex: 'none' } }, icon(t.icon)), h('b', t.label))))));
    box.append(strip, pages.length > 1 ? dots : '');
    if (C.toolPage) strip.scrollLeft = C.toolPage * strip.clientWidth;
    return true;
  };
  X.act('tool', (b) => more.find((t) => t.id === b.dataset.type)?.run(b, X.S.chat));
}
