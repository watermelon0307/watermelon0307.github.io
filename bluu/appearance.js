'use strict';
// The original tools use both shared tokens and page-specific pastels.
// Reuse the browser's parsed, local stylesheets. Convert only UI paint,
// never photo pixels, camera previews, color chips or user documents.
const BluuAppearance=window.BluuAppearance=(()=>{
 let layer=null,last;
 const rgb=/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/g;
 const colors=new Map();
 function tint(role,all,r,g,b,a=1){
   const key=role+all;
   if(colors.has(key))return colors.get(key);
   const v=[+r,+g,+b],l=v[0]*.24+v[1]*.66+v[2]*.1;
   const sat=Math.max(...v)-Math.min(...v);
   let base,factor;
   if(role==='ink'){
     if(l>215)return all;
     base=l<93&&sat<55?[225,237,251]:[169,202,232];factor=sat>76?.57:.51
   }else if(role==='line'){
     base=[64,88,116];factor=.6
   }else if(role==='shadow'){
     base=[5,15,25];factor=.07
   }else{
     if(l<125)return all;
     base=l>245&&sat<8?[34,53,76]:l>=206?[44,66,94]:l>=172?[53,78,109]:[61,93,130];
     factor=sat>90?.53:.82
   }
   const out='rgba('+base.map((n,i)=>Math.round(Math.max(0,Math.min(255,n+(v[i]-l)*factor)))).join(',')+','+a+')';
   colors.set(key,out);return out
 }
 const props=/^(color|fill|stroke|box-shadow|text-shadow|background-(?:image|color)|outline-color|(?:border|border-.+)-color|caret-color|accent-color|text-decoration-color)$/;
 function compile(rules){
    let css='';
    for(const rule of rules){
      if(rule.type===1){
        if(!/color|#|gradient|background|fill|stroke|shadow/.test(rule.style.cssText))continue;
        if(/(?:\.spaceTints|\bdayPalette|\bkeepSwatch|\.picker-color|\.paintHue)/.test(rule.selectorText))continue;
        let rows='';
        for(const p of rule.style){
          if(!props.test(p))continue;
          const value=rule.style.getPropertyValue(p);
          if(/url\(/i.test(value))continue;
          const role=/^(color|fill|stroke|text-decoration-color|caret-color)$/.test(p)?'ink':
                      p.includes('shadow')?'shadow':p.startsWith('background')?'bg':'line';
          const next=value.replace(rgb,(...args)=>tint(role,...args.slice(0,5)));
          rows+=p+':'+next+(rule.style.getPropertyPriority(p)?'!important':'')+';'
        }
        if(rows)css+=rule.selectorText+'{'+rows+'}'
      }else if(rule.cssRules&&rule.conditionText){
        css+=rule.cssText.split('{',1)[0]+'{'+compile(rule.cssRules)+'}'
      }
    }
    return css
 }
 function apply(name){
    if(name===last)return;
    last=name;
    const dark=name==='deep';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#142439':'#F4F8FC');
    if(dark&&!layer){
       const sources=Array.from(document.styleSheets),css=[];
       for(const st of sources)try{
         if(!st.href||new URL(st.href).origin===location.origin)css.push(compile(st.cssRules))
       }catch{/* External resources are not theme inputs. */}
       layer=document.createElement('style');layer.media='screen';layer.textContent=css.join('\n');document.head.append(layer);
       colors.clear()
    }
    if(layer)layer.disabled=!dark
 }
 return {apply}
})();
