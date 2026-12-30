export const cue=/^[ \t]*\d{1,4}:\d\d(?::\d\d)?[.,]\d{3}[ \t]*-->/m;
export const line=/^[ \t]*(?:\[(\d{1,5}:\d\d(?::\d\d)?(?:[.,]\d{1,3})?)\]|\[\d+\][ \t]+(?:(V\d+)[ \t]*·[ \t]*)?(\d{2,4}:\d\d:\d\d[.,]\d{3}))(?:[ \t]+|(?=\n|$))/gm;
const mark=new RegExp(line.source,'m');
export function looksTimed(text){
  return cue.test(text)||/^\s*WEBVTT(?:\s|$)/.test(text)||mark.test(text);
}
