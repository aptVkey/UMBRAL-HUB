import {runMessaging,runnerAllowed} from "@/lib/messaging-server";
import {reply} from "@/lib/reservation-server";
export const dynamic="force-dynamic";
export const maxDuration=60;
/** Chamado de 2 em 2 minutos pelo agendamento do Supabase (ver a migração 20261224000000_messaging). */
export async function POST(request:Request){
 try{if(!await runnerAllowed(request))return reply({error:"Não autorizado."},401);return reply(await runMessaging())}
 catch(e){console.error("Run messaging",e);return reply({error:"Falhou."},503)}
}
