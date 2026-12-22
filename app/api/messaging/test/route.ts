import {z} from "zod";
import {MSG_LANGS} from "@/lib/messaging";
import {write} from "@/lib/messaging-api";
import {sendTest} from "@/lib/messaging-server";
export const dynamic="force-dynamic";
/** Envia o modelo, com uma reserva inventada, só para o email de quem pede. */
export const POST=write(z.object({templateId:z.string().uuid(),lang:z.enum(MSG_LANGS)}),(a,v)=>sendTest(a,v.templateId,v.lang));
