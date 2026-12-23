// 帳號安全：兩步驟驗證、通行密鑰、登入裝置、檢舉結果與限制，還有 AI 權限、通知、匯出、註銷的入口。
//   openSafety(stage)
// 伺服器：warmth_link_devices／device_drop／standing（20270505）；驗證器與通行密鑰走登入元件。
import { h, svg, icon, btn, iconBtn, row, list, section, field, input, qr, waiting, broken, empty, time, copy } from './kit.mjs';
import { css } from './dom.mjs';
import { rpc, maybe, watch, uid } from './net.mjs';
import { go } from './go.mjs';
import { call, ID, device, inApp, closing, leftDays } from './account.mjs';
await css(import.meta.url, './safety.css');

export const iris = () => svg('defs', svg('linearGradient', { id: 'sf-iris', x1: 0, y1: 0, x2: 1, y2: 1 }, [['0', '#AFC6F2', .5], ['.45', '#E6C9E2', .34], ['.7', '#F3EBDD', .16], ['1', '#A9D8DC', .48]].map(([o, c, a]) => svg('stop', { offset: o, 'stop-color': c, 'stop-opacity': a }))));
/** 一條細線上掛著三個小東西：密碼、驗證器、通行密鑰。有設的亮起來 */
const ring = (on2, onKey) => svg('svg', { viewBox: '0 0 320 128', 'data-so': '', 'aria-hidden': 'true' }, iris(),
  svg('path', { class: 'sf-th', d: 'M-14 17C48 34 96 37 160 35S272 30 334 12' }), svg('path', { class: 'sf-th', d: 'M-14 20C50 33 100 40 158 37' }),
  svg('g', { class: 'sf-ch on' }, svg('g', { class: 'sf-sw' }, svg('path', { d: 'M62 30v20' }), svg('circle', { cx: 62, cy: 53, r: 3 }), svg('path', { d: 'M52 72V65a10 10 0 0 1 20 0v7' }), svg('rect', { class: 'bk', x: 44, y: 72, width: 36, height: 30, rx: 8 }), svg('circle', { cx: 62, cy: 85, r: 3 }), svg('path', { d: 'M62 88v5' }))),
  svg('g', { class: 'sf-ch ' + (on2 ? 'on' : 'off') }, svg('g', { class: 'sf-sw b' }, svg('path', { d: 'M160 36v17' }), svg('rect', { class: 'bk', x: 141, y: 53, width: 38, height: 62, rx: 9 }), svg('path', { d: 'M155 59h10' }), svg('circle', { cx: 160, cy: 82, r: 11 }), svg('path', { d: 'M160 75v7l5 3M151 103h4M158 103h4M165 103h4' }))),
  svg('g', { class: 'sf-ch ' + (onKey ? 'on' : 'off') }, svg('g', { class: 'sf-sw c' }, svg('path', { d: 'M256 31v19' }), svg('circle', { class: 'bk', cx: 256, cy: 66, r: 16 }), svg('path', { d: 'M250 66a6 6 0 0 1 12 0v3M253.500 72v-6a2.500 2.500 0 0 1 5 0v5M256 82v30M256 98h8M256 106h6' }))),
  svg('path', { class: 'sf-th', d: 'M108 70l1.600 4.400 4.400 1.600-4.400 1.600-1.600 4.400-1.600-4.400-4.400-1.600 4.400-1.600zM212 92l1.200 3.300 3.300 1.200-3.300 1.200-1.200 3.300-1.200-3.300-3.300-1.200 3.300-1.200zM296 58v5M293.500 60.500h5' }));
const HOLD = { mute: '暫停發言', hide: '不公開', stop: '停用' };
const until = (t) => (t ? '到 ' + time.at(t) : '沒有期限');
const today = () => { const d = new Date(); return d.getMonth() + 1 + '/' + d.getDate(); };

