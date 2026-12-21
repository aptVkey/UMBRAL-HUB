import {guard} from "@/lib/access-server";
import {taskDetail} from "@/lib/ops-server";
import {reply} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Uma tarefa com as fotografias e o histórico. */
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const g=await guard(request,"operations","view");if("response" in g)return g.response;
 try{const d=await taskDetail(g.access,(await params).id.slice(0,80));return d?reply({detail:d}):reply({error:"Esta tarefa já não existe."},404)}
 catch(e){console.error("Load ops task",e);return reply({error:"Não foi possível abrir a tarefa. Tenta novamente."},503)}
}
