// 做到一半做不下去、開會與開專案的說法
export default [
  ['我卡住了', 'unstick'], ['這件事做不下去', 'unstick'], ['遇到瓶頸了不知道怎麼做', 'unstick'], ['我覺得有點卡關', 'unstick'], ['現在該做什麼', 'next_step'], ['門卡住了', null], ['拉鍊卡住了', null],
  ['開一場會議 專案週會', 'start_meeting', { title: '專案週會' }], ['開始專案週會的會議', 'start_meeting', { title: '專案週會' }], ['開一個會議叫專案週會', 'start_meeting', { title: '專案週會' }],
  ['建立專案：開會流程改善', 'create_project', { title: '開會流程改善' }], ['建立一個會議紀錄系統專案', 'create_project', { title: '會議紀錄系統' }], ['開一個叫畢業製作的專案', 'create_project', { title: '畢業製作' }],
  ['把這篇筆記變成模板', 'save_template'], ['開完週會了', 'add_inbox'], ['餵過貓了', 'add_inbox|pet_done']
];
