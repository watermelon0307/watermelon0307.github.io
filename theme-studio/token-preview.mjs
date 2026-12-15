import { bestTextColor, compileTheme, contrastRatio, mixColor, resolveTheme, setOverrides } from './core.mjs';

// Each palette sets only the current mode. Keep material, typography, character art
// and higher-priority local overrides intact.
export const palettes = [
  { name: '霧藍', bg: '#E4EFF6', surface: '#FAFDFF', text: '#1E364D', accent: '#315E89' },
  { name: '奶油手帳', bg: '#F3E7D3', surface: '#FFFAED', text: '#4E3728', accent: '#864B2B' },
  { name: '櫻花', bg: '#F9E5EB', surface: '#FFFAFB', text: '#512C40', accent: '#963763' },
  { name: '暗夜', bg: '#151928', surface: '#262B40', text: '#F8F5FF', accent: '#BBC4FF' },
  { name: '薄荷', bg: '#DDF1EB', surface: '#F7FFFB', text: '#143B36', accent: '#12685B' }
];

function colorSet({ bg, surface, text, accent }) {
  const muted = mixColor(text, surface, .27);
  const base = { bg, surface, text, accent, muted };
  const steps = Object.entries(base).map(([key, value]) => ({
    path: 'primitive.color.' + key, entry: { type: 'color', value }
  }));
  for (const [key, ref] of Object.entries({
    'background.default': 'bg', 'surface.default': 'surface', 'text.primary': 'text',
    'text.secondary': 'muted', 'action.primary': 'accent', 'focus.ring': 'accent'
  })) {
    steps.push({ path: 'semantic.' + key, entry: { type: 'color', ref: 'primitive.color.' + ref } });
  }
  for (const [key, value] of Object.entries({
    'action.onPrimary': bestTextColor(accent, '#FFFFFF', '#111323'),
    'action.secondary': mixColor(accent, surface, .83),
    'background.elevated': mixColor(bg, surface, .55),
    'surface.secondary': mixColor(surface, bg, .25),
    'border.subtle': mixColor(text, surface, .82),
    'text.muted': muted
  })) {
    steps.push({ path: 'semantic.' + key, entry: { type: 'color', value } });
  }
  return steps;
}

export function previewDraft(draft, { palette, radius, padding, target, mode }, themes) {
  const updates = palette ? colorSet(palette) : [];
  if (radius !== null) {
    for (const part of ['button.primary', 'card', 'chatBubble']) {
      updates.push({ path: 'component.' + part + '.radius', entry: { type: 'dimension', value: radius } });
    }
  }
  if (padding !== null) updates.push({ path: 'component.button.primary.padding', entry: { type: 'dimension', value: padding } });
  if (!updates.length) return draft;
  return setOverrides(draft, target ? 'apps' : 'global', target, updates, { mode, themes });
}

const samples = [
  ['聊天', '今天過得怎麼樣？', '上次聊到的那本書，我讀完了。', '回覆訊息'],
  ['創作', '今日創作計畫', '編輯角色設定與專屬聊天主題。', '主要按鈕樣式'],
  ['世界', '世界書', '把新的地點與人物關係記在這裡。', '加入條目']
];
const states = { '': '一般', hover: '滑入', 'focus-visible': '鍵盤焦點', pressed: '按下', loading: '載入中', disabled: '停用' };
const options = entries => Object.entries(entries).map(([value, label]) => `<option value="${value}">${label}</option>`).join('');

function slider(key, name, min, max) {
  return `<label class="ts-lab-slider">${name}<output>12 px</output>
    <input type="range" min="${min}" max="${max}" value="12" name="${key}"></label>`;
}

function markup() {
  return `<header><div><small>WARMTH</small><h2 id="ts-lab-title">Design Token Studio</h2></div>
      <button type="button" data-cancel aria-label="關閉展示台">×</button></header>
    <section class="ts-lab-body">
      <div class="ts-lab-controls">
        <fieldset><legend>主題配色</legend>
          ${palettes.map(({ name, accent, bg }, i) =>
            `<button type="button" data-palette="${i}" aria-pressed="${i === 0}"><i style="--chip:${accent};--paper:${bg}"></i>${name}</button>`).join('')}
          <button type="button" data-palette="-1" aria-pressed="false">沿用草稿</button>
        </fieldset>
        ${slider('radius', '組件圓角', 0, 32)}
        ${slider('padding', '內部間距', 4, 28)}
        <label>修改範圍<select name="target">${options({ '': '全局', studio: '僅主題工坊', warmth: '僅餘溫主應用' })}</select></label>
        <label>預覽寬度<select name="device">${options({320:'小螢幕 · 320 px',390:'手機 · 390 px',768:'平板 · 768 px'})}</select></label>
        <label>按鈕狀態<select name="state">${options(states)}</select></label>
      </div>
      <div class="ts-lab-display">
        <div class="ts-lab-canvas">
          <article class="ts-lab-sample">
            <small>WARMTH</small>
            <div class="ts-lab-card">
              <h3></h3><p></p>
              <button type="button" data-primary></button>
            </div>
            <nav aria-label="範例頁面">${samples.map(([name], i) =>
              `<button type="button" data-sample="${i}">${name}</button>`).join('')}</nav>
          </article>
        </div>
        <output data-readout aria-live="polite"></output>
        <p data-mode></p>
      </div>
    </section>
    <footer><button type="button" data-reset>重設預覽</button><button type="button" data-apply>套用至草稿</button></footer>`;
}

