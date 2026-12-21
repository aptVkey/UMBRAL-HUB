import {guard} from "@/lib/access-server";
import {commentSchema} from "@/lib/ops";
import {addComment} from "@/lib/ops-server";
import {reply,sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"operations","edit");if("response" in g)return g.response;
 const parsed=commentSchema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return reply({error:parsed.error.issues[0]?.message||"Dados inválidos."},400);
 try{const r=await addComment(g.access,(await params).id.slice(0,80),parsed.data.body);return r.ok?reply({ok:true}):reply({error:r.error},r.status)}
 catch(e){console.error("Add task comment",e);return reply({error:"Não foi possível guardar o comentário. Tenta novamente."},503)}
}
