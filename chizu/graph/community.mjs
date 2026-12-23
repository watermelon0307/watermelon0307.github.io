// 圖的分析：分群、中心度、孤立與橋接節點、最短路徑、知識缺口。純函式，Node 與瀏覽器都能跑。
// 確定性：同一張圖不管節點、連線用什麼順序傳進來，結果都一樣（內部先依 id 排好）。
//
//   nodes [{ id, title?, tags?, keywords?, text? }]　edges [{ from, to, rel?, weight?, directed? }]
//   指到不存在節點的連線、自己連自己的連線會略過；同一對節點的多條連線合併計重。
//
//   communities(nodes, edges, { resolution, prev }) → { of:Map(id→群號，孤立節點是 -1), groups:[{ index, ids, size, hub }], count, modularity }
//   centrality(nodes, edges, { by:'degree'|'betweenness'|'closeness'|'pagerank', directed, samples }) → Map(id→分數)
//   orphans(nodes, edges) → [id]　components(nodes, edges) → [[id]]　neighborhood(nodes, edges, id, depth) → Map(id→距離)
//   bridges(nodes, edges, { of, limit }) → { nodes:[{ id, score, cut, groups, own, why }], edges:[{ from, to }], cutNodes:[id] }
//   shortestPath(nodes, edges, a, b, { directed, cost }) → { ids, edges, length } | null
//   knowledgeGaps(nodes, edges, opts) → 見 gaps.mjs；筆記很多時用 findGaps（同樣的參數，回傳 Promise，不卡畫面）
//   of 可以用 communities 的結果，也可以自己給 Map(id→資料夾名稱)
export { communities, modularity, centrality, orphans, components, neighborhood, bridges, shortestPath, louvain, indexGraph, inGroup, rng } from './network.mjs';
export { knowledgeGaps, findGaps } from './gaps.mjs';
