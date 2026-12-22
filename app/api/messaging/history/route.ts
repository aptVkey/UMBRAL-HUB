import {z} from "zod";
import {historySchema} from "@/lib/messaging";
import {read,write} from "@/lib/messaging-api";
import {history,updateSend,whatsappLink} from "@/lib/messaging-server";
export const dynamic="force-dynamic";
export const GET=read(async(a,q)=>{const p=historySchema.safeParse({status:q.get("status")||"",channel:q.get("channel")||"",query:(q.get("q")||"").slice(0,120),offset:Number(q.get("offset")||0)});return {...await history(a,p.success?p.data:{status:"",channel:"",query:"",offset:0}),canEdit:a.areas.emailing==="edit"}});
/** Ações numa mensagem: abrir no WhatsApp, marcar como enviada, dispensar ou tentar de novo. */
export const POST=write(z.object({id:z.string().uuid(),action:z.enum(["whatsapp","sent","dismiss","retry"])}),(a,v)=>v.action==="whatsapp"?whatsappLink(a,v.id):updateSend(a,v.id,v.action),{scoped:true});
