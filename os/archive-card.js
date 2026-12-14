// 只使用選取的劇情書籤。預覽、下載使用同一份 SVG，不內嵌外部資源。
(function () {
  'use strict';
  function eligible(x) {
    return x?.kind==='scene' && x.fictional===true && !!x.text?.trim() &&
      [x.conversationId,x.messageId,x.resourceId].every(id=>typeof id==='string' && id.trim()) &&
      Number.isSafeInteger(x.part) && x.part>=0;
  }
  function draw(x) {
    const ns='http://www.w3.org/2000/svg';
    function element(tag, attrs, content) {
      const node=document.createElementNS(ns,tag);
      for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
      if (content!=null) node.textContent=content;
      return node;
    }
    const source={format:'warmth-scene-card-1',fictional:true,conversationId:x.conversationId,
      messageId:x.messageId,part:x.part,bookmarkId:x.resourceId,at:x.at};
    const lines=[];
    for (const paragraph of x.text.split(/\r?\n/)) {
      const chars=Array.from(paragraph);
      if (!chars.length) lines.push('');
      for(let i=0;i<chars.length;i+=17) lines.push(chars.slice(i,i+17).join(''));
    }
    const h=Math.max(1080,700+lines.length*62);
    const svg=element('svg',{viewBox:'0 0 900 '+h,width:900,height:h,lang:'zh-Hant'});
    const add=(...args)=>svg.append(element(...args));
    add('title',{},'虛構劇情紀念卡');
    add('metadata',{},JSON.stringify(source));
    const gradient=element('linearGradient',{id:'sky',x2:'0%',y2:'100%'});
    gradient.append(element('stop',{offset:0,'stop-color':'#202439'}),element('stop',{offset:1,'stop-color':'#553b4d'}));
    svg.append(gradient);
    add('rect',{width:900,height:h,fill:'url(#sky)'});
    const gold='#eac89c';
    add('rect',{x:28,y:28,width:844,height:h-56,rx:24,stroke:gold,'stroke-opacity':.55,fill:'none'});
    function text(value,y,size,fill=gold,font='sans-serif') {
      const attrs={x:450,y,'text-anchor':'middle','font-size':size,'font-family':font,fill};
      if (Array.from(value).length*size>760) Object.assign(attrs,{textLength:760,lengthAdjust:'spacingAndGlyphs'});
      add('text',attrs,value);
    }
    text('W A R M T H    /    A R C H I V E',94,21);
    add('path',{d:'M450 131 Q454 163 489 171 Q454 175 450 211 Q446 175 411 171 Q446 163 450 131',fill:gold});
    text('虛構劇情紀念卡',267,36);
    text(x.charName || '視覺小說',333,30,'#f5dfcc','serif');
    const start=(h-62*lines.length)/2+48;
    lines.forEach((line,i)=>text(line,start+i*62,42,'#fff7ed','serif'));
    add('path',{d:'M94 '+(h-227)+' h712',stroke:gold,'stroke-opacity':.55});
    text('來源 · 視覺小說書籤 '+x.resourceId,h-176,21);
    text('對話 '+x.conversationId,h-133,20);
    text('訊息 '+x.messageId+' · 分段 '+(x.part+1),h-90,20);
    return new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'});
  }
  function preview(x) {
    if (!eligible(x)) return;
    const dialog=document.createElement('dialog');
    dialog.id='ar-card';
    dialog.setAttribute('aria-label','虛構劇情紀念卡預覽');
    dialog.innerHTML='<img alt="虛構劇情紀念卡"><p>卡片含劇情摘錄、書籤、對話和訊息編號。請留意分享範圍。</p><footer><button>關閉</button><a download="warmth-scene.svg">下載 SVG</a></footer>';
    const url=URL.createObjectURL(draw(x));
    dialog.querySelector('img').src=dialog.querySelector('a').href=url;
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.onclose=()=>{URL.revokeObjectURL(url);dialog.remove();};
    document.body.append(dialog);
    dialog.showModal();
  }
  window.WarmthArchiveCard={eligible,preview};
})();