export function openSafety(stage) {
  const s = { second: null, keys: null, dev: null, stand: null, close: null }; let error = null, loaded = false;
  return stage.push((v) => {
    v.title('帳號安全');
    const load = async () => {
      const soft = (p, k) => p.then((x) => { s[k] = x; }, (e) => { s[k] = e?.kind === 'off' || e?.code === 'MISSING' ? 'off' : s[k] ?? 'err'; });
      try { s.stand = await maybe(rpc('standing'), 'off'); error = null; } catch (e) { error = e; }
      await Promise.all([soft(call((p) => p.secondFactor.list(), 'secondFactor'), 'second'), soft(call((p) => (p.passkey.supported() ? p.passkey.list() : 'none'), 'passkey'), 'keys'), soft(rpc('devices'), 'dev'), closing().then((x) => { s.close = x; }, () => {})]);
      loaded = true; if (v.alive) v.redraw();
    };
    v.draw(() => {
      if (!loaded) return waiting();
      if (error && s.second === 'err') return broken(error, load);
      const on = Array.isArray(s.second) && s.second.length > 0, keys = Array.isArray(s.keys) ? s.keys.length : 0, hold = s.stand?.holds?.[0], news = s.stand?.news || 0;
      const val = (x, fn) => (x === 'off' ? '尚未開放' : x === 'none' ? (inApp() ? '請用瀏覽器設定' : '此裝置不支援') : x === 'err' || x == null ? '讀不到' : fn(x));
      return [
        h('div.sf-head', { key: 'hero' }, ring(on, keys > 0), h('h2', on ? '兩步驟驗證已開啟' : keys ? '通行密鑰已設定' : '兩步驟驗證未開啟'), !on && s.second !== 'off' && h('p', '開啟兩步驟，密碼外流也登不進來')),
        s.close && h('button.sf-warn', { key: 'c', style: { width: 'calc(100% - 40px)', textAlign: 'left' }, onclick: () => go(stage, 'close') }, icon('hourglass'), h('span', h('b', '帳號將在 ' + leftDays(s.close.due) + ' 天後刪除'), h('span', '查看或取消註銷'))),
        hold && h('div.sf-warn', { key: 'h', role: 'status' }, icon('ban'), h('span', h('b', '好友功能' + HOLD[hold.level] + '・' + until(hold.until)), hold.reason && h('span', hold.reason))),
        section('登入', { key: 'in' }, list(
          row({ key: '2', icon: 'shield-check', title: '兩步驟驗證', value: val(s.second, (x) => (x.length ? '已開啟' : '未開啟')), disabled: s.second === 'off', onclick: () => openSecond(stage, load) }),
          row({ key: 'k', icon: 'fingerprint', title: '通行密鑰', value: val(s.keys, (x) => (x.length ? x.length + ' 把' : '未設定')), disabled: s.keys === 'off', onclick: () => openKeys(stage, load) }),
          row({ key: 'd', icon: 'smartphone', title: '登入裝置', value: val(s.dev, (x) => (x.ok ? x.list.length + ' 台' : '')), onclick: () => openDevices(stage, load) }),
          row({ key: 'p', icon: 'lock', title: '密碼與信箱', onclick: () => window.WOS?.go?.('Account') }))),
        section('權限與資料', { key: 'data' }, list(
          row({ key: 'ai', icon: 'sparkles', title: 'AI 權限中心', onclick: () => go(stage, 'ai') }),
          row({ key: 'pr', icon: 'eye-off', title: '隱私', onclick: () => go(stage, 'privacy') }),
          row({ key: 'n', icon: 'bell', title: '通知', onclick: () => go(stage, 'notify') }),
          row({ key: 'x', icon: 'download', title: '匯出資料', onclick: () => go(stage, 'export') }))),
        section(null, { key: 'last' }, list(
          s.stand !== 'off' && row({ key: 'l', icon: 'mail', title: '處理結果', value: news ? '' : hold ? HOLD[hold.level] : '帳號正常', badge: news, onclick: () => openLetters(stage, load) }),
          row({ key: 'z', icon: 'hourglass', title: '註銷帳號', value: s.close ? leftDays(s.close.due) + ' 天後刪除' : '', onclick: () => go(stage, 'close') }))),
        h('div.sf-gap', { key: 'gap' })
      ];
    });
    load(); v.onShow(load); v.on(watch(['devices', 'letters'], load).stop);
  });
}

