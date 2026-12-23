// 會花虹幣的 AI 功能，和「AI 可以讀什麼」的同意。兩個入口，各功能都用這裡，不要自己接模型：
//
//   const okay = await askConsent(stage, { room, feature: 'digest' });   // 先問：讓 AI 讀這個聊天室的什麼
//   const r = await runAction(stage, 'chat-digest', { scope: room, title: '整理這段聊天', about: '今天的 48 則訊息', payload: { room, from, to } });
//   if (!r) return;               // 取消、餘額不夠、還沒開通：這裡已經跟使用者說過了
//   r.text                        // 產生的文字；有約定格式的功能另外有 r.data
//
// 一定要成立的事：
// · payload 只放編號與選項。聊天內容、共同記憶由伺服器依照每個人的同意自己去拿，不從這裡傳上去。
// · 先看到價格、按了才扣；同一次重試不會扣兩次；沒產生成功就退回。
import { btn, h, icon, list, switchRow } from './kit.mjs';
import { rpc, pid } from './net.mjs';

export const FEATURES = {
  // 名稱，和同意面板那句「用於…」
  digest: ['聊天摘要', '生成聊天摘要'], memory: ['整理共同記憶', '整理共同記憶'], memoir: ['好友回憶冊', '製作回憶冊'],
  host: ['AI 主持人', '主持遊戲'], theme: ['共同空間主題', '產生空間主題'], translate: ['翻譯官', '翻譯訊息'], assist: ['AI 助手', '回答你們的問題']
};
/** 問同意。我同意了就回傳 { ok:全部的人都同意, people }，不同意是 null */
export async function askConsent(stage, { room, feature }) {
  let s = await rpc('ai_scope', { p_room: room, p_feature: feature }); if (s.mine && s.ok) return s;
  const [, use] = FEATURES[feature], me = pid(); let past = !!s.people.find((p) => p.id === me)?.all;   // 以前同意過「包括之前的」就照實顯示
  const sheet = stage.sheet({ title: '允許 AI 讀取聊天？', body: () => { const rest = s.people.filter((p) => p.id !== me && !p.on).length; return [
    h('p.so-lead', 'AI 僅讀取已同意成員的訊息，用於' + use + '。'),
    list(switchRow({ title: '包含歷史訊息', sub: past ? '過去與後續訊息' : '僅讀取後續訊息', on: past, onchange: (v) => { past = v; sheet.redraw(); } })),
    rest > 0 && h('p.so-note', '尚有 ' + rest + ' 位成員未同意'),
    h('p.so-note.so-safe', icon('shield-check'), '可隨時於 AI 權限中心撤回授權。')
  ]; }, foot: btn('同意授權', stage.run(async () => { s = await rpc('ai_scope', { p_room: room, p_feature: feature, p_on: true, p_past: past }); sheet.close('ok'); }), { kind: 'main', block: true }) });
  return (await sheet.done) === 'ok' ? s : null;
}
/** 產生一次。見檔頭；還沒接上伺服器時老實說還沒開通 */
export async function runAction(stage, key, { scope = '', title = '', about = '', payload = {}, onpart } = {}) {
  void key; void scope; void title; void about; void payload; void onpart;
  stage.toast('此功能尚未開通'); return null;
}
/** 現在的價格（虹幣）；拿不到就 null，畫面不要自己寫死數字 */
export async function price(key) { void key; return null; }
