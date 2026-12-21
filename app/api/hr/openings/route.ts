import {z} from "zod";
import {guard} from "@/lib/access-server";
import {openingSchema} from "@/lib/careers";
import {deleteOpening,listOpenings,reorderOpenings,saveOpening} from "@/lib/careers-server";
import {reply,sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Vagas do site (RH). GET lista; POST cria ou altera; PATCH muda a ordem; DELETE ?id= apaga (só sem candidaturas). */
export async function GET(request:Request){
 const g=await guard(request,"hr","view");if("response" in g)return g.response;
 try{return reply({...await listOpenings(),canEdit:g.access.areas.hr==="edit"})}
 catch(e){console.error("List openings",e);return reply({error:"Não foi possível carregar as vagas."},503)}
}
async function body(request:Request){try{const t=await request.text();return t.length>200000?null:JSON.parse(t) as unknown}catch{return null}}
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"hr","edit");if("response" in g)return g.response;
 const p=openingSchema.safeParse(await body(request));if(!p.success)return reply({error:p.error.issues[0]?.message||"Dados inválidos.",field:String(p.error.issues[0]?.path[0]||"")},400);
 try{const r=await saveOpening(g.access,p.data);return r.ok?reply({opening:r.opening}):reply({error:r.error},r.status)}
 catch(e){console.error("Save opening",e);return reply({error:"Não foi possível guardar a vaga. Tenta novamente."},503)}
}
export async function PATCH(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"hr","edit");if("response" in g)return g.response;
 const p=z.object({ids:z.array(z.string().min(1).max(80)).max(200)}).safeParse(await body(request));if(!p.success)return reply({error:"Dados inválidos."},400);
 try{await reorderOpenings(p.data.ids);return reply({ok:true})}
 catch(e){console.error("Reorder openings",e);return reply({error:"Não foi possível mudar a ordem."},503)}
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"hr","edit");if("response" in g)return g.response;
 try{const r=await deleteOpening((new URL(request.url).searchParams.get("id")||"").slice(0,80));return r.ok?reply({ok:true}):reply({error:r.error},r.status)}
 catch(e){console.error("Delete opening",e);return reply({error:"Não foi possível apagar a vaga."},503)}
}
