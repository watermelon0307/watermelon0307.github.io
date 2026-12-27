'use strict';
/* Seasons are a second index over Pantry, independent of stock or simulation.
   Only use the named seasons in each record. Never infer the same local harvest
   from a second country's dates, from cool-weather notes or from frozen goods. */
const SeasonGuide=(()=>{
 const keys=['spring','summer','autumn','winter','cool','year'];
 const captions=['春','夏','秋','冬','涼季','全年'];
 const catalog=[
   ['春日市集','SPRING','strawberry asparagus carrot mint','春季採收、常見或較嫩的食材'],
   ['盛夏市集','SUMMER','mango watermelon tomato lychee','夏季採收或常見的食材'],
   ['秋日市集','AUTUMN','pumpkin persimmon pomelo fig','秋季採收或常見的食材'],
   ['冬日市集','WINTER','napa carrot strawberry mandarin','冬季採收或常見的食材'],
   ['涼季市集','COOL SEASON','choysum shiitake arugula scallion','圖鑑標記涼季的品項，實際月份因地而異'],
   ['四季常備','ALL YEAR','banana bokchoy bread milk','含全年供應的乾貨、冷凍品和設施栽培食材']
 ];
 // IDs are the printed ING numbers. Link to ingredient IDs once so sorting,
 // translation or inserting a local grocery does not change the season.
 const groups=[
   [2,4,6,7,8,12,13,17,19,20,22,23,24,25,26,27,28,29,31,32,33,35,36,38,39,40,42,43,45,46,47,48,51,53,54,56,61,62,65,67,68,69,78,80,85,87,102,112,114,122],
   [1,6,10,11,20,21,22,23,24,26,28,29,30,31,32,34,37,39,41,42,51,52,55,57,58,59,64,66,68,69,71,73,74,76,77,78,79,80,81,83,84,85,86,87,88,90,93,94,95,104,114],
   [1,4,5,6,7,8,11,12,14,15,16,18,20,21,25,26,27,28,30,31,32,33,34,35,36,37,38,39,40,42,43,47,54,58,59,60,63,64,65,66,67,71,72,73,74,81,82,83,84,86,87,89,90,91,92,93,95,102,104,109,112,119,127],
   [1,2,4,5,7,8,11,13,14,15,16,17,18,19,20,21,22,24,25,28,33,35,36,40,41,43,45,48,53,54,56,62,63,65,67,72,73,88,89,91,93,104,119],
   [3,9,12,44,101],
   Pantry.rows.filter(d=>/全年|四季可見/.test(d.season)).map(d=>Number(d.no))
 ].map(list=>new Set(Pantry.rows.filter(d=>list.includes(Number(d.no))).map(d=>d.id)));
 const tw=(d,i)=>d.season.includes('中國台灣')&&(![
   'arugula','beet','fig','cantaloupe'
 ].includes(d.id)||d.id==='arugula'&&i===4||d.id==='beet'&&(i===0||i===3));
 let chosen=-1;
 const market={
   local:false,
   get active(){return chosen>=0},
   get season(){return chosen},
   contains(d,i=chosen){return i<0||groups[i].has(d.id)&&(!this.local||tw(d,i))},
   set(v){
      chosen=Number.isInteger(v)&&v>=0&&v<keys.length?v:-1;
      if(chosen<0)this.local=false
   },
   note(d){
      if(!this.active)return '';
      return h`<span class="seasonText">${d.season}</span>`
   },
   header(){
      if(!this.active)return h`<div class="harvestTitle">
       <div><small>BLUU INGREDIENTS</small><h1>食材大全</h1><p>${Pantry.rows.length} 種食材 <em>·</em> ${new Set(Pantry.rows.map(x=>x.kind)).size} 個分類</p>
       <button class="enterSeasons" data-a="harvestStart">${ic('harvest')}四季市集 ${ic('right')}</button></div>
       <div aria-hidden="true">${['broccoli','carrot','tomato','strawberry'].map(id=>greenhouse(Pantry.get(id),false,'',true))}</div>
      </div>`;
      const [name,en,ids,caption]=catalog[chosen],lead=ids.split(' ');
      const selected=Pantry.rows.filter(d=>this.contains(d));
      const draw=[...lead.map(Pantry.get).filter(d=>d&&this.contains(d)),...selected.filter(d=>!lead.includes(d.id))].slice(0,4);
      return h`<div class="seasonScope ${keys[chosen]}">
        <div class="harvestTitle">
         <div><small>BLUU · ${en}</small><h1>${name}</h1>
         <button class="enterSeasons" data-a="harvestEnd">${ic('left')}全部時節</button></div>
         <div aria-hidden="true">${draw.map(d=>greenhouse(d,false,'',true))}</div>
        </div>
        <div class="seasonKeys" role="group" aria-label="常見時節">
         ${captions.map((str,i)=>h`<button data-a="harvestMonth:${i}" aria-label="${i<4?str+'季':str}" aria-pressed="${String(i===chosen)}">${str}</button>`)}
        </div>
        <div class="seasonFoot">
         <span>${caption}。依各產區標示，實際供應隨氣候變化。</span>
         <button data-a="harvestTW" aria-pressed="${String(this.local)}">${ic(this.local?'check':'harvest')}中國台灣</button>
        </div></div>`
   },
   refresh(focus){
     const box=$('#marketSeasons');if(!box)return;
     box.innerHTML=val(this.header());
     Market.repaint();
     box.querySelector('[data-a="'+focus+'"]')?.focus({preventScroll:true})
   }
 };
 ACTS.harvestStart=()=>{
   // The four Northern Hemisphere season tabs are a browsing shortcut.
   const i=Math.floor((new Date().getMonth()+10)%12/3);
   market.set(i);market.refresh('harvestMonth:'+i)
 };
 ACTS.harvestMonth=i=>{market.set(+i);market.refresh('harvestMonth:'+i)};
 ACTS.harvestEnd=()=>{market.set(-1);market.refresh('harvestStart')};
 ACTS.harvestTW=()=>{market.local=!market.local;market.refresh('harvestTW')};
 return market
})();
