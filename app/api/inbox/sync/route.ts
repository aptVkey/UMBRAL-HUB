import {z} from "zod";
import {route} from "@/lib/inbox-api";
import {syncEmail} from "@/lib/inbox-email";
import {unreadCount} from "@/lib/inbox-server";
export const dynamic="force-dynamic";
export const maxDuration=60;
/** Traz os emails novos e devolve quantas conversas estão por ler. O Hub chama-o de minuto a minuto enquanto está aberto. */
export const POST=route({level:"view",schema:z.object({force:z.boolean().default(false)})},async(a,v)=>{const s=await syncEmail(v.force);return {...s,unread:await unreadCount(a)}});
