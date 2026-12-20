// Original vector panoramas. No network requests, timers or fonts.
import {h} from '../shared/markup.mjs';
const times=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const lights=(x,y,n,step,colour='#ffe9ae')=>times(n,i=>h`<rect x="${x+i*step}" y="${y}" width="4" height="7" rx=".5" fill="${colour}" opacity="${i%4===2?.32:.96}"/>`);
function town(ink,top=128){
  return times(21,i=>{
    const roof=top-(i*31%27);
    return h`<g transform="translate(${i*24-5} ${roof})"><path fill="${ink}" d="M0 80V0L13 -8L26 0V80Z"/><path fill="${ink}" d="M16 -5V-12h3v10Z"/>
      ${i%3!==1&&h`<g opacity=".65">${lights(4,6,2,9)}</g>`}</g>`;
  });
}
function harbour(){
  return h`<g>
    <path fill="#348897" d="M0 159H480V240H0Z"/>
    <path fill="#a6ded4" d="M47 159h146l-10 4-80 3 98 4-87 3-50-3 30-4-50-2zm38 21 91-2-43 5-71 1zm41 16 38-10-4 7-45 5z" opacity=".7"/>
    ${times(21,i=>h`<path d="M${i*163%480} ${166+i*61%64}h${15+i*13%64}" stroke="#82d1cf" stroke-width="1.4"/>`)}
    <g transform="translate(335 5)">
      <path d="M0 153 10 52h24l12 101" fill="#f8eed2"/>
      <path d="M28 54h6l12 99H35Z" fill="#c7b792"/>
      <path fill="#c65d50" d="m7 84 30 1 2 20H5zm-3 45h40l2 18H2Z"/>
      <path d="M3 49h39v6H3zm7-2V31h24v16Zm-4-17 16-14 17 14Z" fill="#103142"/>
      <path d="M22 9v13M5 43v7h35v-7" fill="none" stroke="#103142" stroke-width="2"/>
      <path fill="#ffde88" d="M13 33h8v12h-8zm11 0h7v12h-7z"/>
      <path d="M13 34 -238 2l-7 88 258-45Z" fill="#fff8c6" opacity=".32"/>
      <path d="M19 70v-9h5v9Zm0 50v-10h5v10Z" fill="#15384c"/>
      <path fill="#245261" d="M-19 153v-23l20-15 16 15v23Z"/>${lights(-13,135,2,9)}
    </g>
    <path fill="#174358" d="m253 176 48-26 55-4 36 5 29-17 75-30v93Z"/>
    <path fill="#112d41" d="M290 190 395 166 480 128v128H298Z"/>
    <path fill="#133b50" d="M32 190h125l-20 14H55Z"/>
    <path d="M96 192V94l-61 95m61-88 44 85" stroke="#122f43" fill="none" stroke-width="2"/>
    <path d="M92 110v67L44 187Z" fill="#ffe2be"/><path d="M101 124v56l34 4Z" fill="#e88e73"/>
    <path fill="#0b293e" d="M0 217 129 211l140 7 85-8 126 3v30H0Z"/>
    ${times(8,i=>h`<path fill="#0c2a3f" d="M${i*63} 236v-38h10v38z"/>`)}
    <path d="M0 201q32 22 67 0t0 0q31 20 62 0 31 20 63 0 31 20 62 0 31 20 63 0 31 20 63 0 31 20 63 0" stroke="#0c293d" stroke-width="2.5" fill="none"/>
  </g>`;
}
function cinema(){
  return h`<path d="M0 170h480v70H0z" fill="#502e45"/>
    <path fill="#31213b" d="M92 68h263v127H92Z"/>
    <path fill="#ffdfa5" d="M102 76h243v111H102Z"/>
    <path fill="#faad83" d="M102 152q90-36 143 8l100-34v61H102Z"/>
    <path fill="#df726f" d="M102 177q92-34 143-6 65-37 100-12v28H102Z"/>
    <g fill="#ad4b56">
      <path d="M175 140q33-38 90-11 24 1 29-12-10 1-13-6 18-2 24 11 3-14 21-17-3 17-16 18-15 31-59 36-46 5-76-19"/>
      <path d="M233 150q-4 12-25 17l4-17Z"/>
    </g>
    <circle cx="189" cy="136" r="2" fill="#fff0c0"/>
    <path d="M85 196V60h278v135" stroke="#9d4a4e" stroke-width="7" fill="none"/>
    ${times(18,i=>h`<circle cx="${89+i*15.8}" cy="60" r="2.4" fill="#ffe398"/>`)}
    <path fill="#1d1d37" d="M0 188h65v-32h21v41h294v-30h70v14h30v59H0Z"/>
    ${times(3,r=>h`<g transform="translate(${r%2*13} ${193+r*18})">${times(17,i=>h`<rect x="${i*28}" y="0" width="25" height="20" rx="7" fill="${['#a43f54','#7b3249','#482541'][r]}"/>`)}</g>`)}
    <path fill="#fff5c5" opacity=".24" d="M102 78 414 173 102 186Z"/>
    <path fill="#171a31" d="M408 166h48v26h-48Zm-21 1 22 6v10l-22 5zm42 20h6v18l13 35h-6l-10-28-11 28h-6l14-35Z"/>
    ${[414,446].map(cx=>h`<circle cx="${cx}" cy="150" r="13" fill="#e18f70" stroke="#171a31" stroke-width="5"/>${times(4,i=>h`<circle cx="${cx+Math.cos(i*Math.PI/2)*7}" cy="${150+Math.sin(i*Math.PI/2)*7}" r="3" fill="#261d38"/>`)}`)}
    <path d="M0 42Q190 107 480 7" stroke="#462139" fill="none" stroke-width="1.8"/>
    ${times(15,i=>h`<circle cx="${i*33}" cy="${42+130*(i/14)-165*(i/14)**2}" r="4" fill="#ffeda2"/>`)}
  `;
}

