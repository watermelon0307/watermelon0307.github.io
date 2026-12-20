import {Coast} from './app.mjs';
import {uuid} from '../shared/uuid.mjs';
import {set} from '../shared/markup.mjs';
import * as map from './tide-grid.mjs';
import * as ui from './tide-panels.mjs';
import {draw,revision} from './tide-art.mjs';
import {jobs,begin,nextPlace,installed,rotate,allowed,chart} from './tide-work.mjs';
import {t} from './strings.mjs';

const atlas={
  ...map,draw,keyForDrawing:revision,installed,nextPlace,timeplate:ui.timeplate,status:ui.status,
  begin:id=>begin(jobs[id]),
  crossing(c,area){
    const start=map.near(c.at);
    if(start?.kind!==0)return null;
    const path=map.sailing(start.area,area);
    if(!path)return null;
    // The last three deck tiles are crossed on foot before the boarding cut.
    return {path:path.slice(3,-3),rail:true,trail:[],duration:900+Math.abs(start.area-area)*1270};
  }
};
export class Islands extends Coast{
  constructor(root,trip,bridge){super(root,trip,bridge,atlas);}
  get city(){
    const {tide,coast}=this.trip;
    return {...tide,clock:coast.clock,face:coast.face};
  }
  error(e,fallback){
    const messages={
      tide_time:'現在的潮位不符，請核對時刻。',
      tide_watch:'請核對觀察地點和紀錄。',
      city_platform:'請先到碼頭。',
      city_task:'請核對目前委託與交付地點。',
      city_route:'這一格無法通行，請選街道或空地。',
      city_answer:'還差一點，請核對線索後再試。作答已保留。'
    };
    this.message(messages[e.message]?t(messages[e.message]):fallback,true);
  }
  renderResults(){
    set(document.getElementById('city-results'),ui.places(this.city,this.form,this.paths.distance));
  }
  model(){
    const f=this.form,c=this.city;
    switch(f.action){
      case 'index':return ui.index(c,f);
      case 'spot':return ui.spot(c,f.id,this.paths.distance);
      case 'rail':return ui.rail(c,this.paths.distance);
      case 'line':return ui.line(c,f.id);
      case 'return':return ui.mainland();
      case 'time':return ui.clock(c);
      case 'jobs':return ui.offers(c,f);
      case 'job':return ui.job(c,f.id,this.paths.distance);
      case 'drop':return ui.drop(f.id);
      case 'game':return ui.game(f);
      case 'complete':return ui.complete(c,f.id);
      case 'log':return ui.log(c);
      case 'file-log':return ui.review(f.doc);
      case 'help':return ui.help();
      case 'face':case 'photo':return super.model();
      default:throw Error('unavailable');
    }
  }
  guard(){
    const f=this.form;
    if(f?.action==='game')return String(f.answer)===String(atlas.begin(f.id))||confirm(t('離開這次作答？委託與物品會保留。'));
    return super.guard();
  }
  solve(action,n,b){
    const f=this.form;
    if(f.action!=='game')return;
    const j=jobs[f.id],a=f.answer;
    if(action==='clear')f.answer=begin(j);
    else if(action==='specimen'&&j.k===0)a[Math.floor(n/3)]=n%3;
    else if(action==='tile'&&j.k===2)f.answer=rotate(a,n);
    else if(action==='chart'&&j.k===1&&allowed(chart(j),a,n))a.push(n);
    else if(action==='erase'&&j.k===1&&a.length>1)a.pop();
    else return;
    const puzzle=document.getElementById('city-puzzle');
    const focused=b.matches(':focus-visible');
    document.getElementById('city-feedback').hidden=true;
    set(puzzle,ui.puzzle(j,f.answer));
    if(focused&&action!=='clear'){
      const buttons=Array.from(puzzle.querySelectorAll('button:not(:disabled)'));
      const next=buttons.find(btn=>btn.dataset.city===action&&btn.dataset.key===String(n))||
        buttons.find(btn=>btn.dataset.city==='chart')||this.sheet.querySelector('[data-city="tide-complete"]');
      next?.focus();
    }
  }
  async act(action,value,b){
    if(this.blocked)return;
    const f=this.form,n=Number(value);
    this.release();
    if(this.view.motion)this.view.finish();
    switch(action){
      case 'nearest':return this.open('spot',ui.nearest(this.paths.distance).id);
      case 'tide-return':return this.commit(action,{confirm:true});
      case 'tide-start':case 'tide-accept':case 'tide-drop':
        if(await this.commit(action,{id:n})){
          if(action==='tide-drop')this.open('jobs');
          else this.open('job',n);
        }
        return;
      case 'wait':{
        const resume=f?.action==='job'||f?.action==='spot';
        if(await this.commit('tide-wait',{phase:n})&&resume)this.open(f.action,f.id);
        return;
      }
      case 'tide-note':
        if(await this.commit(action,{id:n,confirm:true}))this.open('spot',f.id);
        return;
      case 'specimen':case 'chart':case 'tile':case 'erase':case 'clear':
        return this.solve(action,n,b);
      case 'tide-complete':
        if(f?.action==='game'&&await this.commit(action,{id:f.id,answer:f.answer.slice()}))this.open('complete',n);
        return;
      case 'file-log':
        return this.open('file-log',null,{doc:ui.report(this.city,uuid())});
      case 'export-log':{
        if(f?.action!=='file-log')return;
        const ok=await this.bridge.check(async valid=>{
          if(!valid()||f!==this.form||!this.sheet.open)return;
          await window.WOS.api('/api/core/files',{body:f.doc});
        });
        if(ok&&this.form===f){this.dismiss();this.message(t('已另存到檔案')+' · '+f.doc.title);}
        return;
      }
      default:return super.act(action,value,b);
    }
  }
}
