import {guard} from "@/lib/access-server";
import {taskSchema} from "@/lib/day";
import {deleteTask,saveTask} from "@/lib/day-server";
import {reply,sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Limpezas e manutenções: POST cria ou altera, DELETE ?id= apaga. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"reservations","edit");if("response" in g)return g.response;
 const parsed=taskSchema.safeParse(await request.json().catch(()=>null));if(!parsed.success)return reply({error:parsed.error.issues[0]?.message||"Dados inválidos."},400);
 try{const r=await saveTask(g.access,parsed.data);return r.ok?reply({ok:true}):reply({error:r.error},r.status)}
 catch(e){console.error("Save room task",e);return reply({error:"Não foi possível guardar a tarefa. Tenta novamente."},503)}
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"reservations","edit");if("response" in g)return g.response;
 try{const r=await deleteTask(g.access,(new URL(request.url).searchParams.get("id")||"").slice(0,80));return r.ok?reply({ok:true}):reply({error:r.error},r.status)}
 catch(e){console.error("Delete room task",e);return reply({error:"Não foi possível apagar a tarefa. Tenta novamente."},503)}
}
