// 出題：直接在考卷上寫。可以一題一題寫、從單字卡挑，或請 AI 出。題目照題型排好（選擇、是非、簡答），存的時候一起送出去。
import { h, icon, btn, iconBtn, input, area, field, segmented, chips, stepper } from '../../social/kit.mjs';
import { rpc, uuid, prefs } from '../../social/net.mjs';
import { runAction } from '../../social/actions.mjs';
import { options, match } from './recall.mjs';
import { written } from './pen.mjs';
import { parts, openQuiz } from './quiz.mjs';

const ORDER = ['one', 'tf', 'say'], KINDS = [['one', '選擇', 'list'], ['tf', '是非', 'circle-check'], ['say', '簡答', 'pencil']], SLOT = 'draft:study:quiz', MOST = 40;
const sorted = (qs) => ORDER.flatMap((t) => qs.filter((q) => q.t === t));
const line = (t) => String(t || '').replace(/\s+/g, ' ').trim();

/** old＋key：改一份還沒有人寫的；seed：拿別份、單字卡、AI 的題目當開頭 */
export function makeQuiz(app, old = null, key = null, seed = null) {
  const s = app.store, blank = { title: '', about: '', qs: [] };
  let f = old ? { title: old.title, about: old.body, qs: old.data.qs.map((q, i) => ({ ...q, ...(key?.[i] || {}) })) } : seed ? { ...blank, ...seed } : { ...blank, ...prefs.peek(SLOT) }, dirty = !!seed, id = old?.id || uuid(), done = false;
  const keep = () => { dirty = true; if (!old && JSON.stringify(f).length < 24000) prefs.set(SLOT, f.title || f.about || f.qs.length ? f : null); };
  app.page((v) => {
    v.el.classList.add('study-quiz', 'study-make'); v.title(old ? '改題目' : '出一份');
    const put = (q, i) => { if (i == null) f.qs.push(q); else f.qs[i] = q; f.qs = sorted(f.qs); keep(); v.redraw(); };
    const add = (t) => { if (f.qs.length >= MOST) { app.toast('一份最多 ' + MOST + ' 題'); return; } editOne(app, { t, q: '', ...(t === 'one' ? { o: ['', '', '', ''], a: null } : t === 'tf' ? { a: null } : { a: [] }), why: '' }, null, put); };
    const pour = (list) => { const room = MOST - f.qs.length, more = list.slice(0, room); f.qs = sorted([...f.qs, ...more]); keep(); v.redraw(); app.toast(more.length < list.length ? '放了 ' + more.length + ' 題，一份最多 ' + MOST + ' 題' : '放了 ' + more.length + ' 題'); };
    v.right(iconBtn('layers', '從單字卡出題', () => fromDeck(app, (list, name) => { if (!f.title) f.title = name + ' 小考'; pour(list); })));
    if (old) v.guard(async () => !dirty || done || app.stage.confirm({ title: '不存就離開？', text: '剛剛改的題目不會留下來。', ok: '離開', cancel: '繼續寫' }));
    const save = async () => {
      const title = line(f.title); if (!title) throw new Error('給這份考卷一個名字。'); if (!f.qs.length) throw new Error('至少出一題。');
      const r = await rpc('study_quiz', { p_room: app.room.id, p_id: id, p_quiz: { title, about: f.about.trim(), qs: f.qs }, p_ver: old ? s.get(old.id)?.ver ?? old.ver : null });
      if (r.conflict) throw new Error('這份剛剛被改過，回去看一下再改。');
      done = true; if (!old) prefs.set(SLOT, null); await s.sync(); v.close(); if (!old) openQuiz(app, id); app.toast(old ? '改好了' : '出好了，誰都還看不到答案', old ? {} : { action: { label: '發到聊天', run: () => app.share(s.get(id) || { id, title }).catch((e) => app.stage.fail(e)) } });
    };
    v.draw(() => {
      v.foot(h('div.study-add', { key: 'add', role: 'group', 'aria-label': '加一題' }, KINDS.map(([t, label, g]) => h('button', { key: t, onclick: () => add(t) }, icon(g, 18), label))), btn('發下去', app.run(save), { kind: 'main', disabled: !f.qs.length, key: 'save', class: 'fit' }));
      return h('article.study-exam', h('div.study-title', { key: 'title' }, h('input', { key: 't', value: f.title, placeholder: '考卷的名字', 'aria-label': '考卷的名字', maxlength: 60, autocomplete: 'off', oninput: (e) => { f.title = e.currentTarget.value; keep(); } }), h('input.about', { key: 'a', value: f.about, placeholder: '範圍、提醒（選填）', 'aria-label': '範圍、提醒', maxlength: 200, autocomplete: 'off', oninput: (e) => { f.about = e.currentTarget.value; keep(); } })),
        !f.qs.length ? h('div.study-starts', { key: 'none' }, h('div.study-q', { 'aria-hidden': 'true' }, h('div.stem', h('span.at', h('i', '（'), h('span'), h('i', '）')), h('b', '1.'), h('p', h('i.ln'), h('i.ln'), h('i.ln')))), h('p', '從下面選一種題型，寫第一題。'), btn('從單字卡挑', () => fromDeck(app, (list, name) => { if (!f.title) f.title = name + ' 小考'; pour(list); }), { icon: 'layers', small: true })) :
          parts(f.qs, (q, i) => h('button.study-q.edit', { key: i, class: q.t, onclick: () => editOne(app, structuredClone(q), i, put, () => { const gone = f.qs.splice(i, 1)[0]; keep(); v.redraw(); app.toast('拿掉一題', { action: { label: '復原', run: () => put(gone) } }); }) },
            h('div.stem', h('span.at', q.t !== 'say' && [h('i', '（'), h('span', written(q, q.a, { red: true })), h('i', '）')], h('b', i + 1 + '.')), h('p', { 'data-no-hans': '' }, q.q)),
            q.t === 'one' && h('div.opts', q.o.map((o, n) => h('div', { key: n, class: n === q.a && 'right' }, h('i', 'ABCDEF'[n]), h('span', { 'data-no-hans': '' }, o)))), q.t === 'say' && h('p.said', h('em', { 'data-no-hans': '' }, q.a.join('、'))), q.why && h('p.why', { 'data-no-hans': '' }, q.why))));
    });
  });
}