// ---------- 兩步驟驗證 ----------
/** 登記一支驗證器：掃碼（或在這台手機直接打開）→ 輸入 6 位數。做完回傳 true */
async function enroll(stage, name) {
  const f = await call((p) => p.secondFactor.start(name), 'secondFactor');
  await (await import('./add.mjs')).qrReady().catch(() => {});   // 沒載到就只給金鑰
  let code = '', bad = '', seen = !window.qrcode;
  const s = stage.sheet({ title: '設定驗證器', full: true, body: () => [
    h('p.so-lead', { key: 'p' }, '用驗證器 App 掃描，再輸入顯示的 6 位數。'),
    h('div.sf-qr', { key: 'q' }, window.qrcode && qr(f.uri, { label: '驗證器設定碼' }), seen
      ? h('div.sf-key', h('code', { 'data-no-hans': '' }, f.secret.match(/.{1,4}/g).join(' ')), iconBtn('copy', '複製金鑰', async () => stage.toast((await copy(f.secret)) ? '已複製' : '沒有複製成功')))
      : h('div', { style: { display: 'flex', gap: '10px' } }, btn('在本機開啟', () => { window.open(f.uri, '_self'); }, { small: true, icon: 'external-link' }), btn('手動輸入', () => { seen = true; s.redraw(); }, { small: true, icon: 'key-round' }))),
    field('驗證碼', Object.assign(input({ key: 'code', value: code, max: 6, mode: 'numeric', auto: 'one-time-code', placeholder: '6 位數', raw: true, oninput: (t, e) => { code = t.replace(/\D/g, ''); if (e.currentTarget.value !== code) e.currentTarget.value = code; if (bad) { bad = ''; s.redraw(); } foot(); }, onenter: () => save() })), { key: 'f', error: bad })
  ] });
  s.body.addEventListener('focusin', (e) => e.target.classList.add('sf-code')); s.body.querySelector('input')?.classList.add('sf-code');
  const save = stage.run(async () => { if (code.length !== 6) return; try { await call((p) => p.secondFactor.confirm(f.id, code), 'secondFactor'); s.close(true); } catch (e) { if (e.kind !== 'otp') throw e; bad = e.message; s.redraw(); } });
  const foot = () => s.foot(btn('開啟', save, { kind: 'main', disabled: code.length !== 6 })); foot();
  return (await s.done) === true;
}
export function openSecond(stage, changed = () => {}) {
  let all = null, error = null;
  return stage.push((v) => {
    v.title('兩步驟驗證');
    const load = async () => { try { all = await call((p) => p.secondFactor.list(), 'secondFactor'); error = null; } catch (e) { error = e; } if (v.alive) { v.redraw(); foot(); } };
    const start = stage.run(async () => { if (await enroll(stage, '驗證器 ' + today() + (all.length ? ' ' + (all.length + 1) : ''))) { stage.toast('兩步驟驗證已開啟'); await load(); changed(); } });
    const drop = (f) => stage.run(async () => {
      const last = all.length === 1; if (!(await stage.confirm({ title: last ? '關閉兩步驟驗證？' : '移除這支驗證器？', text: last ? '之後只靠密碼或驗證碼就能登入。' : '「' + f.name + '」的驗證碼會失效。', ok: last ? '關閉' : '移除', danger: true }))) return;
      await call((p) => p.secondFactor.remove(f.id), 'secondFactor'); await load(); changed(); stage.toast(last ? '兩步驟驗證已關閉' : '已移除');
    });
    const foot = () => (all && !all.length ? v.foot(btn('開始設定', start, { kind: 'main' })) : v.foot());
    v.draw(() => {
      if (!all) return error ? broken(error, load) : waiting();
      if (!all.length) return [h('div.sf-head', { key: 'h' }, ring(true, false), h('h2', '登入多一道驗證'), h('p', '密碼之外，還要輸入驗證器 App 的 6 位數。')),
        h('div.sf-warn.calm', { key: 'w' }, icon('smartphone'), h('span', '開啟後，其他裝置會登出，需要重新登入。'))];
      return [h('div.sf-head', { key: 'h' }, ring(true, false), h('h2', '已開啟'), h('p', '好友聊天、雲端與付費功能都要通過兩步驟。')),
        all.length === 1 && h('div.sf-warn.calm', { key: 'w' }, icon('circle-alert'), h('span', h('b', '再加一支備用'), h('span', '驗證器弄丟時只能找客服核對身分，可能要好幾天。'))),
        section('驗證器', { key: 'l' }, list(all.map((f) => row({ key: f.id, icon: 'shield-check', title: h('bdi', f.name || '驗證器'), sub: '加入於 ' + time.at(f.at), end: iconBtn('trash', '移除' + f.name, drop(f)) })), row({ key: 'add', icon: 'plus', title: '新增驗證器', chevron: false, onclick: start })))];
    });
    load();
  });
}

