const fragments=new WeakSet();
const entities={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
function esc(value) {
  if (value==null || value===false) return '';
  if (Array.isArray(value)) return value.map(esc).join('');
  if (fragments.has(value)) return value.html;
  return String(value).replace(/[&<>"']/g,c=>entities[c]);
}
// Only markup constructed here can be nested unescaped. Never trust story,
// player, module, model or server values, even if they look like fragments.
export function h(parts,...values) {
  const frag=Object.freeze({html:parts.reduce((s,part,i)=>s+esc(values[i-1])+part,'')});
  fragments.add(frag);
  return frag;
}
export const set=(el,fragment)=>{el.innerHTML=esc(fragment);};