/** 寫一題 */
function editOne(app, q, at, put, drop) {
  let err = '', say = (q.t === 'say' ? q.a : []).join('\n');
  const l = app.stage.sheet({ title: at == null ? { one: '選擇題', tf: '是非題', say: '簡答題' }[q.t] : '第 ' + (at + 1) + ' 題', full: q.t === 'one', focus: at == null, body: () => [
    field('題目', area({ value: q.q, rows: 2, max: 300, label: '題目', raw: true, placeholder: q.t === 'tf' ? '寫一句話，讓對方判斷對不對' : '想問什麼', oninput: (t) => { q.q = t; } })),
    q.t === 'one' && h('div.so-fld', { key: 'o' }, h('div.lb', h('span', '選項'), h('i', '點字母選正確答案')), h('div.study-ops', q.o.map((o, n) => h('div', { key: n }, h('button', { role: 'radio', 'aria-checked': q.a === n, 'aria-label': '正確答案是 ' + 'ABCDEF'[n], onclick: () => { q.a = n; l.redraw(); } }, 'ABCDEF'[n]), input({ value: o, max: 80, raw: true, label: '選項 ' + 'ABCDEF'[n], placeholder: n < 2 ? '' : '可以空著', oninput: (t) => { q.o[n] = t; } })))), q.o.length < 6 && h('button.so-tb', { onclick: () => { q.o.push(''); l.redraw(); } }, '再一個選項')),
    q.t === 'tf' && h('div.so-fld', { key: 'tf' }, h('div.lb', '這句話'), segmented([[true, '是對的'], [false, '是錯的']], q.a, (t) => { q.a = t; l.redraw(); }, { label: '對還是錯' })),
    q.t === 'say' && field('答案', area({ value: say, rows: 2, max: 500, label: '答案', raw: true, placeholder: '寫法不只一種的話，一行一個', oninput: (t) => { say = t; } }), { hint: '大小寫、全形半形、標點不計較。寫法不同但意思對的，交卷之後可以改判。' }),
    field('解說', area({ value: q.why || '', rows: 1, max: 300, label: '解說', placeholder: '選填，交卷之後才看得到', oninput: (t) => { q.why = t; } })), err && h('p.study-err', { role: 'alert' }, err)
  ], foot: () => [drop && btn(null, () => { l.close(); drop(); }, { icon: 'trash', kind: 'bad', label: '拿掉這一題', class: 'fit' }), at == null && btn('存好，再一題', () => done(true), { class: 'fit' }), btn(at == null ? '放上去' : '改好了', () => done(false), { kind: 'main' })] });
  const done = (again) => {
    const o = { t: q.t, q: q.q.trim(), why: (q.why || '').trim() }; err = '';
    if (!o.q) err = '題目還沒寫。';
    else if (q.t === 'one') { const pick = q.a == null ? null : line(q.o[q.a]); o.o = q.o.map(line).filter(Boolean); o.a = pick ? o.o.indexOf(pick) : -1; err = o.o.length < 2 ? '至少要兩個選項。' : new Set(o.o).size !== o.o.length ? '有兩個選項一樣。' : o.a < 0 ? '點一下字母，選出正確答案。' : ''; }
    else if (q.t === 'tf') { o.a = q.a; if (q.a == null) err = '這句話是對的還是錯的？'; } else { o.a = say.split('\n').map(line).filter(Boolean).slice(0, 8).map((t) => t.slice(0, 60)); if (!o.a.length) err = '答案還沒寫。'; }
    if (err) { l.redraw(); return; } if (!o.why) delete o.why; put(o, at); l.close(); if (again) editOne(app, { t: q.t, q: '', ...(q.t === 'one' ? { o: ['', '', '', ''], a: null } : q.t === 'tf' ? { a: null } : { a: [] }), why: '' }, null, put);
  };
}

