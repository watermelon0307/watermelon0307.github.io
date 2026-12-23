// 翻譯官（聊天室開關：譯文放在原文下面）和「問 AI」。
import { copy, empty, h, icon, list, row, section, select, switchRow, textBtn, toggle } from '../social/kit.mjs';
import { cache, prefs, rpc, uuid, watch } from '../social/net.mjs';
import { askConsent, runAction } from '../social/actions.mjs';
import { LANGS, cloud, mine, needed, translate } from '../social/translate.mjs';

const key = (C) => 'tr:' + C.id, conf = (C) => ({ on: false, cloud: false, to: mine(), ...prefs.peek(key(C)) });
export const translating = (C) => conf(C).on;
const mark = (m) => m.body.length + ':' + m.body.slice(0, 24);   // 原文改過就重翻

/** 開著的時候：別人說的外語，一到就翻。譯文只放在這台裝置 */
export function auto(X) {
  let busy = false, again = false, t = 0; const quiet = { toast() {}, fail(e) { if (e?.code === 'daily') X.toast(e.message); } };   // 自動翻的時候不為別的事打擾
  const box = (C) => cache('tr.' + C.id, 200000);
  const show = (C, m, text) => { if (X.S.chat !== C || !text || text.trim() === m.body.trim()) return; (C.tr ||= new Map()).set(m.id, text); X.touch(m); };
  async function work() {
    const C = X.S.chat; if (!C?.opened || C.trStop) return; if (busy) { again = true; return; }
    const o = conf(C); if (!o.on) return; busy = true; const done = (C.trDone ||= new Set());
    try {
      const have = box(C).get()?.[o.to] || {}, todo = C.msgs.filter((m) => m.id && !m.recalled && ['text', 'bot'].includes(m.kind) && m.body && !X.isMine(m) && !done.has(m.id + o.to) && needed(m.body, o.to)).slice(-40), rest = [];
      const keep = (m, text) => { const b = box(C).get() || {}, l = { ...b[o.to], [m.id]: [mark(m), text] }; b[o.to] = Object.fromEntries(Object.entries(l).slice(-200)); box(C).set(b); };
      for (const m of todo.reverse()) {
        if (X.S.chat !== C) return; if (have[m.id]?.[0] === mark(m)) { done.add(m.id + o.to); show(C, m, have[m.id][1]); continue; }
        const r = await translate(m.body, { to: o.to }); if (r) { done.add(m.id + o.to); if (r.text) { keep(m, r.text); show(C, m, r.text); } } else rest.push(m);
      }
      if (rest.length && o.cloud) for (let i = 0; i < rest.length && X.S.chat === C; i += 20) {
        const part = rest.slice(i, i + 20), got = await cloud(quiet, C.id, part.map((m) => m.id), o.to); if (!got) { C.trStop = true; break; }   // 沒開通、用完了：先停，有人改了同意、或重新打開聊天室再試
        for (const m of part) { done.add(m.id + o.to); const text = got.get(m.id); if (text) { keep(m, text); show(C, m, text); } }
      }
    } finally { busy = false; if (again) { again = false; plan(200); } }
  }
  const plan = (ms = 700) => { clearTimeout(t); t = setTimeout(work, ms); };
  X.on('open', (C) => { prefs.get(key(C)).then(() => plan(200), () => {}); C.trWatch = watch(['ai'], async () => { if (C.trStop) { C.trStop = false; plan(); } }, { live: 6e5, poll: 6e5 }); }); X.on('close', (C) => C?.trWatch?.stop()); X.on('added', () => plan());
  X.on('changed', (m) => { const C = X.S.chat; if (C?.tr?.has(m.id) && C.trDone) { const b = box(C).get()?.[conf(C).to]?.[m.id]; if (b && b[0] !== mark(m)) { C.tr.delete(m.id); C.trDone.delete(m.id + conf(C).to); X.touch(m); plan(); } } });
  return { kick(C) { C.trStop = false; C.trDone = new Set(); for (const id of [...(C.tr?.keys() || [])]) { C.tr.delete(id); const m = C.msgs.find((x) => x.id === id); if (m) X.touch(m); } plan(60); } };
}

