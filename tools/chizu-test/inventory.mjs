// 只統計實際登錄的項目，不把隱藏頁面、不同尺寸或服務操作數當成額外功能。
import { withBrowser } from './browser.mjs';
await withBrowser(async ({ open }) => {
  const p = await open({ path: '/chizu/#/chat' });
  await p.waitForSelector('.ch-in', { timeout: 90000 });
  console.log(await p.evaluate(async () => {
    const [r, f, g, s, c, a] = await Promise.all(['core/registry','flow/templates/index','modules/genesis/ideas','ai/skills','connect/registry','ai/personas'].map(name => import('/chizu/' + name + '.mjs')));
    await import('/chizu/connect/index.mjs');
    const visible = [...r.modules.values()].filter(m => !m.hidden);
    const widgets = [...r.widgets.values()].filter(w => !w.module || r.isOn(w.module));
    return { modules: visible.length, tools: r.toolList().length, widgets: widgets.length, ledgerWidgets: widgets.filter(w => w.module === 'ledger').length,
      templates: f.TEMPLATES.length, skills: s.allSkills().length, personas: a.PERSONAS.length, genesis: g.IDEAS.length, services: c.serviceList().map(x => x.id),
      byModule: Object.fromEntries(visible.map(m => [m.id, r.toolList().filter(t => t.module === m.id).length])) };
  }));
  if (p.errors.length) throw new Error(p.errors.join('\n'));
});
