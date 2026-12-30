// 只在這一份工作室要求內執行。錯誤也回到本機，不上傳任何文件。
import {prepareReport} from './report.mjs';

self.onmessage=({data:{files,options}})=>{
  try{self.postMessage({output:prepareReport(files,options)});}
  catch(e){self.postMessage({error:e.message||'無法整理這些來源。'});}
};
