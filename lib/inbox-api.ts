import type {z} from "zod";
import {guard,type Access} from "./access-server";
import {InboxError} from "./inbox-store";
import {reply,sameOrigin} from "./reservation-server";

/** Pedidos da Comunicação: sessão, nível de acesso e validação num só sítio. `admin`: ligar canais. */
export const route=<S extends z.ZodTypeAny>(o:{level:"view"|"edit",admin?:boolean,schema?:S,max?:number},run:(a:Access,v:z.output<S>,request:Request)=>Promise<object|null|void>)=>async(request:Request)=>{
 const write=request.method!=="GET";if(write&&!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"inbox",o.level);if("response" in g)return g.response;
 if(o.admin&&!g.access.isAdmin)return reply({error:"Só os administradores podem gerir canais e equipas."},403);
 let v:unknown;
 if(o.schema){
  let body:unknown=null;
  if(!write||request.method==="DELETE")body=Object.fromEntries(new URL(request.url).searchParams);
  else try{const t=await request.text();if(t.length>(o.max||60_000))return reply({error:"O pedido é demasiado grande."},413);body=JSON.parse(t)}catch{}
  const p=o.schema.safeParse(body);if(!p.success)return reply({error:p.error.issues[0]?.message||"Dados inválidos."},400);v=p.data;
 }
 try{const r=await run(g.access,v as z.output<S>,request);if(r instanceof Response)return r;if(r===null)return reply({error:"Esta conversa já não existe ou não tens acesso a ela."},404);
  if(r&&"ok" in r&&r.ok===false){const f=r as unknown as {status:number,error:string};return reply({error:f.error},f.status)}return reply(r||{ok:true})}
 catch(e){if(e instanceof InboxError)return reply({error:e.message},e.status);console.error("Inbox",e);return reply({error:"Não foi possível concluir. Tenta novamente."},503)}
};
