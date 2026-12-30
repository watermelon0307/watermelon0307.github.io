import { tint, recolor, rooms } from './outfit.mjs';
import { el, div, span, small, button, primary, input, icon, action, toast } from '../ui.mjs';
import { maxInterests, styles, methods, goals, symbols, coverIds } from './planets.mjs';
import {
  note,
  card,
  field,
  bar,
  tag,
  quiet,
  soft,
  stamp,
  selected,
  drop,
  check,
  profileClass,
  profilePicture,
  opt,
  area,
  simpleTags,
  empty,
  askAuth,
} from './ui.mjs';
import { risky } from '../safety.mjs';
const clone = (profile) => structuredClone(profile);
async function saveProfile(ctx, base, draft) {
  const editor = ctx.main.querySelector('.st-content');
  if (editor) editor.inert = true;
  try {
    return await storeOrReview(ctx, base, draft);
  } finally {
    if (editor) editor.inert = false;
  }
}
async function storeOrReview(ctx, base, draft) {
  try {
    await ctx.api.stars('save', { p_data: draft });
    return ctx.valid();
  } catch (err) {
    if (!ctx.valid()) return false;
    if (err.code !== 'LINK_STALE') throw err;
  }
  const [{ reconcile }] = await Promise.all([import('./reconcile.mjs'), ctx.api.stars('home')]);
  if (!ctx.valid()) return false;
  const { result, kept, review } = reconcile(base, draft, ctx.api.profile);
  const show = (candidate) => {
    if (!ctx.valid()) return;
    ctx.close();
    ctx.reopenDraft(candidate);
    if (candidate) toast('已合併至草稿，請確認後再儲存。');
    else toast('已載入最新設定');
  };
  ctx.sheet('另一台裝置已更新', [
    div(
      'st-content',
      note('本次修改尚未儲存。兩邊都改過的欄位以最新設定為準，不會自動開啟展示、配對或邀請。'),
      kept.length > 0 && card(el('b', '', '可保留的變更'), note(kept.join('、'))),
      review.length > 0 &&
        card(
          el('b', '', '請重新確認'),
          note(review.join('、')),
          note(
            '請確認衝突的內容與公開權限。合併時新增的興趣預設不展示、不配對，總數最多 ' +
              maxInterests +
              ' 項。',
          ),
        ),
      kept.length > 0 && primary('合併到草稿', () => show(result), 'clipboard-check'),
      soft('捨棄草稿並載入最新設定', () => show()),
      quiet('回到原稿', ctx.close),
    ),
  ]);
  return false;
}

