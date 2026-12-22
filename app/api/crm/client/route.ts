import {z} from "zod";
import {guestSaveSchema} from "@/lib/crm";
import {read,write} from "@/lib/crm-api";
import {clientDetail,deleteGuest,saveGuest} from "@/lib/crm-server";
export const dynamic="force-dynamic";
export const GET=read((a,q)=>clientDetail(a,q.get("id")||""));
export const POST=write(guestSaveSchema,(a,v)=>saveGuest(a,v.guest,v.allowDuplicate));
export const DELETE=write(z.object({id:z.string().min(1).max(80)}),(a,v)=>deleteGuest(a,v.id));
