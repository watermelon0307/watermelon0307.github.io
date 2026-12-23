// 編輯器測試共用：在真的網站上放一個編輯器，內容放在 window.lab.blocks。
//   const ed = await lab(page, { blocks:[{ type, content }…], props:{ toolbar:'none' } })
//   ed.md() 目前內容（一行一塊，前面是種類）　ed.caret(第幾塊, 第幾個字)　ed.sel()　ed.type(字)　ed.ime(['ㄋ','ㄋㄧ'], '你')
export async function lab(page, { blocks = [], props = {}, width = 720, kind = 'BlockEditor', samples } = {}) {
  await page.waitForFunction(() => document.querySelector('#app')?.children.length);
  await page.evaluate(async ({ blocks, props, width, kind }) => {
    const [ed, lib, reg] = await Promise.all([import('/chizu/editor/index.mjs'), import('/chizu/core/lib.mjs'), import('/chizu/editor/registry.mjs')]);
    await ed.ready;
    const box = document.createElement('div');
    box.id = 'lab';
    box.style.cssText = 'position:fixed;inset:0;z-index:70;overflow:auto;background:var(--bg);padding:24px 16px 45vh';
    document.body.append(box);
    const lab = window.lab = { log: [], ref: { current: null }, ed, lib, reg };
    lab.blocks = blocks.map((b) => reg.createBlock(b.type || 'paragraph', b));
    const App = () => {
      const [list, set] = lib.useState(lab.blocks);
      lab.set = (b) => { lab.blocks = b; set(b); };
      return lib.html`<div style=${{ width: '100%', maxWidth: width + 'px', margin: '0 auto' }}><${ed[kind]} blocks=${list} apiRef=${lab.ref} ...${props} onChange=${(b, info) => { lab.blocks = b; lab.log.push(info || {}); set(b); }} /></div>`;
    };
    lib.render(lib.html`<${App} />`, box);
  }, { blocks, props, width, kind, samples });
  await page.waitForTimeout(60);
  const cdp = await page.context().newCDPSession(page);
  const api = {
    cdp,
    blocks: () => page.evaluate(() => window.lab.blocks),
    md: () => page.evaluate(() => window.lab.blocks.map((b) => '  '.repeat(b.indent || 0) + b.type + (b.level || '') + ':' + (b.content || '')).join('\n')),
    seen: () => page.evaluate(() => [...document.querySelectorAll('#lab .ed-body > .ed-b:not([hidden])')].map((r) => r.innerText.replace(/\u200B/g, '').replace(/\n$/, '')).join('\n')),
    caret: async (i, off = 0, j = i, end = off) => { await page.evaluate(([i, off, j, end]) => { const s = window.lab.ref.current.surface, id = (k) => window.lab.blocks[k < 0 ? window.lab.blocks.length + k : k].id; s.select({ anchor: { id: id(i), off }, focus: { id: id(j), off: end } }); }, [i, off, j, end]); await page.waitForTimeout(20); },
    sel: () => page.evaluate(() => { const s = window.lab.ref.current.surface, at = (p) => window.lab.blocks.findIndex((b) => b.id === p.id) + ':' + p.off; if (s.picked.peek()) return 'pick ' + s.picked.peek().map((id) => window.lab.blocks.findIndex((b) => b.id === id)).join(','); const r = s.readSelection(); return !r ? null : at(r.anchor) === at(r.focus) ? at(r.focus) : at(r.anchor) + '→' + at(r.focus); }),
    type: async (text) => { for (const c of text) await page.keyboard.press(c === '\n' ? 'Enter' : c === ' ' ? 'Space' : c).catch(() => page.keyboard.insertText(c)); },
    // 注音、拼音：一段一段更新組字內容，最後送出
    ime: async (steps, commit) => {
      for (const text of steps) { await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length }); await page.waitForTimeout(12); }
      if (commit !== undefined) await cdp.send('Input.insertText', { text: commit });
      await page.waitForTimeout(30);
    },
    paste: (data) => page.evaluate((data) => { const dt = new DataTransfer(); for (const [k, v] of Object.entries(data)) if (k === 'files') for (const f of v) dt.items.add(new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.type })); else dt.setData(k, v); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, data).then(() => page.waitForTimeout(150)),
    copy: (cut) => page.evaluate((cut) => { const dt = new DataTransfer(), e = new ClipboardEvent(cut ? 'cut' : 'copy', { clipboardData: dt, bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(e); return Object.fromEntries([...dt.types].map((t) => [t, dt.getData(t)])); }, cut)
  };
  return api;
}
