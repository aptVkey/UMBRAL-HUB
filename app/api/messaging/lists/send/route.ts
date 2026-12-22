import {z} from "zod";
import {write} from "@/lib/messaging-api";
import {sendToList} from "@/lib/messaging-server";
export const dynamic="force-dynamic";
export const POST=write(z.object({listId:z.string().uuid(),templateId:z.string().uuid(),campaign:z.string().uuid(),expected:z.number().int().min(1)}),sendToList);
