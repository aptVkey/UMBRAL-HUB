/**
 * Lista de alojamentos para os ecrãs do Hub. É grande (cerca de 1 MB) e usada em várias áreas: a última versão fica em memória
 * enquanto a página está aberta (nunca no disco, porque inclui códigos de keysafes). Pergunta-se sempre ao servidor, que só a
 * volta a enviar se tiver mudado. Cada chamada devolve uma cópia própria.
 */
let last:{version:string,text:string}|null=null;
export async function fetchProperties():Promise<{ok:boolean,json:()=>Promise<any>}>{
 const have=last,r=await fetch('/api/properties',{cache:'no-store',headers:have?{'x-have':have.version}:undefined}),text=await r.text();
 if(!r.ok)return {ok:false,json:async()=>JSON.parse(text)};
 if(r.headers.get('x-unchanged')&&have)return {ok:true,json:async()=>JSON.parse(have.text)};
 const version=r.headers.get('x-version');last=version?{version,text}:null;
 return {ok:true,json:async()=>JSON.parse(text)};
}