// ---------- 通行密鑰 ----------
export function openKeys(stage, changed = () => {}) {
  let all = null, error = null;
  return stage.push((v) => {
    v.title('通行密鑰');
    const load = async () => { try { all = await call((p) => (p.passkey.supported() ? p.passkey.list() : null), 'passkey') ?? 'none'; error = null; } catch (e) { error = e; } if (v.alive) { v.redraw(); foot(); } };
    const add = stage.run(async () => {
      const k = await call((p) => p.passkey.add(), 'passkey'), d = device(navigator.userAgent), label = d.name + (d.app ? '・' + d.app : '');
      if (!k.name) await call((p) => p.passkey.rename(k.id, label), 'passkey').catch(() => {});
      await load(); changed(); stage.toast('通行密鑰已建立');
    });
    const more = (k) => (e) => stage.menu(e.currentTarget, [
      { icon: 'pencil', label: '重新命名', run: stage.run(async () => { const n = await stage.ask({ title: '重新命名', value: k.name, label: '名稱', max: 40, allowEmpty: false }); if (n && n !== k.name) { await call((p) => p.passkey.rename(k.id, n), 'passkey'); await load(); } }) },
      { icon: 'trash', label: '移除', bad: true, run: stage.run(async () => { if (!(await stage.confirm({ title: '移除這把通行密鑰？', text: '「' + (k.name || '通行密鑰') + '」將不能再用來登入。裝置裡的那一份請到系統的密碼設定刪除。', ok: '移除', danger: true }))) return; await call((p) => p.passkey.remove(k.id), 'passkey'); await load(); changed(); }) }]);
    const foot = () => v.foot(Array.isArray(all) && all.length < 10 && btn(all.length ? '再加一把' : '建立通行密鑰', add, { kind: all.length ? 'soft' : 'main' }));
    v.draw(() => {
      if (!all) return error ? broken(error, load) : waiting();
      if (all === 'none') return empty({ icon: 'fingerprint', title: inApp() ? '請用瀏覽器設定' : '這個瀏覽器不支援', text: inApp() ? '通行密鑰綁定網站，App 內無法建立或使用。' : '更新系統或換一個瀏覽器再試。' });
      return [h('div.sf-head', { key: 'h' }, ring(false, true), h('h2', all.length ? all.length + ' 把通行密鑰' : '用指紋或臉登入'), !all.length && h('p', '不用輸入密碼，也不會被假網站騙走。')),
        all.length > 0 && section(null, { key: 'l' }, list(all.map((k) => row({ key: k.id, icon: 'fingerprint', title: h('bdi', k.name || '通行密鑰'), sub: k.used ? '上次使用 ' + time.at(k.used) : '建立於 ' + time.at(k.at), end: iconBtn('ellipsis', '更多', more(k)) }))))];
    });
    load();
  });
}

