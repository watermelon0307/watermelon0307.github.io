// Four original, portable stage illustrations. Paths and paint are local
// constants. A role never supplies URLs, markup or arbitrary CSS.
import {h} from '../shared/markup.mjs';
const brass='#f1c875',line='#312844',ivory='#fff2d0';
function face(mood){
  const calm=mood==='relaxed'||mood==='happy',sad=mood==='sad',cross=mood==='angry',wide=mood==='surprised';
  const brow=sad||mood==='shy'?'M-44 -18q12 -2 18 -10':cross?'M-46 -28l21 11':'M-45 -21q11 -6 19 -2';
  const mouth=wide?'M-5 19a5 7 0 1 0 10 0a5 7 0 1 0-10 0':mood==='happy'?'M-11 15Q0 21 11 15Q1 39 -11 15':
    cross||sad?'M-9 23q9 -7 18 0':mood==='think'?'M-6 18l11 1':'M-8 17q8 8 16 0';
  return h`<g class="expression" stroke="${line}" stroke-linecap="round" fill="none">
    ${[-1,1].map(side=>h`<g transform="scale(${side} 1)">
      <ellipse cx="-46" cy="12" rx="12" ry="6" fill="#f88670" opacity="${mood==='shy'?.85:.41}" stroke="none"/>
      <path d="M-51 13l2 -4m4 4 2 -4" stroke="#ffd4a8" stroke-width="2"/>
      <path d="${brow}" stroke-width="3.6"/>
      ${calm?h`<path d="M-47 0q10 -13 21 0" stroke-width="5"/>`:h`<g transform="translate(-35 -3)">
        <ellipse rx="${wide?11:9}" ry="${wide?15:13}" fill="#27213c" stroke-width="2"/>
        <ellipse cy="4" rx="7.2" ry="8.5" fill="#527883" stroke="none"/>
        <ellipse cx="1" cy="0" rx="5.7" ry="9" fill="#1f2540" stroke="none"/>
        <circle cx="${side*4}" cy="-6" r="4" fill="#fff" stroke="none"/>
        <circle cx="${-side*2}" cy="7" r="1.8" fill="#f9dc91" stroke="none"/>
        <path d="M-13 -11q5 2 11 -1" stroke-width="3"/>
      </g>`}
      ${sad&&h`<path d="M-47 10q-8 10 -1 11q8 0 1 -11Z" fill="#a6e6ff" stroke-width="1"/>`}
    </g>`)}
    <path d="${mouth}" stroke-width="3.4" fill="${wide||mood==='happy'?'#db786c':'none'}"/>
  </g>`;
}
const star=(x,y,k=1)=>h`<path transform="translate(${x} ${y}) scale(${k})"
  d="M0 -13Q1 -1 10 0Q1 1 0 13Q-1 1 -10 0Q-1 -1 0 -13" fill="${ivory}" stroke="none"/>`;
