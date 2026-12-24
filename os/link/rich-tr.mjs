// 譯文：長按「翻譯」，譯文出現在原文下面（細線隔開、字小一點），原文不動。點譯文可以換語言、複製、收起。
// 先用這台裝置上的翻譯（內容不出門）；沒有才問要不要用雲端，而且只翻同意的人說的話（../social/translate.mjs）。
// 自動翻譯（整個聊天室）在 ai-talk.mjs，寫進同一份 C.tr，所以兩邊長得一樣。
//   C.tr   訊息編號 → 譯文（只在這次打開的聊天室裡，不存伺服器、不改原訊息）
//   C.trTo 訊息編號 → 語言；C.trLast 這次最後選的語言，下一則沿用
//   C.trShut 自己收起來的：自動翻譯不會再把它打開
import { h, icon, copy } from '../social/kit.mjs';
import { prefs, rpc, uuid } from '../social/net.mjs';
import { LANGS, guess, mine, translateMessage } from '../social/translate.mjs';

const label = (l) => LANGS.find((x) => x[0] === l)?.[1] || '';
export default function (X) {
  const { S } = X, want = (C) => C.trLast || prefs.peek('tr:' + C.id)?.to || mine(), shown = (C, m) => !!C.tr?.has(m.id) && !C.trShut?.has(m.id);
  const shut = (C, m) => { (C.trShut ||= new Set()).add(m.id); X.touch(m); };

  async function show(C, m, to = want(C)) {
    if (C.tr?.has(m.id) && (C.trTo?.get(m.id) || want(C)) === to) { C.trShut?.delete(m.id); X.touch(m); return; }
    const g = guess(m.body); if (g !== 'latin' && g && g === to.split('-')[0]) return X.toast('原文就是' + label(to));   // 拉丁字母看不出是哪種語言，交給翻譯判斷
    const slow = self.Translator && self.LanguageDetector ? setTimeout(() => X.toast('準備翻譯…'), 900) : 0, stage = X.sheets(), text = m.body; let r = null;   // 第一次要下載語言包，才需要說
    try { r = await translateMessage(stage, { room: C.id, id: m.id, text, by: m.sender, to }); } finally { clearTimeout(slow); }
    if (r?.same) return X.toast('原文就是' + label(to));
    if (r?.wait) { if (await stage.confirm({ title: '對方尚未同意雲端翻譯', text: '雲端只翻譯已同意成員的訊息。', ok: '邀請同意', cancel: '取消' })) { await rpc('send', { p_room: C.id, p_kind: 'card', p_body: '', p_meta: { card: { t: 'consent', feature: 'translate' } }, p_client_id: uuid() }); X.toast('已發到聊天'); } return; }
    if (!r?.text || S.chat !== C || m.body !== text || m.recalled) return;
    (C.tr ||= new Map()).set(m.id, r.text); (C.trTo ||= new Map()).set(m.id, to); C.trLast = to; C.trShut?.delete(m.id); (C.trOf ||= new Map()).set(m.id, text); X.touch(m);
  }
  // 原文改過了：舊的譯文收掉
  X.on('changed', (m) => { const C = S.chat, was = C?.trOf?.get(m.id); if (was === undefined || was === m.body) return; for (const k of ['tr', 'trTo', 'trOf']) C[k].delete(m.id); X.paintList(); });
  const act = (C, m, to) => show(C, m, to).catch(X.fail);
  X.menu(({ C, m, push }) => { if (['text', 'bot'].includes(m.kind) && m.body && !X.isMine(m)) push(shown(C, m) ? '收起譯文' : '翻譯', () => (shown(C, m) ? shut(C, m) : act(C, m)), { id: 'translate', icon: 'languages' }); });

  function options(C, m, at) {
    const now = C.trTo?.get(m.id) || want(C);
    X.sheets().menu(at, [...LANGS.map(([l, n]) => ({ label: n, on: l === now, run: () => l !== now && act(C, m, l) })), '-', { icon: 'copy', label: '複製譯文', run: async () => X.toast(await copy(C.tr.get(m.id)) ? '已複製' : '沒有複製成功') }, { icon: 'eye-off', label: '收起', run: () => shut(C, m) }]);
  }
  X.salt((m, C) => (C.tr?.has(m.id) ? (shown(C, m) ? 't' + C.tr.get(m.id).length + (C.trTo?.get(m.id) || '') : 'x') : ''));
  X.look((node, m, C) => {
    if (!shown(C, m)) return; const bub = node.querySelector('.lk-bub'), to = C.trTo?.get(m.id) || want(C); if (!bub) return;
    bub.append(h('div.lkc-tr', h('p', { 'data-no-hans': '', lang: to }, C.tr.get(m.id)), h('button', { 'aria-label': '譯文選項，' + label(to), onclick: (e) => { e.stopPropagation(); options(C, m, e.currentTarget); } }, h('span', { 'data-no-hans': '' }, label(to)), icon('chevron-down', 13))));
  });
}
