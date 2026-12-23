// 同步與備份的引擎。別的模組只從這裡拿。
//   syncAll({ point })            每個地點各跑一次 → [{ place, ok, pushed, pulled, conflicts, error? }]
//   places（signal）、running     放在哪裡、正在跑的進度；addPlace／dropPlace／syncPlace(id)
//   packAll／packMarkdown／packICS／packCSV → { blob, name, count }　帶走
//   restorePoints() → openPoint(點) 或 openFile(檔, { password }) → compare(份) → restore(份, { ids })
//   checkPlace(id) → { ok, objects, files, bytes, bad }　真的讀回來核對
//   readFrom(來源, 檔案) → plan(批) → commit(批, 計畫) → undoImport(id)　搬進來
export { places, running, loadedPlaces, placesReady, place, setPlace, addPlace, dropPlace, lookAt, lacking, unlockPlace, newPass, restartPlace, syncPlace, syncAll, stopPlace, startSync, waitingOf, nameOf, serviceOfPlace, deviceName, setDeviceName, repoOf } from './places.mjs';
export { PARTS, ALL, SIZES, MB, rulesOf, partOf, isPrivate, staysHere } from './parts.mjs';
export { restorePoints, openPoint, openFile, compare, restore, checkPlace, repairPlace } from './restore.mjs';
export { packAll, packMarkdown, packICS, packCSV } from './pack.mjs';
export { SOURCES, sourceOf, readFrom, guessSource, plan, commit, imports, undoImport } from './intake/index.mjs';
export { groups, groupOf, settle, keepBoth, valueOf, hunksOf, sideNow } from './clash.mjs';
export { passProblem } from './seal.mjs';
export { sizeText } from './bytes.mjs';
