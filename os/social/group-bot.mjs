// 群管家（歡迎、連結與字詞過濾、洗版）、入群須知、管理紀錄。
//   openRules / openBot / openLog(stage, { room })
// 一定要成立的事：管家只看規則，不讀懂內容、不經過 AI；管理者的訊息不過濾；收回與禁言都寫進管理紀錄。
import { h, icon, btn, row, list, section, chips, switchRow, area, field, waiting, broken, empty, name, time } from './kit.mjs';
import { rpc, watch } from './net.mjs';
import { bind } from './group.mjs';
import { ENTER, save, CHAN } from './group-kit.mjs';

export function openRules(stage, { room } = {}) {
  let text = null;
  return stage.push((v) => {
    v.title('入群須知');
    const B = bind(v, stage, room, (G) => {
      const s = G.set; text ??= s.rules; const dirty = text.trim() !== s.rules;
      v.ask = dirty ? () => stage.confirm({ title: '放棄編輯', text: '修改過的入群須知不會保留。', ok: '放棄', danger: true }) : null;
      v.foot(dirty && btn('儲存', stage.run(async () => { const next = text.trim(); B.set(await save(G.id, { rules: next, ...(next ? {} : { rules_on: false }) })); text = next; stage.toast('已儲存'); }), { kind: 'main', block: true }));
      return [field('內容', area({ value: text, max: 2000, rows: 8, tall: 440, raw: true, placeholder: '例：發圖請標明來源', oninput: (t) => { text = t; v.redraw(); } }), { key: 'text' }),
        h('div.so-list', { key: 'on' }, switchRow({ key: 'sw' + s.rules_on, title: '同意後才能發言', sub: '套用於新加入的成員', on: s.rules_on, onchange: async (on) => { if (on && dirty) { B.set(await save(G.id, { rules: text.trim(), rules_on: true })); return; } B.set(await save(G.id, { rules_on: on })); } })),
        s.rules_on && list(row({ key: 'n', title: '已同意', value: (s.agreed || 0) + ' 位' }), row({ key: 'again', title: '請所有人重新同意', onclick: stage.run(async () => { if (!(await stage.confirm({ title: '重新同意', text: '除管理者外，所有成員都要再同意一次才能發言。', ok: '確定' }))) return; B.set(await save(G.id, { rules_again: true })); stage.toast('已請成員重新同意'); }) }))];
    });
  });
}

const FLOOD = [[0, '不禁言'], [10, '10 分鐘'], [60, '1 小時'], [1440, '1 天']], FRESH = [[60, '1 小時'], [1440, '1 天'], [4320, '3 天'], [10080, '7 天']];
export function openBot(stage, { room } = {}) {
  return stage.push((v) => {
    v.title('群管家');
    const B = bind(v, stage, room, (G) => {
      const b = { on: false, links: 'new', fresh: 1440, flood: 10, hosts: [], words: [], ...(G.set.bot || {}) }, set = async (p) => B.set(await save(G.id, { bot: p }));
      const words = (key, title, hint) => row({ key, title, value: b[key].length ? b[key].length + ' 個' : '未設定', onclick: () => openWords(stage, { room: G.id, key, title, hint }) });
      return [
        list(row({ key: 'hello', title: '歡迎新成員', value: G.set.hello ? name(G.set.hello) : '未設定', onclick: stage.run(async () => { const t = await stage.ask({ title: '歡迎新成員', value: G.set.hello, max: 120, multi: true, raw: true, placeholder: '例：歡迎，先到公告看一下群規' }); if (t != null) B.set(await save(G.id, { hello: t })); }) })),
        h('div.so-list', { key: 'on' }, switchRow({ key: 'sw' + b.on, title: '自動管理', sub: '管理者的訊息不受限', on: b.on, onchange: (on) => set({ on }) })),
        b.on && section('連結', { key: 'links' }, h('div.gr-low', chips([['off', '不限制'], ['new', '限制新成員'], ['all', '全部收回']], b.links, (x) => set({ links: x }).catch((e) => stage.fail(e)), { label: '連結' })),
          b.links !== 'off' && list(b.links === 'new' && row({ key: 'fresh', title: '新成員期間', value: FRESH.find((x) => x[0] === b.fresh)?.[1] || b.fresh + ' 分鐘', onclick: stage.run(async () => { const x = await stage.choose({ title: '新成員期間', value: b.fresh, items: FRESH.map(([k, t]) => ({ id: k, title: t })) }); if (x != null) await set({ fresh: x }); }) }), words('hosts', '允許的網站', '例：bilibili.com'))),
        b.on && section('發言', { key: 'talk' }, list(words('words', '不能用的字詞', '輸入一個字詞'), row({ key: 'flood', title: '洗版自動禁言', value: FLOOD.find((x) => x[0] === b.flood)?.[1] || b.flood + ' 分鐘', onclick: stage.run(async () => { const x = await stage.choose({ title: '洗版自動禁言', value: b.flood, items: FLOOD.map(([k, t]) => ({ id: k, title: t })) }); if (x != null) await set({ flood: x }); }) })))
      ];
    });
  });
}
function openWords(stage, { room, key, title, hint }) {
  return stage.push((v) => {
    v.title(title);
    const B = bind(v, stage, room, (G) => {
      const all = G.set.bot?.[key] || [], put = async (next) => B.set(await save(G.id, { bot: { [key]: next } }));
      const add = stage.run(async () => { const t = await stage.ask({ title: '新增', max: key === 'hosts' ? 80 : 20, placeholder: hint, allowEmpty: false, check: (s) => (key === 'hosts' && !/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}/i.test(s) ? '請輸入網址，例如 bilibili.com' : '') }); if (t) await put([...all, t]); });
      v.foot(btn('新增', add, { kind: 'main', block: true }));
      return all.length ? list(all.map((w) => row({ key: w, title: name(w), end: h('button.so-ib', { 'aria-label': '移除：' + w, onclick: stage.run(() => put(all.filter((x) => x !== w))) }, icon('x', 18)) }))) : empty({ small: true, icon: key === 'hosts' ? 'link' : 'message', title: key === 'hosts' ? '沒有允許的網站' : '沒有設定字詞' });
    });
  });
}

