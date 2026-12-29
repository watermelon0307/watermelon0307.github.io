// 錢包比完整的芝芝早載入。只在下載中斷時提供重試，不替使用者重新啟用關閉的工具。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, toast } from '../../core/ui.mjs';
import { canRetryModule, retryModule } from '../index.mjs';

export function RetryTool({ id, name }) {
  const [busy, wait] = useState(false);
  if (!canRetryModule(id) || settings.get('modules.off', []).includes(id)) return null;
  const reconnect = async e => {
    const trigger = e.currentTarget;
    if (busy || settings.peek('modules.off', []).includes(id)) return;
    wait(true);
    try { await retryModule(id); }
    catch {
      if (trigger.isConnected) toast(name + '尚未載入，請檢查連線後再試。', { tone:'warn' });
    } finally { wait(false); }
  };
  return html`<${Btn} size="s" kind="plain" icon="arrow-clockwise" busy=${busy} onClick=${reconnect}>重新載入${name}</${Btn}>`;
}
