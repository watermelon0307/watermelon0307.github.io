// Loaded only from the authenticated cloud decision sheet.
import {h,set} from './os/shared/markup.mjs';
import {widgetTitle} from './os/shared/widget-labels.mjs';
import {propose} from './yw-cloud-boards.mjs';

const words={
  title:['比對桌面小組件','比较桌面小组件','ウィジェットを比較','데스크톱 위젯 비교','Compare desktop widgets'],
  scope:['只列出兩邊都有、雲端存過排列的桌面。本機原有卡片都會保留。','只列出两边都有、云端存过排列的桌面。本机原有卡片都会保留。','両方にありクラウドに配置を保存したデスクだけを表示します。端末のカードはすべて残ります。','양쪽에 있고 클라우드에 배치를 저장한 데스크톱만 표시합니다. 기기의 기존 카드는 모두 유지됩니다.','Only shared desktops with a saved cloud layout appear. All local cards stay.'],
  private:['不匯入視窗、捷徑或顯示權限。已授權的卡片加入後可顯示這台裝置的內容。','不导入窗口、快捷方式或显示权限。已授权的卡片添加后可显示这台设备的内容。','ウィンドウ、ショートカット、表示権限は取り込みません。許可済みのカードは端末の内容を表示できます。','창, 바로가기, 표시 권한은 가져오지 않습니다. 이미 허용한 카드는 이 기기의 내용을 표시할 수 있습니다.','Windows, shortcuts and permissions stay on this device. Previously allowed cards can show local content when added.'],
  desk:['桌面','桌面','デスクトップ','데스크톱','Desktop'],
  empty:['雲端沒有可比對的桌面排列。','云端没有可比较的桌面排列。','比較できる配置がありません。','비교할 클라우드 배치가 없습니다.','No matching cloud layouts to compare.'],
  blank:['空白桌面','空白桌面','空のデスクトップ','빈 데스크톱','Empty desktop'],
  skip:['略過','跳过','スキップ','건너뛰기','Skip'],
  order:['卡片順序','卡片顺序','カードの順番','카드 순서','Card order'],
  ends:['另一邊多出的卡片會排到最後。','另一边多出的卡片会排到最后。','反対側だけにあるカードは最後に並びます。','다른 쪽에만 있는 카드는 끝에 놓입니다.','Extra cards from the other side go at the end.'],
  choose:['逐項選擇後可預覽排列。','逐项选择后可预览排列。','各項目を選ぶと配置を確認できます。','각 항목을 선택하면 배치를 미리 볼 수 있습니다.','Choose each option to preview the layout.'],
  unchanged:['本機排列維持不變。','本机排列保持不变。','端末の配置は変わりません。','이 기기의 배치가 그대로 유지됩니다.','Your local layout stays the same.'],
  preview:['合併預覽','合并预览','配置プレビュー','병합 미리 보기','Merged layout'],
  review:['核對排列','核对排列','配置を確認','배치 확인','Review layout'],
  revise:['調整選擇','调整选择','選び直す','다시 선택','Edit choices'],
  confirm:['只會更新這台裝置所選桌面的小組件，不會上傳存檔。','只会更新这台设备所选桌面的小组件，不会上传存档。','選んだデスクのウィジェットだけをこの端末で変更します。アップロードはしません。','이 기기에서 선택한 데스크톱의 위젯만 변경합니다. 업로드하지 않습니다.','Only widgets on the selected local desktop will change. Nothing will be uploaded.'],
  add:['確認儲存到本機','确认保存到本机','端末に保存する','이 기기에 저장','Save on this device'],
  off:['自動同步未啟用。雲端存檔維持原狀。','自动同步未启用。云端存档保持原状。','自動同期はオフです。クラウドの保存内容は変わりません。','자동 동기화가 꺼져 있습니다. 클라우드 저장은 바뀌지 않습니다.','Auto-sync is off. The cloud save is unchanged.']
};
const css=`
#ywcm .board-list{margin:0;padding:0;list-style:none;line-height:1.75}
#ywcm .board-list li{display:inline}
#ywcm .board-list li+li:before{content:' → ';color:var(--muted)}
#ywcm .board-name{font-weight:700;display:block;margin-bottom:4px}
#ywcm .board-query{display:grid;gap:8px;margin:12px 0}
#ywcm .board-query fieldset{border:1px solid var(--border);border-radius:14px;padding:4px 12px;margin:0;min-inline-size:0}
#ywcm .board-query legend{font-weight:680;padding:0 6px;color:var(--accent)}
#ywcm .board-query label{display:flex;align-items:center;min-height:44px;gap:10px;cursor:pointer}
#ywcm .board-query input{flex:none;width:21px;height:21px;margin:0;appearance:none;-webkit-appearance:none;
  border:2px solid var(--muted);border-radius:50%;background:var(--base);cursor:pointer}
#ywcm .board-query input:checked{border:6px solid var(--accent)}
@media(forced-colors:active){#ywcm .board-query input{appearance:auto}}
#ywcm .board-preview{border-inline-start:3px solid var(--accent);padding:6px 12px;background:var(--shade);border-radius:4px 12px 12px 4px;margin-bottom:12px}
`;
function create({content,frame,t,exit,apply,lang,syncOn}){
  let rows=[],selected=null,confirm=false;
  const choices=new Map();
  const name=k=>widgetTitle(k,lang);
  const list=items=>items.length?h`<ol class="board-list">${items.map(x=>h`<li>${name(x.kind)} · ${name(x.size)}</li>`)}</ol>`:t('blank');
  const pane=(label,board)=>h`<div class="pane"><strong>${t(label)} · v${board.revision}</strong>${list(board.items)}</div>`;
  const option=(key,side,text)=>h`<label><input type="radio" name="${key}" value="${side}"
    ${choices.get(selected.id)[key]===side?h`checked`:''}>${text}</label>`;
  const solve=()=>propose(globalThis.YWDeskWidgets,selected,choices.get(selected.id));
  function draw(){
    const p=solve();
    set(content.querySelector('.board-query'),h`${p.changes.map(x=>h`<fieldset><legend>${name(x.kind)}</legend>
      ${option(x.kind,'draft',x.here?t('here')+' · '+name(x.here):t('skip'))}
      ${option(x.kind,'saved',t('cloud')+' · '+name(x.cloud))}</fieldset>`)}
      ${p.order&&h`<fieldset><legend>${t('order')}</legend><small>${t('ends')}</small>
        ${option('order','draft',t('here'))}${option('order','saved',t('cloud'))}</fieldset>`}`);
    set(content.querySelector('.board-preview'),p.ready?h`<strong>${t('preview')}</strong>${list(p.items)}`:
      h`<span>${t(p.items?'unchanged':'choose')}</span>`);
    content.querySelector('[data-do="review"]').disabled=!p.ready;
  }
  function render(){
    if(!rows.length)return frame('title',h`<p>${t('empty')}</p><p>${t('scope')}</p>`,exit());
    if(confirm)return frame('review',h`<h3><bdi>${selected.name}</bdi></h3>${pane('here',selected.here)}
      <div class="board-preview"><strong>${t('preview')}</strong>${list(solve().items)}</div>
      <p>${t('confirm')}</p><p>${t('private')}</p>`,h`<div class="row">
        <button data-do="revise">${t('revise')}</button><button class="action" data-do="add">${t('add')}</button></div>`);
    frame('title',h`<label for="ywcm-desk" class="board-name">${t('desk')}</label>
      <div class="location"><select id="ywcm-desk">${rows.map(x=>h`<option value="${x.id}" ${x===selected?h`selected`:''}>${x.name}</option>`)}</select></div>
      <aside>${t('scope')}</aside><div class="panels">${pane('here',selected.here)}${pane('cloud',selected.cloud)}</div>
      <div class="board-query"></div><div aria-live="polite" aria-atomic="true" class="board-preview"></div>
      <small>${t('private')}</small>`,h`<div class="row">${exit()}<button disabled class="action" data-do="review">${t('review')}</button></div>`);
    draw();
  }
  function reset(){choices.clear();rows=[];selected=null;confirm=false;}
  return {
    reset,
    show(entries){
      reset();rows=entries;
      for(const x of rows)choices.set(x.id,{});
      selected=rows.find(x=>x.active)||rows[0];
      render();
    },
    change(input){
      if(!selected||confirm)return;
      if(input.id==='ywcm-desk'){
        const row=rows.find(x=>x.id===input.value);
        if(!row)return;
        selected=row;
        render();
        return content.querySelector('#ywcm-desk').focus({preventScroll:true});
      }
      if(!input.matches('.board-query input[type=radio]:checked'))return;
      const {name:key,value}=input;
      if(!['draft','saved'].includes(value)||!(key==='order'||solve().changes.some(x=>x.kind===key)))return;
      choices.get(selected.id)[key]=value;
      draw();
      const same=[...content.querySelectorAll('input:checked')].find(x=>x.name===key);
      same?.focus({preventScroll:true});
    },
    action(act){
      if(!selected)return;
      if(act==='review'&&!confirm&&solve().ready){confirm=true;render();}
      else if(act==='revise'&&confirm){confirm=false;render();}
      else if(act==='add'&&confirm&&solve().ready)apply({desk:selected.id,choices:{...choices.get(selected.id)}});
    },
    done({name:desk,revision,items}){
      frame('done',h`<p class="count" role="status"><bdi>${desk}</bdi> · v${revision}</p>${list(items)}
        <p>${t(syncOn?'next':'off')}</p>`,h`<button class="action" data-do="back">${t('dismiss')}</button>`);
    }
  };
}
export const boardView={words,css,create};
