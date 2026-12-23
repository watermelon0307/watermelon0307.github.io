// 首頁小工具：日夜與主題，點一下就換。
import { html } from '../../core/lib.mjs';
import { ModeSeg, ThemeGrid } from '../../core/ui/look.mjs';
import { allThemes, themeNow } from '../../core/theme.mjs';
import { settings } from '../../core/settings.mjs';
import { Box } from '../today/widgets.mjs';
export function Switch({ size }) {
  const n = size === 's' ? 4 : 8, now = themeNow.value, used = settings.get('theme.recent', []), all = allThemes(), list = [...new Set([now, ...used, ...all.map((t) => t.id)])].map((id) => all.find((t) => t.id === id)).filter(Boolean).slice(0, n).sort((a, b) => all.indexOf(a) - all.indexOf(b));
  return html`<${Box} title="外觀" to="#/themes"><div class="cz-look"><${ModeSeg} /><${ThemeGrid} list=${list} /></div></${Box}>`;
}
