// Layered, local illustrations only. A preset cannot supply any SVG markup.
import { rooms, hues } from './outfit.mjs';

let instance = 0;
const shades = ['#7f99c6', '#9688be', '#679eab', '#bf879d', '#77a597', '#bd8c6a'];
const woods = ['#b78775', '#916c72', '#754e61'];
const white = '#fff7e9';
const disk = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const rect = (x, y, w, h, fill, r = 0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const group = (x, y, art, scale = 1) => `<g transform="translate(${x} ${y}) scale(${scale})">${art}</g>`;
const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const line = (d, color, width = 2) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const gradient = (id, a, b) =>
  `<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const shade = (x, y, rx, ry) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#4f405e" opacity=".17"/>`;
const spark = (x, y, r) => group(x, y, path('M0 -8 Q1 -1 7 0 Q1 1 0 8 Q-1 1 -7 0 Q-1 -1 0 -8', '#fff8c4'), r);
const stars =
  repeat(40, (i) => disk(180 + ((i * 73) % 237), 18 + ((i * 53) % 132), (i % 4) * 0.38 + 0.65, '#fff4d2')) +
  spark(350, 61, 0.83) +
  spark(280, 83, 0.6) +
  spark(237, 67, 0.9);
const moon = disk(315, 59, 17, '#fff3bc') + disk(322, 53, 15, '#6269aa');
function view(index) {
  const cloud = path('M0 0Q7 -6 24 -4 Q39 -29 60 -10 Q75 -15 84 -5 L112 0Z', '#fff9f0');
  switch (index) {
    case 0:
      return (
        group(168, 65, cloud) +
        group(325, 83, cloud, 0.9) +
        disk(280, 78, 20, '#fff5b5') +
        path('M175 99 L252 82 L280 110 L323 110 L384 78 L444 110 V153H175Z', '#b6bdd2') +
        path('M173 82 Q227 101 271 108 Q305 133 410 94 L441 124H173Z', '#85a5ba') +
        rect(178, 114, 252, 70, '#82c8df') +
        line(
          'M242 119H295M263 124H305M279 131H291M252 138H281M316 135H349M369 128H406M184 138H235',
          '#fff2cc',
          3,
        ) +
        path('M337 127 L337 101 L320 127Z M340 103 V127 H351Z', white) +
        path('M316 130H355L348 136H323Z', woods[1])
      );
    case 1:
      return (
        disk(333, 68, 21, '#fff7ce') +
        group(243, 61, cloud, 0.65) +
        path('M175 128L235 97L259 105L300 63L368 110L420 95V162H175Z', '#afa2cb') +
        path('M273 90 L300 63 L336 88 L309 81L303 89 L296 79Z', '#fff5fe') +
        path('M172 84Q247 131 285 116T440 91V161H172Z', '#7c9bb9') +
        path('M162 114Q258 108 288 136Q361 107 445 115V164H170Z', '#82b7ad') +
        line('M198 156L217 103L237 81 M216 109 L247 106 M397 151L380 101L365 89', '#925e77', 6) +
        repeat(42, (i) =>
          disk(
            i < 21 ? 177 + ((i * 49) % 84) : 354 + ((i * 29) % 81),
            60 + ((i * 59) % 48),
            7 + (i % 12),
            ['#f3a2bb', '#ffb8ce', '#ffdedb'][i % 3],
          ),
        ) +
        repeat(10, (i) => disk(231 + ((i * 47) % 154), 84 + ((i * 19) % 62), 2.3, '#fecee0'))
      );
    case 2:
      return (
        stars +
        moon +
        line('M243 84L270 58M262 114L293 83M355 111L373 93', '#c3edff', 2) +
        spark(242, 85, 0.7) +
        path('M177 143L247 105L271 123L312 101L354 128L405 104L432 154H177Z', '#5b6499') +
        path('M175 115Q260 139 283 138T423 121V153H175Z', '#424e80') +
        repeat(28, (i) => disk(188 + ((i * 67) % 214), 134 + ((i * 11) % 16), 1.3, '#ffe4a0'))
      );
    default:
      return (
        stars +
        disk(273, 79, 25, '#ffdd9c') +
        line('M253 89H299M265 96H292', '#fbb4bc', 2) +
        repeat(13, (i) => {
          const x = 177 + i * 19,
            y = 75 + ((i * 61) % 57);
          return (
            rect(x, y, 20, 155 - y, i % 2 ? '#696ca3' : '#53639c') +
            rect(x + 4, y - 5, 12, 6, '#6168a0') +
            line(`M${x + 9} ${y}v-15`, '#66699b') +
            rect(x + 1, y + 2, 18, 2, ['#9affff', '#ff9cd7', '#fff0c3'][i % 3]) +
            repeat(18, (j) =>
              (i * 3 + j) % 5
                ? rect(
                    x + 3 + (j % 3) * 5,
                    y + 7 + Math.floor(j / 3) * 9,
                    3,
                    5,
                    ['#ffbcce', '#a4f5ff', '#f6e4b9', '#878cca'][j % 4],
                  )
                : '',
            )
          );
        }) +
        path('M178 142L226 132L288 147L366 130L440 147V157H178Z', '#384773')
      );
  }
}
function windowArt(id, scene, tone) {
  const arch = 'M182 157V87Q183 21 300 21Q417 21 418 87V157Z';
  const curtain =
    path(
      'M153 -5H238Q222 47 181 108Q201 144 194 199Q161 211 137 196Q144 158 161 108Q136 48 153 -5Z',
      shades[tone],
    ) +
    path(
      'M151 -5H221Q211 50 174 107Q187 148 181 196L164 192L148 197Q153 147 164 109Q142 77 151 -5Z',
      hues[tone],
    ) +
    line('M164 -5Q153 54 169 96M203 -1Q196 58 174 89M171 122Q173 157 165 186', '#fff4fa', 3) +
    rect(155, 103, 30, 9, '#f3c287', 4);
  return (
    `<defs><clipPath id="${id}-bay"><path d="${arch}"/></clipPath></defs>` +
    line(arch, '#99778b', 19) +
    line(arch, '#fff9e8', 13) +
    `<g clip-path="url(#${id}-bay)">${path(arch, 'url(#' + id + '-sky)')}${view(scene)}${path('M208 151L323 -10H353L242 151ZM338 155L432 11H454L363 155Z', '#ffffff22')}</g>` +
    line('M242 32V156M361 32V156M181 90H417', white, 6) +
    rect(172, 157, 256, 11, '#a77a77', 4) +
    rect(170, 151, 260, 10, white, 4) +
    curtain +
    `<g transform="translate(600) scale(-1 1)">${curtain}</g>`
  );
}
function plant(color) {
  return (
    line('M0 0Q-6 -25 0 -47M0 -17L15 -36M0 -10L-15 -29', '#497d75', 3) +
    path(
      'M0 -41Q-15 -51 -6 -60Q5 -56 0 -41M4 -19Q7 -42 25 -42Q24 -24 4 -19M-4 -11Q-23 -11 -24 -35Q-4 -35 -4 -11',
      '#63a38c',
    ) +
    path('M-2 -29Q-23 -33 -21 -49Q-5 -49 -2 -29M1 -4Q2 -23 22 -22Q22 -5 1 -4', '#99c994') +
    path('M-17 -5H17L11 20H-11Z', color) +
    rect(-19, -9, 38, 8, white, 3) +
    line('M-7 4H7', '#fff2ce', 3)
  );
}
function books() {
  return repeat(
    5,
    (i) =>
      rect(
        i * 11,
        -36 + (i % 3) * 4,
        10,
        36 - (i % 3) * 4,
        ['#909dc1', '#e5a0a2', '#ffda98', '#8cc9bb', '#d7b4dc'][i],
        2,
      ) + rect(i * 11 + 1, -11, 8, 3, white),
  );
}
function vinyl(x, y, r) {
  return (
    disk(x, y, r, '#444365') +
    disk(x, y, r * 0.83, '#615988') +
    disk(x, y, r * 0.7, '#353857') +
    disk(x, y, r * 0.35, '#ffbb98') +
    disk(x, y, 2, white)
  );
}
function shelf(choice, tone) {
  const art = [
    books() +
      rect(61, -54, 43, 54, woods[0], 2) +
      rect(65, -49, 35, 44, white) +
      disk(86, -37, 7, '#fbba85') +
      path('M69 -21L79 -34L96 -14H69Z', '#9aabc7') +
      path('M76 -14L92 -25L96 -20V-14Z', '#6aa595'),
    rect(1, -61, 62, 61, '#f9d29e', 3) + vinyl(32, -30, 26) + group(88, -10, plant('#e39396'), 0.6),
    rect(26, -68, 18, 12, woods[0], 3) +
      path('M24 -59H47V-47C78 -36 61 -8 53 0H15C5 -11 0 -39 24 -47Z', '#def6e6') +
      group(34, -12, plant('#c98c7b'), 0.64) +
      spark(50, -34, 0.54) +
      group(86, -7, plant('#aa8fc9'), 0.5),
    rect(2, -64, 80, 64, woods[1], 3) +
      rect(6, -60, 72, 56, '#50477a', 2) +
      disk(42, -32, 15, hues[tone]) +
      line('M20 -16Q67 -46 67 -44Q71 -37 39 -23Q25 -16 20 -16', '#ffd48e', 3) +
      spark(20, -45, 0.73) +
      spark(61, -18, 0.7) +
      spark(55, -47, 0.65) +
      rect(88, -39, 12, 39, '#faacb3', 2),
  ][choice];
  return (
    group(20, 114, art) +
    rect(9, 120, 129, 7, '#a67e86', 3) +
    rect(9, 113, 129, 10, '#ffdea6', 3) +
    line('M30 126V137L44 126M123 126V137L109 126', woods[0], 4)
  );
}

function corner(index, tone) {
  const base =
    rect(6, 142, 135, 18, woods[0], 4) +
    rect(0, 139, 147, 11, '#ffe0ae', 5) +
    rect(10, 158, 10, 51, woods[1], 3) +
    rect(122, 158, 10, 51, woods[1], 3);
  const lamp =
    line('M13 206V83Q13 54 39 54V70', woods[2], 5) +
    disk(39, 76, 14, '#fff7c4') +
    path('M10 75L23 43H55L68 75Z', '#fbd399') +
    line('M28 49L19 69M38 49V70M47 49L56 69', '#ffefc4', 3) +
    rect(0, 199, 29, 9, woods[2], 4);
  const chair =
    rect(30, 150, 10, 60, woods[2], 4) +
    rect(112, 150, 10, 60, woods[2], 4) +
    rect(24, 98, 105, 93, shades[tone], 25) +
    rect(29, 103, 95, 68, hues[tone], 20) +
    rect(17, 169, 118, 26, shades[tone], 11) +
    rect(17, 164, 118, 19, hues[tone], 10) +
    rect(13, 144, 25, 46, shades[tone], 12) +
    rect(115, 144, 25, 46, shades[tone], 12) +
    path('M52 122 Q76 126 92 122 Q98 143 92 164 Q71 160 53 163 Q59 140 52 122', '#fff1d1') +
    spark(73, 142, 1.15) +
    disk(72, 142, 5, '#ecaa83');
  switch (index) {
    case 0:
      return lamp + chair;
    case 1:
      return (
        base +
        rect(43, 65, 80, 57, '#4b4469', 6) +
        rect(49, 71, 68, 44, '#7374ad', 3) +
        path('M50 105L78 86L89 97L101 84L116 102V114H50Z', '#b2b7e3') +
        disk(68, 83, 8, '#fde6ae') +
        rect(78, 120, 11, 14, woods[2]) +
        rect(61, 132, 45, 7, woods[1], 3) +
        rect(115, 114, 22, 24, '#ffcc91', 4) +
        line('M119 113L116 94M127 113V91M132 113L139 92', woods[1], 4) +
        group(23, 129, plant('#ed918d'), 0.53) +
        group(79, 201, books(), 0.7)
      );
    case 2:
      return (
        base +
        rect(8, 66, 54, 72, '#534364', 5) +
        disk(35, 113, 19, '#2f3451') +
        disk(35, 113, 10, shades[tone]) +
        disk(35, 82, 9, '#e9b49f') +
        rect(67, 121, 73, 18, '#f79c92', 4) +
        vinyl(102, 91, 31) +
        line('M132 124L132 100L114 105', '#f2d28e', 5) +
        group(44, 193, books(), 0.8) +
        line('M87 46V21L116 16V38M87 27L116 22', white, 4) +
        disk(81, 46, 6, white) +
        disk(110, 39, 6, white)
      );
    default:
      return (
        lamp +
        rect(27, 166, 9, 42, woods[1], 4) +
        rect(124, 166, 9, 42, woods[1], 4) +
        rect(18, 156, 126, 18, '#bf846c', 7) +
        rect(15, 154, 133, 12, '#ffdbb4', 6) +
        group(116, 140, plant('#df8c85'), 0.86) +
        disk(56, 139, 11, white) +
        disk(56, 139, 7, '#b48480') +
        rect(30, 127, 25, 27, white, 6) +
        rect(33, 130, 19, 4, '#936259', 2) +
        line('M40 115Q34 110 40 103M50 120Q44 115 50 108', white, 2.4) +
        rect(66, 145, 31, 8, '#9f917c', 4) +
        rect(72, 137, 19, 8, '#fff5db', 4)
      );
  }
}
function companion(index) {
  const eyes =
    disk(-10, -35, 2.7, '#594253') +
    disk(10, -35, 2.7, '#594253') +
    disk(-15, -30, 3, '#f6a3a0') +
    disk(15, -30, 3, '#f6a3a0') +
    line('M-4 -30Q0 -26 4 -30', '#594253');
  const fur = index === 0 ? '#f6ac6b' : '#ffeff3';
  const ears =
    index === 0
      ? path('M-23 -39L-23 -62L-5 -51L5 -51L24 -62L23 -38Z', fur) +
        path('M-20 -45V-56L-12 -50M20 -45V-56L12 -50', '#ef9199')
      : rect(-17, -78, 14, 42, fur, 7) +
        rect(4, -78, 14, 42, fur, 7) +
        rect(-13, -73, 6, 29, '#ffbfba', 5) +
        rect(8, -73, 6, 29, '#ffbfba', 5);
  switch (index) {
    case 0:
    case 1:
      return (
        (index === 0 ? line('M10 -8Q47 -1 38 -23', '#df8e5f', 10) : disk(19, -9, 9, white)) +
        rect(-18, -32, 36, 31, fur, 13) +
        rect(-9, -25, 18, 24, white, 7) +
        ears +
        rect(-24, -55, 48, 36, fur, 17) +
        rect(-18, -7, 14, 7, white, 4) +
        rect(4, -7, 14, 7, white, 4) +
        (index === 0
          ? line('M0 -54V-47M-7 -53L-6 -49M7 -53L6 -49', '#d67c51', 3) +
            line('M-32 -33L-21 -32M-32 -27L-21 -29M32 -33L21 -32M32 -27L21 -29', '#765167', 1.5)
          : '') +
        eyes
      );
    case 2:
      return group(0, -25, plant('#e49e7c'), 1.3);
    default:
      return (
        rect(-17, -32, 34, 32, '#b5c4f5', 9) +
        rect(-11, -16, 22, 9, white, 4) +
        line('M0 -67V-55M-21 -39H-30M21 -39H30', '#8782b6', 7) +
        disk(0, -68, 6, '#ff9ba9') +
        rect(-26, -57, 52, 37, white, 13) +
        rect(-21, -51, 42, 26, '#445078', 9) +
        rect(-12, -44, 6, 13, '#8deedc', 3) +
        rect(6, -44, 6, 13, '#8deedc', 3)
      );
  }
}
export function cottage(id) {
  const parts = rooms.read(id);
  if (!parts) return null;
  const [tone, scene, collection, furniture, pet] = parts;
  const root = 'st-cottage-' + ++instance;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 600 252');
  svg.setAttribute('class', 'st-cottage');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', rooms.describe(parts));
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const sky = [
    ['#82caf5', '#ffede2'],
    ['#a2caff', '#ffd5cb'],
    ['#343974', '#aaa6e6'],
    ['#393474', '#fe9ecc'],
  ][scene];
  const height = (x) => 11 + 25 * Math.sin((x / 300) * Math.PI) ** 2;
  const string = 'M0 11' + repeat(60, (i) => ' L' + (i + 1) * 10 + ' ' + height((i + 1) * 10).toFixed(2));
  const glow = repeat(17, (i) => {
    const x = 12 + i * 36,
      y = height(x) + 2;
    return (
      disk(x, y, 8, '#ffe9ab66') + disk(x, y, 4, '#fff5bd') + (i % 4 === 1 ? spark(x, y + 13, 0.85) : '')
    );
  });
  const floor =
    rect(0, 184, 600, 68, '#e3b69f') +
    line('M0 200H600M0 220H600M0 245H600', '#b78c8a', 1.5) +
    repeat(10, (i) => line(`M${30 + i * 60} 184L${-70 + i * 84} 252`, '#ba8e8a', 1.5)) +
    rect(0, 175, 600, 13, white) +
    rect(0, 185, 600, 4, '#c69080') +
    `<ellipse cx="295" cy="229" rx="200" ry="29" fill="${hues[tone]}" stroke="${white}" stroke-width="6"/>` +
    shade(102, 217, 95, 11) +
    shade(509, 206, 82, 11) +
    shade(143, 222, 46, 8);
  svg.innerHTML = `<defs>${gradient(root + '-wall', hues[tone], '#fff0df')}${gradient(root + '-sky', ...sky)}</defs>
 ${rect(0, 0, 600, 252, 'url(#' + root + '-wall)')}
 ${repeat(30, (i) => rect(i * 20, 0, 3, 189, '#ffffff30'))}
 ${floor}${windowArt(root, scene, tone)}${shelf(collection, tone)}
 ${group(445, 0, corner(furniture, tone))}
 ${group(47, 192, plant('#d28276'), 1.55)}
 ${group(143, 222, companion(pet))}
 ${line(string, '#927488', 2)}
 ${glow}`;
  return svg;
}
