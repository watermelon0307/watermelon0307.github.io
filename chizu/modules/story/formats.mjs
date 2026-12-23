// 分支劇情匯出成別的工具看得懂的樣子（純函式）。cast：Map(角色 id → { title, color })
//   toJSON／toTwee（Twine 用的 Twee 3，SugarCube 語法）／toRenpy／toYarn／toRows（試算表）
import { TYPES, nameOf, outsOf, saySet, sayRule, startOf, toneName, wires } from './model.mjs';

const clean = (t) => String(t ?? '').replace(/\s+/g, ' ').trim(), alive = (story) => story.doc.nodes.filter((n) => n.type !== 'note' && n.type !== 'start');
/** 每個節點一個不重複的名字：給人看得懂，也能當檔案裡的代號 */
function titles(story, cast) {
  const out = new Map(), used = new Set(), who = (id) => cast.get(id)?.title || ''; alive(story).forEach((n, i) => { const base = clean(n.data?.name || nameOf(n, who)).replace(/[[\]{}<>|:"\\]/g, '').slice(0, 24) || TYPES[n.type].name; let t = base, k = 2; while (used.has(t)) t = `${base} ${k++}`; used.add(t); out.set(n.id, { title: t, code: `n${i + 1}` }); }); return out;
}
/** 變數在程式裡要用英文代號；原本的名字寫在註解 */
const codes = (vars) => new Map((vars || []).map((v, i) => [v.id, { ...v, code: /^[A-Za-z_]\w*$/.test(v.name) ? v.name : `v${i + 1}` }]));
const lit = (v, x, on = 'true', off = 'false') => (v.type === 'flag' ? (x === true || x === 'true' ? on : off) : v.type === 'text' ? JSON.stringify(String(x ?? '')) : String(+x || 0));

export const toJSON = (story, cast) => JSON.stringify({ format: 'chizu-story', version: 1, title: story.title, vars: story.vars || [], cast: [...cast].map(([id, p]) => ({ id, name: p.title, color: p.color || null })), nodes: story.doc.nodes.map(({ id, type, x, y, data }) => ({ id, type, x, y, data: data?.bg ? { ...data, bg: undefined } : data })), links: story.doc.edges.map((e) => ({ from: e.from.node, port: e.from.port || 'out', to: e.to.node })) }, null, 2);

export function toTwee(story, cast, { ifid } = {}) {
  const names = titles(story, cast), w = wires(story.doc), v = codes(story.vars), start = startOf(story.doc), first = start && w.get(start.id)?.get('out'), esc = (t) => clean(t).replace(/\[\[/g, '[ [').replace(/<</g, '< <'), name = (id) => names.get(id)?.title, out = [];
  const cond = (rules, any) => rules.map((r) => { const x = v.get(r.v); return x ? `$${x.code} ${{ '>=': 'gte', '<=': 'lte', '>': 'gt', '<': 'lt', '=': 'is', '!=': 'isnot' }[r.op]} ${lit(x, r.x)}` : 'true'; }).join(any ? ' or ' : ' and '), sets = (list = []) => list.map((s) => { const x = v.get(s.v); return x ? `<<set $${x.code} ${s.op === '+' ? '+=' : s.op === '-' ? '-=' : 'to'} ${lit(x, s.x)}>>` : ''; }).join('');
  out.push(`:: StoryTitle\n${clean(story.title) || '未命名'}`, `:: StoryData\n${JSON.stringify({ ifid: ifid || '00000000-0000-4000-8000-000000000000', format: 'SugarCube', 'format-version': '2.37.3', start: name(first) || '', zoom: 1 }, null, 2)}`); if (v.size) out.push(`:: StoryInit\n${[...v.values()].map((x) => `/* ${x.name} */ <<set $${x.code} to ${lit(x, x.init)}>>`).join('\n')}`);
  for (const n of alive(story)) {
    const go = (port) => name(w.get(n.id)?.get(port)), d = n.data, body = [], jump = (to) => (to ? `<<goto [[${to}]]>>` : '/* 還沒接下去 */');
    if (n.type === 'talk') { if (d.place) body.push(`/* 場景：${clean(d.place)} */`); for (const l of d.lines || []) if (l.text?.trim()) body.push(l.who ? `''${esc(cast.get(l.who)?.title || '？')}''${l.face ? `（${esc(l.face)}）` : ''}：${esc(l.text)}` : esc(l.text)); body.push(go('out') ? `[[繼續|${go('out')}]]` : '/* 還沒接下去 */'); }
    else if (n.type === 'pick') { if (d.ask) body.push(esc(d.ask)); for (const o of d.options || []) { const to = go(o.id), text = esc(o.text) || '……', set = (o.set || []).length ? `[${o.set.map((s) => { const x = v.get(s.v); return x ? `$${x.code} ${s.op === '+' ? '+=' : s.op === '-' ? '-=' : 'to'} ${lit(x, s.x)}` : ''; }).filter(Boolean).join('; ')}]` : '', a = to ? `[[${text}|${to}]${set}]` : `${text} /* 還沒接下去 */`; body.push(o.if?.length ? `<<if ${cond(o.if)}>>${a}<</if>>` : a); } }
    else if (n.type === 'if') body.push(`<<if ${cond(d.rules || [], d.any) || 'true'}>>${jump(go('yes'))}<<else>>${jump(go('no'))}<</if>>`); else if (n.type === 'do') body.push(sets(d.sets) + jump(go('out'))); else if (n.type === 'go') body.push(jump(name(d.to))); else if (n.type === 'end') body.push(`!${toneName(d.tone)}　${esc(d.title)}`, esc(d.text));
    out.push(`:: ${name(n.id)}${n.type === 'end' ? ' [ending]' : ''} ${JSON.stringify({ position: `${Math.round(n.x)},${Math.round(n.y)}`, size: '100,100' })}\n${body.filter(Boolean).join('\n')}`);
  }
  return out.join('\n\n') + '\n';
}
export function toRenpy(story, cast) {
  const names = titles(story, cast), w = wires(story.doc), v = codes(story.vars), start = startOf(story.doc), first = start && w.get(start.id)?.get('out'), who = new Map([...cast].map(([id, p], i) => [id, { ...p, code: `c${i + 1}` }])), q = (t) => '"' + clean(t).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\[/g, '[[').replace(/\{/g, '{{').replace(/%/g, '%%') + '"', py = (x, val) => lit(x, val, 'True', 'False');
  const cond = (rules = [], any) => rules.map((r) => { const x = v.get(r.v); return x ? `${x.code} ${r.op === '=' ? '==' : r.op} ${py(x, r.x)}` : 'True'; }).join(any ? ' or ' : ' and ') || 'True', sets = (list = [], pad) => list.map((s) => { const x = v.get(s.v); return x ? `${pad}$ ${x.code} ${s.op === '+' ? '+=' : s.op === '-' ? '-=' : '='} ${py(x, s.x)}` : ''; }).filter(Boolean), jump = (id, pad = '    ') => (names.has(id) ? `${pad}jump ${names.get(id).code}` : `${pad}return  # 還沒接下去`);
  const out = [`# ${clean(story.title)}`, '', ...[...who.values()].map((p) => `define ${p.code} = Character(${q(p.title)}${/^#[0-9a-f]{6}$/i.test(p.color || '') ? `, color="${p.color}"` : ''})`), '', ...[...v.values()].map((x) => `default ${x.code} = ${py(x, x.init)}  # ${clean(x.name)}`), '', 'label start:', jump(first), ''];
  for (const n of alive(story)) {
    const d = n.data, go = (p) => w.get(n.id)?.get(p), body = []; out.push(`# ${names.get(n.id).title}`, `label ${names.get(n.id).code}:`);
    if (n.type === 'talk') { if (d.place) body.push(`    # 場景：${clean(d.place)}`, '    scene black'); if (d.music) body.push(`    # 音樂：${clean(d.music)}`); for (const l of d.lines || []) if (l.text?.trim()) body.push(`    ${l.who && who.has(l.who) ? who.get(l.who).code + ' ' : ''}${q(l.text)}${l.face ? `  # ${clean(l.face)}` : ''}`); body.push(jump(go('out'))); }
    else if (n.type === 'pick') { body.push('    menu:'); if (d.ask) body.push(`        ${q(d.ask)}`); for (const o of d.options || []) body.push(`        ${q(o.text || '……')}${o.if?.length ? ` if ${cond(o.if)}` : ''}:`, ...sets(o.set, '            '), jump(go(o.id), '            ')); if (!d.options?.length) body.push('        "……":', '            return'); }
    else if (n.type === 'if') body.push(`    if ${cond(d.rules, d.any)}:`, jump(go('yes'), '        '), '    else:', jump(go('no'), '        ')); else if (n.type === 'do') body.push(...sets(d.sets, '    '), jump(go('out'))); else if (n.type === 'go') body.push(jump(d.to)); else body.push(`    ${q(`${toneName(d.tone)}　${d.title}`)}`, ...(d.text ? [`    ${q(d.text)}`] : []), '    return');
    out.push(...body, '');
  }
  return out.join('\n');
}
export function toYarn(story, cast) {
  const names = titles(story, cast), w = wires(story.doc), v = codes(story.vars), start = startOf(story.doc), first = start && w.get(start.id)?.get('out'), esc = (t) => clean(t).replace(/([#[\]<>\\])/g, '\\$1'), node = (n) => `N_${names.get(n)?.code}`, jump = (id, pad = '') => (names.has(id) ? `${pad}<<jump ${node(id)}>>` : `${pad}<<stop>> // 還沒接下去`);
  const cond = (rules = [], any) => rules.map((r) => { const x = v.get(r.v); return x ? `$${x.code} ${r.op === '=' ? '==' : r.op} ${lit(x, r.x)}` : 'true'; }).join(any ? ' or ' : ' and ') || 'true', sets = (list = [], pad = '') => list.map((s) => { const x = v.get(s.v); return x ? `${pad}<<set $${x.code} to ${s.op === '=' ? lit(x, s.x) : `$${x.code} ${s.op} ${lit(x, s.x)}`}>>` : ''; }).filter(Boolean), page = (title, tags, at, body) => `title: ${title}\ntags: ${tags}\nposition: ${at}\n---\n${body.join('\n')}\n===`;
  const out = [page('Start', '', '0,0', [...[...v.values()].map((x) => `<<declare $${x.code} = ${lit(x, x.init)}>> // ${clean(x.name)}`), jump(first)])];
  for (const n of alive(story)) {
    const d = n.data, go = (p) => w.get(n.id)?.get(p), body = [`// ${names.get(n.id).title}`];
    if (n.type === 'talk') { if (d.place) body.push(`// 場景：${clean(d.place)}`); for (const l of d.lines || []) if (l.text?.trim()) body.push(`${l.who ? (cast.get(l.who)?.title || '？').replace(/[\s:：]/g, '') + ': ' : ''}${esc(l.text)}${l.face ? ` #face:${clean(l.face).replace(/\s/g, '')}` : ''}`); body.push(jump(go('out'))); }
    else if (n.type === 'pick') { if (d.ask) body.push(esc(d.ask)); for (const o of d.options || []) body.push(`-> ${esc(o.text) || '……'}${o.if?.length ? ` <<if ${cond(o.if)}>>` : ''}`, ...sets(o.set, '    '), jump(go(o.id), '    ')); }
    else if (n.type === 'if') body.push(`<<if ${cond(d.rules, d.any)}>>`, jump(go('yes'), '    '), '<<else>>', jump(go('no'), '    '), '<<endif>>'); else if (n.type === 'do') body.push(...sets(d.sets), jump(go('out'))); else if (n.type === 'go') body.push(jump(d.to)); else body.push(`${toneName(d.tone)}　${esc(d.title)}`, ...(d.text ? [esc(d.text)] : []), '<<stop>>');
    out.push(page(node(n.id), n.type, `${Math.round(n.x)},${Math.round(n.y)}`, body));
  }
  return out.join('\n') + '\n';
}
/** 一句一列：配音表、翻譯、校稿都用這一張 */
export function toRows(story, cast) {
  const names = titles(story, cast), w = wires(story.doc), vars = story.vars || [], go = (n, p) => names.get(w.get(n.id)?.get(p))?.title || '', rows = [['段落', '種類', '誰', '表情', '內容', '條件', '變動', '接到']];
  for (const n of alive(story)) {
    const t = names.get(n.id).title, d = n.data; if (n.type === 'talk') { const list = (d.lines || []).filter((l) => l.text?.trim()); list.forEach((l, i) => rows.push([t, '對話', l.who ? cast.get(l.who)?.title || '？' : '旁白', l.face || '', l.text, '', '', i === list.length - 1 ? go(n, 'out') : ''])); }
    else if (n.type === 'pick') for (const o of d.options || []) rows.push([t, '選項', '', '', o.text, (o.if || []).map((r) => sayRule(r, vars)).join('、'), (o.set || []).map((s) => saySet(s, vars)).join('、'), go(n, o.id)]); else if (n.type === 'if') for (const o of outsOf(n)) rows.push([t, '條件', '', '', o.label, (d.rules || []).map((r) => sayRule(r, vars)).join(d.any ? ' 或 ' : '、'), '', go(n, o.id)]); else if (n.type === 'do') rows.push([t, '事件', '', '', '', '', (d.sets || []).map((s) => saySet(s, vars)).join('、'), go(n, 'out')]); else if (n.type === 'end') rows.push([t, toneName(d.tone), '', '', [d.title, d.text].filter(Boolean).join('　'), '', '', '']); else rows.push([t, '跳到', '', '', '', '', '', names.get(d.to)?.title || '']);
  }
  return rows;
}
