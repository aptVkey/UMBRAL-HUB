import type {z} from "zod";
import {guard,type Access} from "./access-server";
import {reply,sameOrigin} from "./reservation-server";

/** Fluxos, modelos e listas abrangem todos os alojamentos: só os altera quem tem acesso a todos. */
export const canEditMessages=(a:Access)=>a.areas.emailing==="edit"&&a.propertyIds===null;
const LIMITED="O teu acesso está limitado a alguns alojamentos. Os fluxos, os modelos e as listas são geridos por quem tem acesso a todos.";
type Result={ok:true}|{ok:false,status:number,error:string};
/** Leitura com permissão de consulta. */
export const read=(run:(a:Access,q:URLSearchParams)=>Promise<unknown>,o:{all?:boolean}={})=>async(request:Request)=>{
 const g=await guard(request,"emailing","view");if("response" in g)return g.response;
 if(o.all&&g.access.propertyIds!==null)return reply({error:LIMITED},403);
 try{return reply(await run(g.access,new URL(request.url).searchParams))}catch(e){console.error("Messaging read",e);return reply({error:"Não foi possível carregar. Tenta novamente."},503)}
};
/** Escrita: valida a origem, a permissão e o corpo do pedido. `scoped` deixa passar quem só tem alguns alojamentos (a ação confirma depois a que registos). */
export const write=<S extends z.ZodTypeAny>(schema:S,run:(a:Access,v:z.output<S>)=>Promise<Result>,o:{scoped?:boolean}={})=>async(request:Request)=>{
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"emailing","edit");if("response" in g)return g.response;
 if(!o.scoped&&!canEditMessages(g.access))return reply({error:LIMITED},403);
 let body:unknown=null;
 if(request.method==="DELETE")body=Object.fromEntries(new URL(request.url).searchParams);
 else try{const t=await request.text();if(t.length>900_000)return reply({error:"O pedido é demasiado grande."},413);body=JSON.parse(t)}catch{}
 const p=schema.safeParse(body);if(!p.success)return reply({error:p.error.issues[0]?.message||"Dados inválidos."},400);
 try{const r=await run(g.access,p.data);if(!r.ok)return reply({error:r.error},r.status);return reply(r)}
 catch(e){console.error("Messaging write",e);return reply({error:"Não foi possível concluir. Tenta novamente."},503)}
};
