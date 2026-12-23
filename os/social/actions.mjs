// 會花虹幣的 AI 功能，和「AI 可以讀什麼」的同意。兩個入口，各功能都用這裡，不要自己接模型：
//
//   const okay = await askConsent(stage, { room, feature: 'digest' });   // 先問：讓 AI 讀這個聊天室的什麼
//   const r = await runAction(stage, 'chat-digest', { scope: room, title: '整理這段聊天', about: '今天的訊息', payload: { room, from, to } });
//   if (!r) return;               // 取消、先離開、餘額不夠、還沒開通：這裡已經跟使用者說過了
//   r.data                        // 約定格式的結果（各功能的格式見 supabase/functions/llm/action-prompt.mjs）
//   r.text                        // 只有翻譯、問 AI 有：產生的文字
//
// 一定要成立的事：
// · payload 只放編號與選項。聊天內容、共同記憶由伺服器依照每個人的同意自己去拿，不從這裡傳上去。
// · 先看到價格、按了才扣；同一次重試不會扣兩次；沒產生成功就退回。
// · 換新的編號只有一種情況：伺服器自己說這一筆結束了（warmth.cat 是 action）。斷線、逾時、待核對一律沿用舊編號，下次打開接著取回。
import { btn, css, h, icon, list, switchRow } from './kit.mjs';
import { cache, rpc, pid, uuid } from './net.mjs';

css(import.meta.url, './actions.css');
export const FEATURES = {
  // 名稱，和同意面板那句「用於…」
  digest: ['聊天摘要', '生成聊天摘要'], memory: ['整理共同記憶', '整理共同記憶'], memoir: ['好友回憶冊', '製作回憶冊'],
  host: ['AI 主持人', '主持遊戲'], theme: ['共同空間主題', '產生空間主題'], translate: ['翻譯官', '翻譯訊息'], assist: ['AI 助手', '回答你們的問題']
};
/** 讀的是一起做的東西，不是聊天。這幾種要整理的就是已經有的內容，所以「包含以前的」先開著，畫面上看得到、可以關 */
const SHARED = { memory: '大家簽名收錄的記憶', memoir: '選進回憶冊的內容', theme: '大家都看得到的記憶、日記、日程等文字' };
/** 只要我自己同意就能用的：讀到的是我同意的範圍，別人的話沒有他本人同意，伺服器一樣不給 */
export const SOLO = new Set(['host', 'translate', 'assist']);
/** 問同意。我同意了就回傳 { ok:全部的人都同意, people }，不同意是 null。edit＝已經同意過，再打開來改讀取範圍 */
export async function askConsent(stage, { room, feature, edit }) {
  let s = await rpc('ai_scope', { p_room: room, p_feature: feature }); if (!s.mine) edit = false; else if (!edit && (s.ok || SOLO.has(feature))) return s;
  const [, use] = FEATURES[feature], me = pid(), what = SHARED[feature], old = s.people.find((p) => p.id === me); let past = !!old?.all || !!what && !s.mine;   // 以前同意過「包括之前的」就照實顯示
  const rest = () => s.people.filter((p) => p.id !== me && !p.on).length, asked = () => !edit && s.mine && rest() > 0;
  const invite = stage.run(async () => { await rpc('send', { p_room: room, p_kind: 'card', p_body: '', p_meta: { card: { t: 'consent', feature } }, p_client_id: uuid() }); stage.toast('已發到聊天'); sheet.close(s.people.length > 2 ? 'ok' : undefined); });
  const agree = stage.run(async () => { s = await rpc('ai_scope', { p_room: room, p_feature: feature, p_on: true, p_past: past }); if (!edit && !s.ok && !SOLO.has(feature) && s.people.length === 2) { sheet.title('等待對方同意'); sheet.redraw(); foot(); } else sheet.close('ok'); });
  const sheet = stage.sheet({ title: edit ? 'AI 可讀取' : asked() && s.people.length === 2 ? '等待對方同意' : what ? '允許 AI 讀取共同內容？' : '允許 AI 讀取聊天？', body: () => [
    h('p.so-lead', 'AI 僅讀取' + (what ? what + '，用於' : '已同意成員的訊息，用於') + use + '。'),
    (!s.mine || edit) && list(switchRow({ title: what ? '包含以前的內容' : '包含歷史訊息', sub: past ? (what ? '過去與後續內容' : '過去與後續訊息') : what ? '僅讀取後續內容' : '僅讀取後續訊息', on: past, onchange: (v) => { past = v; sheet.redraw(); } })),
    rest() > 0 && h('p.so-note', '尚有 ' + rest() + ' 位成員未同意'),
    h('p.so-note.so-safe', icon('shield-check'), '可隨時於 AI 權限中心撤回授權。')
  ] });
  const foot = () => sheet.foot(asked() ? [btn('邀請同意', invite, { kind: s.people.length > 2 ? '' : 'main', icon: 'send' }), s.people.length > 2 && btn('繼續', () => sheet.close('ok'), { kind: 'main' })] : btn(edit ? '儲存' : '同意授權', agree, { kind: 'main', block: true }));
  foot();
  return (await sheet.done) === 'ok' ? s : null;
}

