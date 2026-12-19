import {h} from '../shared/markup.mjs';
const series=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const shades={
  tide:['#84c9de','#f9edcb','#ffdaa1','#80bec5','#5794a3','#357582','#285564','#173e47','#fa824e'],
  peak:['#9194ca','#ffdfc3','#ffe7a7','#c6b6cb','#908cb4','#6a6896','#434574','#30365a','#ee9567'],
  grove:['#26496d','#8bcbbb','#fcf5c9','#6eaaa1','#548b8a','#2a7169','#16485a','#102d40','#f6c65f'],
  lights:['#403976','#d56c89','#ffedab','#be769e','#875690','#634885','#413779','#282558','#ffad47'],
  city:['#395888','#edbdff','#ffe36a','#997fc7','#795eab','#445578','#253c62','#172445','#7befe9'],
  room:['#8b8ed8','#ffd2be','#fff1d0','#d9a7c8','#b9779b','#965a80','#6b4478','#49326b','#fdc485']
};
// Changing the horizon as well as the accent hue makes the journeys
// distinguishable even for readers who cannot rely on colour alone.
function bells(p,n){
  const tower=(x,y,s)=>h`<g transform="translate(${x} ${y}) scale(${s})">
    <path fill="${p[6]}" d="M-60 7H63L44-15h-87ZM-44 0v-68h88V0Z"/>
    <path fill="${p[2]}" d="M-34-55h68v35h-68z"/>
    <path stroke="${p[7]}" stroke-width="5" d="M-20-60v47M20-60v47M0-60v47"/>
    <path fill="${p[7]}" d="M-88-83q37 12 88-32Q49-70 88-83L64-60H-64ZM-64-116q34 3 64-47 29 50 64 47L45-96H-45Z"/>
    <path fill="${p[8]}" d="M-66-64h132l-4 9H-62Zm18-34h96l-3 8h-90Z"/>
    <path stroke="${p[7]}" stroke-width="4" d="M0-145v-37"/>
    <circle r="6" cy="-178" fill="${p[8]}"/></g>`;
  return h`<g>
    <path fill="${p[6]}" d="M0 169h153l36 12 51 6-17 8-31 2-3 48-43 38H0ZM469 188l24-8 20-6 30-70 62 18 68-6 47-47v219H496l14-62Z"/>
    <path fill="${p[3]}" d="M0 250q176-35 242-28 193 52 287-1 111-29 191 11v63H0Z"/>
    <path fill="#fff9ee" d="M0 244Q70 216 138 240T264 256q62-10 115 4 19-18 55-12 53-28 78-7 11-13 24-12 44-40 102-3 52 18 82 3V295H0Z"/>
    ${tower(177,181,.69)}${tower(568,131,.48)}
    <path d="M204 145Q352 218 507 143M210 183Q355 254 502 181" fill="none" stroke="${p[7]}" stroke-width="7"/>
    ${series(13,i=>h`<path d="M${211+i*24} ${181-(i-6)**2*.99}v37" stroke="${p[7]}" stroke-width="3"/>`)}
    ${series(n===4?7:6,i=>h`<g transform="translate(${237+i*40} ${201-(i-3)**2*1.54})">
      <path fill="${p[8]}" d="M-9 0Q-5-20 0-20T9 0Z"/><path stroke="${p[2]}" stroke-width="4" d="M0 1v9"/></g>`)}
    <g transform="translate(${293+n*24} ${107-n*10}) scale(1.2)">
      <path fill="#fff9ed" d="m-42-18 32 4L7-3 15-20 35-23 18-5 5 7l-37-5 15-4Z"/>
      <path stroke="#ffd084" stroke-width="3" d="M16-4 39-3"/>
    </g>
  </g>`;
}
function forest(p,n,tree){
  return h`<g>
    ${series(11,i=>tree(105+i*54,220,.7+(i*17%12)*.106,p[5+i%2]))}
    <path fill="${p[6]}" d="M0 178 110 162 234 173 309 183Q354 252 444 217T720 207V295H0Z"/>
    <path fill="${p[7]}" d="M414 215Q501 78 411-5H551Q473 7 495 83L616 0H676Q510 86 517 107Q554 201 584 223L500 193Z"/>
    ${series(6,i=>h`<circle fill="${p[5+i%3]}" cx="${390+i*61}" cy="${-5+i*59%47}" r="${62+i%2*25}"/>`)}
    <g transform="translate(345 184)">
      <path fill="#254256" d="M-88 37v-96L0-136 89-59v96Z"/>
      <path fill="#db9161" d="M-116-52 0-153 107-51 86-54 0-126-85-56Z"/>
      <path fill="${p[2]}" d="M-76 28v-68h152v68Z"/>
      ${series(5,i=>h`<path stroke="#1d4155" stroke-width="6" d="M${-55+i*27} 30v-71"/>`)}
      <circle r="21" cy="-76" fill="${p[2]}"/>
      <path stroke="#7c6940" stroke-width="4" d="M0-54v-44M-22-76h44"/>
      <path fill="#352d37" d="M-21 37v-52a21 21 0 0 1 42 0v52Z"/>
      <path stroke="#e0bb68" stroke-width="4" d="M-125 51h206M-100 40h200"/>
    </g>
    <path fill="${p[4]}" d="M336 221q11 8-20 16l-109 58h285l-113-52-18-22Z"/>
    ${series(39,i=>h`<circle cx="${98+(i*143+n*13)%513}" cy="${105+(i*53+n*11)%169}" r="${i%4+2}" fill="#fff799" opacity="${i%2?.9:.57}"/>`)}
  </g>`;
}
let seq=0;
export function vista(land='tide',scene=0) {
  const p=shades[land],id='sun'+ ++seq,sea=land==='tide',lights=land==='lights',city=land==='city';
  const night=lights||city||land==='grove';
  const tree=(x,y,w,color)=>h`<g transform="translate(${x} ${y}) scale(${w})" fill="${color}"><path d="M-2 0v-25h4V0ZM0-84l-12 30 5-2-12 27 7-3-11 21H21L11-32l7 3L6-56l6 2Z"/></g>`;
  const sky=h`<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient></defs>
    <path fill="url(#${id})" d="M0 0H720V214H0Z"/>
    <circle cx="${489+scene*19}" cy="${71+scene*7}" r="${42-scene*2}" fill="${p[2]}"/>
    <g fill="white" opacity=".53">${series(7,i=>h`<path transform="translate(${(i*156+scene*28)%830-93} ${24+(i*51)%77}) scale(${.48+.12*(i%4)})" d="M-46 0h225q-11-6-51-6c-2-6-9-9-21-9-9-17-38-18-51-5C36-24 24-17 22-9 9-9 5-4-2-3Z"/>`)}</g>
    <g fill="#fff8d0">${night?series(49,i=>h`<circle cx="${i*139%720}" cy="${i*107%118}" r="${i%3===1?1.7:.9}"/>`):''}</g>
    <path fill="none" d="M180 54q7-2 10 3 4-7 11-7m10-11q6 0 9 4 3-6 7-5m-7 24q5-1 7 2 3-5 7-4" stroke="${p[6]}" stroke-width="2.4" stroke-linecap="round"/>`;
  return h`<svg viewBox="0 0 720 295" preserveAspectRatio="xMidYMid slice" aria-hidden="true" class="vista">
    ${sky}
    <path fill="${p[3]}" d="M0 111 60 68 77 70 109 53 194 142 259 116 283 104 300 99 340 63 377 89 404 97 427 122 550 137 590 105 642 85 661 92 720 60V237H0Z"/>
    <path fill="#fff9ee" opacity=".74" d="m302 98 38-35 37 26-25-7-7 7-12-6-14 12 1-8ZM70 74l39-21 36 37-25-9-17-16-4 10-9-1-12 6Z"/>
    <path fill="${p[4]}" d="M0 79Q47 122 96 127T184 157L255 130 297 144Q330 137 348 120L380 104 414 129 454 142 524 150Q590 135 617 118T720 91V204H0Z"/>
    ${city?series(18,i=>{
      const tall=(i*91%97)+39;
      return h`<g transform="translate(${i*41} 182)"><path fill="${p[5+i%3]}" d="M0 0v-${tall}h37v${tall}Z"/><rect y="-${tall}" width="37" height="3" fill="${p[8]}"/>${series(4,j=>h`<rect width="4" height="11" x="${j*8+6}" y="-${16+(i+j*7)%(tall-12)}" fill="#ffe29b"/>`)}</g>`;
    }):''}
    <path fill="${p[5]}" d="M0 123 55 144 74 141 141 175 218 163 308 186 449 161 537 164 575 154 632 154 714 134 720 125V208H0Z"/>
    <path fill="${p[4]}" d="M0 179H720V295H0Z"/>
    <g fill="${p[1]}" opacity=".68">${series(48,i=>h`<rect x="${i*91%710}" y="${180+i*13%62}" width="${i%6*13+5}" height="1.8"/>`)}
    ${series(15,i=>h`<rect x="${452+scene*19+12*Math.sin(i*3)}" y="${182+i*4}" width="${81-i*4}" height="2.7"/>`)}</g>
    <path fill="${p[6]}" d="M0 207Q181 155 248 208T417 253Q560 265 720 197V295H0Z"/>
    ${sea?h`<g transform="translate(575 103)"><path fill="#fff7df" d="M-16 74 -11 6H11L16 74Z"/><path fill="#dc6354" d="M-14 42 -12 22H12L14 42ZM-17 8V2H17V8ZM-16-12 0-29 16-12Z"/>
      <path stroke="${p[7]}" stroke-width="3.5" fill="#ffe49d" d="M-9 2V-12H9V2Z"/><path fill="${p[7]}" d="M-28 80h113l-15-11-33-1-14-5-46 5Z"/>
      <path stroke="${p[7]}" stroke-width="4" d="M0 64V53M0-25V-36"/></g>
      <g transform="translate(384 185)"><path fill="#fff5db" d="M0-36V-8H-18Zm4 8v20h11Z"/><path fill="#a24339" d="M-23-5h43l-7 6h-29Z"/></g>`:h`
      ${series(18,i=>tree(i*22-28,193+i*11%24,.4+(i*7%10)*.069,p[5+i%2]))}
      ${series(10,i=>tree(561+i*20,221-i*2,.54+(i*7%14)*.06,p[6]))}`}
    ${land==='peak'?bells(p,scene):land==='grove'?forest(p,scene,tree):h`<g transform="translate(57 144)">
      <path fill="${p[2]}" d="M0 64V6L96-16l83 22v58Z"/>
      <path fill="${p[8]}" d="M-14 7 22-19H162L194 7Z"/>
      <path d="M-13 7H194" stroke="${p[7]}" stroke-width="5"/>
      ${series(6,i=>h`<rect x="${6+29*i}" y="18" width="20" height="${i===2?45:24}" rx="2" fill="${p[6]}"/><path fill="#ffdf98" d="M${8+29*i} 20h8v19h-8Z"/>`)}
    </g>
    <path stroke="${p[7]}" fill="none" stroke-width="5" d="M13 139V224M13 156H270V223M270 156 13 139"/>
    <g transform="translate(${281+scene*21} 199)"><path fill="${p[2]}" d="M0 24V-18Q0-26 15-26H178L192-16 200 13 193 24Z"/>
      <path d="M0 5H198L199 15H0Z" fill="${p[8]}"/><path d="M-2-21h178" stroke="${p[7]}" stroke-width="5"/>
      ${series(8,i=>h`<rect x="${6+i*24}" y="-15" width="17" height="15" fill="${p[6]}" rx="2"/>`)}
      <path d="M40-24 59-38 80-24M38-38H78" fill="none" stroke="${p[7]}" stroke-width="3"/>
      <circle cx="22" cy="24" r="7" fill="${p[7]}"/><circle cx="181" cy="24" r="7" fill="${p[7]}"/>
    </g>
    <path fill="${p[7]}" d="M0 214 196 217 251 226H720V237H534V278H516V237H318V275H300V237H0Z"/>
    <path fill="${p[6]}" d="M0 243Q195 222 278 257T475 271Q549 239 720 244V295H0Z"/>`}
    ${tree(15,242,1.6,p[7])}${tree(673,245,1.72,p[7])}${tree(708,248,1.14,p[6])}
    <path fill="${p[7]}" d="M0 250Q121 222 270 274T550 264Q636 223 720 243V295H0Z"/>
    ${series(45,i=>h`<circle fill="${i%2?p[2]:p[8]}" r="${2+(i%3)}" cx="${i%2?i*4:712-i*4}" cy="${249+i*37%43}"/>`)}
    ${lights?h`${series(3,i=>h`<g transform="translate(${212+i*147} ${i===1?92:105})" stroke="${i%2?'#70eed8':'#ffd684'}" stroke-width="4">
      ${series(9,j=>h`<path transform="rotate(${40*j+scene*7})" d="M0 9v${13+5*i}"/>`)}</g>`)}
      <path d="M0 4Q336 117 720 4" fill="none" stroke="#48254a" stroke-width="3"/>
      ${series(13,i=>h`<g transform="translate(${20+i*56},${54-(i-6)**2*1.3})"><rect width="20" height="29" rx="8" fill="#ffd687"/><path stroke="#cc4351" stroke-width="4" d="M2 1h16M2 28h16M10 28v12"/></g>`)}`:''}
  </svg>`;
}
const marks={
  tide:'M5 38h38M7 31h34l-4 5H12Zm17-21v17H12Zm5 6 8 11h-8Z',
  peak:'m4 37 16-26 7 12 5-8 12 22ZM14 21l6 1 3-4M31 24h5',
  grove:'M24 42V22M10 18a14 14 0 1 1 28 0c13 16-6 24-14 15-8 9-27 1-14-15Zm5 1 9 9 8-12',
  lights:'M17 9h14M17 37h14M24 38v6M9 23a15 14 0 1 1 30 0 15 14 0 1 1-30 0Zm8 0a7 14 0 1 1 14 0 7 14 0 1 1-14 0Z',
  city:'M4 40h40M8 40V19h8v21m0 0V9h13v31m0 0V23h11v17M22 15v10',
  room:'M6 39V18l18-11 18 11v21ZM18 39V26h12v13'
};
export const stamp=land=>h`<span class="stamp ${land}"><svg viewBox="0 0 48 48" aria-hidden="true" fill="none"><path d="${marks[land]}" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/></svg></span>`;
