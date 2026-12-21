import {guard} from "@/lib/access-server";
import {noteSchema} from "@/lib/careers";
import {addNote} from "@/lib/careers-server";
import {reply,sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Acrescenta uma nota à ficha do candidato. */
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 if(!sameOrigin(request))return reply({error:"Pedido não autorizado."},403);
 const g=await guard(request,"hr","edit");if("response" in g)return g.response;
 let raw:unknown;try{raw=await request.json()}catch{return reply({error:"Dados inválidos."},400)}
 const p=noteSchema.safeParse(raw);if(!p.success)return reply({error:p.error.issues[0]?.message||"Dados inválidos."},400);
 try{const r=await addNote(g.access,(await params).id.slice(0,80),p.data.body);return r.ok?reply({ok:true},201):reply({error:r.error},r.status)}
 catch(e){console.error("Add note",e);return reply({error:"Não foi possível guardar a nota."},503)}
}
