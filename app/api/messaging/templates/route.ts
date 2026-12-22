import {z} from "zod";
import {templateSchema} from "@/lib/messaging";
import {canEditMessages,read,write} from "@/lib/messaging-api";
import {deleteTemplate,listTemplates,saveTemplate} from "@/lib/messaging-server";
export const dynamic="force-dynamic";
export const GET=read(async a=>({templates:await listTemplates(),canEdit:canEditMessages(a)}));
export const POST=write(templateSchema,saveTemplate);
export const DELETE=write(z.object({id:z.string().uuid()}),(_,v)=>deleteTemplate(v.id));