export function openTokenPreview(studio) {
  const base = studio.draft;
  const mode = studio.context.mode;
  const dialog = document.createElement('dialog');
  dialog.className = 'ts-lab';
  dialog.setAttribute('aria-labelledby', 'ts-lab-title');
  dialog.innerHTML = markup();
  studio.root.append(dialog);
  const get = selector => dialog.querySelector(selector);
  const sample = get('.ts-lab-sample'), primary = get('[data-primary]');
  const device = get('[name=device]'), state = get('[name=state]'), target = get('[name=target]');
  const radius = get('[name=radius]'), padding = get('[name=padding]');
  const apply = get('[data-apply]'), note = get('[data-readout]');
  const canvas = get('.ts-lab-canvas');
  let paletteIndex = 0, sampleIndex = 1, next;
  function fit() {
    const width = Number(device.value);
    sample.style.width = width + 'px';
    sample.style.zoom = Math.min(1, canvas.clientWidth / width);
  }
  function draw() {
    apply.disabled = true;
    const app = target.value || studio.context.app;
    try {
      next = previewDraft(base, {
        palette: palettes[paletteIndex], radius: radius.valueAsNumber, padding: padding.valueAsNumber, target: target.value, mode
      }, studio.official);
      const context = { ...studio.context, app, mode, viewportWidth: Number(device.value) };
      const resolve = values => resolveTheme(next, { ...context, ...values }, { themes: studio.official });
      const action = resolve({ component: 'button', variant: 'primary', state: state.value });
      for (const [node, result] of [[sample, resolve({})], [get('.ts-lab-card'), resolve({ component: 'card' })], [primary, action]]) {
        for (const [key, value] of Object.entries(compileTheme(result).variables)) node.style.setProperty(key, value);
      }
      for (const range of [radius, padding]) range.previousElementSibling.value = range.value + ' px';
      const [, title, copy, label] = samples[sampleIndex];
      get('h3').textContent = title;
      get('.ts-lab-card p').textContent = copy;
      primary.textContent = state.value === 'loading' ? '載入中…' : label;
      primary.dataset.state = state.value;
      primary.disabled = ['disabled', 'loading'].includes(state.value);
      primary.setAttribute('aria-busy', String(state.value === 'loading'));
      for (const button of dialog.querySelectorAll('[data-palette]')) button.setAttribute('aria-pressed', String(Number(button.dataset.palette) === paletteIndex));
      for (const button of dialog.querySelectorAll('[data-sample]')) button.setAttribute('aria-pressed', String(Number(button.dataset.sample) === sampleIndex));
      const t = action.tokens;
      const ratio = contrastRatio(t['component.button.primary.text'], t['component.button.primary.fill']);
      note.textContent = '按鈕文字對比 ' + ratio.toFixed(2) + ' ∶ 1' + (ratio < 4.5 ? ' · 建議提高對比' : '');
      get('[data-mode]').textContent = '只修改草稿的' + (mode === 'dark' ? '深色' : '淺色') + '模式。保留角色專屬主題與局部設定。';
      fit();
      apply.disabled = false;
    } catch (error) { note.textContent = error.message; }
  }
  function reset() {
    paletteIndex = 0;
    sampleIndex = 1;
    radius.value = padding.value = '12';
    device.value = '390';
    state.value = target.value = '';
    draw();
  }
  dialog.addEventListener('input', draw);
  dialog.addEventListener('click', event => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-cancel')) return dialog.close();
    if (b.hasAttribute('data-reset')) return reset();
    if (b === apply) {
      if (base !== studio.draft) { note.textContent = '草稿已變更，請重新開啟展示台。'; return; }
      if (studio.commit(next, '套用組件展示台設定')) {
        dialog.close();
        studio.toast('已套用至草稿，可用 Undo 復原。');
      } else note.textContent = '無法套用，請先檢查草稿。';
      return;
    }
    if (b.hasAttribute('data-palette')) paletteIndex = Number(b.dataset.palette);
    else if (b.hasAttribute('data-sample')) sampleIndex = Number(b.dataset.sample);
    else if (b === primary) sampleIndex = (sampleIndex + 1) % samples.length;
    else return;
    draw();
  });
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  dialog.addEventListener('close', () => {
    resize.disconnect();
    dialog.remove();
    studio.root?.querySelector('[data-action="token-preview"]')?.focus();
  }, { once: true });
  dialog.showModal();
  reset();
}
