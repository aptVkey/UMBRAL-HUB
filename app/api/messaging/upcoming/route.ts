import {read} from "@/lib/messaging-api";
import {upcoming} from "@/lib/messaging-server";
export const dynamic="force-dynamic";
/** O que um fluxo vai enviar nos próximos 7 dias. */
export const GET=read(async(_,q)=>({upcoming:await upcoming((q.get("flow")||"").slice(0,80))}),{all:true});
