import {unsubscribe} from "@/lib/messaging-server";
import {reply} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
/** Público: deixar de receber campanhas, pela página /cancelar ou pelo botão do próprio programa de email. */
export async function POST(request:Request){
 const id=new URL(request.url).searchParams.get("id")||"";if(!/^[0-9a-f-]{36}$/.test(id))return reply({error:"invalid"},400);
 try{await unsubscribe(id);return reply({ok:true})}catch(e){console.error("Unsubscribe",e);return reply({error:"server"},503)}
}
