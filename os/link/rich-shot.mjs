// 多選之後「做成長圖」：把選到的訊息整理成 os/social/shot.mjs 要的樣子。入口在 chat-forward.mjs 的多選列（X.shotOf）。
import { openShot } from '../social/shot.mjs';
import { words } from './say.mjs';
export default function (X) {
  const { L, S } = X;
  /** 訊息們 → 開長圖頁。撤回、紅包、轉帳本來就選不到 */
  X.shotOf = (C, list) => {
    const me = S.me?.id, items = list.map((m) => {
      const t = m.meta || {}, bot = m.kind === 'bot', p = C.mem?.[m.sender] || {}, name = bot ? t.name || 'AI 角色' : X.memName(m.sender), orig = m.reply && C.msgs.find((x) => x.id === m.reply && !x.recalled);
      const o = { id: m.id, who: bot ? 'bot:' + name : m.sender, name, names: bot ? [] : [p.nickname, p.nick, p.remark], avatar: bot ? '' : p.avatar, mine: !bot && m.sender === me, bot, at: +new Date(m.at), quote: orig ? (orig.kind === 'bot' ? orig.meta?.name || 'AI 角色' : X.memName(orig.sender)) + '：' + X.gist(orig) : '' };
      if (m.kind === 'text' || bot) return { ...o, kind: 'text', text: m.body };
      if (m.kind === 'voice') return { ...o, kind: 'voice', secs: t.dur || 1, text: m.body };
      if (m.kind === 'image') return { ...o, kind: 'image', src: L.okImg(t.img) || '', w: t.w, h: t.h };
      if (m.kind === 'sticker') return { ...o, kind: 'sticker', src: L.okImg(t.img) || '', text: X.stickerChar(t.id) || '［表情］' };
      if (X.isRec?.(m)) return { ...o, kind: 'voice', secs: Math.round(t.dur) || 1, text: words(X.sayText?.(m) || '') };
      if (m.kind === 'asset' && /^image\//.test(t.mime || '')) return { ...o, kind: 'image', src: () => X.voiceURL(m.id), w: t.w, h: t.h };
      if (m.kind === 'asset') return { ...o, kind: 'note', icon: /^video\//.test(t.mime || '') ? 'video' : /^audio\//.test(t.mime || '') ? 'music' : 'file', text: t.name || '檔案' };
      return { ...o, kind: 'note', icon: 'layers', text: String(m.body || '卡片').replace(/^\[([^\]]+)\]\s*/, '$1・').replace(/・$/, '') };
    });
    X.over.open((stage) => openShot(stage, { items }));
  };
}
