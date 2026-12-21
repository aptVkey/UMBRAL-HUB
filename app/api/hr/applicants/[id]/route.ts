import {guard} from "@/lib/access-server";
import {applicantDetail} from "@/lib/careers-server";
import {reply} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Ficha de um candidato, com as notas e o histórico. */
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const g=await guard(request,"hr","view");if("response" in g)return g.response;
 try{const d=await applicantDetail((await params).id.slice(0,80));return d?reply({detail:d}):reply({error:"Esta candidatura já não existe."},404)}
 catch(e){console.error("Load applicant",e);return reply({error:"Não foi possível abrir a ficha."},503)}
}
