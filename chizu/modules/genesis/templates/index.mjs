// 內建的應用骨架。每一個都是真的能用的應用；產生器用一句話挑一個，再照句子改。
import life from './life.mjs';
import planner from './planner.mjs';
import create from './create.mjs';
import play from './play.mjs';
import work from './work.mjs';
import ai from './ai.mjs';

/** 種類。名稱是給人看的 */
export const GROUPS = [['life', '個人生活'], ['planner', '手帳'], ['study', '學習'], ['collect', '收藏'], ['story', '角色創作'], ['game', '遊戲開發'], ['design', '美術設計'], ['site', '個人網站'], ['work', '小生意'], ['team', '團隊'], ['data', '資料分析'], ['ai', 'AI 工具'], ['dev', '程式開發'], ['fun', '小遊戲'], ['pet', '桌寵']];
export const TEMPLATES = [...life, ...planner, ...play, ...create, ...work, ...ai];
export const templateOf = (id) => TEMPLATES.find((t) => t.id === id) || null;
/** 示範用的假資料拿掉；題目、清單這種內容（seed）留著 */
export const withoutSamples = (spec) => ({ ...spec, tables: spec.tables.map((t) => (t.kind || t.seed ? t : { ...t, rows: [] })) });
