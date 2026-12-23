// 註銷帳號：提出 → 等 10 天 → 刪除。會刪什麼、留什麼全部列出來；這 10 天照常使用，隨時可以取消。
//   openClosing(stage)
// 10 天由伺服器算（warmth_account_closings），到期由 account 函式的 sweep 執行；這裡沒有任何本機計時。
import { h, svg, icon, btn, row, list, section, field, input, waiting, broken, time } from './kit.mjs';
import { css } from './dom.mjs';
import { rpc } from './net.mjs';
import { go } from './go.mjs';
import { account, auth, call, ID, leftDays } from './account.mjs';
import { iris } from './safety.mjs';
await css(import.meta.url, './safety.css');

const DAYS = 10;
const beads = (gone) => svg('svg', { viewBox: '0 0 320 74', 'data-so': '', 'aria-hidden': 'true' }, iris(), svg('path', { class: 'sf-th', d: 'M-14 24C70 46 150 52 214 44S300 20 336 22' }),
  Array.from({ length: DAYS }, (_, i) => { const t = (i + .55) / DAYS, x = 6 + t * 312, y = 24 + Math.sin(t * Math.PI * .92) * 25 - t * 6, last = i === DAYS - 1; return [svg('circle', { class: 'sf-bead' + (i < gone ? ' on' : '') + (last ? ' end' : ''), cx: x, cy: y, r: last ? 10 : 6.5 + (i % 3) * .8 }), (last || i === 0) && svg('text', { class: 'sf-num', x, y: y + 27 }, String(i + 1))]; }));
const fact = (k, v) => h('div.sf-fact', { key: k }, h('b', k), h('span', v));
const n = (v, unit) => (v ? '（' + v + ' ' + unit + '）' : '');

/** 會發生什麼：法律頁寫的是同一份，改的時候兩邊一起改 */
export function facts(s = {}) {
  const mb = s?.saveBytes ? Math.max(1, Math.round(s.saveBytes / 1048576)) : 0;
  return [
    ['這 10 天', [
      ['帳號', '照常使用，隨時可以取消'], ['好友', '聊天裡會顯示註銷日期'], ['搜尋', '別人找不到你，也不能加好友'], ['免費額度', '暫停領取']]],
    ['到期後刪除', [
      ['登入', '信箱、手機號、密碼、通行密鑰、驗證器'], ['好友與私聊', '好友關係、單獨聊天的全部訊息與檔案，對方那邊也會刪除'],
      ['社交內容', '動態、留言、名片、主頁、裝扮、坑單與收藏'], ['群組裡', '你上傳的照片與檔案、只有你編輯過的日程與筆記'], ['雲端', '雲端存檔' + n(mb, 'MB') + '、錄音室與上傳的檔案'],
      ['會員與虹幣', '剩餘天數、額度與虹幣' + n(s?.coins, '枚') + '一併失效，不退款'], ['身分與角色', '小號' + n(Math.max(0, (s?.identities || 0) - 1), '個') + '與發布的角色' + n(s?.sharedCharacters, '個')], ['紀錄', 'AI 讀取紀錄、通知裝置、問題回報']]],
    ['會保留', [
      ['群組聊天', '訊息留在群組，顯示為「已離開的成員」；群主自動交接'], ['共同內容', '別人也編輯過的筆記與畫布、群組公告與論壇，不再顯示你的名字'], ['對方已收下', '轉傳的聊天記錄、匿名提問；收下的名片只留名字'],
      ['付款紀錄', '訂單與創作者帳目' + n(s?.paidOrders, '筆') + '改為匿名，供會計與法律使用'], ['檢舉', '紀錄保留，證據在結案 180 天後刪除'],
      ['防重複領取', '信箱、手機、裝置與付款帳號轉成無法還原的代碼，保留 400 天；重新註冊不再送免費額度'], ['本機資料', '這台裝置上的角色與聊天不會動，可到「設定」清除']]]
  ];
}

