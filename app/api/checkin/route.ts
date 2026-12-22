import {checkinSchema} from "@/lib/messaging";
import {publicCheckin,submitCheckin} from "@/lib/messaging-server";
import {reply,sameOrigin} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Check-in online do hóspede. Público: o acesso é o endereço pessoal que segue no email. */
export async function GET(request:Request){
 try{const r=await publicCheckin((new URL(request.url).searchParams.get("token")||"").slice(0,60));return r?reply(r):reply({error:"gone"},404)}
 catch(e){console.error("Checkin",e);return reply({error:"server"},503)}
}
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:"server"},403);
 let body:unknown=null;try{const t=await request.text();if(t.length>60_000)return reply({error:"fields"},413);body=JSON.parse(t)}catch{}
 const p=checkinSchema.safeParse(body);if(!p.success)return reply({error:"fields",fields:p.error.issues.map(i=>i.path.join("."))},400);
 try{const r=await submitCheckin(p.data);return r.ok?reply({ok:true}):reply({error:r.error},r.status)}
 catch(e){console.error("Submit checkin",e);return reply({error:"server"},503)}
}