// ---------- 登入裝置 ----------
const pushId = () => { try { return localStorage.getItem('yw.device.id') || window.top.localStorage.getItem('yw.device.id') || ''; } catch { return ''; } };
const DEV = { smartphone: 'M27 9h22a6 6 0 0 1 6 6v46a6 6 0 0 1-6 6H27a6 6 0 0 1-6-6V15a6 6 0 0 1 6-6zM34 15h8M36 60h4', tablet: 'M18 10h40a6 6 0 0 1 6 6v44a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6zM36 59h4', laptop: 'M16 16h44a4 4 0 0 1 4 4v30H12V20a4 4 0 0 1 4-4zM5 56h66l-3 5H8z' };
export function openDevices(stage, changed = () => {}) {
  let all = null, ok = true, error = null, busy = '';
  return stage.push((v) => {
    v.title('登入裝置');
    const load = async () => { try { const r = await rpc('devices'); ok = r.ok; all = r.list || []; error = null; } catch (e) { if (e.code === 'MISSING') { ok = false; all = []; } else error = e; } if (v.alive) { v.redraw(); foot(); } };
    const drop = (d) => stage.run(async () => {
      const x = device(d.ua); if (!(await stage.confirm({ title: '登出 ' + x.name + '？', text: '那台裝置要重新登入才能使用。已下載到那台的資料不會刪除。', ok: '登出', danger: true }))) return;
      busy = d.id; v.redraw(); try { await rpc('device_drop', { p_id: d.id, p_device: pushId() }); stage.toast('已登出'); } finally { busy = ''; await load(); changed(); }
    });
    const rest = stage.run(async () => {
      if (!(await stage.confirm({ title: '登出其他裝置？', text: '除了這台，其他裝置都要重新登入。已下載到那些裝置的資料不會刪除。', ok: '全部登出', danger: true }))) return;
      try { await rpc('device_drop', { p_device: pushId() }); } catch (e) { if (!['MISSING', 'LINK_LATER'].includes(e.code)) throw e; await call((p) => p.logoutOthers(), 'logoutOthers'); }
      await load(); changed(); stage.toast('其他裝置已登出');
    });
    const foot = () => v.foot(all && (!ok || all.length > 1) && btn('登出其他裝置', rest, { kind: 'bad' }));
    v.draw(() => {
      if (!all) return error ? broken(error, load) : waiting();
      const here = all.find((d) => d.here), x = device(navigator.userAgent), others = all.filter((d) => !d.here);
      return [
        h('div.sf-dev', { key: 'me' }, svg('svg', { viewBox: '0 0 76 76', 'data-so': '', 'aria-hidden': 'true' }, iris(), svg('g', { class: 'sf-ch on' }, svg('path', { class: 'bk', d: DEV[x.icon] }))), h('span', h('b', '這台 ' + x.name), h('small', [x.app, here && '登入於 ' + time.at(here.at)].filter(Boolean).join('・')))),
        !ok ? h('p.so-note', { key: 'no', style: { margin: '0 24px' } }, '目前無法列出每一台，仍可一次登出其他裝置。')
          : others.length ? section('其他裝置', { key: 'l', note: '沒見過的裝置請先登出，再更改密碼。' }, list(others.map((d) => { const y = device(d.ua); return row({ key: d.id, icon: y.icon, title: y.name + (y.app ? '・' + y.app : ''), sub: '上次使用 ' + time.ago(d.seen), end: btn('登出', drop(d), { small: true, kind: 'soft', disabled: busy === d.id, label: '登出 ' + y.name }) }); })))
            : h('p.so-note', { key: 'one', style: { margin: '0 24px' } }, '沒有其他裝置登入。')
      ];
    });
    load(); v.on(watch('devices', load).stop);
  });
}

// ---------- 處理結果：檢舉的回覆、對我的處理 ----------
function openLetters(stage, changed = () => {}) {
  let r = null, error = null;
  return stage.push((v) => {
    v.title('處理結果');
    const load = async () => { try { r = await rpc('standing', { p_read: true }); error = null; changed(); } catch (e) { error = e; } if (v.alive) v.redraw(); };
    v.draw(() => {
      if (!r) return error ? broken(error, load) : waiting();
      return [r.holds.map((x, i) => h('div.sf-warn', { key: 'h' + i }, icon('ban'), h('span', h('b', '好友功能' + HOLD[x.level]), h('span', until(x.until) + (x.reason ? '・' + x.reason : ''))))),
        r.letters.length ? section(null, { key: 'l' }, h('div.so-list', r.letters.map((x) => h('article.sf-letter', { key: x.id, class: x.new && 'new' }, h('header', h('b', x.title), h('time', time.at(x.at))), h('p', x.body)))))
          : empty({ icon: 'mail', title: '沒有處理結果', text: '檢舉的回覆和帳號通知會出現在這裡。' }),
        r.holds.length > 0 && h('p.so-note', { key: 'n', style: { margin: '12px 24px 0' } }, '認為處理有誤，可到「設定・問題回報」申訴。')];
    });
    load();
  });
}
export { ring, HOLD, until, enroll, uid, ID };
