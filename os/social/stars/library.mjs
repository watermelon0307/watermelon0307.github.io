// Media stays on the device. A compound key keeps separate WARMTH profiles
// and the demonstration isolated. No file or file name is sent to an RPC.
import { el, div, span, button, small, input, primary, action, icon, img, toast } from '../ui.mjs';
import { note, bar, quiet, card, soft, empty } from './ui.mjs';

const formats = {
  music:
    'audio/mpeg,audio/ogg,audio/opus,audio/wav,audio/x-wav,audio/aac,audio/mp4,audio/x-m4a,audio/flac,audio/webm',
  photos: 'image/jpeg,image/png,image/webp,image/avif,image/gif',
};
function database() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('warmth.angel.keepsakes', 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore('media', { keyPath: ['user', 'id'] });
      store.createIndex('byUser', ['user', 'kind']);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function query(ctx, write, read) {
  let db;
  try {
    db = await database();
    if (!ctx.valid()) return [];
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('media', write ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('media');
      const user = ctx.storageKey;
      transaction.onabort = () => reject(transaction.error);
      try {
        write?.(store, user);
        const result = read(store, user);
        transaction.oncomplete = () => resolve(result.result);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  } catch (e) {
    throw new Error(
      e?.name === 'QuotaExceededError' ? '儲存空間不足，請先移除一些檔案' : '這個瀏覽器未開放本機媒體儲存。',
      { cause: e },
    );
  } finally {
    db?.close();
  }
}
async function change(ctx, kind, write) {
  const list = await query(ctx, write, (store, user) => store.index('byUser').getAll([user, kind]));
  return list.sort((a, b) => a.added - b.added);
}

// Some WebKit storage modes accept IndexedDB records, but reject Blob writes.
// Keep the fast Blob path for existing collections. The fallback parts omit
// "kind" so listing a playlist never copies all the audio into memory.
const partSize = 2 * 1024 * 1024;
const partRange = (user, id) => IDBKeyRange.bound([user, id + ':'], [user, id + ':\uffff']);
async function importFiles(ctx, kind, files) {
  const now = Date.now();
  const entries = files.map((file, i) => ({
    kind,
    id: crypto.randomUUID(),
    added: now + i / 1000,
    name: file.name.replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 120) || '未命名',
    blob: file.slice(0, file.size, file.type),
  }));
  try {
    return await change(ctx, kind, (store, user) => {
      for (const entry of entries) store.add({ ...entry, user });
    });
  } catch (e) {
    if (!['DataCloneError', 'UnknownError', 'DataError', 'NotSupportedError'].includes(e.cause?.name))
      throw e;
  }
  const rows = [];
  for (const { blob, ...entry } of entries) {
    if (!ctx.valid()) return [];
    rows.push({ ...entry, type: blob.type, size: blob.size });
    for (let offset = 0; offset < blob.size; offset += partSize) {
      const data = await blob.slice(offset, offset + partSize).arrayBuffer();
      rows.push({ id: entry.id + ':' + String(offset).padStart(16, '0'), data });
    }
  }
  return change(ctx, kind, (store, user) => {
    for (const row of rows) store.add({ ...row, user });
  });
}
async function assemble(ctx, item) {
  const rows = await query(ctx, null, (store, user) => store.getAll(partRange(user, item.id)));
  const blob = new Blob(
    rows.map((row) => row.data),
    { type: item.type },
  );
  if (blob.size !== item.size) throw new Error('無法讀取本機檔案，請重新加入。');
  return blob;
}

export async function clearKeepsakes(ctx) {
  if (!('indexedDB' in window)) return;
  await change(ctx, 'music', (store, user) => store.delete(IDBKeyRange.bound([user], [user, []])));
}
function choose(ctx, kind, added) {
  const browse = el('input');
  browse.type = 'file';
  browse.multiple = true;
  browse.accept = formats[kind];
  browse.onchange = async () => {
    if (!ctx.valid()) return;
    const files = [...browse.files];
    if (!files.length) return;
    try {
      if (files.some((file) => !file.size || !formats[kind].split(',').includes(file.type)))
        throw new Error('請選擇可讀取的' + (kind === 'music' ? '音訊' : '照片') + '檔案。');
      const list = await importFiles(ctx, kind, files);
      if (ctx.valid()) added(list);
    } catch (e) {
      if (ctx.valid()) toast(e.message);
    }
  };
  browse.click();
}
const remove = (ctx, kind, item) =>
  change(ctx, kind, (store, user) => {
    store.delete([user, item.id]);
    if (!item.blob) store.delete(partRange(user, item.id));
  });

export function keepsakes(ctx) {
  const player = el('audio');
  player.preload = 'none';
  player.controls = true;
  const current = small('自訂歌單');
  const onDevice = small('僅此裝置');
  const desk = div('st-playlist');
  const cover = span('st-disc', icon('disc-3', 32));
  const control = action('play', '播放主頁音樂', toggle);
  let tracks = [],
    track,
    url,
    disposed = false,
    details;
  let urls = [],
    playRequest = 0,
    albumVersion = 0,
    observer;
  const alive = () => !disposed && ctx.valid();
  const release = () => {
    player.pause();
    player.removeAttribute('src');
    if (url) URL.revokeObjectURL(url);
    url = null;
    player.load();
  };
  const clearPhotos = () => {
    albumVersion++;
    observer?.disconnect();
    for (const u of urls) URL.revokeObjectURL(u);
    urls = [];
  };
  function sync() {
    const playing = !!url && !player.paused;
    cover.classList.toggle('playing', playing);
    current.textContent = track ? track.name : '自訂歌單';
    control.setAttribute('aria-label', playing ? '暫停主頁音樂' : '播放主頁音樂');
    control.replaceChildren(icon(playing ? 'pause' : 'play'));
    onDevice.textContent = tracks.length ? tracks.length + ' 首 · 僅此裝置' : '僅此裝置';
    if (details?.isConnected) {
      [...details.querySelectorAll('button[data-track]')].forEach((b) => {
        b.classList.toggle('active', b.dataset.track === track?.id);
        b.querySelector('.st-symbol').replaceChildren(
          icon(playing && b.dataset.track === track?.id ? 'pause' : 'play', 18),
        );
      });
    }
  }
  function select(next) {
    if (track?.id !== next?.id) release();
    track = next;
    sync();
  }
  function update(list) {
    if (!alive()) return;
    tracks = list;
    select(list.find((item) => item.id === track?.id) || list[0]);
  }
  async function toggle(item) {
    if (!alive()) return;
    if (!tracks.length) return playlist();
    const next = item?.id ? item : track;
    if (track?.id === next?.id && !player.paused) return player.pause();
    select(next);
    const token = ++playRequest;
    try {
      if (!url) {
        const blob = next.blob || (await assemble(ctx, next));
        if (!alive() || track !== next || playRequest !== token || ctx.paused) return;
        url = URL.createObjectURL(blob);
        player.src = url;
      }
      await player.play();
    } catch (e) {
      if (alive() && track === next && playRequest === token && player.paused)
        toast('無法播放，請確認瀏覽器支援此音訊格式。');
    }
  }
  player.onplay = player.onpause = sync;
  player.onended = () => {
    const next = tracks[tracks.indexOf(track) + 1];
    if (next && alive() && !ctx.paused) toggle(next);
    else sync();
  };
  function playlist() {
    details = div(
      'st-tracklist',
      tracks.map((item) =>
        bar(
          button(
            'st-track',
            '播放或暫停 ' + item.name,
            () => toggle(item),
            span('st-symbol', icon('play', 18)),
            span('copy', item.name),
          ),
          action('trash-2', '移除 ' + item.name, () =>
            ctx.ask('移除這首音樂？', '只會從這台裝置的歌單移除。', '移除音樂', async () => {
              update(await remove(ctx, 'music', item));
              if (alive()) playlist();
            }),
          ),
        ),
      ),
    );
    [...details.querySelectorAll('.st-track')].forEach((b, i) => (b.dataset.track = tracks[i].id));
    ctx.sheet('我的主頁音樂', [
      div(
        'st-content',
        bar(icon('list-music', 21), el('b', 'grow', '自訂歌單'), onDevice),
        tracks.length > 0 && player,
        tracks.length ? details : note('選取自己有權使用的音訊，僅在這台裝置播放。'),
        primary(
          '加入音樂',
          () =>
            choose(ctx, 'music', (list) => {
              update(list);
              playlist();
            }),
          'plus',
        ),
      ),
    ]);
    sync();
  }
  function album(host) {
    const add = () => choose(ctx, 'photos', draw);
    const draw = (items) => {
      if (!alive() || !host.isConnected) return;
      clearPhotos();
      const group = div('st-album');
      const version = albumVersion;
      const valid = () => alive() && host.isConnected && version === albumVersion;
      const fetchers = new WeakMap();
      if (typeof IntersectionObserver === 'function') {
        observer = new IntersectionObserver(
          (entries, current) => {
            for (const entry of entries)
              if (entry.isIntersecting && valid()) {
                current.unobserve(entry.target);
                fetchers
                  .get(entry.target)?.()
                  .catch(() => {});
              }
          },
          { rootMargin: '250px' },
        );
      }
      for (const item of items.toReversed ? items.toReversed() : items.slice().reverse()) {
        const thumb = el('img');
        thumb.decoding = 'async';
        thumb.loading = 'lazy';
        thumb.alt = item.name;
        let pending;
        const read = () =>
          (pending ??= (async () => {
            const blob = item.blob || (await assemble(ctx, item));
            if (!valid()) return;
            const src = URL.createObjectURL(blob);
            urls.push(src);
            thumb.src = src;
            return src;
          })());
        const show = async () => {
          const src = await read();
          if (!src || !valid()) return;
          ctx.sheet('相冊', [
            div(
              'st-content',
              img(src, item.name),
              bar(
                small(item.name),
                span('grow'),
                quiet(
                  '移除照片',
                  () =>
                    ctx.ask('移除照片？', '只會移除這台裝置相冊中的副本。', '確認移除', async () => {
                      const list = await remove(ctx, 'photos', item);
                      if (alive()) {
                        ctx.close();
                        draw(list);
                      }
                    }),
                  'trash-2',
                ),
              ),
            ),
          ]);
        };
        const tile = button('st-photo', '查看 ' + item.name, show, thumb);
        group.append(tile);
        if (observer) {
          fetchers.set(tile, read);
          observer.observe(tile);
        } else {
          queueMicrotask(() => read().catch(() => {}));
        }
      }
      host.replaceChildren(
        items.length
          ? card(
              bar(small(items.length + ' 張 · 僅此裝置'), span('grow'), quiet('加入照片', add, 'image-plus')),
              group,
            )
          : empty('還沒有照片', '相冊僅儲存在這台裝置，不會公開。', soft('加入照片', add, 'image-plus')),
      );
    };
    host.replaceChildren(note('正在開啟相冊…'));
    change(ctx, 'photos')
      .then(draw)
      .catch((e) => {
        if (alive()) host.replaceChildren(note(e.message));
      });
  }
  desk.append(
    button('st-song', '我的主頁音樂', playlist, cover, span('copy', el('b', '', '我的主頁音樂'), current)),
    control,
    action('list-music', '管理歌單', playlist),
  );
  change(ctx, 'music')
    .then(update)
    .catch((e) => {
      if (alive()) current.textContent = e.message;
    });
  return {
    desk,
    album,
    clearPhotos,
    pause: () => {
      playRequest++;
      player.pause();
    },
    dispose: () => {
      disposed = true;
      player.onplay = player.onpause = player.onended = null;
      release();
      clearPhotos();
    },
  };
}
