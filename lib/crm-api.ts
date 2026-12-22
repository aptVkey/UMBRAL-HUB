import type {z} from "zod";
import {guard,type Access} from "./access-server";
import {canManage} from "./crm-server";
import {reply,sameOrigin} from "./reservation-server";

type Result={ok:true}|{ok:false,status:number,error:string};
/** Pedidos do CRM. Os que levam nomes, emails ou telefones são POST, para não ficarem no endereço nem nos registos do servidor. */
export const read=(run:(a:Access,q:URLSearchParams)=>Promise<unknown>)=>async(request:Request)=>{
 const g=await guard(request,"crm","view");if("response" in g)return g.response;
 try{const d=await run(g.access,new URL(request.url).searchParams);return d===null?reply({error:"Este registo já não existe ou não tens acesso a ele."},404):reply(d)}
 catch(e){console.error("CRM read",e);return reply({error:"Não foi possível carregar. Tenta novamente."},503)}
};
/** `view`: pesquisa, basta consulta. `manage`: regras e segmentos, só para quem tem acesso a todos os alojamentos. */
export const write=<S extends z.ZodTypeAny>(schema:S,run:(a:Access,v:z.output<S>)=>Promise<Result|object|null>,o:{view?:boolean,manage?:boolean}={})=>async(request:Request)=>{
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"crm",o.view?"view":"edit");if("response" in g)return g.response;
 if(o.manage&&!canManage(g.access))return reply({error:"O teu acesso está limitado a alguns alojamentos. As regras e os segmentos são geridos por quem tem acesso a todos."},403);
 let body:unknown=null;
 if(request.method==="DELETE")body=Object.fromEntries(new URL(request.url).searchParams);
 else try{const t=await request.text();if(t.length>200_000)return reply({error:"O pedido é demasiado grande."},413);body=JSON.parse(t)}catch{}
 const p=schema.safeParse(body);if(!p.success)return reply({error:p.error.issues[0]?.message||"Dados inválidos."},400);
 try{const r=await run(g.access,p.data);if(r&&"ok" in r&&r.ok===false){const {ok,status,...rest}=r as {ok:false,status:number,error:string};return reply(rest,status)}return reply(r??{error:"Não foi possível concluir."},r?200:404)}
 catch(e){console.error("CRM write",e);return reply({error:"Não foi possível concluir. Tenta novamente."},503)}
};
