/** 用使用者打的字查表時用這種物件：它沒有內建的 constructor、toString，剛好打到這些字也不會查出奇怪的東西。 */
export const dict = (entries) => Object.assign(Object.create(null), entries);
