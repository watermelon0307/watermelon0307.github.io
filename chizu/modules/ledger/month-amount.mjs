// 小日格放不下完整金額時改顯示筆數。日期按鈕保留完整朗讀和提示，點選後可看當天的明細。
import {html,useRef,useLayoutEffect} from '../../core/lib.mjs';

export function useMonthGrid(){
  const ref=useRef(null);
  useLayoutEffect(()=>{
    const grid=ref.current;
    if(!grid)return;
    const labels=[...grid.querySelectorAll('.le-grid-amount')];
    if(!labels.length)return;
    function measure(){
      const states=labels.map(el=>{
        const room=el.clientWidth;
        if(el.children[0].offsetWidth<=room)return 'price';
        return el.children[1].offsetWidth<=room?'count':'dot';
      });
      labels.forEach((el,i)=>{if(el.dataset.fit!==states[i])el.dataset.fit=states[i];});
    }
    measure();
    const resize=new ResizeObserver(measure);
    resize.observe(grid);
    for(const el of labels)resize.observe(el.firstElementChild);
    return ()=>resize.disconnect();
  });
  return ref;
}
export function MonthAmount({text,count}){
  if(!count)return html`<small>${text||'\u00a0'}</small>`;
  return html`<small class="le-grid-amount" aria-hidden="true" title=${text}>
    <i>${text}</i><i>${count} 筆</i><i></i>
  </small>`;
}
