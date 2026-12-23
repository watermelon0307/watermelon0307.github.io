// 多選之後「做成長圖」：把選到的訊息整理成 os/social/shot.mjs 要的樣子。入口在 chat-forward.mjs 的多選列（X.shotOf）。
import { openShot } from '../social/shot.mjs';
import { words } from './say.mjs';
import { APPS } from '../mini/apps.mjs';
/** 卡片在長圖上只寫兩行：這是什麼、叫什麼。第三格 true＝標題就是某個人的名字，遮名字的時候不寫 */
const CARDS = { person: ['名片', 'user', true], profile: ['自我介紹卡', 'id-card', true], bond: ['關係卡', 'heart', true], nick: ['共同暱稱', 'heart', true], day: ['一起留下的日子', 'heart'], asks: ['問卷', 'clipboard-list'], list: ['坑單', 'library'], moment: ['動態', 'newspaper', true], merge: ['聊天記錄', 'layers'], game: ['一起玩', 'gamepad'], arcade: ['小遊戲', 'gamepad'], theme: ['主題', 'palette'], backdrop: ['聊天背景', 'image'], sticker: ['表情', 'smile'], stickers: ['表情包', 'smile'], digest: ['聊天摘要', 'sparkles'], consent: ['AI 授權', 'shield'] };
export default function (X) {
  const { L, S } = X;
  /** 訊息們 → 開長圖頁。撤回、紅包、轉帳本來就選不到 */
  X.shotOf = (C, list) => {
    const me = S.me?.id, items = list.map((m) => {
      const t = m.meta || {}, bot = m.kind === 'bot', p = C.mem?.[m.sender] || {}, name = bot ? t.name || 'AI 角色' : X.memName(m.sender), orig = m.reply && C.msgs.find((x) => x.id === m.reply && !x.recalled);
      const o = { id: m.id, who: bot ? 'bot:' + name : m.sender, name, names: bot ? [] : [p.nickname, p.nick, p.remark], avatar: bot ? '' : p.avatar, mine: !bot && m.sender === me, bot, at: +new Date(m.at), quote: orig ? { who: orig.kind === 'bot' ? 'bot:' + (orig.meta?.name || 'AI 角色') : orig.sender, name: orig.kind === 'bot' ? orig.meta?.name || 'AI 角色' : X.memName(orig.sender), bot: orig.kind === 'bot', mine: orig.kind !== 'bot' && orig.sender === me, text: X.summary(orig) } : null };
      if (m.kind === 'text' || bot) return { ...o, kind: 'text', text: m.body };
      if (m.kind === 'voice') return { ...o, kind: 'voice', secs: t.dur || 1, text: m.body };
      if (m.kind === 'image') return { ...o, kind: 'image', src: L.okImg(t.img) || '', w: t.w, h: t.h };
      if (m.kind === 'sticker') return { ...o, kind: 'sticker', src: L.okImg(t.img) || '', text: X.stickerChar(t.id) || '［表情］' };
      if (X.isRec?.(m)) return { ...o, kind: 'voice', secs: Math.round(t.dur) || 1, text: words(X.sayText?.(m) || '') };
      if (m.kind === 'asset' && /^image\//.test(t.mime || '')) return { ...o, kind: 'image', src: () => X.voiceURL(m.id), w: t.w, h: t.h };
      if (m.kind === 'asset') return { ...o, kind: 'note', icon: /^video\//.test(t.mime || '') ? 'video' : /^audio\//.test(t.mime || '') ? 'music' : 'file', text: t.name || '檔案' };
      const c = t.card || {}, body = String(m.body || '').replace(/^\[[^\]]+\]\s*/, ''), app = m.kind === 'activity' && t.type === 'mini' && APPS[t.app], k = CARDS[c.t];
      if (c.t === 'gift') return { ...o, kind: 'gift', gift: m.sender === me || X.giftOpen?.(c.id) ? c.kind : '' };
      return { ...o, kind: 'card', icon: app?.icon || k?.[1] || (m.kind === 'activity' ? 'gamepad' : 'layers'), label: app?.name || k?.[0] || (m.kind === 'activity' ? '一起玩' : '卡片'), text: body, person: !!k?.[2] };
    });
    X.over.open((stage) => openShot(stage, { items, people: Object.entries(C.mem || {}).map(([id, p]) => ({ who: id, mine: id === me, names: [X.memName(id), p.nickname, p.nick, p.remark] })) }));
  };
}
