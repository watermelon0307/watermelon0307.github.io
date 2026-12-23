// 狀態列的「正在錄」平常不用載：真的開始錄了，這個承諾才會完成。
let open; export const recWanted = new Promise((ok) => { open = ok; });
export const needRec = () => open();
