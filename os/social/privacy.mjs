// 隱私：別人看到我怎樣、誰找得到我、誰能加我、聊天與狀態給誰看；還有黑名單、匯出好友資料。
//   openPrivacy(stage)      openBlocked(stage)
// 每一項改了就存（rpc privacy／privacy_more／ask）。擋不擋得住由伺服器決定，這裡只是開關的樣子；失敗會撥回去。
import { h, btn, avatar, row, list, section, switchRow, segmented, empty, waiting, broken, name, time } from './kit.mjs';
import { css } from './dom.mjs';
import { rpc, me, minor, maybe, watch } from './net.mjs';
import { whoText, pickWho, saveWho } from './mood.mjs';
import { exportFriends } from './friendexport.mjs';
import { go } from './go.mjs';
await css(import.meta.url, './friend.css');

const SEEN = [['all', '公開'], ['friends', '好友'], ['off', '隱身']], SAY = { all: ['公開在線', '看得到名片的人可見'], friends: ['好友可見', '好友看得到你在線'], off: ['隱身中', '沒有人看得到你在線'] };

// 未成年帳號：伺服器一律當成關著，開關就不給按（不然按了會自己彈回去）。伺服器還不知道、只有這台裝置記得的也一樣（link-api.js 的 protect 每次打開都會關上）
const SHUT = new Set(['handle', 'uid', 'phone', 'group', 'card', 'strangers', 'mutual']), guard = (p) => (minor() ? { ...p, protected: true, presence: 'hidden' } : p);

export function openPrivacy(stage) {
  let p = null, more = null, blocks = null, error = null;
  return stage.push((v) => {
    v.title('隱私');
    const load = async () => {
      try { const [a, b, c] = await Promise.all([rpc('privacy'), maybe(rpc('privacy_more'), null), maybe(rpc('blocks'), null)]); p = guard(a); more = b; blocks = c?.blocks.length ?? null; error = null; } catch (e) { error = e; }
      if (v.alive) v.redraw();
    };
    const set = async (patch) => { const old = p; p = { ...p, ...patch }; v.redraw(); try { p = guard(await rpc('privacy', { p_options: patch })); } catch (e) { p = old; v.redraw(); throw e; } v.redraw(); };
    const setMore = async (patch) => { const old = more; more = { ...more, ...patch }; v.redraw(); try { more = await rpc('privacy_more', { p_options: patch }); } catch (e) { more = old; v.redraw(); throw e; } v.redraw(); };
    const seen = () => (p.presence === 'hidden' ? 'off' : more?.presence_to === 'all' ? 'all' : 'friends');
    const see = async (x) => { try { if (x !== 'off' && more) await setMore({ presence_to: x }); await set({ presence: x === 'off' ? 'hidden' : 'online' }); } catch (e) { stage.fail(e); } };
    const sw = (key, title, o = {}) => { if (p[key] === undefined) return null; const shut = p.protected && SHUT.has(key); return switchRow({ key, title, sub: o.sub, on: p[key] && !shut, disabled: shut, onchange: (x) => set({ [key]: x }) }); };
    v.draw(() => {
      if (!p) return error ? broken(error, load) : waiting();
      const lock = p.protected, now = seen(), [big, small] = SAY[now], mine = me() || {};
      return [
        h('div.fp-now', { key: 'now', class: now === 'off' && 'off', role: 'status' }, avatar(mine, 60, { dot: now === 'off' ? null : 'online' }), h('span', h('b', big), h('small', lock ? '未成年帳號固定隱身' : small))),
        !lock && h('div', { key: 'see', style: { padding: '0 20px' } }, segmented(more ? SEEN : SEEN.slice(1), now, see, { label: '在線狀態' })),
        section('誰找得到我', { key: 'find', note: lock ? '未成年帳號不開放搜尋，請用二維碼或邀請連結' : null }, list(
          sw('handle', '虹信號'), sw('uid', 'UID'), sw('phone', '手機號'), !lock && sw('searchable', '暱稱'), sw('group', '群聊成員'), sw('card', '好友推薦名片'))),
        section('好友申請', { key: 'add' }, list(
          sw('requests', '接受好友申請'),
          p.requests && more && row({ key: 'who', title: '誰可以申請', value: more.adds === 'mutual' ? '共同好友或同群' : '所有人', onclick: stage.run(async () => { const x = await stage.choose({ title: '誰可以申請', value: more.adds, items: [{ id: 'all', title: '所有人' }, { id: 'mutual', title: '共同好友或同群' }] }); if (x && x !== more.adds) await setMore({ adds: x }); }) }),
          p.requests && p.ask !== undefined && row({ key: 'ask', title: '驗證問題', value: p.ask ? (p.ask.exact ? '需答對' : '已設定') : '未設定', onclick: stage.run(async () => { if (await (await import('./requests.mjs')).openAsk(stage)) await load(); }) }),
          sw('strangers', '接受陌生訊息', { sub: '對方最多先傳三句' }))),
        p.mood !== undefined && section('好友看得到的', { key: 'see2' }, list(
          sw('receipts', '已讀回執'), sw('mutual', '共同好友'),
          row({ key: 'mood', title: '個人狀態', value: lock ? '僅自己' : whoText(more?.mood_to, !p.mood), disabled: lock, onclick: stage.run(async () => {
            const w = await pickWho(stage, p.mood ? more?.mood_to || { k: 'all' } : { k: 'none' }, { title: '誰可以看狀態', none: true }); if (!w) return;
            if (more) await saveWho(w); else if (['only', 'not'].includes(w.k)) { stage.toast('指定好友尚未開通'); return; } else await rpc('privacy', { p_options: { mood: w.k !== 'none' } }); await load();
          }) }))),
        section(null, { key: 'rest' }, list(
          row({ key: 'b', title: '黑名單', value: blocks ? blocks + ' 位' : '', onclick: () => go(stage, 'blocked') }),
          row({ key: 'x', title: '匯出好友資料', onclick: () => exportFriends(stage) }))),
        h('div.fr-gap', { key: 'gap' })
      ];
    });
    load(); v.onShow(load);
  });
}

export function openBlocked(stage) {
  let all = null, error = null, most = 60;
  return stage.push((v) => {
    v.title('黑名單');
    const load = async () => { try { all = (await rpc('blocks')).blocks; error = null; } catch (e) { error = e; } if (v.alive) v.redraw(); };
    const free = (p) => stage.run(async () => {
      if (!(await stage.confirm({ title: ['解除封鎖「', name(p.nickname), '」？'], text: '對方可以再次找到你並申請好友。解除後不會自動恢復好友。', ok: '解除封鎖' }))) return;
      await rpc('unblock', { p_user: p.id }); all = all.filter((x) => x.id !== p.id); v.redraw(); stage.toast('已解除封鎖');
    });
    v.draw(() => {
      if (!all) return error ? broken(error, load) : waiting();
      if (!all.length) return empty({ icon: 'shield-check', title: '黑名單是空的' });
      return [list(all.slice(0, most).map((p) => row({ key: p.id, person: p, title: name(p.nickname), sub: time.date(p.at) + '加入', end: btn('解除', free(p), { small: true, kind: 'soft', label: '解除封鎖 ' + p.nickname }) }))), all.length > most && btn('顯示更多', () => { most += 60; v.redraw(); }, { key: 'm', kind: 'text', block: true })];
    });
    v.on(watch('list', load, { first: true }).stop);
  });
}