export function translatePage(X, stage, C, kick, tell) {
  stage.push((v) => {
    let agreed = null; const o = () => conf(C), set = (patch) => { prefs.set(key(C), { ...o(), ...patch }, 200); kick(C); v.redraw(); };
    v.title('翻譯官', { sub: X.chatTitle() });
    const load = () => rpc('ai_scope', { p_room: C.id, p_feature: 'translate' }).then((s) => { agreed = s; if (!s.mine && o().cloud) set({ cloud: false }); v.redraw(); }, () => {});
    const other = () => agreed?.people.filter((p) => !p.on).length || 0;
    v.draw(() => { const x = o(), here = !!(self.Translator && self.LanguageDetector); return [
      list(switchRow({ title: '自動翻譯', on: x.on, onchange: (on) => set({ on }) }), row({ title: '翻譯成', key: 'to', class: 'aih-pick', end: select(LANGS, x.to, (to) => set({ to }), { label: '翻譯成' }) })),
      section('翻譯方式', { key: 'how' }, list(
        row({ title: '裝置翻譯', sub: '內容不離開裝置', value: here ? '優先使用' : '此裝置不支援' }),
        switchRow({ key: 'cloud', title: '雲端翻譯', sub: x.cloud ? (other() ? '尚有 ' + other() + ' 位成員未同意' : '成員皆已同意') : '需要成員同意', on: x.cloud, onchange: async (on) => {
          if (on && !await askConsent(stage, { room: C.id, feature: 'translate' })) { v.redraw(); throw Object.assign(new Error('取消'), { code: 'CANCEL' }); } set({ cloud: on }); await load(); tell(); } }))),
      x.on && !here && !x.cloud ? h('p.so-note', { key: 'none', style: { margin: '14px 24px 0' } }, '開啟雲端翻譯後才能使用。') : null
    ]; });
    load();
  });
}

export function askPage(X, stage, C) {
  const talk = (C.aiTalk ||= []); let q = '', read = !!C.aiRead, wait = false;
  stage.push((v) => {
    v.title('問 AI', { sub: X.chatTitle() });
    const box = h('textarea', { rows: 1, maxlength: 500, placeholder: '輸入問題', 'aria-label': '輸入問題', oninput: () => { q = box.value; box.style.height = 'auto'; box.style.height = Math.min(132, box.scrollHeight) + 'px'; go.disabled = !q.trim() || wait; } });
    const ask = async () => {
      const text = q.trim(); if (!text || wait) return; const x = { q: text, a: '' }; talk.push(x); wait = true; go.disabled = true; box.value = q = ''; box.style.height = ''; v.redraw(); setTimeout(() => v.alive && v.body.scrollTo({ top: 1e6 }), 60);
      const r = await runAction(stage, 'assist', { scope: C.id, title: '問 AI', payload: { room: C.id, ask: text, read } }); wait = false;
      if (r?.text) x.a = r.text; else { talk.splice(talk.indexOf(x), 1); if (v.alive && !q) { box.value = q = text; } } if (!v.alive) return; go.disabled = !q.trim(); v.redraw(); setTimeout(() => v.alive && v.body.scrollTo({ top: 1e6 }), 60);
    };
    const go = h('button.so-ib.go', { 'aria-label': '送出', disabled: true, onclick: ask }, icon('send'));
    const sw = toggle(read, async (on) => { if (on && !await askConsent(stage, { room: C.id, feature: 'assist' })) throw Object.assign(new Error('取消'), { code: 'CANCEL' }); read = C.aiRead = on; }, '參考聊天內容');
    v.foot(h('div.aih-bar', h('div.read', h('span', '參考聊天內容'), sw), h('div.box', box, go)));
    v.draw(() => (!talk.length ? empty({ icon: 'message-circle', title: '想問什麼？', text: '未開啟參考時，AI 只會看到問題。' }) : h('div.aih-talk', { 'data-no-hans': '' }, talk.map((x, i) => h('article', { key: i }, h('h3', x.q), x.a ? [h('p', x.a), h('div.acts', textBtn('複製', async () => stage.toast(await copy(x.a) ? '已複製' : '沒有複製成功')), textBtn('傳到聊天', stage.run(async () => { await rpc('send', { p_room: C.id, p_kind: 'text', p_body: x.a.slice(0, 1900), p_meta: {}, p_client_id: uuid() }); C.watcher?.now(); stage.toast('已傳到聊天'); })))] : h('p', { role: 'status' }, '思考中…'))))));
  });
}