function keeper(mood) {
  return h`<g stroke="${line}" stroke-width="4.5" stroke-linejoin="round">
    <path d="M64 105C37 143 58 171 33 193Q62 196 61 186L56 203Q107 209 136 174Q162 203 216 190Q201 182 207 159L200 76Z" fill="#50405c"/>
    <path d="M64 313L69 240Q79 191 123 189Q185 179 199 243L205 313" fill="#273652"/>
    <path d="M115 187L72 202L56 260L36 245L51 213Q73 180 115 187M155 192Q193 184 225 239L205 261L185 245L197 307L141 307Z" fill="#3a4d72"/>
    <path d="M87 231L77 305M178 230L187 305M126 223L130 305" stroke-width="3" fill="none"/>
    <path d="M77 272L122 257L113 303H85ZM155 247L178 253L174 266L151 260Z" fill="#2c3653"/>
    ${[249,278].map(y=>h`<circle cx="139" cy="${y}" r="5" fill="${brass}" stroke-width="2"/>`)}
    <path d="M94 282L187 202L196 217L100 300Z" fill="#a56445"/>
    <path d="M106 220L91 267L112 279L127 223Z" fill="#ee704e"/>
    <path d="M75 184Q95 174 136 182Q196 179 191 204Q189 226 128 233Q71 227 75 184Z" fill="#e25f54"/>
    <path d="M85 195Q126 221 175 199" fill="none" stroke="#ffaf69" stroke-width="6"/>
    <path d="M63 286L34 220L39 203L54 211L82 276Z" fill="#55c3de"/>
    <path d="M34 220L39 203L54 211L52 219L41 219L38 226Z" fill="${ivory}" stroke-width="2"/>
    <path d="M37 246Q25 238 14 253Q3 272 26 286Q44 300 64 276L55 255Z" fill="#405b84"/>
    <path d="M47 272Q26 248 38 237Q42 232 50 243Q40 226 48 223Q54 220 65 234Q80 246 67 261Z" fill="#ffdfb3"/>
    <path d="M181 264Q197 232 219 241Q245 248 239 278L222 303H202Z" fill="#384b6e"/>
    <path d="M178 236L225 216L241 270L174 288L163 241Z" fill="#ffe8b5"/>
    <path d="M166 241L204 255L224 219M183 251L177 281M212 247L238 270" fill="none" stroke-width="2.4" stroke="#bb8562"/>
    <circle cx="205" cy="251" r="7" fill="#e85e53" stroke-width="2"/>
    <path d="M221 288Q198 271 212 260Q218 256 224 263Q222 249 230 249Q245 254 240 274Z" fill="#ffdfb3"/>
    <g transform="rotate(-4 130 124)">
      <ellipse cx="129" cy="115" rx="88" ry="79" fill="#43374e"/>
      <circle cx="58" cy="154" r="14" fill="#f7bb96"/>
      <circle cx="205" cy="150" r="14" fill="#f7bb96"/>
      <path d="M55 121Q51 183 108 190Q158 203 192 172Q212 148 203 105L179 72L64 75Z" fill="#ffe3c4"/>
      ${h`<g transform="translate(133 145) scale(1.06)">${face(mood)}</g>`}
      <path d="M52 94Q39 131 67 168L74 118Q93 112 102 90Q100 117 91 124Q117 118 133 101Q139 116 156 118L150 100Q167 112 184 113L194 163Q226 123 202 93Z" fill="#493956"/>
      <path d="M62 97L65 127M103 91L97 109M137 87L132 99M170 89L184 98" stroke="#886379" stroke-width="4" fill="none"/>
      <path d="M46 112L33 76Q24 60 46 47Q117 7 185 24Q231 34 223 60L201 92Z" fill="#344467"/>
      <path d="M34 70Q92 36 151 35Q238 31 217 64" fill="none" stroke="#536994" stroke-width="7"/>
      <path d="M41 90Q131 56 211 68L206 91Q134 82 47 112Z" fill="${brass}"/>
      <path d="M62 107Q135 80 214 86Q245 91 225 101Q191 120 89 111Z" fill="#22283e"/>
      <circle cx="134" cy="76" r="18" fill="${brass}"/><circle cx="134" cy="76" r="11" fill="#a0674d" stroke="none"/>
      ${star(134,76,.83)}
    </g>
  </g>`;
}