/** 從單字卡出題：自己配對，或請 AI 看著這一疊出 */
function fromDeck(app, done) {
  const s = app.store, decks = s.list('deck').filter((d) => s.list('word', { parent: d.id }).length > 1); let deck = decks[0]?.id, n = 10, how = 'one', back = false;
  if (!decks.length) { app.toast('要先有一疊兩張以上的單字卡'); return; }
  const l = app.stage.sheet({ title: '從單字卡出題', body: () => { const all = s.list('word', { parent: deck }).length; return [
    h('div.so-fld', { key: 'd' }, h('div.lb', '哪一疊'), chips(decks.map((d) => [d.id, d.title]), deck, (t) => { deck = t; l.redraw(); feet(); }, { label: '哪一疊' })),
    h('div.so-fld', { key: 'h' }, h('div.lb', '題型'), segmented([['one', '選擇'], ['say', '簡答']], how, (t) => { how = t; l.redraw(); }, { label: '題型' })),
    h('div.so-fld', { key: 'b' }, h('div.lb', '題目寫'), segmented([[false, '字，問意思'], [true, '意思，問字']], back, (t) => { back = t; l.redraw(); }, { label: '題目寫哪一面' })),
    h('div.study-set', { key: 'n' }, h('span', '幾題'), stepper(Math.min(n, all), (x) => { n = x; l.redraw(); }, { min: 1, max: Math.min(MOST, all), label: '幾題' }))]; } });
  const name = () => s.get(deck)?.title || '';
  const feet = () => l.foot(btn('請 AI 出', app.run(async () => {
    const r = await runAction(app.stage, 'quiz', { scope: app.room.id, title: '請 AI 出題', about: name() + '，' + Math.min(n, 20) + ' 題', payload: { room: app.room.id, deck, n: Math.min(n, 20) } }); if (!r) return;
    const qs = (r.data?.questions || []).map((q) => { const o = (q.options || []).map((x) => line(x).slice(0, 80)), a = typeof q.answer === 'number' ? q.answer : o.findIndex((x) => match(x, String(q.answer || ''))); return { t: 'one', q: line(q.q).slice(0, 300), o, a, ...(q.why && { why: line(q.why).slice(0, 300) }) }; }).filter((q) => q.q && q.o.length > 1 && q.o[q.a] && new Set(q.o).size === q.o.length);
    if (!qs.length) throw new Error('這次沒有出成功，再試一次。'); l.close(); done(qs, name());
  }), { icon: 'sparkles', class: 'fit' }), btn('自己配對', () => {
    const all = s.list('word', { parent: deck }), q = back ? 'body' : 'title', a = back ? 'title' : 'body', pool = [...all]; for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const out = []; for (const w of pool) { if (out.length >= n) break; const why = w.data.ex ? { why: w.data.ex.slice(0, 300) } : {}, mine = line(w[a]).slice(0, 80); if (how === 'say') { out.push({ t: 'say', q: line(w[q]).slice(0, 300), a: line(w[a]).split(/[、,，;；/]/).map((x) => line(x).slice(0, 60)).filter(Boolean).slice(0, 8), ...why }); continue; } const o = options({ title: line(w.title), body: line(w.body) }, all, a).map((x) => line(x).slice(0, 80)), at = o.indexOf(mine); if (at < 0 || o.length < 2 || new Set(o).size !== o.length) continue; out.push({ t: 'one', q: line(w[q]).slice(0, 300), o, a: at, ...why }); }
    if (!out.length) { app.toast('這一疊的意思都一樣，配不出選項'); return; } l.close(); done(out, name());
  }, { kind: 'main' }));
  feet();
}
