// 芝芝改首頁：每一個動作都走 home.mjs，跟畫面上「編輯首頁」是同一份。
import { widgetList, modules } from '../../core/registry.mjs';
import { layouts, currentLayout, isAuto, AUTO_HINT, onBoard, labelOf, putWidget, takeWidget, sizeWidget, moveWidget, resetLayout, isPreset, goLayout, setAuto, addLayout, renameLayout, dropLayout, just, SIZE } from './home.mjs';
import { findLayout, findWidgets, nearWidgets, spotOf } from './words.mjs';

const HOME = '#/today', q = (l) => l.map((x) => `「${x}」`).join('、'), names = (l) => q(l.map(labelOf)), list = (v) => [].concat(v || []).flatMap((x) => String(x).split(/[、，,]|(?:跟|和|還有|以及)(?=.)/)).map((x) => x.trim()).filter(Boolean);
const layoutOf = (said) => { if (!said) return currentLayout(); const l = findLayout(said); if (!l) throw new Error(`沒有「${said}」這個版面。現在有：${q(layouts().map((x) => x.name))}。`); return l; };
/** 好幾步併成一次復原，倒著退回去 */
const together = (steps, message) => { const did = steps.filter((r) => r.undo); return { message, open: HOME, ...(did.length && { undo: () => did.slice().reverse().forEach((r) => r.undo()) }) }; };

// ---------- 看 ----------
const sizeOn = (l, w) => SIZE[l.items.find((i) => i.id === w.id)?.size] || SIZE.m;
const boardText = (l) => (onBoard(l).length ? `首頁「${l.name}」現在有：\n${onBoard(l).map((w) => `- ${labelOf(w)}（${sizeOn(l, w)}）`).join('\n')}` : `首頁「${l.name}」還沒有放小工具。`);
const layoutText = () => `首頁的版面有${q(layouts().map((l) => l.name))}，現在用「${currentLayout().name}」${isAuto() ? `，會依時間自動切換（${AUTO_HINT}）` : ''}。`;
function moreText(l) {
  const on = new Set(l.items.map((i) => i.id)), by = new Map(); for (const w of widgetList()) if (!on.has(w.id)) by.set(w.module, [...(by.get(w.module) || []), w.title]);
  return `還可以放的小工具：\n${[...by].map(([m, t]) => `- ${modules.get(m)?.name || '其他'}：${t.join('、')}`).join('\n')}\n\n說「在首頁加一個…」就會放上去。`;
}
export function look({ what = 'board', find, layout }) {
  const l = layoutOf(layout), data = { layout: l.name, auto: isAuto(), layouts: layouts().map((x) => x.name), on: onBoard(l).map((w) => ({ name: labelOf(w), size: sizeOn(l, w), sizes: w.sizes.map((s) => SIZE[s]) })) };
  if (find) { const hit = findWidgets(find), on = hit.filter((w) => l.items.some((i) => i.id === w.id)); return { message: hit.length ? `有：\n${hit.map((w) => `- ${labelOf(w)}：${w.desc}${on.includes(w) ? '（已經在首頁上）' : ''}`).join('\n')}` : `沒有「${find}」的小工具。${near([find])}\n\n${moreText(l)}`, data: { ...data, found: hit.map(labelOf) }, open: HOME }; }
  if (what === 'layouts') return { message: layoutText(), data, open: HOME };
  return { message: what === 'more' ? moreText(l) : boardText(l), data: what === 'more' ? { ...data, more: widgetList().filter((w) => !l.items.some((i) => i.id === w.id)).map((w) => ({ name: labelOf(w), of: modules.get(w.module)?.name, about: w.desc })) } : data, open: HOME };
}

