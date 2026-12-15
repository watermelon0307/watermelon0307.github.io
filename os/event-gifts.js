// 靜態原創圖案。活動與珍藏只儲存素材編號，不從外部載入圖片。
window.EventGifts=(()=>{
  const source='餘溫原創', method='事件日曆免費選取';
  const art=[
    ['bouquet','暮春鈴蘭','虛構花束','#e5efe4',
      '<path d="M60 98 Q64 49 29 28 M60 98 Q50 41 84 22 M60 98 Q33 54 53 24" fill="none" stroke="#45765c" stroke-width="4"/><path fill="#679470" d="M60 89Q22 74 21 47Q50 51 60 89M58 92Q92 83 96 46Q71 54 58 92"/><path fill="#fffaf2" stroke="#c39e6c" stroke-width="2" d="M17 44 Q23 11 39 29L42 44L34 40L29 46L24 40Z M42 34 Q54 4 66 34L59 31L54 38L49 31Z M73 39Q78 7 93 26L97 40L89 36L84 41L79 36Z"/><path d="M59 88L39 78L41 96L59 88L80 98L81 79Z" fill="#b45668"/>'],
    ['fold','折紙小舟','手作禮物','#f6e8d5',
      '<path d="M13 67L60 22L105 67Z" fill="#d09861"/><path d="M31 68L60 22L64 77Z" fill="#fff9ed"/><path d="M8 60L81 89H33Z" fill="#ac5346"/><path d="M112 60L39 89H87Z" fill="#e16d53"/><path d="M16 96Q33 89 48 96T80 96T105 96" stroke="#497b83" stroke-width="4" fill="none"/>'],
    ['orbit','星旅者胸針','角色主題裝飾','#272942',
      '<circle cx="60" cy="60" r="37" fill="#555582" stroke="#f9cf86" stroke-width="4"/><ellipse cx="60" cy="60" rx="53" ry="16" transform="rotate(-32 60 60)" fill="none" stroke="#d7bfec" stroke-width="3"/><path fill="#ffda91" d="M60 26L69 52L91 60L69 69L60 94L51 69L29 60L51 51Z"/><circle cx="94" cy="28" r="6" fill="#fdf3ca"/>'],
    ['lantern','燈籠三連拍','節日表情包','#ffe3d3',
      [0,1,2].map((i)=>'<g transform="translate('+(23+i*37)+' '+(i===1?44:66)+')"><path d="M0 -38V32" stroke="#b87538" stroke-width="3"/><rect x="-17" y="-21" width="34" height="43" rx="15" fill="'+['#d04e4e','#f5a84d','#c05770'][i]+'"/><path d="M-9 -21H9M-9 21H9" stroke="#80503e" stroke-width="4"/><path d="M-7 -5v3M7 -5v3M-5 4q5 '+[6,10,-4][i]+' 10 0" fill="none" stroke="#492a35" stroke-width="3" stroke-linecap="round"/></g>').join('')]
  ];
  const all=art.map(([id,name,category,bg,paths])=>({id,name,category,source,method,
    svg:'<svg viewBox="0 0 120 120" role="img" aria-label="'+name+'"><rect width="120" height="120" rx="25" fill="'+bg+'"/>'+paths+'</svg>'}));
  function get(id){return all.find(g=>g.id===id);}
  function display(id){
    const g=get(id);
    return g?'<div class="gift-display">'+g.svg+'<div><b>'+g.name+'</b><br>'+g.category+' · '+source+'<br>'+method+'</div></div>':'';
  }
  return {all,get,display};
})();
