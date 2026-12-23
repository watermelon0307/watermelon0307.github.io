// 會花虹幣的 AI 功能，和「AI 可以讀什麼」的同意。兩個入口，各功能都用這裡，不要自己接模型：
//
//   const okay = await askConsent(stage, { room, feature: 'digest', people });   // 先問：讓 AI 讀這個聊天室的什麼
//   const r = await runAction(stage, 'chat-digest', { scope: room, title: '整理這段聊天', about: '今天的 48 則訊息', payload: { room, from, to } });
//   if (!r) return;               // 取消、餘額不夠、還沒開通：這裡已經跟使用者說過了
//   r.text                        // 產生的文字；有約定格式的功能另外有 r.data
//
// 一定要成立的事：
// · payload 只放編號與選項。聊天內容、共同記憶由伺服器依照每個人的同意自己去拿，不從這裡傳上去。
// · 先看到價格、按了才扣；同一次重試不會扣兩次；沒產生成功就退回。
import { btn, field, h, icon, list, row, switchRow } from './kit.mjs';
import { rpc, pid } from './net.mjs';

export const FEATURES = {
  digest: ['聊天摘要', '整理這個聊天室說過的重點'], memory: ['整理共同記憶', '把留下來的記憶歸類、補上日期'], memoir: ['好友回憶冊', '從照片、記憶和聊天寫成一本'],
  host: ['AI 主持人', '看得到遊戲裡大家說的話'], theme: ['共同空間主題', '參考你們的喜好產生佈置'], translate: ['翻譯官', '翻譯你們互相傳的訊息'], assist: ['AI 助手', '回答問題時參考這個聊天室']
};
/** 問同意。我同意了就回傳 { ok:全部的人都同意, people }，不同意是 null */
export async function askConsent(stage, { room, feature, nameOf = () => '' }) {
  let s = await rpc('ai_scope', { p_room: room, p_feature: feature }); if (s.mine && s.ok) return s;
  let past = false; const [label, what] = FEATURES[feature], me = pid();
  const sheet = stage.sheet({ title: '讓 AI 讀這個聊天室？', body: () => [
    h('p', { style: { lineHeight: 1.75, margin: '0 0 16px' } }, '用在「' + label + '」：' + what + '。只會讀到同意的人說的話；沒有同意的人，內容不會送出去。'),
    h('div.so-list.flat', switchRow({ title: '包括之前的訊息', sub: past ? '從頭開始都可以讀' : '只從現在開始', on: past, onchange: (v) => { past = v; sheet.redraw(); } })),
    s.people.length > 1 && h('p.so-note', s.people.filter((p) => p.id !== me && !p.on).length ? '還沒有同意：' + s.people.filter((p) => p.id !== me && !p.on).map((p) => nameOf(p.id) || '一位成員').join('、') + '。' : '其他人都同意了。'),
    h('p.so-note', '之後可以在「AI 權限中心」收回。')
  ], foot: btn('同意', stage.run(async () => { s = await rpc('ai_scope', { p_room: room, p_feature: feature, p_on: true, p_past: past }); sheet.close('ok'); }), { kind: 'main', block: true }) });
  return (await sheet.done) === 'ok' ? s : null;
}
/** 產生一次。見檔頭；還沒接上伺服器時老實說還沒開通 */
export async function runAction(stage, key, { scope = '', title = '', about = '', payload = {}, onpart } = {}) {
  void key; void scope; void title; void about; void payload; void onpart;
  stage.toast('這個 AI 功能還沒開通，伺服器更新之後就能用。'); return null;
}
/** 現在的價格（虹幣）；拿不到就 null，畫面不要自己寫死數字 */
export async function price(key) { void key; return null; }
