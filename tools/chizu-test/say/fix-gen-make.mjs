// 只說一個詞的 App 也做得出來；說了給哪種裝置用不影響；同樣的詞、但不是要做應用的，不能被接走
export default [
  ['我想做一個重訓 App', 'create_app', { idea: /重訓/ }], ['我想做一個日誌 App', 'create_app'], ['做一個單字 App', 'create_app'], ['幫我做一個食材管理系統', 'create_app'], ['我想要一個露營 App', 'create_app'], ['做一個生日管理器', 'create_app'],
  ['做一個電腦用的記帳 App', 'create_app', { idea: /電腦用的/ }], ['我想做一個在平板上用的手帳 App', 'create_app'],
  // 一樣的字，說的是一件事、一句話
  ['明天晚上重訓', 'create_event'], ['記一下今天重訓 30 分鐘', 'add_inbox'], ['新增一個待辦：買露營椅', 'create_task', { title: '買露營椅' }], ['生日快樂用日文怎麼說', 'translate_text'], ['幫我摘要這篇筆記', 'summarize_note']
];
