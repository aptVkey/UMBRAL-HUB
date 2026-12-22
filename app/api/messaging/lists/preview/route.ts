import {listSchemaMsg} from "@/lib/messaging";
import {write} from "@/lib/messaging-api";
import {previewList} from "@/lib/messaging-server";
import {z} from "zod";
export const dynamic="force-dynamic";
/** Quem está na lista com estes filtros, antes de guardar. */
export const POST=write(z.object({filter:listSchemaMsg.shape.filter,contacts:listSchemaMsg.shape.contacts}),async(_,v)=>({ok:true,...await previewList(v)}));
