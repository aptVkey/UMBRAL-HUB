/** ESBOÇO do site: tipos e formatação usados no servidor e no browser (os dados ficam em site-draft.ts, só no servidor). */
export type NearKind='b'|'s'|'p'|'a';
export type Near={kind:NearKind,label:string,distance:string};
export const fmtRating=(n:number)=>n.toFixed(1).replace('.',',');
