import {z} from "zod";
import {replySchema} from "@/lib/inbox";
import {route} from "@/lib/inbox-api";
import {deleteReply,saveReply} from "@/lib/inbox-server";
export const dynamic="force-dynamic";
export const POST=route({level:"edit",schema:replySchema},(a,v)=>saveReply(a,v));
export const DELETE=route({level:"edit",schema:z.object({id:z.string().min(1).max(80)})},(_,v)=>deleteReply(v.id));
