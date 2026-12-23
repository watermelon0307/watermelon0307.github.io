// 頁面上能按的東西：連結與表單欄位。填的內容存在書的資料裡，匯出或改檔案時才真的寫進 PDF。
/** 目錄、連結指到的地方 → { page, at:[x, y] } */
export async function whereTo(doc, dest) {
  try { const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest; if (!Array.isArray(d)) return null; const page = typeof d[0] === 'number' ? d[0] + 1 : (await doc.getPageIndex(d[0])) + 1, kind = d[1]?.name, at = kind === 'XYZ' ? [d[2] ?? 0, d[3]] : kind === 'FitH' || kind === 'FitBH' ? [0, d[2]] : kind === 'FitR' ? [d[2], d[5]] : null; return { page, at: at && Number.isFinite(at[1]) ? at : null }; } catch { return null; }
}
const NAMED = { FirstPage: () => 1, LastPage: (n, all) => all, NextPage: (n, all) => Math.min(all, n + 1), PrevPage: (n) => Math.max(1, n - 1) };
const el = (tag, props) => Object.assign(document.createElement(tag), props);
/** 把連結和欄位放到這一頁上。api：{ doc, value(id), save(id, value), go({page, at}), ask(欄位) 手機上填字用, touch } */
export async function fillLinks(node, api) {
  let list; try { list = await node.page.getAnnotations({ intent: 'display' }); } catch { return; } const { v } = node, box = node.links; box.replaceChildren(); let fields = 0;
  for (const a of list) {
    if (!a.rect || a.hidden) continue; const [x1, y1] = v.convertToViewportPoint(a.rect[0], a.rect[1]), [x2, y2] = v.convertToViewportPoint(a.rect[2], a.rect[3]), l = Math.min(x1, x2), t = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1); let e = null;
    if (a.subtype === 'Link') e = linkOf(a, node, api); else if (a.subtype === 'Widget' && a.fieldType) { e = fieldOf(a, api, h); if (e) fields++; } if (!e) continue;
    Object.assign(e.style, { left: (l / v.width) * 100 + '%', top: (t / v.height) * 100 + '%', width: (w / v.width) * 100 + '%', height: (h / v.height) * 100 + '%' }); box.append(e);
  }
  return fields;
}
function linkOf(a, node, api) {
  if (a.url && /^(?:https?|mailto|tel):/i.test(a.url)) return el('a', { href: a.url, target: '_blank', rel: 'noopener noreferrer', title: a.url }); const to = a.dest ? () => whereTo(api.doc, a.dest) : a.action && NAMED[a.action] ? () => ({ page: NAMED[a.action](node.n, api.doc.numPages) }) : null; if (!to) return null;
  const b = el('button', { type: 'button', title: '到連結的地方' }); b.onclick = async () => { const p = await to(); if (p) api.go(p); }; return b;
}
function fieldOf(a, api, h) {
  const name = a.alternativeText || a.fieldName || '欄位', had = api.value(a.id), now = had ? had.value : a.fieldValue; if (a.fieldType === 'Sig') return null; const size = a.defaultAppearanceData?.fontSize || Math.min(12, h * .66), style = (e) => { e.style.fontSize = `calc(var(--total-scale-factor) * ${size}px)`; e.setAttribute('aria-label', name); e.title = name; e.disabled = !!a.readOnly; return e; };
  if (a.fieldType === 'Btn') {
    if (a.pushButton) return null; const radio = !!a.radioButton, own = radio ? a.buttonValue : a.exportValue, on = had ? !!had.value : a.fieldValue === own && a.fieldValue !== 'Off' && a.fieldValue != null, e = style(el('input', { type: radio ? 'radio' : 'checkbox', checked: on, name: 'pf-' + a.fieldName }));
    e.onchange = () => { if (radio) for (const x of e.closest('.pf-stage').querySelectorAll(`input[type=radio][name="${CSS.escape(e.name)}"]`)) if (x !== e && x.dataset.id) api.save(x.dataset.id, { value: false }); api.save(a.id, { value: e.checked }); }; e.dataset.id = a.id; return e;
  }
  if (a.fieldType === 'Ch') { const e = style(el('select', { multiple: !!a.multiSelect })), v = [].concat(now ?? []); if (!a.multiSelect && !v.length) e.append(el('option', { value: '', textContent: '' })); for (const o of a.options || []) e.append(el('option', { value: o.exportValue, textContent: o.displayValue, selected: v.includes(o.exportValue) })); e.onchange = () => api.save(a.id, { value: a.multiSelect ? [...e.selectedOptions].map((o) => o.value) : e.value }); return e; }
  const e = style(el(a.multiLine ? 'textarea' : 'input', { value: now ?? '', maxLength: a.maxLen > 0 ? a.maxLen : 5000, readOnly: api.touch })); if (!a.multiLine) e.type = a.password ? 'password' : 'text'; e.spellcheck = false; e.style.textAlign = ['left', 'center', 'right'][a.textAlignment] || 'left';
  // 手機上格子太小，點了用大一點的框來填，也不會被瀏覽器自動放大
  if (api.touch) e.onclick = async () => { const t = await api.ask({ name, value: e.value, long: !!a.multiLine, max: a.maxLen }); if (t !== null && t !== undefined) { e.value = t; api.save(a.id, { value: t }); } }; let t = 0; e.oninput = () => { clearTimeout(t); t = setTimeout(() => api.save(a.id, { value: e.value }), 500); }; e.onblur = () => { if (t) { clearTimeout(t); t = 0; api.save(a.id, { value: e.value }); } }; return e;
}
