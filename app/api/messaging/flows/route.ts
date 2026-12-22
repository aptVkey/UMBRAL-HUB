import {z} from "zod";
import {flowSchema} from "@/lib/messaging";
import {canEditMessages,read,write} from "@/lib/messaging-api";
import {createJourney,deleteFlow,listFlows,listTemplates,saveFlow,setFlowActive} from "@/lib/messaging-server";
export const dynamic="force-dynamic";
/** Fluxos. POST guarda; PUT cria a jornada do hóspede; PATCH ativa ou pausa; DELETE ?id=. */
export const GET=read(async a=>{const [flows,templates]=await Promise.all([listFlows(),listTemplates()]);return {flows,templates,canEdit:canEditMessages(a)}});
export const POST=write(flowSchema,saveFlow);
export const PUT=write(z.object({journey:z.literal(true)}),a=>createJourney(a));
export const PATCH=write(z.object({id:z.string().uuid(),version:z.number().int(),active:z.boolean()}),(a,v)=>setFlowActive(a,v.id,v.version,v.active));
export const DELETE=write(z.object({id:z.string().uuid()}),(_,v)=>deleteFlow(v.id));
