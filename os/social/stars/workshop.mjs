import { div, span, button, primary, icon } from '../ui.mjs';
import { portrait, note, selected, tick } from './ui.mjs';
import { cottage } from './cottage.mjs';
import {
  faceParts,
  faces,
  faceDefault,
  roomParts,
  rooms,
  roomDefault,
  tint,
  skinColors,
  hairColors,
  hues,
} from './outfit.mjs';

// Draft only. Closing the sheet leaves both the editor and stored profile untouched.
export function customize(ctx, key, profile, done) {
  const isFace = key === 'symbol';
  const parts = isFace ? faceParts : roomParts;
  const codec = isFace ? faces : rooms;
  const defaults = isFace ? faceDefault : [tint(profile.cover), ...roomDefault.slice(1)];
  let values = codec.read(profile[key]) || [...defaults],
    section = 0;
  const history = [];
  const visual = div('st-try-on' + (isFace ? ' face' : ' room'));
  const changePart = (index) => values.map((v, n) => (n === section ? index : v));
  const choices = div('st-patterns');
  const undo = button(
    'quiet',
    '復原上一步',
    () => {
      if (history.length) values = history.pop();
      render(true);
    },
    icon('chevron-left', 16),
    '復原',
  );
  const shuffle = button(
    'quiet',
    '隨機搭配',
    () => {
      update(
        parts.map((row, i) => {
          const count = row.length - 1;
          return (values[i] + 1 + Math.floor(Math.random() * (count - 1))) % count;
        }),
        true,
      );
    },
    icon('refresh-cw', 16),
    '隨機搭配',
  );
  const tabs = parts.map(([name], n) =>
    selected(name, n === section, () => {
      section = n;
      render(true);
    }),
  );
  const tabbar = div('st-parts' + (isFace ? ' face' : ''), tabs);
  tabbar.setAttribute('role', 'group');
  tabbar.setAttribute('aria-label', isFace ? '頭像細節' : '小屋細節');
  function update(next, all = false) {
    if (values.every((x, i) => x === next[i])) return;
    if (history.length >= 30) history.shift();
    history.push(values);
    values = next;
    render(all);
  }
  function render(rebuild = false) {
    const id = codec.write(values);
    visual.replaceChildren(isFace ? portrait(id, profile.cover) : cottage(id));
    undo.disabled = !history.length;
    tabs.forEach((b, i) => tick(b, i === section));
    if (!rebuild) {
      Array.from(choices.children).forEach((b, i) => tick(b, i === values[section]));
      return;
    }
    const [name, ...options] = parts[section];
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', name + '款式');
    const palette = isFace ? [null, hairColors, skinColors][section] : section === 0 ? hues : null;
    choices.className = 'st-patterns' + (!palette && !isFace ? ' scenes' : '');
    choices.replaceChildren(
      ...options.map((label, index) => {
        const next = changePart(index);
        let thumbnail;
        if (palette) {
          thumbnail = span('st-paint');
          thumbnail.style.backgroundColor = isFace ? palette[index][0] : palette[index];
        } else {
          thumbnail = isFace ? portrait(faces.write(next), profile.cover) : cottage(rooms.write(next));
        }
        thumbnail.setAttribute('aria-hidden', 'true');
        return selected(
          name + ' · ' + label,
          index === values[section],
          () => {
            // Preserve any updates to other sections since this button was created.
            update(changePart(index));
          },
          [thumbnail, span('', label)],
        );
      }),
    );
  }
  render(true);
  ctx.sheet(isFace ? '捏製頭像' : '佈置小屋', [
    div(
      'st-studio',
      visual,
      div('st-toolstrip', undo, shuffle),
      tabbar,
      choices,
      note(
        ctx.preview
          ? '套用後，請在檔案頁按「儲存檔案」留在本機。'
          : '套用後，請在檔案頁按「儲存檔案」同步到其他裝置。',
      ),
      primary(
        isFace ? '套用頭像' : '套用小屋',
        () => {
          if (!ctx.valid()) return;
          ctx.close();
          done(codec.write(values));
        },
        'check',
      ),
    ),
  ]);
}
