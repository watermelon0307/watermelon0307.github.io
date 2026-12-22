// An optimal route for each menu. A number starts a batch, a pair [row,food]
// contributes that side. Steps on the same line race with the same revision.
export const routes=[
  [[1,3],[[0,1],[0,3]],[[1,1],[2,3]],[2,4],[[2,2],[1,4]]],
  [[1,3],[[0,1],[0,3]],[[2,1],[1,3]],[2,4],[[1,2],[2,4]],[[3,2],[3,4]]],
  [[1,2],[[0,1],[0,2]],[[2,1],[5,2]],[3,4],[[1,3],[1,4]],[[4,3],[2,4]],
   [2,3],[[3,2],[3,3]],[4,1],[[5,4],[4,1]]]
];
