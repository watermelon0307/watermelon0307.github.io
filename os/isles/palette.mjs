// Ocean, horizon, sun, shade, reflected light, sparkle.
export const skies=[
  ['#65ced2','#a5e6f3','#fff8e0','#8983b2','#fef4cc','#adf9fa'],
  ['#65b5c4','#ffbf96','#ffdbad','#9e7894','#ffd59b','#ffe5b6'],
  ['#294e78','#30466e','#bed9ff','#645e88','#7b7cbb','#6f9cd4'],
  ['#879fc4','#edbdd0','#ffd7e9','#8d78a3','#f8d1d9','#ffd5ea']
];
// Grass, path, foliage, highlight, roof, pennant.
export const seasons=[
  ['#9dd690','#fee6ab','#2a9274','#69bf78','#247c85','#ff7451'],
  ['#e9c777','#ffe5ba','#c5663f','#ed9b43','#a34343','#71d3c1'],
  ['#d6d99a','#fff0c8','#d46e96','#f8b3c6','#856198','#ed6565'],
  ['#a9d9de','#e5f4ff','#407598','#78b7bd','#4f648e','#ef836a']
];
export const glyphs=['✋','✧','♡','⚑','✓','➜'];
export function offsetsFor(list){
  const shared=new Map(),answer=new Map();
  for(const p of list){
    const key=p.x*100+p.z;
    if(!shared.has(key))shared.set(key,[]);
    shared.get(key).push(p);
  }
  for(const row of shared.values())row.forEach(({id,x,z},i)=>{
    const angle=2*Math.PI*i/row.length,d=row.length===1?0:Math.min(.92,.24+.09*row.length);
    answer.set(id,{x:x+Math.cos(angle)*d,z:z+Math.sin(angle)*d});
  });
  return answer;
}
