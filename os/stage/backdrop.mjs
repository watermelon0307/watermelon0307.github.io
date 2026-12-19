import {h} from '../shared/markup.mjs';

// Original layered scenery. All geometry and colors are local constants.
// No script-defined URLs, HTML or CSS enter the stage.
const palettes={
  twilight:['#293958','#9b7894','#ffc693','#34304d','#564764','#85759c'],
  library:['#20223c','#9c5258','#ffc879','#331f2c','#543244','#824652'],
  sky:['#0e1d3b','#366491','#9eddde','#0b2545','#143962','#6179ab'],
  coast:['#295777','#82babc','#fff3c9','#113e4a','#326675','#73a499'],
  station:['#374371','#e28681','#ffdfb3','#1e2638','#444a64','#9b6270'],
  plain:['#17162b','#483151','#9b6172','#201e33','#3a2a47','#60465b']
};
const sequence=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
function city(n,hue,width,y,seed) {
  return sequence(n,i=>{
    const w=width+(i*51%21),t=y-(i*seed%74);
    return h`<g transform="translate(${i*width-9} ${t})">
      <path d="M0 221V4h8V0h12v4H${w}V221Z" fill="${hue}"/>
      ${sequence(6,r=>h`<path d="M6 ${r*13+12}h6m6 0h5" stroke="#ffe8bd" opacity="${(r*3+i)%4===0?.67:.13}" stroke-width="3"/>`)}
    </g>`;
  });
}
function shelves(x,colors){
  return h`<g transform="translate(${x} 0)">
    <rect width="180" height="360" fill="${colors[3]}"/>
    ${sequence(5,r=>h`<g transform="translate(11 ${r*71})">
      ${sequence(15,i=>h`<rect x="${10*i}" y="${10+i*r%14}" width="${6+(i+r)%4}" height="${53-i*r%14}"
        fill="${[colors[4],colors[5],colors[1],colors[0],'#e8b979'][(i*7+r)%5]}" opacity=".75"/>`)}
      <path d="M0 63h157" stroke="#d6ad72" opacity=".5" stroke-width="4"/></g>`)}
  </g>`;
}
export function backdrop(name='twilight',id='a') {
  const p=palettes[name]||palettes.twilight;
  const moon=name==='sky'||name==='twilight';
  return h`<svg class="scenery" aria-hidden="true" viewBox="0 0 720 360" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="bg${id}" x1="0" x2="0" y1="0" y2="1">
        <stop stop-color="${p[0]}"/><stop offset=".55" stop-color="${p[1]}"/><stop offset=".81" stop-color="${p[2]}"/><stop offset="1" stop-color="${p[1]}"/>
      </linearGradient>
      <radialGradient id="halo${id}"><stop stop-color="${p[2]}" stop-opacity=".7"/><stop offset="1" stop-color="${p[2]}" stop-opacity="0"/></radialGradient>
    </defs>
    <path d="M0 0H720V360H0Z" fill="url(#bg${id})"/>
    <circle cx="505" cy="170" r="183" fill="url(#halo${id})"/>
    ${moon&&sequence(38,i=>h`<circle cx="${(i*157)%720}" cy="${(i*i*17+3)%160}" r="${i%3===0?1.5:.8}" fill="#fff8df" opacity=".73"/>`)}
    ${name!=='plain'&&h`<circle cx="505" cy="${moon?104:178}" r="${moon?30:52}" fill="#fff7dc" opacity=".95"/>
      <path d="M0 254L99 194l53 21 75-42 126 73 68-27 49 17 109-31 41 5 100-47v197H0Z" fill="${p[5]}" opacity=".9"/>`}
    ${name==='sky'&&h`<path d="M603 12L344 141l20-17Z M621 17L471 101 483 89Z" fill="#fff" opacity=".64"/>
      <path d="M0 263l93-12 112-59 118 96 112 15 97-45 188-50V360H0Z" fill="${p[3]}"/>
      <path d="M0 298l93-29 112-11 70 39 158 17 109-21 178-32V360H0Z" fill="${p[4]}"/>`}
    ${name==='coast'&&h`<rect y="235" width="720" height="125" fill="${p[4]}"/>
      ${sequence(33,i=>h`<path d="M${440+(59*i)%100} ${240+i*3.5}h${9+i*19%74}" stroke="#fff1c3" stroke-width="2" opacity=".72"/>`)}
      <path d="M0 227Q221 237 348 360H0Z" fill="${p[3]}"/>
      <path d="M223 269l9-115h24l9 115Z" fill="#fff1cc"/><path d="M225 207h37v19h-37zm4-73h31v22h-31z" fill="#ad5a4d"/>
      <path d="M221 134l23-17 23 17zm-2 19h50v6h-50zM110 251q154-27 234 52v57H107Z" fill="${p[3]}"/>
      <path d="M233 140h9v9h-9zm13 0h10v9h-10z" fill="#fff9ce"/>`}
    ${['twilight','station','library'].includes(name)&&h`${city(20,p[4],40,263,29)}${city(14,p[3],58,305,41)}`}
    ${name==='twilight'&&h`<path d="M0 32Q274 177 720 7M41 0V360M0 277H720" stroke="#252036" fill="none" stroke-width="4"/>
      <path d="M0 263H720M0 343H720" stroke="#34304d" stroke-width="8"/>
      ${sequence(16,i=>h`<path d="M${i*48} 265v80" stroke="#34304d" stroke-width="5"/>`)}
      ${sequence(12,i=>{const f=(i+.3)/12;return h`<circle cx="${548*f+172*f*f}" cy="${37+290*f-315*f*f}" r="4" fill="#fff3ce"/>`;})}`}
    ${name==='library'&&h`${shelves(0,p)}${shelves(540,p)}
      <path d="M180 0V360M360 0V360M540 0V360M180 163H540" stroke="${p[3]}" stroke-width="13"/>
      <path d="M0 285H720V360H0Z" fill="${p[4]}"/><path d="M279 0v69M459 0v69" stroke="#281c2a" stroke-width="3"/>
      <path d="M247 87l22-24h20l22 24zm180 0 22-24h20l22 24z" fill="#fee3b3"/>`}
    ${name==='station'&&h`<path d="M0 0H720V7L0 128ZM111 0h24v336h-24ZM544 0h18v316h-18Z" fill="${p[3]}"/>
      <path d="M0 239H720V300H0Z" fill="#fbd0a8"/><path d="M0 284H720" stroke="#b34e40" stroke-width="9"/>
      ${sequence(16,i=>h`<rect x="${i*48}" y="249" width="35" height="26" rx="4" fill="${p[4]}"/>`)}
      <path d="M0 295H720V360H0Z" fill="${p[3]}"/><path d="M0 322H720" stroke="#bf8546" stroke-width="8"/>`}
  </svg>`;
}