// ---------- 價格與路線 ----------
const O = () => { try { return window.top.YWOfficial || window.YWOfficial || null; } catch { return null; } };
const money = (n) => Number(n).toLocaleString('en-US');
/** 現在的價目：{ 名稱: {id,name,rc,per,day} }；沒開通（舊伺服器、整組關掉）是 null */
export async function menu(force) {
  const o = O(); if (!o?.base || !o.action) return null;
  const p = await (force ? o.refreshPlans() : o.plans()).catch(() => null);
  return p && p.actionBilling === 1 && Array.isArray(p.actions) ? Object.fromEntries(p.actions.map((x) => [x.id, x])) : null;
}
/** 自己接的模型就不扣虹幣。回傳路線或 null（走官方） */
async function ownRoute() { try { const r = (await window.WOS.api('/api/ai/design')).route; return r?.mode === 'own' ? r : null; } catch { return null; } }
/** 現在的價格（虹幣）；自己接模型是 0；拿不到就 null，畫面不要自己寫死數字 */
export async function price(key) {
  const m = await menu(); if (key !== 'game-host' && m?.[key]?.rc && await ownRoute()) return 0;
  return m?.[key]?.rc ?? null;
}

// ---------- 還沒拿到結果的編號 ----------
const DAY = 864e5, book = () => cache('action.pending'), keyOf = (key, scope) => key + '|' + scope;
const held = (k) => { const x = book().get()?.[k]; return x && Date.now() - x.at < DAY ? x : null; };
const hold = (k, id, done) => { const b = Object.fromEntries(Object.entries(book().get() || {}).filter(([, x]) => Date.now() - x.at < DAY)); if (id) b[k] = { id, at: Date.now(), done: !!done }; else delete b[k]; book().set(b); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** 叫一次官方，直到有確定的答案。回傳 { data, rc, coins, id } 或 { fail: 訊息, code, unsure, rc, need } */
async function official(item, id, input, about, k, going) {
  for (let i = 0; i < 48; i++) {
    try { const r = await O().action(item.id, input, { id, quote: item.rc, about }); hold(k, null); return { ...r, id }; } catch (e) {
      const d = e?.data || {}, ours = d.warmth?.cat === 'action'; let code = e?.code;
      if (code === 'action_busy' && d.request) { id = d.request; hold(k, id); code = 'action_running'; }   // 別的分頁、別台裝置正在做：改等那一筆
      if (code === 'action_running') { if (!going()) return { left: true }; await wait(4000); continue; }
      if (!ours || code === 'action_pending') return { fail: '尚未確認結果，再按一次不會重複扣款。', unsure: true, id };
      hold(k, null); return { fail: e.message, code, rc: d.rc, coins: d.coins };
    }
  }
  return { fail: '還在生成，稍後可回來取回。', unsure: true, id };
}
/** 自己接的模型：同一份提示詞與格式檢查，內容一樣由伺服器照同意範圍給 */
async function own(route, key, input) {
  const P = await import('../action-prompt.mjs'), call = async (ask, tok) => { const r = await window.WOS.api('/api/ai/design', { body: { ...ask, long: true, maxTokens: tok, timeoutMs: 180000, expectedRoute: route } }); return r?.truncated ? '' : String(r?.text || ''); };
  if (key === 'assist') { const got = input.read ? await read(input, 'assist', 'chat') : null, r = P.assist.parse(await call(P.assist.make({ ask: input.ask, lang: input.lang }, got), 900)); if (!r) throw new Error('模型沒有回答，再試一次。'); return r; }
  const J = P.JOBS[key], opt = { lang: input.lang, want: input.want, goods: input.goods || [] }; let got = { items: [], lines: [] };
  if (!J.free || input.memory) { got = await read(input, J.feature, J.app); if (!J.free && (got.lines || got.items || []).length < J.least) throw new Error(J.none); if (J.trim) got = J.trim(got); }
  for (let i = 0; i < 2; i++) { const d = J.parse(await call(J.make(got, opt), 6000), got, opt); if (d) return d; }
  throw new Error('模型沒有照格式回覆，可換一個模型再試。');
}
const WHY = { waiting: '尚有成員未同意，AI 無法讀取', consent: '請先同意 AI 讀取', friend: '你們現在不是好友', member: '你不在這個聊天裡' };
async function read(o, feature, app) {
  const r = await rpc('ai_read', { p_room: o.room, p_feature: feature, p_app: app, p_ids: o.ids || null, p_from: o.from || null, p_to: o.to || null, p_max: feature === 'assist' ? 80 : o.max || 400 });
  if (!r.ok) throw new Error(WHY[r.why] || '現在不能使用'); return r;
}
const wording = () => { let l = ''; try { l = localStorage.getItem('warmth.lang') || ''; } catch { /* 讀不到 */ } return /^zh-?(hans|cn|sg)/i.test(l) ? 'zh-Hans' : /^(en|ja|ko)/.test(l) ? l.slice(0, 2) : 'zh-Hant'; };

/** 產生一次。見檔頭。回傳 { data, text?, id, rc, mode:'official'|'own' }；沒有結果是 null */
export async function runAction(stage, key, { scope = '', title = '', about = '', payload = {} } = {}) {
  const input = { lang: wording(), ...payload }, items = await menu(), host = key === 'game-host', route = host || key === 'translate' ? null : await ownRoute();
  if (!route && !O()?.signedIn) { stage.toast('請先登入 WARMTH 帳號'); return null; }
  let item = items?.[key]; if (!route && !item) { stage.toast('此功能尚未開通'); return null; }
  if (key === 'translate' || key === 'assist') {   // 不扣虹幣：不用確認
    try { const data = route ? await own(route, key, input) : (await O().action(key, input, { id: uuid(), quote: 0 })).data; return { data, text: data.text ?? data.list?.[0]?.text ?? '', rc: 0, mode: route ? 'own' : 'official' }; } catch (e) { stage.fail(say(e)); return null; }
  }
  const k = keyOf(key, scope), old = !route && held(k); let id = old?.id || uuid(), again = !!old, sure = !!old?.done, coins = null, busy = false, error = '', open = true, result = null;
  const label = title || item?.name || 'AI 生成';
  const look = () => { if (!route) O().wallet(1).then((w) => { coins = Number(w.coins); if (open && !busy) draw(); }, () => {}); };
  const line = (a, b, cls) => h('div.ac-line', { class: cls, key: a }, h('dt', a), h('dd', b));
  const sheet = stage.sheet({ title: label, onClose: () => { open = false; if (busy && !route) { O().actionLeave(id, label); stage.toast('可離開，完成後會提醒'); } }, body: () => (busy ? h('div.ac-run', { key: 'run', role: 'status' }, h('i', { 'aria-hidden': 'true' }), h('b', '生成中'), h('p', route ? '請留在此頁' : '可先離開，完成後會提醒')) : [
    again && h('p.so-lead', sure ? '上次的結果已經完成。' : '上次的請求尚未確認結果。'),
    h('dl.ac-lines', { key: 'lines' }, about && line('內容', about), route ? [line('模型', route.name || route.model || route.provider || '自己的模型'), line('費用', '由服務商計算')]
      : again && sure ? null : [line('費用', money(item.rc) + ' 虹幣', 'on'), line('餘額', coins == null ? '讀取中' : money(coins) + ' 虹幣'), !again && coins != null && (coins < item.rc ? line('還差', money(item.rc - coins) + ' 虹幣', 'bad') : line('使用後', money(coins - item.rc) + ' 虹幣'))]),
    error ? h('p.ac-bad', { role: 'alert', key: 'err' }, error) : h('p.so-note', { key: 'note' }, route ? '內容會送到你設定的模型服務。' : again ? '同一次請求只扣款一次。' : '未完成會自動退回虹幣。')
  ]) });
  const draw = () => { if (!open) return; sheet.redraw(); sheet.foot(busy ? btn('先離開', () => sheet.close(), { block: true, disabled: !!route }) : !route && !again && coins != null && coins < item.rc ? btn('加值', () => { sheet.close(); window.WOS.go('Store.html#topup'); }, { kind: 'main', block: true, icon: 'coins' })
    : [again && sure && btn('重新生成', () => { again = false; error = ''; id = uuid(); hold(k, null); draw(); }), btn(again ? '取回結果' : route ? '開始生成' : '確認使用', go, { kind: 'main', block: true })]); };
  async function go() {
    if (busy) return; busy = true; error = ''; draw();
    if (route) { try { result = { data: await own(route, key, input), rc: 0, mode: 'own' }; busy = false; if (open) sheet.close('ok'); } catch (e) { busy = false; error = say(e).message; draw(); } return; }
    hold(k, id); const r = await official(item, id, input, about, k, () => open); busy = false;
    if (r.data) { if (open) { result = { data: r.data, id: r.id, rc: r.rc, coins: r.coins, mode: 'official' }; sheet.close('ok'); } else hold(k, r.id, true); return; }   // 已經離開：留著編號，下次打開就能取回
    if (!open || r.left) return;
    error = r.fail; if (r.coins != null) coins = r.coins;
    if (r.unsure) { id = r.id; again = true; sure = false; } else { id = uuid(); again = false; }
    if (r.code === 'action_quote') { item = (await menu(true))?.[key] || { ...item, rc: r.rc }; error = '價格已更新，請重新確認。'; }
    draw(); if (r.coins == null) look();
  }
  draw(); look(); await sheet.done; return result;
}
/** 錯誤 → 看得懂的一句話（App 後端的錯誤也包括） */
const say = (e) => (e?.data?.why === 'route_changed' ? Object.assign(new Error('AI 服務已變更，請重新確認。'), { code: 'ROUTE' }) : e?.status || e?.code ? Object.assign(e, { code: e.code || 'HTTP' }) : Object.assign(new Error(/offline|fetch/i.test(e?.message || '') ? '現在連不上伺服器，檢查網路後再試。' : e?.message || '沒有成功，等一下再試。'), { code: 'SAY' }));
/** 問 AI 主持人一句（開局時已經付過，這裡不扣虹幣）：{ game, k:'ask|guess|follow', text }。沒有送成功就丟出錯誤 */
export async function askHost(game, k, text) {
  const id = uuid(), body = { game, id, k, text, lang: wording() };
  for (let i = 0; ; i++) { try { return await O().actionTurn(body); } catch (e) { const ours = e?.data?.warmth?.cat === 'action'; if (ours && e.code !== 'action_running' || i >= 3) throw say(e); await wait(1500 * (i + 1)); } }   // 斷線才重送，同一個編號不會算兩次
}
