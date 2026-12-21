import {guard} from "@/lib/access-server";
import {opsTaskSchema} from "@/lib/ops";
import {deleteOps,saveOps} from "@/lib/ops-server";
import {reply,sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** POST cria ou altera uma limpeza ou manutenção; DELETE ?id= apaga-a, com as fotografias. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"operations","edit");if("response" in g)return g.response;
 const parsed=opsTaskSchema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return reply({error:parsed.error.issues[0]?.message||"Dados inválidos."},400);
 try{const r=await saveOps(g.access,parsed.data);return r.ok?reply({id:r.id,version:r.version}):reply({error:r.error},r.status)}
 catch(e){console.error("Save ops task",e);return reply({error:"Não foi possível guardar. Tenta novamente."},503)}
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"operations","edit");if("response" in g)return g.response;
 try{const r=await deleteOps(g.access,(new URL(request.url).searchParams.get("id")||"").slice(0,80));return r.ok?reply({ok:true}):reply({error:r.error},r.status)}
 catch(e){console.error("Delete ops task",e);return reply({error:"Não foi possível apagar. Tenta novamente."},503)}
}
