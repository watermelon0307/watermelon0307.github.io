import { parseDelimited } from '../../calc/csv.mjs';
import { logFields } from './model.mjs';
const labels={
  date:['日期','date','day'],moisture:['土壤濕度','土壤湿度','soil','soilmoisture','moisture'],
  humidity:['空氣濕度','空氣相對濕度','空气湿度','humidity','airhumidity','rh'],
  temperature:['氣溫','溫度','温度','temp','temperature']
};
// 感測器各自的原始數值並不通用，只接收已換算為攝氏及百分比的讀值。
export function readSensor(raw,plant,logs,T){
  const {rows,broken}=parseDelimited(raw);
  if(broken||rows.length<2||rows.length>1001)throw Error('請選 1 至 1,000 行的完整 CSV 檔案。');
  const cols=rows.shift().map(x=>x.toLowerCase().replace(/[\s_\-()％%°℃]/g,'').replace(/(temperature|temp|溫度|氣溫)c$/,'$1'));
  const index=Object.fromEntries(Object.entries(labels).map(([k,l])=>[k,cols.findIndex(s=>l.includes(s))]));
  if(index.date<0||[index.moisture,index.temperature,index.humidity].every(i=>i<0))throw Error('需要日期欄，並至少有一欄土壤濕度、溫度或空氣濕度。');
  const key=l=>[l.date,l.moisture,l.temperature,l.humidity].join('|');
  const seen=new Set(logs.filter(l=>l.action==='sensor'&&l.plantId===plant.id).map(key));
  const ready=[];let repeat=0,bad=0;
  for(const row of rows){
    const values=Object.fromEntries(Object.keys(labels).map(k=>[k,(row[index[k]]||'').trim().replace(/[%％℃]$/,'')]));
    if(!values.date){bad++;continue;}
    try{
      const o=logFields({...values,action:'sensor'},plant,T);
      if(seen.has(key(o)))repeat++;
      else {ready.push(o);seen.add(key(o));}
    }catch{bad++;}
  }
  return {ready,repeat,bad};
}