// Keep each route's API stable for tabs running across a web update.
// The router preloads only the tools for the destination being opened.
export async function interests(ctx, options, pending) {
  const { renderPicker } = await import('./picker.mjs');
  if (ctx.valid()) return renderPicker(ctx, options, pending, saveProfile);
}
export async function editProfile(ctx, options, pending) {
  const { customize } = await import('./workshop.mjs');
  if (!ctx.valid()) return;
  const { api, main, preview } = ctx;
  const base = api.profile;
  const p = pending || clone(base);
  if (pending) ctx.changed(true);
  const label = input('獨立暱稱', p.alias, 20),
    bio = area('喜歡什麼樣的故事？', 120, p.intro),
    lang = input('例如日語、粵語', p.lang, 36),
    mbti = input('選填', p.mbti, 4);
  const look = div('st-profile-look'),
    symbolsBar = div('st-avatars'),
    covers = bar();
  const namePreview = el('h2'),
    bioPreview = note('');
  function previewText() {
    namePreview.textContent = label.value.trim() || '匿名旅人';
    bioPreview.textContent = bio.value.trim() || '寫一段小小的自我介紹';
  }
  function apply(key, value) {
    p[key] = value;
    change();
    show();
  }
  const edit = (key) => customize(ctx, key, p, (value) => apply(key, value));
  const clearRoom = quiet('移除小屋封面', () => apply('cover', tint(p.cover)), 'x');
  const show = () => {
    clearRoom.hidden = !rooms.read(p.cover);
    look.replaceChildren(...profilePicture(p), namePreview, bioPreview);
    look.className = profileClass(p.cover);
    symbolsBar.replaceChildren(
      ...symbols.map((g, i) =>
        selected('頭像 ' + (i + 1), p.symbol === i, () => apply('symbol', i), icon(g, 23)),
      ),
    );
    covers.replaceChildren(
      ...coverIds.map((name, i) => {
        const b = selected(
          '主題 ' + (i + 1),
          tint(p.cover) === i,
          () => apply('cover', recolor(p.cover, i)),
          tint(p.cover) === i ? icon('check', 15) : '',
        );
        b.className = 'st-cover ' + name;
        return b;
      }),
    );
  };
  function change() {
    ctx.changed(true);
  }
  label.oninput = bio.oninput = () => {
    change();
    previewText();
  };
  previewText();
  lang.oninput = mbti.oninput = change;
  show();
  const pref = (key, values, text) =>
    field(
      text,
      drop(text, opt(values), p[key], (v) => {
        p[key] = +v;
        change();
      }),
    );
  const gate = api.home.eligible && !preview;
  main.replaceChildren(
    ctx.heading('編輯靈魂檔案'),
    div(
      'st-content',
      look,
      card(
        el('h3', '', '形象與小屋'),
        div(
          'st-studio-links',
          soft('捏製頭像', () => edit('symbol'), 'palette'),
          soft('佈置小屋', () => edit('cover'), 'sparkles'),
        ),
        clearRoom,
        small('也可以用以下圖示取代頭像'),
        symbolsBar,
        small('主題色'),
        covers,
        note('不用上傳照片。匿名配對和語音房仍使用臨時身分。'),
      ),
      card(
        field('星友暱稱', label),
        field('簽名', bio),
        field('語言', lang),
        field('MBTI（選填）', mbti),
        note('僅在你開放的星友卡展示，MBTI 不用於計算相容性。'),
      ),
      card(
        el('h3', '', '交流偏好'),
        pref('goal', goals, '交流目的'),
        pref('method', methods, '聊天方式'),
        pref('style', styles, '互動風格'),
      ),
      card(
        el('h3', '', '展示與邀請'),
        gate &&
          check(
            '向' + (api.home.scope === 'age' ? '適齡星友' : '雙向好友') + '展示星友卡',
            p.discoverable,
            (v) => {
              p.discoverable = v;
              change();
            },
          ),
        gate &&
          check('接收星友邀請及匿名提問', p.requests, (v) => {
            p.requests = v;
            change();
          }),
        !gate && note('目前這份檔案只對自己可見。'),
        note(
          '開放的星友卡會顯示頭像、小屋、暱稱、簽名、語言、交流偏好及你指定的標籤。關閉展示會清除雙向的關注紀錄。',
        ),
        simpleTags(p.tags.filter((t) => t.show).map((t) => t.id)),
      ),
      div(
        'st-dock',
        quiet('取消', () => ctx.back()),
        primary(
          '儲存檔案',
          async () => {
            Object.assign(p, {
              alias: label.value.trim(),
              intro: bio.value.trim(),
              lang: lang.value.trim(),
              mbti: mbti.value.toUpperCase().trim(),
            });
            if (p.discoverable && !p.alias) return toast('請為星友卡設定獨立暱稱');
            if (p.mbti && !/^[EI][NS][TF][JP]$/.test(p.mbti)) return toast('請確認 MBTI 或留空');
            if ([p.alias, p.intro, p.lang].some((text) => risky(text, true)))
              return toast('請勿留下聯絡方式或敏感資訊');
            if (await saveProfile(ctx, base, p)) {
              ctx.changed(false);
              ctx.replace('me');
              toast(preview ? '已儲存至本機示範' : '已更新靈魂檔案');
            }
          },
          'check',
        ),
      ),
    ),
  );
}