// ---------- 加 ----------
/** 說的那幾個各是哪個小工具；一個說法對到好幾個時放第一個，其餘講給人聽 */
function pickNew(words, l) {
  const got = [], none = [], others = [];
  for (const said of words) { const hit = findWidgets(said), free = hit.filter((w) => !got.includes(w) && !l.items.some((i) => i.id === w.id)), w = free[0] || hit[0]; if (!w) { none.push(said); continue; } if (!got.includes(w)) got.push(w); if (findWidgets(said).length > 1) others.push(...free.slice(1)); }
  return { got, none, others: [...new Set(others)].filter((w) => !got.includes(w)).slice(0, 4) };
}
const near = (none) => { const l = [...new Set(none.flatMap(nearWidgets))].slice(0, 3); return l.length ? `有提到的是${l.map((w) => `「${labelOf(w)}」（${w.desc}）`).join('、')}。` : ''; };
const sorry = (none) => `沒有${q(none)}這個小工具。${near(none)}說「有哪些小工具可以放」可以看全部。`;
export function add({ widgets, size, to, layout }) {
  const l = layoutOf(layout), { got, none, others } = pickNew(list(widgets), l); if (!got.length) return { message: sorry(none), open: `${HOME}?edit=1` };
  const spot = (w) => { const at = to ? spotOf(to, l.items, w.id) : null; if (to && at === null) throw new Error(`不知道「${to}」是放在哪裡。可以說「最上面」「第 2 個」「待辦後面」。`); return at; };
  const steps = got.map((w, i) => { const at = spot(w); return putWidget(l, w, { size, at: at === null ? undefined : at + i }); }), fresh = got.filter((_, i) => steps[i].undo), had = got.filter((_, i) => !steps[i].undo);
  if (fresh.length) just.value = fresh[0].id;
  return together(steps, [fresh.length ? `${names(fresh)}放到首頁${l.id === currentLayout().id ? '' : `「${l.name}」`}了${to ? '' : '，在最下面'}。` : '', had.length ? `${names(had)}本來就在首頁上。` : '', none.length ? sorry(none) : '', others.length && fresh.length ? `相近的還有${names(others)}。` : ''].filter(Boolean).join(''));
}

// ---------- 改：先算出會變什麼，預覽、判斷要不要問、真的動手都用這一份 ----------
const STEP = { bigger: 1, smaller: -1 };
const sizeFor = (w, was, size) => { if (!STEP[size]) return w.sizes.includes(size) ? size : null; const all = ['s', 'm', 'l'].filter((s) => w.sizes.includes(s)), i = all.indexOf(was); return all[i + STEP[size]] || null; };
export function planChange({ do: act, widgets, size, to, layout }) {
  const l = layoutOf(layout), on = onBoard(l), out = { l, act, rows: [], none: [], stay: [] };
  if (act === 'reset') return isPreset(l) ? { ...out, reset: true } : { ...out, why: `「${l.name}」是你自己排的，沒有預設可以恢復。` };
  for (const said of list(widgets)) {
    const hit = findWidgets(said, on); if (!hit.length) { out.none.push(said); continue; }
    const size0 = (w) => l.items.find((i) => i.id === w.id)?.size || 'm';
    if (act === 'remove') { out.rows.push({ w: hit[0], from: '在首頁上', to: '拿掉' }); continue; }
    if (act === 'resize') { const w = hit.find((x) => { const s = sizeFor(x, size0(x), size); return s && s !== size0(x); }); if (!w) { out.stay.push(hit[0]); continue; } const s = sizeFor(w, size0(w), size); out.rows.push({ w, size: s, from: SIZE[size0(w)], to: SIZE[s] }); continue; }
    const w = hit[0], was = l.items.findIndex((i) => i.id === w.id), at = spotOf(to, l.items, w.id); if (at === null) return { ...out, why: `不知道「${to || ''}」是移到哪裡。可以說「最上面」「第 2 個」「待辦後面」。` };
    if (at === was) out.stay.push(w); else out.rows.push({ w, at, from: `第 ${was + 1} 個`, to: `第 ${at + 1} 個` });
  }
  return out;
}
const notHere = (p) => (p.none.length ? `首頁上沒有${q(p.none)}。現在有${names(onBoard(p.l))}。` : ''), stays = (p) => (p.stay.length ? (p.act === 'resize' ? p.stay.map((w) => `「${labelOf(w)}」只能是${w.sizes.map((s) => SIZE[s]).join('、')}，現在是${sizeOn(p.l, w)}，不用改。`).join('') : `${names(p.stay)}本來就在那裡。`) : '');
export const changePreview = (a) => { const p = planChange(a); return p.reset ? { text: `把首頁「${p.l.name}」恢復成一開始的排法，自己加的小工具會拿掉。`, changes: [] } : p.why || { text: `首頁「${p.l.name}」${p.none.length ? `（沒有${q(p.none)}）` : ''}`, changes: p.rows.map((r) => ({ title: labelOf(r.w), from: r.from, to: r.to })) }; };
export const nothingToChange = (a) => { try { const p = planChange(a); return !p.reset && !p.rows.length; } catch { return true; } };
export function change(a) {
  const p = planChange(a); if (p.reset) return together([resetLayout(p.l)], `首頁「${p.l.name}」恢復預設排法了。`); if (!p.rows.length) return { message: p.why || [notHere(p), stays(p)].filter(Boolean).join('') || '沒有要改的。', open: HOME };
  const steps = p.rows.map(({ w, size, at }) => (a.do === 'remove' ? takeWidget(p.l, w.id) : a.do === 'resize' ? sizeWidget(p.l, w, size) : moveWidget(p.l, w, at)));
  return together(steps, [`${steps.map((s) => s.message).join('；')}。`, notHere(p), stays(p)].filter(Boolean).join(''));
}