function bell(mood){
  return h`<g stroke="${line}" stroke-linejoin="round" stroke-width="5" transform="rotate(6 132 150)">
    <path d="M131 89C36 53 84 2 113 43L131 63Q157 5 185 42Q200 76 131 89Z" fill="#e2584a"/>
    <path d="M108 80Q69 111 27 94L46 76L27 61Q69 87 99 65L137 71Q181 62 225 81L210 96L214 115Q169 80 130 94Z" fill="#ef7854"/>
    <circle cx="130" cy="88" r="23" fill="${brass}"/><circle cx="130" cy="88" r="11" fill="#745059"/>
    <path d="M40 218Q67 190 67 139Q71 91 129 91Q184 90 191 140Q195 193 219 211L226 220Q202 256 112 251Q60 247 40 218Z" fill="#f6b644"/>
    <path d="M53 213Q78 186 79 137Q80 103 126 96C208 96 138 140 179 211Z" fill="#ffde86" stroke="none"/>
    <path d="M74 141Q85 107 116 109" stroke="${ivory}" fill="none" stroke-width="9" stroke-linecap="round"/>
    <ellipse cx="132" cy="223" rx="95" ry="31" fill="${brass}"/>
    <ellipse cx="131" cy="232" rx="84" ry="17" fill="#8e5041" stroke-width="3"/>
    <circle cx="132" cy="249" r="23" fill="#a95942"/><circle cx="126" cy="243" r="13" fill="#db7952" stroke="none"/>
    ${star(125,240,.6)}
    <g transform="translate(131 158)">${face(mood)}</g>
    <path d="M32 186Q19 162 35 136M20 189Q3 157 19 133M224 115Q244 130 239 151M235 105Q258 123 251 153" fill="none" stroke="${ivory}" stroke-width="4" stroke-linecap="round"/>
  </g>`;
}
function cat(mood) {
  return h`<g stroke="${line}" stroke-linejoin="round" stroke-width="5">
    <path d="M174 306Q246 280 207 251C180 225 215 191 235 212Q262 243 246 284L236 309Z" fill="#76556a"/>
    <path d="M48 309Q47 218 111 183L176 180Q218 246 206 309Z" fill="#ffecd7"/>
    <path d="M54 281Q136 250 207 294L211 306H52Z" fill="#ce8766" stroke="none"/>
    <path d="M65 269Q85 223 110 271L105 303M154 306L148 268Q176 219 192 274" fill="#fff2d8"/>
    <path d="M61 186Q43 202 67 231Q85 243 159 230Q198 226 195 203L184 190Z" fill="#618097"/>
    <circle cx="135" cy="234" r="15" fill="#ffc662"/><path d="M121 235H149M135 249V237" fill="none" stroke-width="3"/>
    <path d="M48 123Q31 92 47 39Q70 41 105 77L140 74Q171 44 203 39Q222 76 203 124Q243 207 137 211Q10 217 48 123Z" fill="#ffefcf"/>
    <path d="M51 120Q38 93 49 43Q76 47 106 80Q103 120 68 134ZM126 78L145 73Q179 43 201 42Q216 75 202 123Q165 141 126 78Z" fill="#ad6648" stroke="none"/>
    <path d="M56 61L60 94L84 81ZM192 60L166 78L194 94Z" fill="#f4a494" stroke-width="3"/>
    <path d="M41 156L17 147M44 167L12 166M44 175L15 188M210 156L242 146M216 167L248 164M214 175L241 186" stroke-linecap="round" fill="none" stroke-width="3"/>
    <g transform="translate(130 155) scale(1.17)">${face(mood)}</g>
    <path d="M122 158Q131 155 138 158Q132 168 122 158" fill="#c26763" stroke-width="2"/>
  </g>`;
}
function bird(mood){
  return h`<g stroke="${line}" stroke-linejoin="round" stroke-width="5">
    <path d="M109 282L98 296L75 293M151 278L166 294L182 292" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M67 172Q29 136 9 160Q3 176 19 189Q7 200 25 207Q18 221 55 220L90 181M175 167Q227 126 247 152Q257 173 235 181Q251 196 223 206Q222 217 191 211Z" fill="#78a8b1"/>
    <path d="M45 166Q31 57 138 59Q217 55 213 160Q217 286 132 288Q45 286 45 166Z" fill="#5a8fa1"/>
    <ellipse cx="128" cy="218" rx="68" ry="60" fill="#fff2da" stroke="none"/>
    <path d="M64 104Q110 65 129 113Q164 75 195 107Q234 184 128 190Q36 194 64 104Z" fill="#fff4d6" stroke="none"/>
    <path d="M47 104Q53 43 102 25Q166 6 198 76L187 94Q87 67 47 104Z" fill="#bf5147"/>
    <path d="M37 96Q89 62 189 81L191 108Q118 81 39 126Z" fill="#ed7960"/>
    <circle cx="99" cy="40" r="19" fill="#ffe199"/>
    <g transform="translate(129 139)">${face(mood)}</g>
    <path d="M110 154L130 142L149 154L131 169Z" fill="#ffb957" stroke-width="3"/>
    <path d="M71 201L180 187L190 252L82 268Z" fill="#b7734a"/>
    <path d="M71 201L136 228L180 187" fill="none" stroke-width="3"/>
    <circle cx="134" cy="223" r="11" fill="#ec614c" stroke-width="3"/>${star(134,223,.63)}
  </g>`;
}
const models={station:keeper,bell,cat,post:bird};
export function draw(model,feeling,label) {
  return h`<svg class="actor-art" role="img" aria-label="${label}" viewBox="0 0 260 300" preserveAspectRatio="xMidYMax meet">
    <ellipse cx="133" cy="292" rx="95" ry="11" fill="#160e342a"/>
    ${models[model](feeling)}
    ${['surprised','happy','think'].includes(feeling)&&[star(228,49),star(239,77,.64),star(22,123,.83)]}
  </svg>`;
}