const sid = async () => { try { return JSON.parse(atob((await ID().accessToken()).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).session_id || ''; } catch { return ''; } };
/** 用驗證碼確認是本人。成功回傳 true */
async function prove(stage, u) {
  const phone = !u.email, to = phone ? u.phone : u.email, p = await auth();
  const hide = phone ? to.slice(0, 4) + ' ••• ' + to.slice(-3) : to.replace(/^(.{1,2}).*(@.*)$/, '$1•••$2');
  let sent = 0, code = '', bad = '', left = 0;
  const s = stage.sheet({ title: '確認是你本人', body: () => sent
    ? [h('p.so-lead', { key: 'p' }, '驗證碼已傳到 ' + hide), field('驗證碼', input({ key: 'c', value: code, max: 6, mode: 'numeric', auto: 'one-time-code', placeholder: '6 位數', raw: true, oninput: (t, e) => { code = t.replace(/\D/g, ''); if (e.currentTarget.value !== code) e.currentTarget.value = code; if (bad) { bad = ''; s.redraw(); } foot(); }, onenter: () => ok() }), { key: 'f', error: bad }),
      h('button.so-tb', { key: 're', disabled: left > 0, onclick: send }, left > 0 ? left + ' 秒後可重新傳送' : '重新傳送')]
    : h('p.so-lead', '將傳送驗證碼到 ' + hide) });
  const clock = setInterval(() => { if (!s.open) return clearInterval(clock); const x = Math.max(0, 60 - Math.floor((Date.now() - sent) / 1000)); if (sent && x !== left) { left = x; s.redraw(); } }, 500);
  const send = stage.run(async () => { await (phone ? p.sendPhoneCode(to, { create: false }) : p.sendEmailCode(to, { create: false })); sent = Date.now(); left = 60; s.redraw.now(); s.body.querySelector('input')?.classList.add('sf-code'); s.body.querySelector('input')?.focus(); foot(); });
  const ok = stage.run(async () => {
    if (code.length !== 6) return; const old = await sid(); try { window.top.__warmthSelfAuth = Date.now(); } catch { /* 略過 */ }
    try { await (phone ? p.verifyPhoneCode(to, code) : p.verifyEmailCode(to, code)); } catch (e) { if (e.kind === 'cancel') { s.close(false); return; } bad = e.message; s.redraw(); return; }
    if (old && old !== (await sid())) rpc('device_drop', { p_id: old }).catch(() => {});   // 再驗證會開一次新的登入，舊的那筆收掉
    s.close(true);
  });
  const foot = () => s.foot(sent ? btn('確認註銷', ok, { kind: 'bad', disabled: code.length !== 6 }) : btn('傳送驗證碼', send, { kind: 'main' })); foot();
  return (await s.done) === true;
}

export function openClosing(stage) {
  let state, sum = null, u = null, error = null;
  return stage.push((v) => {
    v.title('註銷帳號');
    const load = async () => {
      try { [state, u] = await Promise.all([account('/closing').then((r) => r.closing), call((p) => p.user())]); error = null; account('/summary').then((r) => { sum = r.summary; if (v.alive) v.redraw(); }, () => {}); } catch (e) { error = e; }
      if (v.alive) { v.redraw(); foot(); }
    };
    const tell = () => { try { window.top.dispatchEvent(new CustomEvent('yowen:closing', { detail: state })); } catch { /* 略過 */ } };
    const ask = stage.run(async () => {
      if (!(await prove(stage, u))) return;
      try { state = (await account('/delete', { confirm: 'CLOSE' })).closing; } catch (e) { await load(); throw e; }
      tell(); v.redraw(); foot(); v.body.scrollTo({ top: 0 });
    });
    const keep = stage.run(async () => { await account('/keep', {}); state = null; tell(); v.redraw(); foot(); stage.toast('已取消註銷'); });
    const foot = () => {
      if (error || state === undefined) return v.foot();
      if (state) return v.foot(!state.started && btn('取消註銷', keep, { kind: 'main' }));
      v.foot(btn('先匯出資料', () => go(stage, 'export'), { kind: 'soft' }), btn('繼續註銷', ask, { kind: 'bad', disabled: sum?.blocked === 'creator_balance' }));
    };
    v.draw(() => {
      if (state === undefined) return error ? broken(error, load) : waiting();
      const left = state ? leftDays(state.due) : DAYS;
      return [
        h('div.sf-head', { key: 'h' }, beads(state ? DAYS - left : 0), state
          ? [h('h2.sf-day', state.started ? '刪除中' : left ? ['還有', h('i', String(left)), '天'] : '即將刪除'), h('p', state.started ? '已經開始刪除，無法取消。' : time.at(state.due) + ' 起刪除')]
          : [h('h2', '10 天後刪除'), h('p', '提出後先保留 10 天，期間可以取消。')]),
        state?.stuck === 'creator_balance' || sum?.blocked === 'creator_balance' ? h('div.sf-warn', { key: 'o' }, icon('coins'), h('span', h('b', '創作者收入還沒提領完'), h('span', state ? '處理完才會刪除帳號。' : '處理完才能註銷。')))
          : !state && h('div.sf-warn', { key: 'w' }, icon('triangle-alert'), h('span', h('b', '刪除後無法復原'), h('span', '請先匯出想保留的資料。'))),
        state && section(null, { key: 'x' }, list(row({ key: 'e', icon: 'download', title: '匯出資料', onclick: () => go(stage, 'export') }))),
        facts(sum || {}).map(([title, rows]) => section(title, { key: title }, h('div.so-list.sf-facts', rows.map(([a, b]) => fact(a, b))))),
        h('div.sf-gap', { key: 'gap' })
      ];
    });
    load();
  });
}