// ---------- 版面 ----------
const on = (l) => names(onBoard(l)) || '（空的）';
export const switchPreview = ({ layout, auto }) => (auto === undefined ? { text: `會看到${on(layoutOf(layout))}。${isAuto() ? '會同時關掉「依時間自動切換」。' : ''}`, changes: [{ title: '首頁版面', from: currentLayout().name, to: layoutOf(layout).name }] } : { text: auto ? AUTO_HINT + '。' : '會停在現在這一套。', changes: [{ title: '依時間自動切換', from: isAuto() ? '開' : '關', to: auto ? '開' : '關' }] });
export const sameLayout = ({ layout, auto }) => { try { return auto === undefined ? !isAuto() && layoutOf(layout).id === currentLayout().id : isAuto() === auto; } catch { return true; } };
export function switchTo({ layout, auto }) {
  if (auto !== undefined) return isAuto() === auto ? { message: auto ? '本來就會依時間自動切換。' : '本來就不會自動切換。', open: HOME } : together([setAuto(auto)], auto ? `首頁會依時間自動切換了：${AUTO_HINT}。` : `不會自動切換了，停在「${currentLayout().name}」。`);
  const l = layoutOf(layout); if (sameLayout({ layout })) return { message: `現在就是「${l.name}」。`, open: HOME };
  return together([goLayout(l)], `首頁換成「${l.name}」了：${on(l)}。`);
}
export function makeLayout({ name, widgets }) {
  const want = list(widgets), { got, none } = pickNew(want, { items: [] }); if (want.length && !got.length) return { message: sorry(none), open: `${HOME}?edit=1` };
  const base = currentLayout(), r = addLayout(name, got.length ? got.map((w) => ({ id: w.id, size: w.sizes.includes('m') ? 'm' : w.sizes[0] })) : undefined);
  return together([r], `多了「${currentLayout().name}」版面，首頁已經換過去。${got.length ? `放了${names(got)}。` : `先照「${base.name}」排好，要加什麼、拿掉什麼跟我說。`}${none.length ? sorry(none) : ''}`);
}
export const renameTo = ({ layout, name }) => { const l = layoutOf(layout); return together([renameLayout(l, name)], `「${l.name}」改叫「${String(name).trim().slice(0, 12)}」了。`); };
export const drop = ({ layout }) => { const l = layoutOf(layout); return together([dropLayout(l)], `已刪除「${l.name}」版面。待辦、筆記和日程都沒有動。`); };
export const dropPreview = ({ layout }) => { const l = layoutOf(layout); return { text: '只是拿掉這個排法，待辦、筆記和日程都不會動。', changes: [{ title: `「${l.name}」版面`, from: on(l), to: '刪除' }] }; };