// ---------- 管理紀錄 ----------
const RULE = { word: '用了不能用的字', link: '傳了連結', host: '傳了連結' };
const mins = (n) => (n == null ? '直到解除' : n < 60 ? n + ' 分鐘' : n < 1440 ? n / 60 + ' 小時' : n / 1440 + ' 天');
/** 一筆紀錄變成一句話：[圖示, 句子…] */
function say(x) {
  const i = x.info || {}, who = name(x.target?.name || '已離開的成員'), q = (t) => ['「', name(t || ''), '」'], ch = i.chan && typeof i.chan === 'string' && !CHAN[i.chan] ? ['・', name(i.chan)] : '';
  return {
    name: ['pencil', '群名改為', q(i.name)], kick: ['user-minus', '移出 ', who, i.ban && '並加入黑名單'], mute: ['mic-off', i.auto ? '洗版，禁言 ' : '禁言 ', who, ' ', mins(i.minutes)], unmute: ['mic', '解除 ', who, ' 的禁言'], wipe: ['eraser', '收回 ', who, ' 的訊息', ch],
    role_new: ['shield', '新增身分組', q(i.name)], role_edit: ['shield', '修改身分組', q(i.name)], role_drop: ['shield', '刪除身分組', q(i.name)], give: ['shield', i.names?.length ? ['將 ', who, ' 設為', name(i.names.join('、'))] : ['移除 ', who, ' 的身分']],
    chan_new: ['hash', '新增頻道', q(i.name)], chan_edit: ['hash', '修改頻道', q(i.name)], chan_drop: ['hash', '刪除頻道', q(i.name)], enter: ['link', '加入方式改為', ENTER[i.enter] || ''], code: ['link', '更換了群連結'],
    set: ['settings', '修改', [...new Set((i.what || []).map((k) => ({ about: '群簡介', questions: '入群問題', hello: '歡迎詞', rules: '入群須知', bot: '群管家' })[k]))].filter(Boolean).join('、')],
    news: ['megaphone', '發布公告', q(i.title)], news_edit: ['megaphone', '編輯公告', q(i.title)], news_drop: ['megaphone', '刪除公告', q(i.title)], join_yes: ['user-plus', '同意 ', who, ' 加入'], join_no: ['user-plus', '拒絕 ', who, ' 的申請', i.ban && '並拉黑'], ban_off: ['user-plus', '將 ', who, ' 移出黑名單'],
    bot: ['bot', '收回 ', who, ' 的訊息', '・' + (RULE[i.rule] || '不符規則')], owner: ['crown', '將群主轉讓給 ', who], guest: ['user-minus', '請離 ', who, ' 的 AI 角色', q(i.name)],
    topic: ['messages', i.top === true ? '置頂主題' : i.top === false ? '取消置頂主題' : i.shut ? '關閉主題' : '重新開放主題', q(i.title)], topic_drop: ['messages', '刪除 ', who, ' 的主題', q(i.title)], reply_drop: ['messages', '刪除 ', who, ' 在', q(i.title), '的回覆']
  }[x.what] || ['settings', '其他變更'];
}
const KINDS = [['', '全部'], ['people', '成員'], ['words', '訊息'], ['place', '頻道與設定']], IN = { people: ['kick', 'mute', 'unmute', 'give', 'join_yes', 'join_no', 'ban_off', 'owner'], words: ['wipe', 'bot', 'guest', 'topic', 'topic_drop', 'reply_drop', 'news', 'news_edit', 'news_drop'] };
export function openLog(stage, { room } = {}) {
  let d = null, error = null, kind = '';
  return stage.push((v) => {
    v.title('管理紀錄');
    const load = async () => { try { d = await rpc('group_log', { p_room: room }); error = null; } catch (e) { error = e; } if (v.alive) v.redraw(); };
    const more = stage.run(async () => { const r = await rpc('group_log', { p_room: room, p_before: d.items.at(-1).id }); d = { more: r.more, items: [...d.items, ...r.items] }; v.redraw(); });
    v.draw(() => {
      if (!d) return error ? broken(error, load) : waiting();
      const show = d.items.filter((x) => !kind || (kind === 'place' ? !IN.people.includes(x.what) && !IN.words.includes(x.what) : IN[kind].includes(x.what))), days = new Map(); for (const x of show) { const k = time.day(x.at); days.set(k, [...(days.get(k) || []), x]); }
      return [h('div.gr-pad', { key: 'kind' }, chips(KINDS, kind, (x) => { kind = x || ''; v.redraw(); }, { line: true, label: '類型' })), show.length ? [...days].map(([day, l]) => section(day, { key: day }, h('div.so-card.gr-log', l.map((x) => { const [glyph, ...words] = say(x); return h('div', { key: x.id }, icon(glyph), h('p', words), h('small', name(x.actor?.name || '群管家'), h('time', time.clock(x.at)))); })))) : empty({ small: true, title: '沒有紀錄' }),
        d.more && h('div.so-btns', { key: 'more' }, btn('更早的紀錄', more))];
    });
    load();
  });
}
