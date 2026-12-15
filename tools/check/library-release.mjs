import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

// 鍵是讀者實際請求的路徑，值是對照的本機檔案。角色錨點不會送到 Pages。
export function readerTargets(catalog, html) {
  const page = 'roles/index.html';
  const targets = new Map([
    ['roles/', page],
    ['roles/catalog.json', 'roles/catalog.json'],
    ['roles/worlds.json', 'roles/worlds.json']
  ]);
  for (const [attr, ext] of [['src', 'js'], ['href', 'css']]) {
    const file = 'catalog.' + ext;
    const ref = [...html.matchAll(/\b(src|href)=["']([^"']+)["']/g)]
      .find(([, key, value]) => key === attr && value.split('?')[0] === file)?.[2];
    assert.ok(ref, '圖鑑入口未載入 ' + file);
    assert.match(ref, /^catalog\.(?:js|css)(?:\?v=[\w.-]+)?$/);
    targets.set('roles/' + ref, 'roles/' + file);
  }
  const latest = catalog.find(c => !c.brief && !c.edition)?.book;
  const covers = new Set();
  for (const c of catalog) {
    assert.match(c.book, /^[a-z0-9_-]+$/);
    if (c.edition) {
      assert.match(c.edition, /^[A-Za-z0-9_-]+$/);
      targets.set('roles/?work=' + c.book + '&type=game&edition=' + c.edition + '&read=story', page);
    } else if (c.book === latest) {
      targets.set('roles/?work=' + c.book + '&type=anime&read=story', page);
    }
    // 作品清單採第一張可用頭像，另核對最新作品和遊戲版的每一張圖。
    if (!c.avatar || (covers.has(c.book) && c.book !== latest && !c.edition)) continue;
    assert.match(c.avatar, /^\/avatars\/[\w.-]+\.(?:jpe?g|png|webp|avif|gif)$/i);
    const file = c.avatar.slice(1);
    targets.set(file, file);
    covers.add(c.book);
  }
  return targets;
}

export function releasePaths(version, buildFiles, books, reader) {
  const versioned = path => path + '?build=' + encodeURIComponent(version);
  const markers = [...['index.html', 'sw.js', 'roles/catalog.json'].map(versioned), 'roles/catalog.json'];
  const files = new Set([...buildFiles.map(versioned), ...books, ...reader.keys()]);
  for (const marker of markers) files.delete(marker);
  return {markers, files:[...files]};
}

// Pages 與驗收工作同時啟動。10 分鐘工作上限內留出 checkout、Node 與結束時間。
export async function verifyRelease(markers, files, verify, {
  budget = 510_000, interval = 25_000, now = () => performance.now(), sleep = delay, warn = console.warn
} = {}) {
  const deadline = now() + budget;
  const remaining = () => Math.floor(deadline - now());
  async function missing(paths) {
    const failed = new Set(paths);
    for (let start = 0; start < paths.length && remaining() > 0; start += 4) {
      await Promise.all(paths.slice(start, start + 4).map(async path => {
        const timeout = Math.min(30_000, remaining());
        if (timeout <= 0) return;
        try {
          await verify(path, timeout);
          failed.delete(path);
        } catch (error) {
          warn(path, String(error.message || error).slice(0, 170));
        }
      }));
    }
    return [...failed];
  }

  let pending = files;
  let failed = markers;
  while (remaining() > 0) {
    failed = await missing(markers);
    if (failed.length) {
      // 曾讀到不同版本時，先前通過的檔案也必須重新驗收。
      pending = files;
    } else {
      pending = await missing(pending);
      failed = pending;
      if (!pending.length) {
        failed = await missing(markers);
        if (!failed.length && remaining() >= 0) return;
        pending = files;
      }
    }
    if (remaining() <= interval) break;
    warn('等待 Pages 同步，' + interval / 1000 + ' 秒後再驗收。');
    await sleep(interval);
  }
  throw new Error('未能在期限內核對公開版本，尚待確認 ' + (failed.length ? failed : markers).join(', '));
}