function garden(){
  return h`<path d="M0 171q175-35 306 0l174-32v101H0Z" fill="#30615a"/>
    <g stroke="#245753" stroke-width="4" fill="#a9ead1">
      <path d="M56 199v-83l55-47H374l56 47v83Z"/>
      <path d="M58 115h370M85 196v-80l52-47m-22 130v-83l49-49m237 129v-80l-52-47m22 130v-83l-49-49"/>
      <path fill="#ecf7c6" d="M157 199V119a88 88 0 1 1 176 0v80Z"/>
      <path d="M183 198V117q5-67 62-86 57 19 62 86v81m-91 0V115q2-66 29-86 27 20 29 86v83m-117-80h176M174 68h143M245 30v87" fill="none"/>
    </g>
    <path d="M220 198v-47a25 25 0 0 1 50 0v47" fill="#f9cf78" stroke="#12444b" stroke-width="5"/>
    <path d="M245 130v71m-24-42h49m-39-22 26 22m-24 0 27-22" stroke="#316c67" fill="none" stroke-width="3"/>
    <path d="m213 240 11-41h42l26 41" fill="#e6cc99"/>
    ${times(48,i=>h`<circle cx="${i*57%450}" cy="${20+(i*31)%190}" r="${i%4+.7}" fill="#fffef6" opacity="${.4+i%6/10}"/>`)}
    ${[0,1].map(k=>h`<g transform="translate(${480*k} 0) scale(${1-k*2} 1)">
      ${times(16,i=>h`<ellipse rx="${18+i%7}" ry="${26+(i*17)%62}" cx="${i*12}" cy="208" transform="rotate(${i%3*30} ${i*12} 199)" fill="${['#316d63','#174946','#0e343c','#497958'][i%4]}"/>`)}
      <path fill="#12303a" d="M0 173q86 10 129 40l78 31H0Z"/>
      ${times(20,i=>h`<circle cx="${i*39%192}" cy="${168+i*21%58}" r="${3+i%4}" fill="${['#fff3af','#ef9288','#ffc3a2','#fffcea'][i%4]}"/>`)}
    </g>`)}
  `;
}
export function plate(story,label='card'){
  const [night,light,far,near]=[
    ['#174365','#efae80','#577d92','#2b526c'],
    ['#542c55','#ffa06e','#94506a','#602f50'],
    ['#2e6b80','#a9e7cb','#66afa0','#386f6e']
  ][story];
  const key='sky-'+label+story;
  return h`<svg class="plate" viewBox="0 0 480 240" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="${key}" x2="0" y2="1"><stop stop-color="${night}"/><stop offset=".68" stop-color="${light}"/></linearGradient></defs>
    <path d="M0 0h480v240H0Z" fill="url(#${key})"/>
    <circle cx="${[156,401,90][story]}" cy="74" r="37" fill="#fff3c1"/>
    <path opacity=".38" fill="#ffebd1" d="M0 52h120l16 5H0zm126 30h114l31 5H98zm282-30h73v5H370ZM0 89h102l32 4H0Z"/>
    <path fill="${far}" d="m0 88 36-19 100 64L224 90l51 17 88-45 75 26 42-32v132H0Z"/>
    ${times(26,i=>h`<circle cx="${i*17}" cy="${4+i*23%55}" r="${i%3?.8:1.4}" fill="#fff3c1"/>`)}
    ${town(near,142)}
    ${[harbour,cinema,garden][story]()}
    <path fill="none" stroke="#122f43" stroke-width="2" stroke-linecap="round" d="M38 44q6-1 11 5 4-6 11-6m3-12q5 0 8 3 4-5 7-5M83 45q3-1 6 2 3-4 8-4"/>
  </svg>`;
}
const icons={
  back:'m14 5-7 7 7 7',next:'m10 5 7 7-7 7',reload:'M20 5v6h-6M20 11a8 8 0 1 0-1 5',
  close:'m6 6 12 12M6 18 18 6',
  find:'M17 10a7 7 0 1 0-14 0 7 7 0 0 0 14 0Zm-2 5 6 6',
  mail:'M3 5h18v14H3zM3 5l9 8 9-8',
  group:'M13 8a4 4 0 1 0-8 0 4 4 0 1 0 8 0ZM2 20a7 6 0 0 1 14 0m0-16a4 4 0 0 1 0 8m2 3q4 1 4 5',
  radio:'M12 5v2m-5 6a7 7 0 0 1 0-9m10 0a7 7 0 0 1 0 9M9 21l3-12 4 12m-6-4h5M4 16A11 11 0 0 1 3 2m18 0a11 11 0 0 1-1 14',
  check:'m4 12 5 5L20 6',
  folder:'M2 19V4h7l3 3h10v12zM2 10h20',
  lock:'M5 11h14v10H5ZM8 11V7a4 4 0 1 1 8 0v4m-4 4v2'
};
export const icon=name=>h`<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none"
  stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
