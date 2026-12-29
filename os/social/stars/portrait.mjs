// Original vector parts. Only integer indices select source-controlled shapes.
// The catalogue values cannot inject a URL, a name, free text or user SVG.
import { faces, hairColors, skinColors } from './outfit.mjs';
const dark = '#403347';
function back(style, main, shade) {
  const hair = [
    'M35 88Q11 139 27 155L27 144Q52 183 101 165Q158 181 178 145L177 156Q192 134 170 82Z',
    'M31 73Q22 108 25 149Q44 169 80 170L100 152L129 167Q170 165 178 146Q180 109 166 58Z',
    'M34 64Q22 94 20 144Q19 170 6 183L24 179L18 193Q90 212 160 185L180 194L178 183L195 186Q179 163 178 132Q173 80 160 66Z',
    'M29 77Q13 131 38 151L40 144Q60 168 100 155Q165 177 173 98L164 61Z',
    'M30 76Q13 119 34 146L37 137L48 151Q142 162 158 142L165 146Q162 135 173 118L178 126Q187 89 167 64Z',
  ][style];
  const bun = `<ellipse cx="44" cy="45" rx="31" ry="29" fill="${main}" stroke="${shade}" stroke-width="3"/>
    <path fill="none" d="M16 44C20 23 46 20 57 35M28 24C56 12 81 47 58 62" stroke="${shade}" opacity=".66" stroke-width="3"/>
    <path d="M26 38Q42 29 49 37" fill="none" stroke="white" stroke-width="5" opacity=".34"/>
    <path d="M23 55L59 41L50 60Z" fill="#ffcf93"/>`;
  return `${style === 3 ? bun + '<g transform="translate(200) scale(-1 1)">' + bun + '</g>' : ''}
    <path d="${hair}" fill="${shade}" stroke="${dark}" stroke-width="2.2"/>`;
}
const necklines = [
  '<path fill="#7293ce" d="M45 191Q17 151 78 155L100 187L126 155Q183 155 155 194L137 213H56Z"/><path fill="#c5dcf6" d="M28 204Q25 179 68 166L100 180L132 166Q175 178 173 204Z"/><path d="M45 175Q69 175 97 199M154 175Q133 175 103 199M76 184V210M125 184V207" stroke="#819ac8" fill="none" stroke-width="3"/>',
  '<path fill="#b17966" d="M22 210Q38 155 97 171Q158 159 179 210Z"/><path d="M52 171Q44 165 57 157Q93 175 145 157Q159 167 147 178Q153 182 143 193Q87 203 56 190Q46 180 52 171Z" fill="#ffe6b9"/><path d="M54 172Q80 193 149 177M65 184Q70 181 94 178" stroke="#dcb68d" fill="none" stroke-width="3"/>',
  '<path fill="#b69dd9" d="M16 210Q31 164 87 167L100 181L116 167Q164 163 185 210Z"/><path fill="#fcf4ff" d="M80 159L100 178L119 159L132 181L113 184L100 204L87 184H67Z"/><path d="M100 182L83 177L84 193L100 188L117 194L118 176Z" fill="#845592"/>',
  '<path fill="#75b7b2" d="M15 210Q27 176 70 167L100 179L136 167Q166 173 185 210Z"/><path fill="#d9eee0" d="M70 160Q100 184 130 160L138 176Q98 207 63 175Z"/><path d="M64 193L73 201L82 194L90 201M113 196L122 202L132 193L141 197" fill="none" stroke="#d9eee0" stroke-width="4"/>',
];
function eye(kind) {
  const shades = [
    ['#814e43', '#fcbd60'],
    ['#374c7b', '#88c9ff'],
    ['#235f69', '#67dfcd'],
  ];
  if (kind === 3)
    return `<path d="M52 113Q66 92 80 111M54 111L48 106M56 108L54 104" fill="none" stroke="${dark}" stroke-width="4.7"/>`;
  const [iris, shine] = shades[kind];
  return `<path d="M50 112Q50 93 67 95Q84 96 82 114Q82 128 66 128Q50 128 50 112Z" fill="white"/>
    <ellipse cx="67" cy="110" rx="13.3" ry="17.5" fill="${iris}"/>
    <path d="M55 112Q69 121 79 110Q78 127 67 127Q56 126 55 112Z" fill="${shine}"/>
    <ellipse cx="67" cy="108" rx="7" ry="11" fill="#2a243a"/>
    <path d="M49 109C48 91 77 87 82 105M55 98L48 94M59 96L56 91" stroke="${dark}" stroke-width="4.3" fill="none"/>
    <ellipse cx="61" cy="103" rx="5" ry="5.9" fill="white"/>
    <circle cx="73" cy="117" r="2.5" fill="white"/>
    <path fill="none" stroke="#fff9d9" stroke-width="2" d="M61 121L64 123"/>`;
}
function bangs(style, colour) {
  const [main, shade, light] = hairColors[colour];
  const outline = [
    'M31 117L25 104L21 111Q14 60 47 36L34 37Q53 19 78 20Q79 10 106 9L97 17Q154 8 177 71Q186 83 176 109L170 97L166 126Q160 115 156 89Q127 88 104 60Q104 81 117 92Q89 93 77 64Q70 83 40 96Q39 120 46 137Q35 130 31 117Z',
    'M30 145Q21 110 25 82Q26 20 93 16Q170 10 175 85Q178 136 165 151L151 142L155 86Q142 88 127 87L116 57L119 87Q90 91 66 88L67 68L58 87L45 86L47 142Z',
    'M26 168Q18 130 25 74Q33 14 97 17Q160 5 175 78Q189 153 169 175L162 169Q163 123 150 91Q123 79 114 56Q106 75 80 83Q91 73 94 65Q78 86 53 90Q42 107 40 140L40 160Z',
    'M31 115Q18 66 43 37Q76 4 126 19Q178 31 174 95L166 119Q166 91 152 84Q123 80 103 56Q99 78 109 90Q83 83 79 66Q70 81 43 88Q39 103 42 127Z',
    'M28 116Q12 100 21 86L11 87Q18 73 23 62L16 65Q31 31 65 26L54 16Q72 14 87 17L81 8Q117 4 130 23L144 14L141 24Q161 25 176 58L187 55L180 68L188 78L181 79Q186 105 169 117L152 86L130 81L121 64Q121 77 107 91L96 70Q91 85 67 91L73 73L49 89L52 78Q33 94 28 116Z',
  ][style];
  const line = [
    'M69 42Q70 72 40 86M104 60Q96 50 96 39M120 43Q125 68 151 77M78 64L77 52',
    'M50 46Q42 61 45 85M78 39Q72 67 78 87M126 43Q135 63 137 84M145 48L155 85M95 66V89',
    'M112 37Q96 59 75 64M77 26Q50 46 43 76M122 39Q132 69 152 78M151 87Q161 78 166 120',
    'M68 40Q62 65 49 76M94 26Q86 54 95 74M120 47Q127 71 149 77M79 66L77 44',
    'M48 42L36 63L51 56M91 28Q90 54 76 63M127 35Q142 43 147 57L149 52Q154 57 158 71M110 43L103 67',
  ][style];
  return `<path d="${outline}" fill="${main}" stroke="${shade}" stroke-width="2.9"/>
  <path d="${line}" stroke="${shade}" opacity=".56" fill="none" stroke-width="2.5"/>
  <path fill="${light}" opacity=".8" d="M38 64Q51 33 92 30L79 37L82 41L63 50L61 46Q49 52 38 64ZM114 30L122 29Q139 32 149 46L135 40L134 44Z"/>
  <path d="M50 58L57 54M83 34L88 33" stroke="white" stroke-width="3.5" opacity=".7" fill="none"/>`;
}
function accessory(which) {
  if (which === 1)
    return '<g stroke="#754659" fill="none" stroke-width="3.4"><circle cx="66" cy="111" r="24"/><circle cx="134" cy="111" r="24"/><path d="M90 110Q100 105 110 110M42 108L34 103M158 108L166 103"/><path stroke="white" opacity=".7" d="M49 101L57 94M118 99L126 93"/></g>';
  if (which === 2)
    return '<g stroke="#b57052" stroke-width="1.5"><path fill="#fff1b5" d="M147 52L151 61L161 63L154 70L154 81L145 75L135 79L138 69L132 61L142 61Z"/><path fill="#fff3cf" d="M156 83Q170 83 168 69Q179 73 173 83Q165 91 156 83Z"/></g>';
  if (which === 3)
    return '<path d="M22 98C8 -21 190 -21 178 98" fill="none" stroke="#343355" stroke-width="9"/><path d="M20 85C20 -18 186 -18 180 85" fill="none" stroke="#c7dfff" stroke-width="4"/><g fill="#40476f" stroke="#272742" stroke-width="3"><rect x="15" y="87" rx="10" width="22" height="50"/><rect x="163" y="87" rx="10" width="22" height="50"/></g><g fill="#96b0de" stroke="#e0f2ff" stroke-width="3"><rect x="12" y="95" rx="6" width="13" height="33"/><rect x="175" y="95" rx="6" width="13" height="33"/></g>';
  return '';
}
export function faceArt(id) {
  const parts = faces.read(id);
  if (!parts) return null;
  const [style, colour, tone, eyes, mood, outfit, extra] = parts;
  const [skin, tan, blush] = skinColors[tone];
  const expression = [
    '<path d="M92 137Q100 144 108 137" stroke="#5e303b" stroke-width="3" fill="none"/>',
    '<path d="M88 135Q100 138 112 135Q110 150 100 150Q90 150 88 135Z" fill="#9b4555" stroke="#652d41" stroke-width="2"/><path fill="#ffabb3" d="M93 144Q99 140 107 144Q102 152 93 144Z"/>',
    '<ellipse cx="100" cy="141" rx="6" ry="7" fill="#a04455" stroke="#632d42" stroke-width="2"/><path d="M97 144H103" stroke="#faa6ac" stroke-width="2"/>',
  ][mood];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.setAttribute('class', 'st-drawn-face');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', faces.describe(parts));
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const eyeside = `<path d="M54 84Q65 80 78 85" fill="none" stroke="${hairColors[colour][1]}" stroke-width="3.5"/>
  ${eye(eyes)}
  <ellipse cx="54" cy="129" rx="16" ry="7" fill="${blush}" opacity=".38"/>
  <path d="M45 130L49 126M53 131L57 127M61 132L65 128" fill="none" stroke="${blush}" stroke-width="2.1" opacity=".7"/>`;
  svg.innerHTML = `${back(style, ...hairColors[colour])}
 <path d="M81 150L80 169Q100 193 120 169L119 150Z" fill="${tan}" stroke="${tan}" stroke-width="2"/>
 <g stroke="${dark}" stroke-width="2.15">${necklines[outfit]}</g>
 <g fill="${skin}" stroke="${tan}" stroke-width="2"><circle cx="37" cy="115" r="13"/><circle cx="163" cy="115" r="13"/></g>
 <path d="M34 93Q34 36 100 37Q166 37 166 93L162 121Q157 153 114 164Q100 169 86 164Q43 153 38 121Z" fill="${skin}" stroke="${tan}" stroke-width="2.3"/>
 <path d="M36 89Q42 42 100 36Q147 31 165 89L145 81Q129 89 109 74L113 86Q54 80 36 105Z" fill="${tan}" opacity=".3"/>
 ${eyeside}<g transform="translate(200 0) scale(-1 1)">${eyeside}</g>
 <path d="M99 124L101 125" stroke="${tan}" stroke-width="3"/>
 ${expression}${bangs(style, colour)}${accessory(extra)}`;
  return svg;
}
