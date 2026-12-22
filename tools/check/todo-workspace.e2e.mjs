import {withAngel} from './angel-fixture.mjs';
import {verifyTasks} from './todo-workspace.mjs';
const width=Number(process.env.TODO_WIDTH)||390,height=Number(process.env.TODO_HEIGHT)||844;
await withAngel(async page=>{
  page.setDefaultTimeout(13000);
  await verifyTasks(page);
},{width,height},undefined,{mobileTouch:width<=430,timezoneId:process.env.TODO_ZONE||'Asia/Taipei'});
