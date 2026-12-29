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
 const roles=Object.assign(Object.create(null),{
   color:'ink',fill:'ink',stroke:'ink','text-decoration-color':'ink','caret-color':'ink',
   'box-shadow':'shadow','text-shadow':'shadow','background-color':'bg','background-image':'bg',
   'outline-color':'line','accent-color':'line'
 });
 // Memoize the entire gradient, shadow or ink. Real pages repeat many declarations.
 const paints=new Map();
 function paint(role,v){
    const key=role+v,found=paints.get(key);
    if(found!==undefined)return found;
    const value=v.replace(rgb,(all,r,g,b,a)=>tint(role,all,r,g,b,a));
    paints.set(key,value);
    return value
 }
 function* compile(rules,budget){
    let css='';
    for(let i=0,n=rules.length;i<n;i++){
      if(++budget.count%60===0)yield;
      const rule=rules[i];
      if(rule.type===1){
        // Walk the declared properties once. Reading cssText serializes many
        // unrelated layout, motion and font shorthands on the main thread.
        const style=rule.style;
        let selector,explicit,rows='',main=false;
        for(let j=0,len=style.length;j<len;j++){
          const p=style[j],role=roles[p]||(/^border(?:-.+)?-color$/.test(p)?'line':'');
          if(!role)continue;
          if(selector===undefined){
            selector=rule.selectorText;
            if(/(?:\.spaceTints|\bdayPalette|\bkeepSwatch|\.picker-color|\.paintHue)/.test(selector))break;
            // Preserve explicit overrides at their original position.
            explicit=/\[data-tint=["']?deep["']?\]/.test(selector)||selector.includes('.moreContrast');
          }
          if(role==='bg'||role==='shadow'||p==='color'||p==='fill'||p==='stroke')main=true;
          const value=style.getPropertyValue(p);
          if(/url\(/i.test(value))continue;
          const next=explicit||!value.includes('rgb')?value:paint(role,value);
          rows+=p+':'+next+(style.getPropertyPriority(p)?'!important':'')+';'
        }
        // Border/outline shorthand-only rules used as focus rings and
        // decorations keep their initial palette.
        if(rows&&(main||/color|#|gradient|background|fill|stroke|shadow/.test(style.cssText)))css+=selector+'{'+rows+'}'
      }else if(rule.cssRules&&rule.conditionText){
        const prefix=rule.type===4?'@media '+rule.conditionText:rule.cssText.split('{',1)[0].trim();
        css+=prefix+' {'+(yield* compile(rule.cssRules,budget))+'}'
      }
    }
    return css
 }
 function* build(){
    const budget={count:0},css=[];
    for(const st of Array.from(document.styleSheets))try{
      if(!st.href||new URL(st.href).origin===location.origin)css.push(yield* compile(st.cssRules,budget))
    }catch{/* External resources are not theme inputs. */}
    colors.clear();paints.clear();
    return css.join('\n')
 }
 // Only prewarm while the user can see a theme control. Keep partial
 // work off the DOM. A tap can consume an unfinished iterator immediately.
 let idle=0,reader,ready;
 function prime(){
    if(layer||idle||ready!=null||!window.requestIdleCallback)return;
    idle=window.requestIdleCallback(slot=>{
      idle=0;
      if(layer||document.hidden||!document.querySelector('.myBluu,.spaceTints'))return;
      const start=performance.now();
      if(!reader)reader=build();
      while(slot.timeRemaining()>2&&performance.now()-start<4){
         const progress=reader.next();
         if(progress.done){ready=progress.value;reader=null;return}
      }
      prime()
    })
 }
 function consume(){
    if(idle){window.cancelIdleCallback?.(idle);idle=0}
    if(ready==null){
       if(!reader)reader=build();
       let progress;
       do{progress=reader.next()}while(!progress.done);
       ready=progress.value
    }
    const css=ready;
    reader=ready=null;
    return css
 }
 function apply(name){
    if(name===last)return;
    last=name;
    const dark=name==='deep';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#142439':'#F4F8FC');
    if(dark&&!layer){
       layer=document.createElement('style');layer.media='screen';layer.textContent=consume();
       // On the hosted build the first, preloaded stylesheet follows
       // the launch cover in <body>. The derived rules must follow it
       // in the cascade, including a reload with dark mode already on.
       const skin=document.querySelector('link[data-entry][rel="stylesheet"]');
       if(skin)skin.after(layer);
       else document.head.append(layer);
    }
    if(layer)layer.disabled=!dark
 }
 return {apply,prime}
})();
